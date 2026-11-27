import {
  normalizeAiPermissions,
  type AiExportPackageChapter,
  type AiExportPackageChapterMeta,
  type AiExportPackageEntity,
  type AiExportPackageRelation,
  type AiExportPackageV2,
  type AiExportRecord,
  type AiExportSelection,
  type AiExportVersionsSnapshot,
  type AiImportSession,
  type AiPreviousImportHistorySummary,
  type AiPreviousImportRejectedSummary,
  type AiProposal,
  type BookProject,
  type CanonicalSchemaSnapshot,
  type ChapterMeta,
  type ManuscriptStructure,
  type Part,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import { createId } from './textMetrics';
import { normalizeWorldSchema } from './worldUtils';

/**
 * Keys that must NEVER leak into exported AI Protocol v2.0 JSON packages
 * or immutable Export Registry records.
 */
const FORBIDDEN_EXPORT_KEYS = new Set([
  'imageDataUrl',
  'chapterNotes',
  'chapterNote',
  'fragmentNotes',
  'fragmentNote',
  'noteText',
  'startOffset',
  'endOffset',
  'prefixContext',
  'suffixContext',
  'directoryHandle',
  'localPath',
  'folderName',
]);

function compareCodeStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Deterministic JSON serialization with recursively sorted object keys
 * so identical semantic structures always produce identical strings and hashes.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    return JSON.stringify(value);
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort(compareCodeStrings);
    const pairs = keys.map(
      (k) => `${JSON.stringify(k)}:${canonicalStringify(record[k])}`
    );
    return `{${pairs.join(',')}}`;
  }
  return 'null';
}

/**
 * Pure TypeScript SHA-256 fallback used only if Web Crypto SubtleCrypto
 * is unavailable (e.g., insecure non-localhost HTTP preview).
 */
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export function sha256HexSync(text: string): string {
  return sha256FallbackHex(text);
}

export async function sha256Hex(text: string): Promise<string> {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    globalThis.crypto.subtle
  ) {
    try {
      const encoded = new TextEncoder().encode(text);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256FallbackHex(text);
    }
  }
  return sha256FallbackHex(text);
}

/**
 * Builds a normalized, deterministically ordered snapshot of the project's
 * World Schema & Registries, omitting volatile timestamps so fingerprint
 * strictly tracks structural schema identity.
 */
export function buildCanonicalSchemaSnapshot(
  rawSchema: WorldSchema
): CanonicalSchemaSnapshot {
  const schema = normalizeWorldSchema(rawSchema);

  return {
    schemaVersion: 2,
    categories: [...schema.categories]
      .sort(
        (a, b) => a.order - b.order || compareCodeStrings(a.code, b.code)
      )
      .map((c) => ({
        code: c.code,
        label: c.label,
        isSystem: Boolean(c.isSystem),
        order: c.order,
        archived: Boolean(c.archived),
      })),
    subtypes: [...schema.subtypes]
      .sort(
        (a, b) =>
          compareCodeStrings(a.categoryCode, b.categoryCode) ||
          a.order - b.order ||
          compareCodeStrings(a.code, b.code)
      )
      .map((s) => ({
        code: s.code,
        categoryCode: s.categoryCode,
        label: s.label,
        isSystem: Boolean(s.isSystem),
        order: s.order,
        parentSubtypeCode: s.parentSubtypeCode ?? null,
        archived: Boolean(s.archived),
      })),
    fields: [...schema.fields]
      .sort(
        (a, b) => a.order - b.order || compareCodeStrings(a.code, b.code)
      )
      .map((f) => ({
        code: f.code,
        label: f.label,
        type: f.type,
        scope: f.scope,
        categoryCode: f.categoryCode ?? null,
        subtypeCode: f.subtypeCode ?? null,
        options: Array.isArray(f.options) ? [...f.options] : [],
        placeholder: f.placeholder?.trim() ? f.placeholder.trim() : null,
        order: f.order,
        archived: Boolean(f.archived),
      })),
    races: [...schema.races]
      .sort(
        (a, b) =>
          compareCodeStrings(a.code, b.code) || compareCodeStrings(a.id, b.id)
      )
      .map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        archived: Boolean(r.archived),
      })),
    species: [...schema.species]
      .sort(
        (a, b) =>
          compareCodeStrings(a.code, b.code) || compareCodeStrings(a.id, b.id)
      )
      .map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        description: s.description,
        archived: Boolean(s.archived),
      })),
    relationTypes: [...schema.relationTypes]
      .sort((a, b) => compareCodeStrings(a.code, b.code))
      .map((rt) => ({
        code: rt.code,
        label: rt.label,
        reverseLabel: rt.reverseLabel?.trim() ? rt.reverseLabel.trim() : null,
        direction: rt.direction,
        allowedSourceCategories: [...rt.allowedSourceCategories].sort(
          compareCodeStrings
        ),
        allowedTargetCategories: [...rt.allowedTargetCategories].sort(
          compareCodeStrings
        ),
        isSystem: Boolean(rt.isSystem),
        archived: Boolean(rt.archived),
      })),
  };
}

export async function computeSchemaFingerprint(
  schema: WorldSchema
): Promise<string> {
  const canonical = buildCanonicalSchemaSnapshot(schema);
  return sha256Hex(canonicalStringify(canonical));
}

function assertNoForbiddenExportKeys(value: unknown, path = 'root'): void {
  if (value === null || value === undefined || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoForbiddenExportKeys(value[i], `${path}[${i}]`);
    }
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [key, nested] of Object.entries(obj)) {
    if (FORBIDDEN_EXPORT_KEYS.has(key)) {
      throw new Error(
        `Порушення політики приватності експорту: заборонене поле "${key}" (${path}).`
      );
    }
    assertNoForbiddenExportKeys(nested, `${path}.${key}`);
  }
}

function sanitizeEntityForExport(entity: WorldEntity): AiExportPackageEntity {
  const clean: AiExportPackageEntity = {
    id: entity.id,
    categoryCode: entity.categoryCode,
    subtypeCode: entity.subtypeCode ?? null,
    parentId: entity.parentId ?? null,
    name: entity.name,
    aliases: [...entity.aliases],
    summary: entity.summary,
    description: entity.description,
    tags: [...entity.tags],
    knowledgePerspectives: [...entity.knowledgePerspectives],
    raceId: entity.raceId ?? null,
    speciesId: entity.speciesId ?? null,
    sourceChapterId: entity.sourceChapterId ?? null,
    version: Math.max(1, entity.version),
    updatedAt: entity.updatedAt,
  };
  if (entity.fieldProvenance && Object.keys(entity.fieldProvenance).length > 0) {
    clean.fieldProvenance = { ...entity.fieldProvenance };
  }
  if (entity.customFields && Object.keys(entity.customFields).length > 0) {
    clean.customFields = Object.fromEntries(
      Object.entries(entity.customFields).map(([k, v]) => [
        k,
        {
          value: Array.isArray(v.value) ? [...v.value] : v.value,
          ...(v.provenance ? { provenance: v.provenance } : {}),
        },
      ])
    );
  }
  if (entity.sourceQuote?.trim()) {
    clean.sourceQuote = entity.sourceQuote.trim();
  }
  if (entity.sourceNote?.trim()) {
    clean.sourceNote = entity.sourceNote.trim();
  }
  return clean;
}

function sanitizeRelationForExport(
  relation: WorldRelation
): AiExportPackageRelation {
  const clean: AiExportPackageRelation = {
    id: relation.id,
    sourceEntityId: relation.sourceEntityId,
    targetEntityId: relation.targetEntityId,
    relationTypeCode: relation.relationTypeCode,
    direction: relation.direction,
    description: relation.description,
    sourceChapterId: relation.sourceChapterId ?? null,
    knowledgePerspectives: [...relation.knowledgePerspectives],
    history: relation.history.map((h) => ({ ...h })),
    provenance: relation.provenance,
    version: Math.max(1, relation.version),
    updatedAt: relation.updatedAt,
  };
  if (relation.labelOverride?.trim()) {
    clean.labelOverride = relation.labelOverride.trim();
  }
  if (relation.sourceQuote?.trim()) {
    clean.sourceQuote = relation.sourceQuote.trim();
  }
  return clean;
}

export interface BuildAiExportInput {
  project: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  chaptersContent: Record<string, string>;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  selection: AiExportSelection;
  aiImports?: AiImportSession[];
  aiProposals?: AiProposal[];
}

export interface BuildAiExportResult {
  record: AiExportRecord;
  pkg: AiExportPackageV2;
  jsonString: string;
}

function buildPreviousImportsHistory(
  aiImports: AiImportSession[] = [],
  aiProposals: AiProposal[] = []
): AiPreviousImportHistorySummary[] {
  if (aiImports.length === 0) return [];

  const proposalsByImport = new Map<string, AiProposal[]>();
  for (const prop of aiProposals) {
    const arr = proposalsByImport.get(prop.importId) ?? [];
    arr.push(prop);
    proposalsByImport.set(prop.importId, arr);
  }

  return [...aiImports]
    .sort(
      (a, b) =>
        new Date(b.imported_at).getTime() - new Date(a.imported_at).getTime()
    )
    .slice(0, 20)
    .map((session) => {
      const sessionProps = proposalsByImport.get(session.import_id) ?? [];
      const rejectedOps: AiPreviousImportRejectedSummary[] = sessionProps
        .filter((p) => p.status === 'REJECTED')
        .slice(0, 50)
        .map((p) => ({
          operation_id: p.operationId,
          signature: p.signature,
          type: p.type,
          target_label: p.targetLabel,
          ...(p.fieldKey ? { field_key: p.fieldKey } : {}),
          ...(p.rejectionNote ? { rejection_note: p.rejectionNote } : {}),
          reason: p.reason,
        }));

      const acceptedCount = sessionProps.filter(
        (p) => p.status === 'ACCEPTED' || p.status === 'EDITED_ACCEPTED'
      ).length;
      const rejectedCount = sessionProps.filter(
        (p) => p.status === 'REJECTED'
      ).length;
      const pendingCount = sessionProps.filter(
        (p) => p.status === 'PENDING'
      ).length;
      const postponedCount = sessionProps.filter(
        (p) => p.status === 'POSTPONED'
      ).length;

      return {
        import_id: session.import_id,
        ai_session_id: session.ai_session_id,
        export_id: session.export_id,
        imported_at: session.imported_at,
        status: session.status,
        counts: {
          accepted:
            sessionProps.length > 0 ? acceptedCount : session.summary.accepted,
          rejected:
            sessionProps.length > 0 ? rejectedCount : session.summary.rejected,
          pending:
            sessionProps.length > 0 ? pendingCount : session.summary.pending,
          postponed:
            sessionProps.length > 0 ? postponedCount : session.summary.postponed,
        },
        rejected_operations: rejectedOps,
      };
    });
}

export async function buildAiExportV2(
  input: BuildAiExportInput
): Promise<BuildAiExportResult> {
  const {
    project,
    structure,
    chaptersMeta,
    chaptersContent,
    worldSchema,
    worldEntities,
    worldRelations,
    selection,
    aiImports,
    aiProposals,
  } = input;

  const canonicalSchema = buildCanonicalSchemaSnapshot(worldSchema);
  const schemaFingerprint = await sha256Hex(canonicalStringify(canonicalSchema));

  const sortedParts = [...structure.parts].sort((a, b) => a.order - b.order);
  const metaById = new Map(chaptersMeta.map((m) => [m.id, m]));

  // Order all chapters deterministically by part order -> structure chapterIds -> order
  const orderedChapters: ChapterMeta[] = [];
  const seenChapterIds = new Set<string>();
  for (const part of sortedParts) {
    for (const chId of part.chapterIds) {
      const meta = metaById.get(chId);
      if (meta && !seenChapterIds.has(meta.id)) {
        seenChapterIds.add(meta.id);
        orderedChapters.push(meta);
      }
    }
  }
  const strayChapters = chaptersMeta
    .filter((c) => !seenChapterIds.has(c.id))
    .sort((a, b) => a.order - b.order || compareCodeStrings(a.id, b.id));
  orderedChapters.push(...strayChapters);

  const selectedChapterSet =
    selection.scope === 'full'
      ? new Set(orderedChapters.map((c) => c.id))
      : new Set(selection.chapterIds);

  const exportedChapterMetas = orderedChapters.filter((c) =>
    selectedChapterSet.has(c.id)
  );
  const exportedChapterIds = exportedChapterMetas.map((c) => c.id);
  const exportedChapterIdSet = new Set(exportedChapterIds);

  const exportedParts: Part[] = sortedParts
    .map((part) => ({
      id: part.id,
      title: part.title,
      order: part.order,
      chapterIds: part.chapterIds.filter((id) => exportedChapterIdSet.has(id)),
    }))
    .filter((part) => part.chapterIds.length > 0);

  const includeChapterText = Boolean(selection.includeChapterText);

  const exportedChapterStructure: AiExportPackageChapterMeta[] =
    exportedChapterMetas.map((meta) => ({
      id: meta.id,
      partId: meta.partId,
      title: meta.title,
      order: meta.order,
      status: meta.status,
      wordCount: meta.wordCount,
      updatedAt: meta.updatedAt,
    }));

  const exportedChapters: AiExportPackageChapter[] = includeChapterText
    ? exportedChapterStructure.map((meta) => ({
        ...meta,
        content: chaptersContent[meta.id] ?? '',
      }))
    : [];

  // Entities selection
  const allCategoryCodes = canonicalSchema.categories.map((c) => c.code);
  const selectedCategorySet =
    selection.scope === 'full'
      ? null
      : new Set(selection.categoryCodes);

  const exportedRawEntities = [...worldEntities]
    .filter((entity) =>
      selectedCategorySet ? selectedCategorySet.has(entity.categoryCode) : true
    )
    .sort(
      (a, b) =>
        compareCodeStrings(a.categoryCode, b.categoryCode) ||
        compareCodeStrings(a.name, b.name) ||
        compareCodeStrings(a.id, b.id)
    );

  const exportedEntities = exportedRawEntities.map(sanitizeEntityForExport);
  const exportedEntityIdSet = new Set(exportedEntities.map((e) => e.id));

  const selectedCategoryCodes =
    selection.scope === 'full'
      ? allCategoryCodes
      : allCategoryCodes.filter((code) => selectedCategorySet?.has(code));

  // Relations selection (only valid endpoints within exported entities)
  const exportedRelations = selection.includeRelations
    ? [...worldRelations]
        .filter(
          (rel) =>
            exportedEntityIdSet.has(rel.sourceEntityId) &&
            exportedEntityIdSet.has(rel.targetEntityId)
        )
        .sort((a, b) => compareCodeStrings(a.id, b.id))
        .map(sanitizeRelationForExport)
    : [];

  const versionsSnapshot: AiExportVersionsSnapshot = {
    chapters: Object.fromEntries(
      exportedChapterStructure.map((c) => [
        c.id,
        {
          title: c.title,
          updatedAt: c.updatedAt,
          wordCount: c.wordCount,
        },
      ])
    ),
    entities: Object.fromEntries(
      exportedEntities.map((e) => [
        e.id,
        {
          name: e.name,
          version: e.version,
          updatedAt: e.updatedAt,
        },
      ])
    ),
    relations: Object.fromEntries(
      exportedRelations.map((r) => [
        r.id,
        {
          relationTypeCode: r.relationTypeCode,
          version: r.version,
          updatedAt: r.updatedAt,
        },
      ])
    ),
  };

  const now = new Date().toISOString();
  const exportId = createId('exp');
  const aiSessionId = createId('aisess');
  const permissions = normalizeAiPermissions(project.aiPermissions);

  const record: AiExportRecord = {
    export_id: exportId,
    ai_session_id: aiSessionId,
    project_id: project.id,
    protocol_version: '2.0',
    schema_fingerprint: schemaFingerprint,
    created_at: now,
    scope: selection.scope,
    selected_chapter_ids: exportedChapterIds,
    selected_category_codes: selectedCategoryCodes,
    include_relations: selection.includeRelations,
    include_chapter_text: includeChapterText,
    counts: {
      chapters: exportedChapterStructure.length,
      entities: exportedEntities.length,
      relations: exportedRelations.length,
    },
    versions_snapshot: versionsSnapshot,
  };

  const previousImportsHistory = buildPreviousImportsHistory(
    aiImports,
    aiProposals
  );

  const pkg: AiExportPackageV2 = {
    protocol_version: '2.0',
    export_id: exportId,
    ai_session_id: aiSessionId,
    exported_at: now,
    schema_fingerprint: schemaFingerprint,
    project: {
      id: project.id,
      title: project.title,
      author: project.author,
      description: project.description,
      schemaVersion: 2,
      protocolVersion: '2.0',
    },
    ai_contract: {
      protocol_version: '2.0',
      required_response_keys: [
        'protocol_version',
        'export_id',
        'ai_session_id',
        'project_id',
        'schema_fingerprint',
        'operations',
      ],
      workflow_steps: [
        'Крок 1: Спершу зіставте текст рукопису з базою світу, виявіть прогалини та неоднозначності й сформуйте уточнювальні запитання (questions_for_author) для автора.',
        'Крок 2: Лише після отримання уточнень (або якщо суперечностей і незрозумілостей немає) сформуйте фінальний JSON-пакет імпорту згідно зі схемою response_schema_example.',
      ],
      rules: [
        'Зберігайте незмінними protocol_version ("2.0"), export_id, ai_session_id, project_id та schema_fingerprint у відповіді.',
        'Ніколи не вигадуйте факти та не переписуйте художній текст автора.',
        'Чітко розрізняйте fact_type: "DIRECT_FACT" (прямий факт із тексту), "INFERENCE" (обґрунтований висновок) або "SUPPLEMENT" (додаткова ідея поза текстом).',
        'Не вигадуйте коди категорій, підтипів, полів або типів зв’язків поза project_schema (використовуйте лише стабільні коди code).',
        'Ніколи не надавайте собі дозволів (не перевизначайте ai_permissions) і не перезаписуйте непорожні поля з provenance="USER" мовчки.',
        'Не посилайтеся на локальні зображення чи приватні нотатки автора; використовуйте лише передані розділи, цитати та сутності.',
        'Не повторюйте операції зі списку rejected_operations у previous_imports_history без нових прямих доказів із тексту.',
        ...(!includeChapterText
          ? [
              'Текст розділів рукопису навмисно не вбудовано в цей JSON (manuscript.chapters порожній) — автор прикріплює текст книги окремо в чаті. Для всіх посилань source_chapter_id обов’язково використовуйте точні ідентифікатори розділів (id) із manuscript.structure.chapters.',
            ]
          : []),
      ],
      response_schema_example: {
        protocol_version: '2.0',
        export_id: exportId,
        ai_session_id: aiSessionId,
        project_id: project.id,
        schema_fingerprint: schemaFingerprint,
        operations: [
          {
            operation_id: 'op_001',
            type: 'CREATE_ENTITY',
            fact_type: 'DIRECT_FACT',
            temp_id: 'tmp_char_1',
            category_code: 'CHARACTER',
            subtype_code: null,
            name: 'Ім’я сутності',
            summary: 'Короткий опис зі згадкою ролі в тексті',
            description: 'Детальний опис без вигаданих фактів',
            aliases: ['Прізвисько'],
            source_chapter_id: exportedChapterIds[0] ?? 'ch_example',
            source_quote: 'Точна цитата з розділу',
            reason: 'Чому цю сутність варто додати',
          },
          {
            operation_id: 'op_002',
            type: 'UPDATE_ENTITY_FIELD',
            fact_type: 'INFERENCE',
            target_entity_id: exportedEntities[0]?.id ?? 'ent_example',
            field_key: 'summary',
            proposed_value: 'Уточнений короткий опис',
            source_chapter_id: exportedChapterIds[0] ?? 'ch_example',
            source_quote: 'Точна цитата з розділу',
            reason: 'Обґрунтування оновлення поля',
          },
          {
            operation_id: 'op_003',
            type: 'CREATE_RELATION',
            fact_type: 'DIRECT_FACT',
            source_entity_id: 'tmp_char_1',
            target_relation_entity_id: exportedEntities[0]?.id ?? 'ent_example',
            relation_type_code: 'ALLY',
            direction: 'bidirectional',
            label_override: '',
            source_chapter_id: exportedChapterIds[0] ?? 'ch_example',
            source_quote: 'Точна цитата з розділу',
            reason: 'Обґрунтування зв’язку',
          },
          {
            operation_id: 'op_004',
            type: 'UPDATE_RELATION',
            fact_type: 'SUPPLEMENT',
            target_relation_id: exportedRelations[0]?.id ?? 'rel_example',
            field_key: 'description',
            proposed_value: 'Оновлений опис зв’язку',
            source_chapter_id: exportedChapterIds[0] ?? 'ch_example',
            source_quote: 'Точна цитата з розділу',
            reason: 'Обґрунтування оновлення зв’язку',
          },
        ],
        questions_for_author: [
          {
            id: 'q_001',
            question: 'Уточнювальне запитання до автора',
            context: 'Чому виникла неоднозначність',
            source_chapter_id: exportedChapterIds[0] ?? null,
          },
        ],
        contradictions: [
          {
            id: 'c_001',
            title: 'Коротка назва можливої суперечності',
            description: 'Опис розбіжності між розділами або енциклопедією',
            severity: 'medium',
            source_chapter_id: exportedChapterIds[0] ?? null,
            related_entity_ids: [],
          },
        ],
      },
    },
    ai_permissions: permissions,
    project_schema: canonicalSchema,
    manuscript: {
      include_chapter_text: includeChapterText,
      structure: {
        parts: exportedParts,
        chapters: exportedChapterStructure,
      },
      parts: exportedParts,
      chapters: exportedChapters,
    },
    world: {
      entities: exportedEntities,
      relations: exportedRelations,
    },
    versions_snapshot: versionsSnapshot,
    previous_imports_history: previousImportsHistory,
  };

  assertNoForbiddenExportKeys(record, 'record');
  assertNoForbiddenExportKeys(pkg, 'package');

  const jsonString = JSON.stringify(pkg, null, 2);

  return { record, pkg, jsonString };
}
