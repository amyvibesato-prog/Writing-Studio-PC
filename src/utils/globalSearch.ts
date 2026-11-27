import type {
  ChapterMeta,
  InterfaceLanguage,
  ManuscriptStructure,
  Part,
  RelationDirection,
  WorldEntity,
  WorldRelation,
  WorldSchema,
} from '../types/models';
import {
  getCategoryLabel,
  getRelationDisplayLabel,
  getSubtypeLabel,
} from './worldUtils';

export type GlobalSearchScope = 'all' | 'manuscript' | 'world' | 'relations';

export interface SearchSnippet {
  prefix: string;
  match: string;
  suffix: string;
  fieldLabel?: string;
}

export interface ManuscriptSearchResultItem {
  id: string;
  kind: 'manuscript';
  chapterId: string;
  chapterTitle: string;
  partTitle: string;
  startOffset: number;
  endOffset: number;
  matchedInTitle: boolean;
  snippet: SearchSnippet;
}

export interface WorldEntitySearchResultItem {
  id: string;
  kind: 'world';
  entityId: string;
  entityName: string;
  categoryCode: string;
  categoryLabel: string;
  subtypeLabel: string | null;
  matchedInName: boolean;
  snippet: SearchSnippet;
}

export interface RelationSearchResultItem {
  id: string;
  kind: 'relations';
  relationId: string;
  sourceEntityId: string;
  targetEntityId: string;
  sourceName: string;
  targetName: string;
  direction: RelationDirection;
  relationLabel: string;
  snippet: SearchSnippet;
}

export type GlobalSearchResultItem =
  | ManuscriptSearchResultItem
  | WorldEntitySearchResultItem
  | RelationSearchResultItem;

export interface GlobalSearchOutput {
  query: string;
  results: GlobalSearchResultItem[];
  counts: {
    all: number;
    manuscript: number;
    world: number;
    relations: number;
  };
}

export interface GlobalSearchInput {
  query: string;
  scope: GlobalSearchScope;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  chaptersContent: Record<string, string>;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  maxMatchesPerChapter?: number;
  lang?: InterfaceLanguage;
}

const CONTEXT_RADIUS = 45;

/**
 * Collapses newlines and excessive whitespace in a context window
 * while keeping exact slice boundaries around the matched substring.
 */
function cleanSnippetPart(text: string): string {
  return text.replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' ');
}

export function buildContextSnippet(
  rawText: string,
  matchStart: number,
  matchEnd: number,
  fieldLabel?: string,
  radius = CONTEXT_RADIUS
): SearchSnippet {
  const from = Math.max(0, matchStart - radius);
  const to = Math.min(rawText.length, matchEnd + radius);

  const rawPrefix = rawText.slice(from, matchStart);
  const rawMatch = rawText.slice(matchStart, matchEnd);
  const rawSuffix = rawText.slice(matchEnd, to);

  const prefix = (from > 0 ? '…' : '') + cleanSnippetPart(rawPrefix);
  const match = cleanSnippetPart(rawMatch);
  const suffix = cleanSnippetPart(rawSuffix) + (to < rawText.length ? '…' : '');

  return {
    prefix,
    match,
    suffix,
    fieldLabel,
  };
}

function getOrderedChaptersWithPart(
  structure: ManuscriptStructure,
  chaptersMeta: ChapterMeta[],
  lang: InterfaceLanguage = 'uk'
): { chapter: ChapterMeta; partTitle: string }[] {
  const chaptersById = new Map<string, ChapterMeta>();
  for (const ch of chaptersMeta) {
    chaptersById.set(ch.id, ch);
  }

  const sortedParts: Part[] = [...structure.parts].sort(
    (a, b) => a.order - b.order
  );
  const seen = new Set<string>();
  const ordered: { chapter: ChapterMeta; partTitle: string }[] = [];

  for (const part of sortedParts) {
    const partChs: ChapterMeta[] = [];
    for (const chId of part.chapterIds) {
      const ch = chaptersById.get(chId);
      if (ch && !seen.has(ch.id)) {
        seen.add(ch.id);
        partChs.push(ch);
      }
    }
    for (const ch of chaptersMeta) {
      if (ch.partId === part.id && !seen.has(ch.id)) {
        seen.add(ch.id);
        partChs.push(ch);
      }
    }
    partChs.sort((a, b) => a.order - b.order);
    for (const ch of partChs) {
      ordered.push({ chapter: ch, partTitle: part.title });
    }
  }

  const remaining = chaptersMeta
    .filter((ch) => !seen.has(ch.id))
    .sort((a, b) => a.order - b.order);
  for (const ch of remaining) {
    ordered.push({
      chapter: ch,
      partTitle: lang === 'en' ? 'Unassigned' : 'Поза частинами',
    });
  }

  return ordered;
}

export function runGlobalBookSearch(
  input: GlobalSearchInput
): GlobalSearchOutput {
  const trimmed = input.query.trim();
  if (!trimmed) {
    return {
      query: '',
      results: [],
      counts: { all: 0, manuscript: 0, world: 0, relations: 0 },
    };
  }

  const lang: InterfaceLanguage = input.lang === 'en' ? 'en' : 'uk';
  const isEn = lang === 'en';
  const needle = trimmed.toLocaleLowerCase(isEn ? 'en-US' : 'uk-UA');
  const needleLen = needle.length;
  const maxPerChapter = input.maxMatchesPerChapter ?? 3;

  const manuscriptResults: ManuscriptSearchResultItem[] = [];
  const worldResults: WorldEntitySearchResultItem[] = [];
  const relationResults: RelationSearchResultItem[] = [];

  // 1. Search Manuscript Chapters (title + pure Markdown content; strictly no private notes)
  const orderedChapters = getOrderedChaptersWithPart(
    input.structure,
    input.chaptersMeta,
    lang
  );

  for (const { chapter, partTitle } of orderedChapters) {
    const content = input.chaptersContent[chapter.id] ?? '';
    const titleLower = chapter.title.toLocaleLowerCase('uk-UA');
    const titleIdx = titleLower.indexOf(needle);

    let chapterMatchCount = 0;

    // Content matches (up to maxPerChapter per chapter)
    if (content) {
      const contentLower = content.toLocaleLowerCase('uk-UA');
      let searchFrom = 0;

      while (chapterMatchCount < maxPerChapter && searchFrom < contentLower.length) {
        const idx = contentLower.indexOf(needle, searchFrom);
        if (idx === -1) break;
        const matchEnd = idx + needleLen;
        const snippet = buildContextSnippet(content, idx, matchEnd);

        manuscriptResults.push({
          id: `ms-${chapter.id}-${idx}`,
          kind: 'manuscript',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          partTitle,
          startOffset: idx,
          endOffset: matchEnd,
          matchedInTitle: titleIdx !== -1,
          snippet,
        });

        chapterMatchCount++;
        searchFrom = matchEnd;
      }
    }

    // If title matched and content didn't produce a match, include title match
    if (titleIdx !== -1 && chapterMatchCount === 0) {
      const matchEnd = titleIdx + needleLen;
      manuscriptResults.push({
        id: `ms-title-${chapter.id}`,
        kind: 'manuscript',
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        partTitle,
        startOffset: 0,
        endOffset: 0,
        matchedInTitle: true,
        snippet: buildContextSnippet(
          chapter.title,
          titleIdx,
          matchEnd,
          isEn ? 'Chapter Title' : 'Назва розділу'
        ),
      });
    }
  }

  // 2. Search World Entities (name, aliases, summary, description, tags, customFields)
  const customFieldLabels = new Map<string, string>();
  for (const fieldDef of input.worldSchema.fields) {
    customFieldLabels.set(fieldDef.code, fieldDef.label);
  }

  for (const entity of input.worldEntities) {
    const categoryLabel = getCategoryLabel(
      entity.categoryCode,
      input.worldSchema,
      lang
    );
    const subtypeLabel = getSubtypeLabel(
      entity.subtypeCode,
      input.worldSchema,
      entity.categoryCode,
      lang
    );

    const candidateFields: { label: string; text: string; isName?: boolean }[] = [
      { label: isEn ? 'Name' : 'Назва', text: entity.name, isName: true },
    ];

    if (entity.aliases.length > 0) {
      candidateFields.push({
        label: isEn ? 'Aliases' : 'Псевдоніми',
        text: entity.aliases.join(', '),
      });
    }
    if (entity.summary) {
      candidateFields.push({
        label: isEn ? 'Summary' : 'Короткий опис',
        text: entity.summary,
      });
    }
    if (entity.description) {
      candidateFields.push({
        label: isEn ? 'Description' : 'Опис',
        text: entity.description,
      });
    }
    if (entity.tags.length > 0) {
      candidateFields.push({
        label: isEn ? 'Tags' : 'Теги',
        text: entity.tags.join(', '),
      });
    }
    if (entity.customFields) {
      for (const [code, entry] of Object.entries(entity.customFields)) {
        if (!entry || entry.value === null || entry.value === undefined) {
          continue;
        }
        const fieldLabel = customFieldLabels.get(code) ?? code;
        if (typeof entry.value === 'string' && entry.value.trim()) {
          candidateFields.push({ label: fieldLabel, text: entry.value });
        } else if (Array.isArray(entry.value) && entry.value.length > 0) {
          candidateFields.push({
            label: fieldLabel,
            text: entry.value.join(', '),
          });
        }
      }
    }

    let matchedSnippet: SearchSnippet | null = null;
    let matchedInName = false;

    for (const field of candidateFields) {
      const lower = field.text.toLocaleLowerCase('uk-UA');
      const idx = lower.indexOf(needle);
      if (idx !== -1) {
        if (field.isName) {
          matchedInName = true;
        }
        // Prefer content field snippet over pure name snippet if a richer field also matches,
        // or take the first matching field
        if (!matchedSnippet || field.isName === false) {
          matchedSnippet = buildContextSnippet(
            field.text,
            idx,
            idx + needleLen,
            field.label
          );
          if (!field.isName) break;
        }
      }
    }

    if (matchedSnippet) {
      worldResults.push({
        id: `ent-${entity.id}`,
        kind: 'world',
        entityId: entity.id,
        entityName: entity.name,
        categoryCode: entity.categoryCode,
        categoryLabel,
        subtypeLabel,
        matchedInName,
        snippet: matchedSnippet,
      });
    }
  }

  // 3. Search World Relations (source/target entity names, relation label, labelOverride, description, sourceQuote)
  const entitiesById = new Map<string, WorldEntity>();
  for (const ent of input.worldEntities) {
    entitiesById.set(ent.id, ent);
  }

  for (const rel of input.worldRelations) {
    const unknownLabel = isEn ? 'Unknown' : 'Невідомо';
    const srcName = entitiesById.get(rel.sourceEntityId)?.name ?? unknownLabel;
    const tgtName = entitiesById.get(rel.targetEntityId)?.name ?? unknownLabel;
    const relationLabel = getRelationDisplayLabel(
      rel,
      input.worldSchema,
      undefined,
      lang
    );
    const arrow = rel.direction === 'bidirectional' ? '↔' : '→';
    const pairHeader = `${srcName} ${arrow} ${tgtName} (${relationLabel})`;
    const relationFieldLabel = isEn ? 'Relationship' : "Зв'язок";

    const candidateFields: { label: string; text: string }[] = [
      { label: relationFieldLabel, text: pairHeader },
    ];
    if (rel.labelOverride) {
      candidateFields.push({
        label: isEn ? 'Role Override' : 'Уточнення ролі',
        text: rel.labelOverride,
      });
    }
    if (rel.description) {
      candidateFields.push({
        label: isEn ? 'Description' : 'Опис',
        text: rel.description,
      });
    }
    if (rel.sourceQuote) {
      candidateFields.push({
        label: isEn ? 'Manuscript Quote' : 'Цитата з рукопису',
        text: rel.sourceQuote,
      });
    }

    let matchedSnippet: SearchSnippet | null = null;
    for (const field of candidateFields) {
      const lower = field.text.toLocaleLowerCase(isEn ? 'en-US' : 'uk-UA');
      const idx = lower.indexOf(needle);
      if (idx !== -1) {
        matchedSnippet = buildContextSnippet(
          field.text,
          idx,
          idx + needleLen,
          field.label
        );
        if (field.label !== relationFieldLabel) break;
      }
    }

    if (matchedSnippet) {
      relationResults.push({
        id: `rel-${rel.id}`,
        kind: 'relations',
        relationId: rel.id,
        sourceEntityId: rel.sourceEntityId,
        targetEntityId: rel.targetEntityId,
        sourceName: srcName,
        targetName: tgtName,
        direction: rel.direction,
        relationLabel,
        snippet: matchedSnippet,
      });
    }
  }

  const counts = {
    manuscript: manuscriptResults.length,
    world: worldResults.length,
    relations: relationResults.length,
    all:
      manuscriptResults.length +
      worldResults.length +
      relationResults.length,
  };

  let results: GlobalSearchResultItem[];
  if (input.scope === 'manuscript') {
    results = manuscriptResults;
  } else if (input.scope === 'world') {
    results = worldResults;
  } else if (input.scope === 'relations') {
    results = relationResults;
  } else {
    results = [...manuscriptResults, ...worldResults, ...relationResults];
  }

  return {
    query: trimmed,
    results,
    counts,
  };
}
