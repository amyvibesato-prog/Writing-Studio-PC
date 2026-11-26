import type { WorldEntity } from '../types/models';

export interface EntityMentionOccurrence {
  startOffset: number;
  endOffset: number;
  matchedText: string;
}

export interface EntityMentionMatch {
  entity: WorldEntity;
  count: number;
  occurrences: EntityMentionOccurrence[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TRAILING_UK_VOWEL_RE = /[аяоеиіуюь]$/iu;
const SINGLE_WORD_RE = /^[\p{L}\p{N}'’ʼ-]+$/u;

/**
 * Builds a Ukrainian-aware RegExp for a single entity term (name or alias).
 * - Ignores terms shorter than 3 characters.
 * - Single-word terms with length >= 5 support light Ukrainian declension suffix
 *   matching (strips 1 trailing vowel if stem remains >= 4 chars, followed by up
 *   to 3 Ukrainian/Unicode letters).
 * - Multi-word terms or 3–4 char terms match case-insensitively with Unicode
 *   word boundaries.
 */
function buildTermRegex(rawTerm: string): RegExp | null {
  const cleaned = rawTerm.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 3) return null;

  const isSingleWord = SINGLE_WORD_RE.test(cleaned);

  if (isSingleWord && cleaned.length >= 5) {
    let stem = cleaned;
    if (TRAILING_UK_VOWEL_RE.test(cleaned) && cleaned.length - 1 >= 4) {
      stem = cleaned.slice(0, -1);
    }
    const escapedStem = escapeRegExp(stem);
    const escapedFull = escapeRegExp(cleaned);
    // Match either the exact full word OR stem + up to 3 Ukrainian inflected letters,
    // bounded by non-letter/number characters on both sides.
    return new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${escapedFull}|${escapedStem}[а-щьюяіїєґА-ЩЬЮЯІЇЄҐ'’ʼ]{0,3})(?![\\p{L}\\p{N}])`,
      'giu'
    );
  }

  // Multi-word or 3-4 character term: flexible whitespace between words, strict Unicode boundaries
  const words = cleaned.split(' ').map(escapeRegExp);
  const pattern = words.join('\\s+');
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`,
    'giu'
  );
}

/**
 * Deduplicates overlapping occurrences for a single entity, keeping earlier
 * and longer matches first, sorted in document order.
 */
function deduplicateOccurrences(
  rawOccurrences: EntityMentionOccurrence[]
): EntityMentionOccurrence[] {
  if (rawOccurrences.length <= 1) return rawOccurrences;

  const sorted = [...rawOccurrences].sort((a, b) => {
    if (a.startOffset !== b.startOffset) {
      return a.startOffset - b.startOffset;
    }
    return b.endOffset - a.endOffset;
  });

  const deduplicated: EntityMentionOccurrence[] = [];
  for (const occ of sorted) {
    const last = deduplicated[deduplicated.length - 1];
    if (!last || occ.startOffset >= last.endOffset) {
      deduplicated.push(occ);
    } else if (
      occ.startOffset === last.startOffset &&
      occ.endOffset > last.endOffset
    ) {
      deduplicated[deduplicated.length - 1] = occ;
    }
  }

  return deduplicated;
}

/**
 * Offline Mentioned Entities Detector (Stage 7C).
 * Scans chapter Markdown text against WorldEntity names and aliases without
 * modifying the pure .md text.
 */
export function detectEntityMentions(
  text: string,
  entities: WorldEntity[]
): EntityMentionMatch[] {
  if (!text || !text.trim() || entities.length === 0) {
    return [];
  }

  const results: EntityMentionMatch[] = [];

  for (const entity of entities) {
    const candidateTerms: string[] = [];
    if (entity.name && entity.name.trim().length >= 3) {
      candidateTerms.push(entity.name.trim());
    }
    if (Array.isArray(entity.aliases)) {
      for (const alias of entity.aliases) {
        if (typeof alias === 'string' && alias.trim().length >= 3) {
          candidateTerms.push(alias.trim());
        }
      }
    }

    // Deduplicate terms case-insensitively
    const seenLower = new Set<string>();
    const uniqueTerms: string[] = [];
    for (const term of candidateTerms) {
      const lower = term.toLocaleLowerCase('uk-UA');
      if (!seenLower.has(lower)) {
        seenLower.add(lower);
        uniqueTerms.push(term);
      }
    }

    if (uniqueTerms.length === 0) continue;

    const rawOccurrences: EntityMentionOccurrence[] = [];

    for (const term of uniqueTerms) {
      const regex = buildTermRegex(term);
      if (!regex) continue;

      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const matchedText = match[0];
        if (!matchedText) {
          regex.lastIndex += 1;
          continue;
        }
        rawOccurrences.push({
          startOffset: match.index,
          endOffset: match.index + matchedText.length,
          matchedText,
        });
      }
    }

    if (rawOccurrences.length === 0) continue;

    const occurrences = deduplicateOccurrences(rawOccurrences);
    if (occurrences.length > 0) {
      results.push({
        entity,
        count: occurrences.length,
        occurrences,
      });
    }
  }

  results.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return a.entity.name.localeCompare(b.entity.name, 'uk-UA');
  });

  return results;
}
