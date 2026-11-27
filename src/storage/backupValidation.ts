import {
  KNOWLEDGE_PERSPECTIVE_ORDER,
  normalizeAiPermissions,
  type ActivityEvent,
  type AiAuthorQuestion,
  type AiContradictionReport,
  type AiExportRecord,
  type AiFactType,
  type AiImportAppliedSnapshot,
  type AiImportSession,
  type AiOperationType,
  type AiProposal,
  type AiProposalStatus,
  type AiValidationIssue,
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
  let linkedDocument: BookProject['linkedDocument'] = undefined;
  if (isRecord(rawProject.linkedDocument)) {
    const rawLinked = rawProject.linkedDocument;
    if (
      typeof rawLinked.fileName === 'string' &&
      rawLinked.fileName.trim()
    ) {
      linkedDocument = {
        fileName: rawLinked.fileName.trim(),
        filePath:
          typeof rawLinked.filePath === 'string' && rawLinked.filePath.trim()
            ? rawLinked.filePath.trim()
            : null,
        lastSyncedAt:
          typeof rawLinked.lastSyncedAt === 'string'
            ? rawLinked.lastSyncedAt
            : null,
        lastDirection:
          rawLinked.lastDirection === 'pull' ||
          rawLinked.lastDirection === 'push'
            ? rawLinked.lastDirection
            : null,
      };
    }
  }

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
    aiPermissions: rawProject.aiPermissions
      ? normalizeAiPermissions(rawProject.aiPermissions)
      : undefined,
    linkedDocument,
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
  const validChapterIds = new Set(chaptersMeta.map((c) => c.id));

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

      const sourceChapterId =
        typeof item.sourceChapterId === 'string' &&
        validChapterIds.has(item.sourceChapterId.trim())
          ? item.sourceChapterId.trim()
          : null;
      const sourceQuote =
        typeof item.sourceQuote === 'string' && item.sourceQuote.trim()
          ? item.sourceQuote
          : undefined;
      const sourceNote =
        typeof item.sourceNote === 'string' && item.sourceNote.trim()
          ? item.sourceNote
          : undefined;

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
        sourceChapterId,
        sourceQuote,
        sourceNote,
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
        (item.targetType !== 'entity' &&
          item.targetType !== 'relation' &&
          item.targetType !== 'schema') ||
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

  // AI Export Registry (Stage 5A; backward compatible with Stage 1–4 backups)
  const aiExports: AiExportRecord[] = [];
  if (Array.isArray(raw.aiExports)) {
    const seenExportIds = new Set<string>();
    for (const item of raw.aiExports) {
      if (!isRecord(item)) continue;
      const exportId =
        typeof item.export_id === 'string' && item.export_id.trim()
          ? item.export_id.trim()
          : '';
      const sessionId =
        typeof item.ai_session_id === 'string' && item.ai_session_id.trim()
          ? item.ai_session_id.trim()
          : '';
      const fingerprint =
        typeof item.schema_fingerprint === 'string' &&
        item.schema_fingerprint.trim()
          ? item.schema_fingerprint.trim()
          : '';
      if (!exportId || !sessionId || !fingerprint) continue;
      if (seenExportIds.has(exportId)) continue;
      seenExportIds.add(exportId);

      const rawCounts = isRecord(item.counts) ? item.counts : {};
      const rawVersions = isRecord(item.versions_snapshot)
        ? item.versions_snapshot
        : {};

      const chaptersSnap: AiExportRecord['versions_snapshot']['chapters'] = {};
      if (isRecord(rawVersions.chapters)) {
        for (const [cid, cval] of Object.entries(rawVersions.chapters)) {
          if (!isRecord(cval)) continue;
          chaptersSnap[cid] = {
            title: typeof cval.title === 'string' ? cval.title : '',
            updatedAt: typeof cval.updatedAt === 'string' ? cval.updatedAt : now,
            wordCount:
              typeof cval.wordCount === 'number' && cval.wordCount >= 0
                ? Math.floor(cval.wordCount)
                : 0,
          };
        }
      }

      const entitiesSnap: AiExportRecord['versions_snapshot']['entities'] = {};
      if (isRecord(rawVersions.entities)) {
        for (const [eid, evalObj] of Object.entries(rawVersions.entities)) {
          if (!isRecord(evalObj)) continue;
          entitiesSnap[eid] = {
            name: typeof evalObj.name === 'string' ? evalObj.name : '',
            version:
              typeof evalObj.version === 'number' && evalObj.version >= 1
                ? Math.floor(evalObj.version)
                : 1,
            updatedAt:
              typeof evalObj.updatedAt === 'string' ? evalObj.updatedAt : now,
          };
        }
      }

      const relationsSnap: AiExportRecord['versions_snapshot']['relations'] = {};
      if (isRecord(rawVersions.relations)) {
        for (const [rid, rval] of Object.entries(rawVersions.relations)) {
          if (!isRecord(rval)) continue;
          relationsSnap[rid] = {
            relationTypeCode:
              typeof rval.relationTypeCode === 'string'
                ? rval.relationTypeCode
                : '',
            version:
              typeof rval.version === 'number' && rval.version >= 1
                ? Math.floor(rval.version)
                : 1,
            updatedAt: typeof rval.updatedAt === 'string' ? rval.updatedAt : now,
          };
        }
      }

      const selectedChapterIds = Array.isArray(item.selected_chapter_ids)
        ? item.selected_chapter_ids.filter(
            (id): id is string => typeof id === 'string'
          )
        : [];
      const selectedCategoryCodes = Array.isArray(item.selected_category_codes)
        ? item.selected_category_codes.filter(
            (code): code is string => typeof code === 'string'
          )
        : [];

      aiExports.push({
        export_id: exportId,
        ai_session_id: sessionId,
        project_id: project.id,
        protocol_version: '2.0',
        schema_fingerprint: fingerprint,
        created_at:
          typeof item.created_at === 'string' ? item.created_at : now,
        scope: item.scope === 'selective' ? 'selective' : 'full',
        selected_chapter_ids: selectedChapterIds,
        selected_category_codes: selectedCategoryCodes,
        include_relations: item.include_relations !== false,
        ...(typeof item.include_chapter_text === 'boolean'
          ? { include_chapter_text: item.include_chapter_text }
          : {}),
        counts: {
          chapters:
            typeof rawCounts.chapters === 'number'
              ? Math.max(0, Math.floor(rawCounts.chapters))
              : selectedChapterIds.length,
          entities:
            typeof rawCounts.entities === 'number'
              ? Math.max(0, Math.floor(rawCounts.entities))
              : Object.keys(entitiesSnap).length,
          relations:
            typeof rawCounts.relations === 'number'
              ? Math.max(0, Math.floor(rawCounts.relations))
              : Object.keys(relationsSnap).length,
        },
        versions_snapshot: {
          chapters: chaptersSnap,
          entities: entitiesSnap,
          relations: relationsSnap,
        },
      });
    }
  }

  // AI Import Sessions & Proposal Queue (Stage 5B; backward compatible)
  const validImportStatuses = new Set<AiImportSession['status']>([
    'VALIDATED',
    'REJECTED_PACKAGE',
    'ROLLED_BACK',
  ]);
  const validProposalStatuses = new Set<AiProposalStatus>([
    'PENDING',
    'ACCEPTED',
    'EDITED_ACCEPTED',
    'REJECTED',
    'POSTPONED',
  ]);
  const validOpTypes = new Set<AiOperationType>([
    'CREATE_ENTITY',
    'UPDATE_ENTITY_FIELD',
    'CREATE_RELATION',
    'UPDATE_RELATION',
  ]);
  const validFactTypes = new Set<AiFactType>([
    'DIRECT_FACT',
    'INFERENCE',
    'SUPPLEMENT',
  ]);

  const aiImports: AiImportSession[] = [];
  if (Array.isArray(raw.aiImports)) {
    const seenImportIds = new Set<string>();
    for (const item of raw.aiImports) {
      if (!isRecord(item)) continue;
      const importId =
        typeof item.import_id === 'string' && item.import_id.trim()
          ? item.import_id.trim()
          : '';
      const exportId =
        typeof item.export_id === 'string' && item.export_id.trim()
          ? item.export_id.trim()
          : '';
      const aiSessionId =
        typeof item.ai_session_id === 'string' && item.ai_session_id.trim()
          ? item.ai_session_id.trim()
          : '';
      if (!importId || !exportId || !aiSessionId) continue;
      if (seenImportIds.has(importId)) continue;
      seenImportIds.add(importId);

      const rawSummary = isRecord(item.summary) ? item.summary : {};
      const issues: AiValidationIssue[] = Array.isArray(item.issues)
        ? item.issues
            .filter(isRecord)
            .map((iss) => ({
              path: typeof iss.path === 'string' ? iss.path : '',
              operationId:
                typeof iss.operationId === 'string' ? iss.operationId : undefined,
              kind: (iss.kind === 'DUPLICATE_SKIPPED' || iss.kind === 'CONFLICT'
                ? iss.kind
                : 'ERROR') as AiValidationIssue['kind'],
              message: typeof iss.message === 'string' ? iss.message : '',
            }))
            .filter((iss) => iss.message)
        : [];

      const questions: AiAuthorQuestion[] = Array.isArray(item.questions_for_author)
        ? item.questions_for_author
            .filter(isRecord)
            .map((q) => ({
              id: typeof q.id === 'string' && q.id ? q.id : createId('aiq'),
              question: typeof q.question === 'string' ? q.question : '',
              context: typeof q.context === 'string' ? q.context : undefined,
              source_chapter_id:
                typeof q.source_chapter_id === 'string'
                  ? q.source_chapter_id
                  : null,
            }))
            .filter((q) => q.question)
        : [];

      const contradictions: AiContradictionReport[] = Array.isArray(
        item.contradictions
      )
        ? item.contradictions
            .filter(isRecord)
            .map((c) => ({
              id: typeof c.id === 'string' && c.id ? c.id : createId('aicontra'),
              title: typeof c.title === 'string' ? c.title : '',
              description: typeof c.description === 'string' ? c.description : '',
              severity: (c.severity === 'low' ||
              c.severity === 'medium' ||
              c.severity === 'high'
                ? c.severity
                : 'medium') as AiContradictionReport['severity'],
              source_chapter_id:
                typeof c.source_chapter_id === 'string'
                  ? c.source_chapter_id
                  : null,
              related_entity_ids: Array.isArray(c.related_entity_ids)
                ? c.related_entity_ids.filter(
                    (id): id is string => typeof id === 'string'
                  )
                : undefined,
            }))
            .filter((c) => c.title || c.description)
        : [];

      const tempIdMap: Record<string, string> = {};
      if (isRecord(item.tempIdMap)) {
        for (const [k, v] of Object.entries(item.tempIdMap)) {
          if (typeof v === 'string' && v.trim()) {
            tempIdMap[k] = v.trim();
          }
        }
      }

      const appliedSnapshots: AiImportAppliedSnapshot[] = Array.isArray(
        item.appliedSnapshots
      )
        ? item.appliedSnapshots
            .filter(isRecord)
            .filter(
              (s) =>
                typeof s.proposalId === 'string' &&
                (s.targetType === 'entity' || s.targetType === 'relation') &&
                typeof s.targetId === 'string' &&
                (s.action === 'CREATED' || s.action === 'UPDATED')
            )
            .map((s) => ({
              proposalId: s.proposalId as string,
              targetType: s.targetType as 'entity' | 'relation',
              targetId: s.targetId as string,
              action: s.action as 'CREATED' | 'UPDATED',
              fieldKey:
                typeof s.fieldKey === 'string' ? s.fieldKey : undefined,
              beforeValue: s.beforeValue,
              beforeProvenance: VALID_PROVENANCES.has(
                s.beforeProvenance as ProvenanceStatus
              )
                ? (s.beforeProvenance as ProvenanceStatus)
                : undefined,
              afterValue: s.afterValue,
              appliedVersion:
                typeof s.appliedVersion === 'number' && s.appliedVersion >= 1
                  ? Math.floor(s.appliedVersion)
                  : 1,
            }))
        : [];

      aiImports.push({
        import_id: importId,
        project_id: project.id,
        export_id: exportId,
        ai_session_id: aiSessionId,
        imported_at:
          typeof item.imported_at === 'string' ? item.imported_at : now,
        schema_fingerprint:
          typeof item.schema_fingerprint === 'string'
            ? item.schema_fingerprint
            : '',
        status: validImportStatuses.has(item.status as AiImportSession['status'])
          ? (item.status as AiImportSession['status'])
          : 'VALIDATED',
        summary: {
          total:
            typeof rawSummary.total === 'number'
              ? Math.max(0, Math.floor(rawSummary.total))
              : 0,
          pending:
            typeof rawSummary.pending === 'number'
              ? Math.max(0, Math.floor(rawSummary.pending))
              : 0,
          accepted:
            typeof rawSummary.accepted === 'number'
              ? Math.max(0, Math.floor(rawSummary.accepted))
              : 0,
          rejected:
            typeof rawSummary.rejected === 'number'
              ? Math.max(0, Math.floor(rawSummary.rejected))
              : 0,
          postponed:
            typeof rawSummary.postponed === 'number'
              ? Math.max(0, Math.floor(rawSummary.postponed))
              : 0,
          duplicatesSkipped:
            typeof rawSummary.duplicatesSkipped === 'number'
              ? Math.max(0, Math.floor(rawSummary.duplicatesSkipped))
              : 0,
          invalid:
            typeof rawSummary.invalid === 'number'
              ? Math.max(0, Math.floor(rawSummary.invalid))
              : 0,
        },
        issues,
        questions_for_author: questions,
        contradictions,
        tempIdMap,
        appliedSnapshots,
        rolledBackAt:
          typeof item.rolledBackAt === 'string' ? item.rolledBackAt : null,
      });
    }
  }

  const aiProposals: AiProposal[] = [];
  if (Array.isArray(raw.aiProposals)) {
    const seenPropIds = new Set<string>();
    for (const item of raw.aiProposals) {
      if (!isRecord(item)) continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : createId('aiprop');
      if (seenPropIds.has(id)) continue;
      seenPropIds.add(id);

      const importId =
        typeof item.importId === 'string' ? item.importId.trim() : '';
      const exportId =
        typeof item.exportId === 'string' ? item.exportId.trim() : '';
      const aiSessionId =
        typeof item.aiSessionId === 'string' ? item.aiSessionId.trim() : '';
      const operationId =
        typeof item.operationId === 'string' ? item.operationId.trim() : '';
      const signature =
        typeof item.signature === 'string' ? item.signature.trim() : '';
      if (!importId || !exportId || !aiSessionId || !operationId || !signature) {
        continue;
      }
      if (!validOpTypes.has(item.type as AiOperationType)) continue;

      aiProposals.push({
        id,
        projectId: project.id,
        importId,
        exportId,
        aiSessionId,
        operationId,
        signature,
        type: item.type as AiOperationType,
        factType: validFactTypes.has(item.factType as AiFactType)
          ? (item.factType as AiFactType)
          : 'DIRECT_FACT',
        status: validProposalStatuses.has(item.status as AiProposalStatus)
          ? (item.status as AiProposalStatus)
          : 'PENDING',
        payload: isRecord(item.payload) ? item.payload : {},
        tempId: typeof item.tempId === 'string' ? item.tempId : null,
        dependsOnTempIds: Array.isArray(item.dependsOnTempIds)
          ? item.dependsOnTempIds.filter(
              (t): t is string => typeof t === 'string'
            )
          : undefined,
        resolvedEntityId:
          typeof item.resolvedEntityId === 'string'
            ? item.resolvedEntityId
            : null,
        resolvedRelationId:
          typeof item.resolvedRelationId === 'string'
            ? item.resolvedRelationId
            : null,
        targetLabel:
          typeof item.targetLabel === 'string' ? item.targetLabel : '',
        fieldKey: typeof item.fieldKey === 'string' ? item.fieldKey : null,
        fieldLabel:
          typeof item.fieldLabel === 'string' ? item.fieldLabel : null,
        previousValue: item.previousValue,
        previousProvenance: VALID_PROVENANCES.has(
          item.previousProvenance as ProvenanceStatus
        )
          ? (item.previousProvenance as ProvenanceStatus)
          : undefined,
        proposedValue: item.proposedValue,
        appliedValue: item.appliedValue,
        sourceChapterId:
          typeof item.sourceChapterId === 'string'
            ? item.sourceChapterId
            : null,
        sourceQuote:
          typeof item.sourceQuote === 'string' ? item.sourceQuote : undefined,
        reason: typeof item.reason === 'string' ? item.reason : '',
        hasConflict: Boolean(item.hasConflict),
        conflictReasons: Array.isArray(item.conflictReasons)
          ? item.conflictReasons.filter(
              (r): r is string => typeof r === 'string'
            )
          : [],
        rejectionNote:
          typeof item.rejectionNote === 'string'
            ? item.rejectionNote
            : undefined,
        decidedAt: typeof item.decidedAt === 'string' ? item.decidedAt : null,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      });
    }
  }

  const styleLinterWords = Array.isArray(raw.styleLinterWords)
    ? raw.styleLinterWords
        .filter((w): w is string => typeof w === 'string')
        .map((w) => w.trim())
        .filter((w) => w.length > 0)
    : undefined;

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
      aiExports,
      aiImports,
      aiProposals,
      styleLinterWords,
    },
  };
}
