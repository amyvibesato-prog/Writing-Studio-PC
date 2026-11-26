import {
  KNOWLEDGE_PERSPECTIVE_ORDER,
  type ActivityEvent,
  type BookProject,
  type ChangelogActor,
  type ChangelogEntry,
  type ChapterMeta,
  type ChapterNote,
  type ChapterStatus,
  type FragmentNote,
  type FragmentNoteStatus,
  type KnowledgePerspective,
  type ManuscriptStructure,
  type Part,
  type ProjectSnapshot,
  type ProvenanceStatus,
  type RelationDirection,
  type RelationHistoryEntry,
  type WorldCustomFieldEntry,
  type WorldEntity,
  type WorldFieldProvenance,
  type WorldFieldValue,
  type WorldRelation,
} from '../types/models';
import { countWords, createId } from '../utils/textMetrics';
import {
  isValidParentAssignment,
  normalizeWorldSchema,
} from '../utils/worldUtils';

const VALID_STATUSES: ChapterStatus[] = ['draft', 'in_progress', 'editing', 'done'];
const VALID_PERSPECTIVES = new Set<KnowledgePerspective>(
  KNOWLEDGE_PERSPECTIVE_ORDER
);
const VALID_PROVENANCES = new Set<ProvenanceStatus>([
  'USER',
  'AI_IMPORTED',
  'SYSTEM',
  'PENDING',
  'UNVERIFIED',
]);
const VALID_CHANGELOG_ACTORS = new Set<ChangelogActor>([
  'USER',
  'SYSTEM',
  'AI_IMPORT',
  'ROLLBACK',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateProjectSnapshot(
  raw: unknown
): { ok: true; snapshot: ProjectSnapshot } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: 'Файл не містить коректного JSON-об’єкта резервної копії.',
    };
  }

  if (!isRecord(raw.project)) {
    return {
      ok: false,
      error: 'У резервній копії відсутні дані проєкту (поле "project").',
    };
  }

  const rawProject = raw.project;
  const title =
    typeof rawProject.title === 'string' && rawProject.title.trim()
      ? rawProject.title.trim()
      : null;

  if (!title) {
    return {
      ok: false,
      error: 'У резервній копії відсутня коректна назва книги.',
    };
  }

  if (!isRecord(raw.structure) || !Array.isArray(raw.structure.parts)) {
    return {
      ok: false,
      error: 'У резервній копії відсутня або пошкоджена структура рукопису.',
    };
  }

  const now = new Date().toISOString();
  const project: BookProject = {
    id:
      typeof rawProject.id === 'string' && rawProject.id.trim()
        ? rawProject.id.trim()
        : createId('book'),
    title,
    author: typeof rawProject.author === 'string' ? rawProject.author : '',
    description:
      typeof rawProject.description === 'string' ? rawProject.description : '',
    createdAt:
      typeof rawProject.createdAt === 'string' ? rawProject.createdAt : now,
    updatedAt:
      typeof rawProject.updatedAt === 'string' ? rawProject.updatedAt : now,
    schemaVersion: 2,
    protocolVersion: '2.0',
  };

  const parts: Part[] = [];
  for (let i = 0; i < raw.structure.parts.length; i++) {
    const item = raw.structure.parts[i];
    if (!isRecord(item)) {
      return {
        ok: false,
        error: `Пошкоджений запис частини #${i + 1} у структурі рукопису.`,
      };
    }
    const partId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : createId('part');
    const partTitle =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : `Частина ${i + 1}`;
    const chapterIds = Array.isArray(item.chapterIds)
      ? item.chapterIds.filter((cid): cid is string => typeof cid === 'string')
      : [];
    parts.push({
      id: partId,
      title: partTitle,
      order: typeof item.order === 'number' ? item.order : i,
      chapterIds,
    });
  }

  const structure: ManuscriptStructure = { parts };

  const chaptersContent: Record<string, string> = {};
  if (isRecord(raw.chaptersContent)) {
    for (const [chapterId, body] of Object.entries(raw.chaptersContent)) {
      if (typeof body === 'string') {
        chaptersContent[chapterId] = body;
      }
    }
  }

  const chaptersMeta: ChapterMeta[] = [];
  if (Array.isArray(raw.chaptersMeta)) {
    for (let i = 0; i < raw.chaptersMeta.length; i++) {
      const item = raw.chaptersMeta[i];
      if (!isRecord(item) || typeof item.id !== 'string') continue;
      const status: ChapterStatus =
        typeof item.status === 'string' &&
        VALID_STATUSES.includes(item.status as ChapterStatus)
          ? (item.status as ChapterStatus)
          : 'draft';
      const content = chaptersContent[item.id] ?? '';
      chaptersMeta.push({
        id: item.id,
        partId:
          typeof item.partId === 'string' && item.partId
            ? item.partId
            : parts[0]?.id ?? '',
        title:
          typeof item.title === 'string' && item.title.trim()
            ? item.title.trim()
            : `Розділ ${i + 1}`,
        order: typeof item.order === 'number' ? item.order : i,
        status,
        wordCount:
          typeof item.wordCount === 'number'
            ? item.wordCount
            : countWords(content),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      });
    }
  }

  const chapterNotes: Record<string, ChapterNote> = {};
  if (isRecord(raw.chapterNotes)) {
    for (const [chapterId, noteRaw] of Object.entries(raw.chapterNotes)) {
      if (isRecord(noteRaw) && typeof noteRaw.content === 'string') {
        chapterNotes[chapterId] = {
          chapterId,
          content: noteRaw.content,
          updatedAt:
            typeof noteRaw.updatedAt === 'string' ? noteRaw.updatedAt : now,
        };
      }
    }
  }

  const activityEvents: ActivityEvent[] = [];
  if (Array.isArray(raw.activityEvents)) {
    for (const ev of raw.activityEvents) {
      if (
        isRecord(ev) &&
        typeof ev.message === 'string' &&
        typeof ev.timestamp === 'string'
      ) {
        activityEvents.push({
          id: typeof ev.id === 'string' ? ev.id : createId('ev'),
          projectId: project.id,
          timestamp: ev.timestamp,
          message: ev.message,
          type:
            typeof ev.type === 'string'
              ? (ev.type as ActivityEvent['type'])
              : 'project_updated',
        });
      }
    }
  }

  // World Schema (backward compatible with Stage 1 & 2A JSON backups)
  const worldSchema = normalizeWorldSchema(raw.worldSchema);
  const validCategoryCodes = new Set(worldSchema.categories.map((c) => c.code));
  const validRaceIds = new Set(worldSchema.races.map((r) => r.id));
  const validSpeciesIds = new Set(worldSchema.species.map((s) => s.id));

  const worldEntities: WorldEntity[] = [];
  if (Array.isArray(raw.worldEntities)) {
    const seenIds = new Set<string>();
    for (let i = 0; i < raw.worldEntities.length; i++) {
      const item = raw.worldEntities[i];
      if (!isRecord(item)) continue;
      const entityId =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : createId('ent');
      if (seenIds.has(entityId)) continue;
      seenIds.add(entityId);

      const categoryCode =
        typeof item.categoryCode === 'string' &&
        validCategoryCodes.has(item.categoryCode)
          ? item.categoryCode
          : 'LORE';

      const validSubtypesForCat = new Set(
        worldSchema.subtypes
          .filter((s) => s.categoryCode === categoryCode)
          .map((s) => s.code)
      );
      const subtypeCode =
        typeof item.subtypeCode === 'string' &&
        validSubtypesForCat.has(item.subtypeCode)
          ? item.subtypeCode
          : null;

      const rawPerspectives = Array.isArray(item.knowledgePerspectives)
        ? item.knowledgePerspectives.filter(
            (p): p is KnowledgePerspective =>
              typeof p === 'string' &&
              VALID_PERSPECTIVES.has(p as KnowledgePerspective)
          )
        : [];

      const aliases = Array.isArray(item.aliases)
        ? item.aliases
            .filter((a): a is string => typeof a === 'string')
            .map((a) => a.trim())
            .filter(Boolean)
        : [];

      const tags = Array.isArray(item.tags)
        ? item.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];

      const imageDataUrl =
        typeof item.imageDataUrl === 'string' &&
        item.imageDataUrl.startsWith('data:image/')
          ? item.imageDataUrl
          : null;

      // Sanitize customFields (Stage 2B)
      let customFields: Record<string, WorldCustomFieldEntry> | undefined;
      if (isRecord(item.customFields)) {
        const sanitized: Record<string, WorldCustomFieldEntry> = {};
        for (const [fieldCode, rawEntry] of Object.entries(item.customFields)) {
          if (!fieldCode.trim() || !isRecord(rawEntry)) continue;
          const rawVal = rawEntry.value;
          let value: WorldFieldValue = null;
          if (
            typeof rawVal === 'string' ||
            typeof rawVal === 'boolean' ||
            (typeof rawVal === 'number' && Number.isFinite(rawVal))
          ) {
            value = rawVal;
          } else if (Array.isArray(rawVal)) {
            value = rawVal
              .filter((v): v is string => typeof v === 'string')
              .map((v) => v.trim())
              .filter(Boolean);
          } else if (rawVal === null) {
            value = null;
          } else {
            continue;
          }
          const provenance: WorldFieldProvenance =
            typeof rawEntry.provenance === 'string' &&
            VALID_PROVENANCES.has(rawEntry.provenance as WorldFieldProvenance)
              ? (rawEntry.provenance as WorldFieldProvenance)
              : 'USER';
          sanitized[fieldCode.trim()] = { value, provenance };
        }
        if (Object.keys(sanitized).length > 0) {
          customFields = sanitized;
        }
      }

      const raceId =
        typeof item.raceId === 'string' && validRaceIds.has(item.raceId)
          ? item.raceId
          : null;
      const speciesId =
        typeof item.speciesId === 'string' && validSpeciesIds.has(item.speciesId)
          ? item.speciesId
          : null;

      // Sanitize fieldProvenance (Stage 4; backward compatible with older backups)
      let fieldProvenance: Record<string, ProvenanceStatus> | undefined;
      if (isRecord(item.fieldProvenance)) {
        const sanitizedProv: Record<string, ProvenanceStatus> = {};
        for (const [k, v] of Object.entries(item.fieldProvenance)) {
          if (
            k.trim() &&
            typeof v === 'string' &&
            VALID_PROVENANCES.has(v as ProvenanceStatus)
          ) {
            sanitizedProv[k.trim()] = v as ProvenanceStatus;
          }
        }
        if (Object.keys(sanitizedProv).length > 0) {
          fieldProvenance = sanitizedProv;
        }
      }

      worldEntities.push({
        id: entityId,
        projectId: project.id,
        categoryCode,
        subtypeCode,
        parentId:
          typeof item.parentId === 'string' && item.parentId.trim()
            ? item.parentId.trim()
            : null,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : `Сутність ${i + 1}`,
        aliases,
        summary: typeof item.summary === 'string' ? item.summary : '',
        description:
          typeof item.description === 'string' ? item.description : '',
        tags,
        knowledgePerspectives:
          rawPerspectives.length > 0
            ? Array.from(new Set(rawPerspectives))
            : ['author'],
        imageDataUrl,
        fieldProvenance,
        customFields,
        raceId,
        speciesId,
        version:
          typeof item.version === 'number' && item.version >= 1
            ? Math.floor(item.version)
            : 1,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      });
    }

    // Sanitize parentId references so imported data has zero self-loops, broken refs, or cycles
    for (const entity of worldEntities) {
      if (
        entity.parentId &&
        !isValidParentAssignment(
          entity.id,
          entity.categoryCode,
          entity.parentId,
          worldEntities
        )
      ) {
        entity.parentId = null;
      }
    }
  }

  // World Relations (Stage 3; backward compatible with Stage 1 / 2A / 2B backups)
  const validEntityIds = new Set(worldEntities.map((e) => e.id));
  const validChapterIds = new Set(chaptersMeta.map((c) => c.id));
  const validRelationTypeCodes = new Set(
    worldSchema.relationTypes.map((rt) => rt.code)
  );
  const worldRelations: WorldRelation[] = [];

  if (Array.isArray(raw.worldRelations)) {
    const seenRelIds = new Set<string>();
    for (let i = 0; i < raw.worldRelations.length; i++) {
      const item = raw.worldRelations[i];
      if (!isRecord(item)) continue;
      const sourceEntityId =
        typeof item.sourceEntityId === 'string'
          ? item.sourceEntityId.trim()
          : '';
      const targetEntityId =
        typeof item.targetEntityId === 'string'
          ? item.targetEntityId.trim()
          : '';
      if (
        !sourceEntityId ||
        !targetEntityId ||
        sourceEntityId === targetEntityId ||
        !validEntityIds.has(sourceEntityId) ||
        !validEntityIds.has(targetEntityId)
      ) {
        continue;
      }

      const relId =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : createId('rel');
      if (seenRelIds.has(relId)) continue;
      seenRelIds.add(relId);

      const relationTypeCode =
        typeof item.relationTypeCode === 'string' &&
        validRelationTypeCodes.has(item.relationTypeCode.trim())
          ? item.relationTypeCode.trim()
          : 'ALLY';

      const fallbackDir =
        worldSchema.relationTypes.find((rt) => rt.code === relationTypeCode)
          ?.direction ?? 'directed';
      const direction: RelationDirection =
        item.direction === 'directed' || item.direction === 'bidirectional'
          ? item.direction
          : fallbackDir;

      const rawPerspectives = Array.isArray(item.knowledgePerspectives)
        ? item.knowledgePerspectives.filter(
            (p): p is KnowledgePerspective =>
              typeof p === 'string' &&
              VALID_PERSPECTIVES.has(p as KnowledgePerspective)
          )
        : [];

      const history: RelationHistoryEntry[] = [];
      if (Array.isArray(item.history)) {
        for (const h of item.history) {
          if (!isRecord(h) || typeof h.note !== 'string' || !h.note.trim()) {
            continue;
          }
          const hChapterId =
            typeof h.chapterId === 'string' && validChapterIds.has(h.chapterId)
              ? h.chapterId
              : null;
          history.push({
            id:
              typeof h.id === 'string' && h.id.trim()
                ? h.id.trim()
                : createId('rhist'),
            timestamp: typeof h.timestamp === 'string' ? h.timestamp : now,
            note: h.note.trim(),
            chapterId: hChapterId,
          });
        }
      }

      const sourceChapterId =
        typeof item.sourceChapterId === 'string' &&
        validChapterIds.has(item.sourceChapterId)
          ? item.sourceChapterId
          : null;

      const provenance: WorldFieldProvenance =
        typeof item.provenance === 'string' &&
        VALID_PROVENANCES.has(item.provenance as WorldFieldProvenance)
          ? (item.provenance as WorldFieldProvenance)
          : 'USER';

      worldRelations.push({
        id: relId,
        projectId: project.id,
        sourceEntityId,
        targetEntityId,
        relationTypeCode,
        direction,
        labelOverride:
          typeof item.labelOverride === 'string' && item.labelOverride.trim()
            ? item.labelOverride.trim()
            : undefined,
        description:
          typeof item.description === 'string' ? item.description : '',
        sourceChapterId,
        sourceQuote:
          typeof item.sourceQuote === 'string' && item.sourceQuote.trim()
            ? item.sourceQuote.trim()
            : undefined,
        knowledgePerspectives:
          rawPerspectives.length > 0
            ? Array.from(new Set(rawPerspectives))
            : ['author'],
        history,
        provenance,
        version:
          typeof item.version === 'number' && item.version >= 1
            ? Math.floor(item.version)
            : 1,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      });
    }
  }

  // Changelog (Stage 4; backward compatible with Stage 1–3 backups)
  const changelog: ChangelogEntry[] = [];
  if (Array.isArray(raw.changelog)) {
    const seenChangeIds = new Set<string>();
    for (const item of raw.changelog) {
      if (!isRecord(item)) continue;
      if (
        (item.targetType !== 'entity' && item.targetType !== 'relation') ||
        typeof item.targetId !== 'string' ||
        !item.targetId.trim() ||
        typeof item.fieldKey !== 'string' ||
        !item.fieldKey.trim()
      ) {
        continue;
      }
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : createId('chg');
      if (seenChangeIds.has(id)) continue;
      seenChangeIds.add(id);

      const oldProvenance =
        typeof item.oldProvenance === 'string' &&
        VALID_PROVENANCES.has(item.oldProvenance as ProvenanceStatus)
          ? (item.oldProvenance as ProvenanceStatus)
          : undefined;
      const newProvenance =
        typeof item.newProvenance === 'string' &&
        VALID_PROVENANCES.has(item.newProvenance as ProvenanceStatus)
          ? (item.newProvenance as ProvenanceStatus)
          : undefined;
      const actor: ChangelogActor =
        typeof item.actor === 'string' &&
        VALID_CHANGELOG_ACTORS.has(item.actor as ChangelogActor)
          ? (item.actor as ChangelogActor)
          : 'USER';

      changelog.push({
        id,
        projectId: project.id,
        timestamp: typeof item.timestamp === 'string' ? item.timestamp : now,
        targetType: item.targetType,
        targetId: item.targetId.trim(),
        targetLabel:
          typeof item.targetLabel === 'string' && item.targetLabel.trim()
            ? item.targetLabel.trim()
            : item.targetId.trim(),
        fieldKey: item.fieldKey.trim(),
        fieldLabel:
          typeof item.fieldLabel === 'string' && item.fieldLabel.trim()
            ? item.fieldLabel.trim()
            : item.fieldKey.trim(),
        oldValue: item.oldValue ?? null,
        newValue: item.newValue ?? null,
        oldProvenance,
        newProvenance,
        actor,
      });
    }
  }

  // Fragment-Anchored Notes (Stage 4; backward compatible with Stage 1–3 backups)
  const fragmentNotes: FragmentNote[] = [];
  if (Array.isArray(raw.fragmentNotes)) {
    const seenNoteIds = new Set<string>();
    for (const item of raw.fragmentNotes) {
      if (!isRecord(item)) continue;
      const chapterId =
        typeof item.chapterId === 'string' ? item.chapterId.trim() : '';
      if (!chapterId || !validChapterIds.has(chapterId)) continue;
      if (typeof item.quote !== 'string' || !item.quote) continue;
      if (typeof item.noteText !== 'string') continue;

      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : createId('fnote');
      if (seenNoteIds.has(id)) continue;
      seenNoteIds.add(id);

      const startOffset =
        typeof item.startOffset === 'number' && item.startOffset >= 0
          ? Math.floor(item.startOffset)
          : 0;
      const endOffset =
        typeof item.endOffset === 'number' && item.endOffset >= startOffset
          ? Math.floor(item.endOffset)
          : startOffset + item.quote.length;
      const status: FragmentNoteStatus =
        item.status === 'orphaned' ? 'orphaned' : 'anchored';

      fragmentNotes.push({
        id,
        projectId: project.id,
        chapterId,
        quote: item.quote,
        prefixContext:
          typeof item.prefixContext === 'string' ? item.prefixContext : '',
        suffixContext:
          typeof item.suffixContext === 'string' ? item.suffixContext : '',
        startOffset,
        endOffset,
        noteText: item.noteText,
        status,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      });
    }
  }

  return {
    ok: true,
    snapshot: {
      format: 'writing-studio-pc-snapshot',
      schemaVersion: 2,
      protocolVersion: '2.0',
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : now,
      project,
      structure,
      chaptersMeta,
      chaptersContent,
      chapterNotes,
      activityEvents,
      worldSchema,
      worldEntities,
      worldRelations,
      changelog,
      fragmentNotes,
    },
  };
}
