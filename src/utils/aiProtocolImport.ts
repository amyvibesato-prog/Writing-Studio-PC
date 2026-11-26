import {
  KNOWLEDGE_PERSPECTIVE_ORDER,
  normalizeAiPermissions,
  type AiAuthorQuestion,
  type AiContradictionReport,
  type AiExportRecord,
  type AiFactType,
  type AiImportAppliedSnapshot,
  type AiImportSession,
  type AiOperationType,
  type AiProposal,
  type AiValidationIssue,
  type BookProject,
  type ChangelogEntry,
  type ChapterMeta,
  type KnowledgePerspective,
  type ProvenanceStatus,
  type RelationDirection,
  type WorldCustomFieldEntry,
  type WorldEntity,
  type WorldFieldValue,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  areFieldValuesEqual,
  buildRelationTargetLabel,
  diffWorldEntities,
  diffWorldRelations,
  ENTITY_FIELD_LABELS,
  getEntityFieldProvenance,
  isProtectedAuthorField,
  RELATION_FIELD_LABELS,
} from './provenanceUtils';
import {
  canonicalStringify,
  computeSchemaFingerprint,
  sha256HexSync,
} from './aiProtocolExport';
import { createId } from './textMetrics';
import {
  getCategoryLabel,
  getRelationDisplayLabel,
  getRelationTypeDef,
  getSubtypesForCategory,
  isCategoryAllowedForRelation,
  isValidParentAssignment,
  parseCommaSeparatedList,
} from './worldUtils';

const VALID_OPERATION_TYPES = new Set<AiOperationType>([
  'CREATE_ENTITY',
  'UPDATE_ENTITY_FIELD',
  'CREATE_RELATION',
  'UPDATE_RELATION',
]);

const VALID_FACT_TYPES = new Set<AiFactType>([
  'DIRECT_FACT',
  'INFERENCE',
  'SUPPLEMENT',
]);

const VALID_PERSPECTIVES = new Set<KnowledgePerspective>(
  KNOWLEDGE_PERSPECTIVE_ORDER
);

const CORE_UPDATABLE_FIELD_ALIASES: Record<string, string> = {
  name: 'name',
  aliases: 'aliases',
  summary: 'summary',
  description: 'description',
  tags: 'tags',
  subtypeCode: 'subtypeCode',
  subtype_code: 'subtypeCode',
  parentId: 'parentId',
  parent_id: 'parentId',
  raceId: 'raceId',
  race_id: 'raceId',
  speciesId: 'speciesId',
  species_id: 'speciesId',
  sourceChapterId: 'sourceChapterId',
  source_chapter_id: 'sourceChapterId',
  sourceQuote: 'sourceQuote',
  source_quote: 'sourceQuote',
  sourceNote: 'sourceNote',
  source_note: 'sourceNote',
  knowledgePerspectives: 'knowledgePerspectives',
  knowledge_perspectives: 'knowledgePerspectives',
};

const RELATION_UPDATABLE_FIELD_ALIASES: Record<string, string> = {
  description: 'description',
  labelOverride: 'labelOverride',
  label_override: 'labelOverride',
  relationTypeCode: 'relationTypeCode',
  relation_type_code: 'relationTypeCode',
  direction: 'direction',
  sourceChapterId: 'sourceChapterId',
  source_chapter_id: 'sourceChapterId',
  sourceQuote: 'sourceQuote',
  source_quote: 'sourceQuote',
  knowledgePerspectives: 'knowledgePerspectives',
  knowledge_perspectives: 'knowledgePerspectives',
};

const FORBIDDEN_ENTITY_TARGET_FIELDS = new Set([
  'id',
  'projectId',
  'project_id',
  'categoryCode',
  'category_code',
  'imageDataUrl',
  'chapterNotes',
  'fragmentNotes',
  'version',
  'createdAt',
  'updatedAt',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
  }
  if (typeof value === 'string') {
    return parseCommaSeparatedList(value);
  }
  return [];
}

function normalizePerspectives(value: unknown): KnowledgePerspective[] {
  if (!Array.isArray(value)) return ['author'];
  const list = value.filter((item): item is KnowledgePerspective =>
    VALID_PERSPECTIVES.has(item as KnowledgePerspective)
  );
  return list.length > 0 ? Array.from(new Set(list)) : ['author'];
}

export function readEntityFieldValue(
  entity: WorldEntity,
  fieldKey: string
): unknown {
  if (fieldKey.startsWith('custom:')) {
    const code = fieldKey.slice('custom:'.length);
    return entity.customFields?.[code]?.value ?? null;
  }
  switch (fieldKey) {
    case 'name':
      return entity.name;
    case 'aliases':
      return entity.aliases;
    case 'summary':
      return entity.summary;
    case 'description':
      return entity.description;
    case 'tags':
      return entity.tags;
    case 'subtypeCode':
      return entity.subtypeCode ?? null;
    case 'parentId':
      return entity.parentId ?? null;
    case 'raceId':
      return entity.raceId ?? null;
    case 'speciesId':
      return entity.speciesId ?? null;
    case 'sourceChapterId':
      return entity.sourceChapterId ?? null;
    case 'sourceQuote':
      return entity.sourceQuote ?? null;
    case 'sourceNote':
      return entity.sourceNote ?? null;
    case 'knowledgePerspectives':
      return entity.knowledgePerspectives;
    default:
      return null;
  }
}

export function readRelationFieldValue(
  relation: WorldRelation,
  fieldKey: string
): unknown {
  switch (fieldKey) {
    case 'description':
      return relation.description;
    case 'labelOverride':
      return relation.labelOverride ?? null;
    case 'relationTypeCode':
      return relation.relationTypeCode;
    case 'direction':
      return relation.direction;
    case 'sourceChapterId':
      return relation.sourceChapterId ?? null;
    case 'sourceQuote':
      return relation.sourceQuote ?? null;
    case 'knowledgePerspectives':
      return relation.knowledgePerspectives;
    default:
      return null;
  }
}

export function computeOperationSignature(
  type: AiOperationType,
  normalizedKeyParts: Record<string, unknown>
): string {
  return `sig_${sha256HexSync(
    canonicalStringify({ type, ...normalizedKeyParts })
  ).slice(0, 24)}`;
}

export interface ValidateAiImportInput {
  rawText: string;
  activeProject: BookProject;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  chaptersMeta: ChapterMeta[];
  aiExports: AiExportRecord[];
  existingProposals: AiProposal[];
}

export interface ValidateAiImportResult {
  ok: boolean;
  error?: string;
  session?: AiImportSession;
  proposals: AiProposal[];
}

export async function validateAndParseAiImportPackage(
  input: ValidateAiImportInput
): Promise<ValidateAiImportResult> {
  const {
    rawText,
    activeProject,
    worldSchema,
    worldEntities,
    worldRelations,
    chaptersMeta,
    aiExports,
    existingProposals,
  } = input;

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Вставте JSON-відповідь ШІ або завантажте файл .json.',
      proposals: [],
    };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Не вдалося розпізнати JSON: перевірте синтаксис файлу або скопійованого блоку.',
      proposals: [],
    };
  }

  if (!isRecord(parsedRaw)) {
    return {
      ok: false,
      error: 'Кореневий елемент JSON-відповіді ШІ має бути об’єктом.',
      proposals: [],
    };
  }

  const now = new Date().toISOString();
  const importId = createId('imp');

  const protocolVersion = asTrimmedString(parsedRaw.protocol_version);
  const exportId = asTrimmedString(parsedRaw.export_id);
  const aiSessionId = asTrimmedString(parsedRaw.ai_session_id);
  const projectId = asTrimmedString(parsedRaw.project_id);
  const schemaFingerprint = asTrimmedString(parsedRaw.schema_fingerprint);

  const rejectWholePackage = (reason: string): ValidateAiImportResult => {
    const rejectedSession: AiImportSession = {
      import_id: importId,
      project_id: activeProject.id,
      export_id: exportId || 'unknown',
      ai_session_id: aiSessionId || 'unknown',
      imported_at: now,
      schema_fingerprint: schemaFingerprint || '',
      status: 'REJECTED_PACKAGE',
      summary: {
        total: 0,
        pending: 0,
        accepted: 0,
        rejected: 0,
        postponed: 0,
        duplicatesSkipped: 0,
        invalid: 1,
      },
      issues: [{ path: '$', kind: 'ERROR', message: reason }],
      questions_for_author: [],
      contradictions: [],
      tempIdMap: {},
      appliedSnapshots: [],
      rolledBackAt: null,
    };
    return {
      ok: false,
      error: reason,
      session: rejectedSession,
      proposals: [],
    };
  };

  if (protocolVersion !== '2.0') {
    return rejectWholePackage(
      `Непідтримувана версія протоколу "${protocolVersion || 'відсутня'}". Очікується "2.0".`
    );
  }
  if (!projectId || projectId !== activeProject.id) {
    return rejectWholePackage(
      `Ідентифікатор проєкту "${projectId || 'відсутній'}" не збігається з активною книгою «${activeProject.title}».`
    );
  }
  if (!exportId) {
    return rejectWholePackage('У пакеті відсутній обов’язковий export_id.');
  }

  const registeredExport = aiExports.find((e) => e.export_id === exportId);
  if (!registeredExport) {
    return rejectWholePackage(
      `Експорт "${exportId}" не знайдено в локальному реєстрі цього проєкту.`
    );
  }
  if (!aiSessionId || aiSessionId !== registeredExport.ai_session_id) {
    return rejectWholePackage(
      `ai_session_id "${aiSessionId || 'відсутній'}" не відповідає зареєстрованій сесії експорту "${registeredExport.ai_session_id}".`
    );
  }
  if (
    !schemaFingerprint ||
    schemaFingerprint !== registeredExport.schema_fingerprint
  ) {
    return rejectWholePackage(
      'schema_fingerprint у відповіді ШІ не збігається з відбитком схеми виданого експорту.'
    );
  }

  const currentFingerprint = await computeSchemaFingerprint(worldSchema);
  const schemaChangedAfterExport =
    currentFingerprint !== registeredExport.schema_fingerprint;

  const permissions = normalizeAiPermissions(activeProject.aiPermissions);

  const issues: AiValidationIssue[] = [];
  if (schemaChangedAfterExport) {
    issues.push({
      path: 'schema_fingerprint',
      kind: 'CONFLICT',
      message:
        'Схему світу було змінено після видачі цього експорту — усі операції позначено попередженням про конфлікт.',
    });
  }

  // Parse optional questions_for_author & contradictions safely
  const validChapterIds = new Set(chaptersMeta.map((c) => c.id));
  const entityIdsSet = new Set(worldEntities.map((e) => e.id));
  const entitiesById = new Map(worldEntities.map((e) => [e.id, e]));
  const relationsById = new Map(worldRelations.map((r) => [r.id, r]));

  const questions: AiAuthorQuestion[] = [];
  if (Array.isArray(parsedRaw.questions_for_author)) {
    for (let i = 0; i < parsedRaw.questions_for_author.length; i++) {
      const q = parsedRaw.questions_for_author[i];
      if (!isRecord(q)) continue;
      const questionText = asTrimmedString(q.question);
      if (!questionText) continue;
      const srcChap = asTrimmedString(q.source_chapter_id);
      questions.push({
        id: asTrimmedString(q.id) || createId('aiq'),
        question: questionText,
        context: asTrimmedString(q.context) || undefined,
        source_chapter_id:
          srcChap && validChapterIds.has(srcChap) ? srcChap : null,
      });
    }
  }

  const contradictions: AiContradictionReport[] = [];
  if (Array.isArray(parsedRaw.contradictions)) {
    for (let i = 0; i < parsedRaw.contradictions.length; i++) {
      const c = parsedRaw.contradictions[i];
      if (!isRecord(c)) continue;
      const title = asTrimmedString(c.title);
      const description = asTrimmedString(c.description);
      if (!title && !description) continue;
      const srcChap = asTrimmedString(c.source_chapter_id);
      const sev =
        c.severity === 'low' || c.severity === 'medium' || c.severity === 'high'
          ? c.severity
          : 'medium';
      contradictions.push({
        id: asTrimmedString(c.id) || createId('aic'),
        title: title || 'Потенційна суперечність',
        description: description || title,
        severity: sev,
        source_chapter_id:
          srcChap && validChapterIds.has(srcChap) ? srcChap : null,
        related_entity_ids: Array.isArray(c.related_entity_ids)
          ? c.related_entity_ids.filter(
              (id): id is string => typeof id === 'string' && entityIdsSet.has(id)
            )
          : [],
      });
    }
  }

  if (
    parsedRaw.operations !== undefined &&
    !Array.isArray(parsedRaw.operations)
  ) {
    issues.push({
      path: 'operations',
      kind: 'ERROR',
      message: 'Поле "operations" має бути масивом операцій.',
    });
  }

  const rawOperations = Array.isArray(parsedRaw.operations)
    ? parsedRaw.operations
    : [];

  const categoryMap = new Map(worldSchema.categories.map((c) => [c.code, c]));
  const fieldsMap = new Map(worldSchema.fields.map((f) => [f.code, f]));
  const racesSet = new Set(worldSchema.races.map((r) => r.id));
  const speciesSet = new Set(worldSchema.species.map((s) => s.id));

  // Existing deduplication indices across ALL proposal statuses
  const existingSignatures = new Map<string, AiProposal>();
  const existingSessionOpIds = new Set<string>();
  for (const prop of existingProposals) {
    if (!existingSignatures.has(prop.signature)) {
      existingSignatures.set(prop.signature, prop);
    }
    if (prop.exportId === exportId && prop.aiSessionId === aiSessionId) {
      existingSessionOpIds.add(prop.operationId);
    }
  }
  const seenBatchSignatures = new Set<string>();
  const seenBatchOpIds = new Set<string>();

  // Pass 1: Collect valid temp_ids from CREATE_ENTITY operations in this batch
  const tempEntityDeclarations = new Map<
    string,
    { categoryCode: string; name: string }
  >();
  const duplicateTempIds = new Set<string>();

  for (let i = 0; i < rawOperations.length; i++) {
    const rawOp = rawOperations[i];
    if (!isRecord(rawOp)) continue;
    if (asTrimmedString(rawOp.type) !== 'CREATE_ENTITY') continue;
    const tempId = asTrimmedString(rawOp.temp_id);
    if (!tempId) continue;
    if (tempEntityDeclarations.has(tempId)) {
      duplicateTempIds.add(tempId);
      continue;
    }
    const categoryCode = asTrimmedString(rawOp.category_code);
    const name = asTrimmedString(rawOp.name);
    if (categoryCode && categoryMap.has(categoryCode) && name) {
      tempEntityDeclarations.set(tempId, { categoryCode, name });
    }
  }

  // Pass 2: Full operation validation, conflict flagging & deduplication
  const newProposals: AiProposal[] = [];
  let duplicatesSkipped = 0;
  let invalidCount = 0;

  for (let i = 0; i < rawOperations.length; i++) {
    const opPath = `operations[${i}]`;
    const rawOp = rawOperations[i];
    if (!isRecord(rawOp)) {
      invalidCount += 1;
      issues.push({
        path: opPath,
        kind: 'ERROR',
        message: 'Операція має бути JSON-об’єктом.',
      });
      continue;
    }

    const opType = asTrimmedString(rawOp.type) as AiOperationType;
    const rawOpId = asTrimmedString(rawOp.operation_id);
    const operationId = rawOpId || `op_${i + 1}`;
    const factTypeRaw = asTrimmedString(rawOp.fact_type);
    const reason = asTrimmedString(rawOp.reason);

    if (!VALID_OPERATION_TYPES.has(opType)) {
      invalidCount += 1;
      issues.push({
        path: `${opPath}.type`,
        operationId,
        kind: 'ERROR',
        message: `Невідомий тип операції "${asTrimmedString(rawOp.type) || 'порожній'}".`,
      });
      continue;
    }

    if (!VALID_FACT_TYPES.has(factTypeRaw as AiFactType)) {
      invalidCount += 1;
      issues.push({
        path: `${opPath}.fact_type`,
        operationId,
        kind: 'ERROR',
        message: `Некоректний fact_type "${factTypeRaw || 'відсутній'}". Очікується DIRECT_FACT, INFERENCE або SUPPLEMENT.`,
      });
      continue;
    }
    const factType = factTypeRaw as AiFactType;

    if (!reason) {
      invalidCount += 1;
      issues.push({
        path: `${opPath}.reason`,
        operationId,
        kind: 'ERROR',
        message: 'Операція повинна містити обґрунтування (reason).',
      });
      continue;
    }

    const rawSourceChapterId = asTrimmedString(rawOp.source_chapter_id);
    const sourceChapterMissing =
      Boolean(rawSourceChapterId) && !validChapterIds.has(rawSourceChapterId);
    const sourceChapterId =
      rawSourceChapterId && validChapterIds.has(rawSourceChapterId)
        ? rawSourceChapterId
        : null;
    const sourceQuote = asTrimmedString(rawOp.source_quote) || undefined;

    const conflictReasons: string[] = [];
    if (schemaChangedAfterExport) {
      conflictReasons.push('Схему світу змінено після експорту');
    }
    if (sourceChapterMissing) {
      conflictReasons.push(
        `Вказаний розділ-джерело "${rawSourceChapterId}" не знайдено в проєкті`
      );
    }

    // Operation-type specific validation
    if (opType === 'CREATE_ENTITY') {
      const categoryCode = asTrimmedString(rawOp.category_code);
      const subtypeCodeRaw = asTrimmedString(rawOp.subtype_code);
      const name = asTrimmedString(rawOp.name);
      const tempId = asTrimmedString(rawOp.temp_id) || null;

      if (!categoryCode || !categoryMap.has(categoryCode)) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.category_code`,
          operationId,
          kind: 'ERROR',
          message: `Невідомий код категорії "${categoryCode || 'відсутній'}".`,
        });
        continue;
      }

      if (!name) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.name`,
          operationId,
          kind: 'ERROR',
          message: 'Для CREATE_ENTITY обов’язкова непорожня назва сутності (name).',
        });
        continue;
      }

      if (tempId && duplicateTempIds.has(tempId)) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.temp_id`,
          operationId,
          kind: 'ERROR',
          message: `Дублікат temp_id "${tempId}" у межах одного пакета.`,
        });
        continue;
      }

      let subtypeCode: string | null = null;
      if (subtypeCodeRaw) {
        const validSubtypes = getSubtypesForCategory(
          categoryCode,
          worldSchema,
          true
        );
        if (!validSubtypes.some((s) => s.code === subtypeCodeRaw)) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.subtype_code`,
            operationId,
            kind: 'ERROR',
            message: `Підтип "${subtypeCodeRaw}" не належить категорії "${categoryCode}".`,
          });
          continue;
        }
        subtypeCode = subtypeCodeRaw;
      }

      const summary = typeof rawOp.summary === 'string' ? rawOp.summary.trim() : '';
      const description =
        typeof rawOp.description === 'string' ? rawOp.description.trim() : '';
      const aliases = normalizeStringArray(rawOp.aliases);
      const tags = normalizeStringArray(rawOp.tags);
      const knowledgePerspectives = normalizePerspectives(
        rawOp.knowledge_perspectives ?? rawOp.knowledgePerspectives
      );

      if (!permissions.allowCreateEntities) {
        conflictReasons.push(
          'У «Дозволах ШІ» вимкнено створення сутностей — потрібне явне підтвердження автора'
        );
      } else if (
        permissions.allowedEntityCategories.length > 0 &&
        !permissions.allowedEntityCategories.includes(categoryCode)
      ) {
        conflictReasons.push(
          `Категорія «${getCategoryLabel(categoryCode, worldSchema)}» поза списком дозволених у політиці ШІ`
        );
      }

      const payload: Record<string, unknown> = {
        tempId,
        categoryCode,
        subtypeCode,
        name,
        summary,
        description,
        aliases,
        tags,
        knowledgePerspectives,
        sourceChapterId,
        sourceQuote: sourceQuote ?? '',
      };

      const signature = computeOperationSignature('CREATE_ENTITY', {
        categoryCode,
        subtypeCode,
        name: name.toLowerCase(),
      });

      const dupByOpId =
        Boolean(rawOpId) &&
        (existingSessionOpIds.has(operationId) || seenBatchOpIds.has(operationId));
      const matchedExisting = existingSignatures.get(signature);
      const dupBySig = Boolean(matchedExisting) || seenBatchSignatures.has(signature);

      if (dupByOpId || dupBySig) {
        duplicatesSkipped += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'DUPLICATE_SKIPPED',
          message:
            matchedExisting?.status === 'REJECTED'
              ? `Пропущено дублікат (${name}): раніше відхилено автором.`
              : `Пропущено дублікат операції для «${name}».`,
        });
        continue;
      }

      seenBatchOpIds.add(operationId);
      seenBatchSignatures.add(signature);

      newProposals.push({
        id: createId('aiprop'),
        projectId: activeProject.id,
        importId,
        exportId,
        aiSessionId,
        operationId,
        signature,
        type: 'CREATE_ENTITY',
        factType,
        status: 'PENDING',
        payload,
        tempId,
        dependsOnTempIds: [],
        targetLabel: `${name} (${getCategoryLabel(categoryCode, worldSchema)})`,
        proposedValue: payload,
        sourceChapterId,
        sourceQuote,
        reason,
        hasConflict: conflictReasons.length > 0,
        conflictReasons,
        decidedAt: null,
        createdAt: now,
      });
      continue;
    }

    if (opType === 'UPDATE_ENTITY_FIELD') {
      const targetEntityId = asTrimmedString(rawOp.target_entity_id);
      const rawFieldKey = asTrimmedString(rawOp.field_key);

      if (!targetEntityId || !entitiesById.has(targetEntityId)) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.target_entity_id`,
          operationId,
          kind: 'ERROR',
          message: `Цільову сутність "${targetEntityId || 'відсутня'}" не знайдено в проєкті.`,
        });
        continue;
      }

      if (!rawFieldKey || FORBIDDEN_ENTITY_TARGET_FIELDS.has(rawFieldKey)) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.field_key`,
          operationId,
          kind: 'ERROR',
          message: `Поле "${rawFieldKey || 'відсутнє'}" заборонене або недоступне для оновлення через ШІ.`,
        });
        continue;
      }

      let normalizedFieldKey = '';
      let fieldLabel = rawFieldKey;

      if (CORE_UPDATABLE_FIELD_ALIASES[rawFieldKey]) {
        normalizedFieldKey = CORE_UPDATABLE_FIELD_ALIASES[rawFieldKey];
        fieldLabel =
          ENTITY_FIELD_LABELS[normalizedFieldKey] ?? normalizedFieldKey;
      } else {
        const customCode = rawFieldKey.startsWith('custom:')
          ? rawFieldKey.slice('custom:'.length)
          : rawFieldKey;
        const fieldDef = fieldsMap.get(customCode);
        if (!fieldDef) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.field_key`,
            operationId,
            kind: 'ERROR',
            message: `Невідомий код поля "${rawFieldKey}" у схемі світу.`,
          });
          continue;
        }
        normalizedFieldKey = `custom:${fieldDef.code}`;
        fieldLabel = fieldDef.label;
      }

      if (!Object.prototype.hasOwnProperty.call(rawOp, 'proposed_value')) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.proposed_value`,
          operationId,
          kind: 'ERROR',
          message: 'Відсутнє значення proposed_value для оновлення поля.',
        });
        continue;
      }

      const entity = entitiesById.get(targetEntityId)!;
      let proposedValue: unknown = rawOp.proposed_value;

      if (
        normalizedFieldKey === 'aliases' ||
        normalizedFieldKey === 'tags'
      ) {
        proposedValue = normalizeStringArray(proposedValue);
      } else if (normalizedFieldKey === 'knowledgePerspectives') {
        proposedValue = normalizePerspectives(proposedValue);
      } else if (normalizedFieldKey === 'subtypeCode') {
        const sub = asTrimmedString(proposedValue) || null;
        if (sub) {
          const validSubtypes = getSubtypesForCategory(
            entity.categoryCode,
            worldSchema,
            true
          );
          if (!validSubtypes.some((s) => s.code === sub)) {
            invalidCount += 1;
            issues.push({
              path: `${opPath}.proposed_value`,
              operationId,
              kind: 'ERROR',
              message: `Підтип "${sub}" не відповідає категорії сутності «${entity.name}».`,
            });
            continue;
          }
        }
        proposedValue = sub;
      } else if (normalizedFieldKey === 'parentId') {
        const pid = asTrimmedString(proposedValue) || null;
        if (
          pid &&
          !isValidParentAssignment(
            entity.id,
            entity.categoryCode,
            pid,
            worldEntities
          )
        ) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Неприпустиме посилання parentId "${pid}" для сутності «${entity.name}».`,
          });
          continue;
        }
        proposedValue = pid;
      } else if (normalizedFieldKey === 'raceId') {
        const rid = asTrimmedString(proposedValue) || null;
        if (rid && !racesSet.has(rid)) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Расу / народ "${rid}" не знайдено в довіднику.`,
          });
          continue;
        }
        proposedValue = rid;
      } else if (normalizedFieldKey === 'speciesId') {
        const sid = asTrimmedString(proposedValue) || null;
        if (sid && !speciesSet.has(sid)) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Вид / породу "${sid}" не знайдено в довіднику.`,
          });
          continue;
        }
        proposedValue = sid;
      } else if (normalizedFieldKey === 'sourceChapterId') {
        const cid = asTrimmedString(proposedValue) || null;
        if (cid && !validChapterIds.has(cid)) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Розділ "${cid}" не знайдено в проєкті.`,
          });
          continue;
        }
        proposedValue = cid;
      }

      const previousValue = readEntityFieldValue(entity, normalizedFieldKey);
      const previousProvenance = getEntityFieldProvenance(
        entity,
        normalizedFieldKey
      );

      const exportedSnapshot = registeredExport.versions_snapshot.entities[entity.id];
      if (exportedSnapshot && exportedSnapshot.version !== entity.version) {
        conflictReasons.push(
          `Сутність змінено після експорту (версія була v${exportedSnapshot.version}, зараз v${entity.version})`
        );
      }

      if (isProtectedAuthorField(previousValue, previousProvenance)) {
        conflictReasons.push(
          'Захищене авторське поле (USER) — потрібне явне підтвердження'
        );
      }

      if (!permissions.allowUpdateEntities) {
        conflictReasons.push(
          'У «Дозволах ШІ» вимкнено оновлення полів сутностей — потрібне явне підтвердження автора'
        );
      } else if (
        permissions.allowedEntityCategories.length > 0 &&
        !permissions.allowedEntityCategories.includes(entity.categoryCode)
      ) {
        conflictReasons.push(
          `Категорія «${getCategoryLabel(entity.categoryCode, worldSchema)}» поза списком дозволених у політиці ШІ`
        );
      }

      const signature = computeOperationSignature('UPDATE_ENTITY_FIELD', {
        targetEntityId,
        fieldKey: normalizedFieldKey,
        proposedValue,
      });

      const dupByOpId =
        Boolean(rawOpId) &&
        (existingSessionOpIds.has(operationId) || seenBatchOpIds.has(operationId));
      const matchedExisting = existingSignatures.get(signature);
      const dupBySig = Boolean(matchedExisting) || seenBatchSignatures.has(signature);

      if (dupByOpId || dupBySig) {
        duplicatesSkipped += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'DUPLICATE_SKIPPED',
          message:
            matchedExisting?.status === 'REJECTED'
              ? `Пропущено дублікат (${entity.name} → ${fieldLabel}): раніше відхилено автором.`
              : `Пропущено дублікат оновлення для «${entity.name}».`,
        });
        continue;
      }

      seenBatchOpIds.add(operationId);
      seenBatchSignatures.add(signature);

      newProposals.push({
        id: createId('aiprop'),
        projectId: activeProject.id,
        importId,
        exportId,
        aiSessionId,
        operationId,
        signature,
        type: 'UPDATE_ENTITY_FIELD',
        factType,
        status: 'PENDING',
        payload: {
          targetEntityId,
          fieldKey: normalizedFieldKey,
          proposedValue,
          sourceChapterId,
          sourceQuote: sourceQuote ?? '',
        },
        targetLabel: entity.name,
        fieldKey: normalizedFieldKey,
        fieldLabel,
        previousValue,
        previousProvenance,
        proposedValue,
        sourceChapterId,
        sourceQuote,
        reason,
        hasConflict: conflictReasons.length > 0,
        conflictReasons,
        decidedAt: null,
        createdAt: now,
      });
      continue;
    }

    if (opType === 'CREATE_RELATION') {
      const sourceEntityId = asTrimmedString(rawOp.source_entity_id);
      const targetEntityId = asTrimmedString(
        rawOp.target_relation_entity_id ?? rawOp.target_entity_id
      );
      const relationTypeCode = asTrimmedString(rawOp.relation_type_code);

      if (!sourceEntityId || !targetEntityId) {
        invalidCount += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'ERROR',
          message:
            'Для CREATE_RELATION потрібні обидва кінці (source_entity_id та target_relation_entity_id).',
        });
        continue;
      }

      if (sourceEntityId === targetEntityId) {
        invalidCount += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'ERROR',
          message: 'Неможливо створити зв’язок сутності самої із собою.',
        });
        continue;
      }

      const srcEntity = entitiesById.get(sourceEntityId);
      const srcTemp = tempEntityDeclarations.get(sourceEntityId);
      if (!srcEntity && !srcTemp) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.source_entity_id`,
          operationId,
          kind: 'ERROR',
          message: `Джерело зв’язку "${sourceEntityId}" не знайдено серед сутностей чи temp_id пакета.`,
        });
        continue;
      }

      const tgtEntity = entitiesById.get(targetEntityId);
      const tgtTemp = tempEntityDeclarations.get(targetEntityId);
      if (!tgtEntity && !tgtTemp) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.target_relation_entity_id`,
          operationId,
          kind: 'ERROR',
          message: `Ціль зв’язку "${targetEntityId}" не знайдено серед сутностей чи temp_id пакета.`,
        });
        continue;
      }

      const relTypeDef = getRelationTypeDef(relationTypeCode, worldSchema);
      if (!relationTypeCode || !relTypeDef) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.relation_type_code`,
          operationId,
          kind: 'ERROR',
          message: `Невідомий код типу зв’язку "${relationTypeCode || 'відсутній'}".`,
        });
        continue;
      }

      const srcCat = srcEntity ? srcEntity.categoryCode : srcTemp!.categoryCode;
      const tgtCat = tgtEntity ? tgtEntity.categoryCode : tgtTemp!.categoryCode;

      if (
        !isCategoryAllowedForRelation(srcCat, relTypeDef.allowedSourceCategories) ||
        !isCategoryAllowedForRelation(tgtCat, relTypeDef.allowedTargetCategories)
      ) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.relation_type_code`,
          operationId,
          kind: 'ERROR',
          message: `Категорії (${srcCat} → ${tgtCat}) не дозволені типом зв’язку «${relTypeDef.label}».`,
        });
        continue;
      }

      const dependsOnTempIds: string[] = [];
      if (srcTemp) dependsOnTempIds.push(sourceEntityId);
      if (tgtTemp && !dependsOnTempIds.includes(targetEntityId)) {
        dependsOnTempIds.push(targetEntityId);
      }

      const direction: RelationDirection =
        rawOp.direction === 'directed' || rawOp.direction === 'bidirectional'
          ? rawOp.direction
          : relTypeDef.direction;
      const labelOverride = asTrimmedString(rawOp.label_override) || undefined;
      const description =
        typeof rawOp.description === 'string' ? rawOp.description.trim() : '';
      const knowledgePerspectives = normalizePerspectives(
        rawOp.knowledge_perspectives ?? rawOp.knowledgePerspectives
      );

      if (!permissions.allowCreateRelations) {
        conflictReasons.push(
          'У «Дозволах ШІ» вимкнено створення зв’язків — потрібне явне підтвердження автора'
        );
      }

      const srcName = srcEntity ? srcEntity.name : `${srcTemp!.name} (новий)`;
      const tgtName = tgtEntity ? tgtEntity.name : `${tgtTemp!.name} (новий)`;
      const arrow = direction === 'bidirectional' ? '↔' : '→';
      const relLabel = labelOverride || relTypeDef.label;

      const payload: Record<string, unknown> = {
        sourceEntityId,
        targetEntityId,
        relationTypeCode,
        direction,
        labelOverride: labelOverride ?? '',
        description,
        knowledgePerspectives,
        sourceChapterId,
        sourceQuote: sourceQuote ?? '',
      };

      const signature = computeOperationSignature('CREATE_RELATION', {
        sourceEntityId,
        targetEntityId,
        relationTypeCode,
        direction,
      });

      const dupByOpId =
        Boolean(rawOpId) &&
        (existingSessionOpIds.has(operationId) || seenBatchOpIds.has(operationId));
      const matchedExisting = existingSignatures.get(signature);
      const dupBySig = Boolean(matchedExisting) || seenBatchSignatures.has(signature);

      if (dupByOpId || dupBySig) {
        duplicatesSkipped += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'DUPLICATE_SKIPPED',
          message:
            matchedExisting?.status === 'REJECTED'
              ? `Пропущено дублікат зв’язку (${srcName} ${arrow} ${tgtName}): раніше відхилено автором.`
              : `Пропущено дублікат зв’язку «${srcName} ${arrow} ${tgtName}».`,
        });
        continue;
      }

      seenBatchOpIds.add(operationId);
      seenBatchSignatures.add(signature);

      newProposals.push({
        id: createId('aiprop'),
        projectId: activeProject.id,
        importId,
        exportId,
        aiSessionId,
        operationId,
        signature,
        type: 'CREATE_RELATION',
        factType,
        status: 'PENDING',
        payload,
        dependsOnTempIds,
        targetLabel: `${srcName} ${arrow} ${tgtName} (${relLabel})`,
        proposedValue: payload,
        sourceChapterId,
        sourceQuote,
        reason,
        hasConflict: conflictReasons.length > 0,
        conflictReasons,
        decidedAt: null,
        createdAt: now,
      });
      continue;
    }

    if (opType === 'UPDATE_RELATION') {
      const targetRelationId = asTrimmedString(rawOp.target_relation_id);
      const rawFieldKey = asTrimmedString(rawOp.field_key) || 'description';

      if (!targetRelationId || !relationsById.has(targetRelationId)) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.target_relation_id`,
          operationId,
          kind: 'ERROR',
          message: `Цільовий зв’язок "${targetRelationId || 'відсутній'}" не знайдено в проєкті.`,
        });
        continue;
      }

      const normalizedFieldKey = RELATION_UPDATABLE_FIELD_ALIASES[rawFieldKey];
      if (!normalizedFieldKey) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.field_key`,
          operationId,
          kind: 'ERROR',
          message: `Поле зв’язку "${rawFieldKey}" не підтримується для оновлення.`,
        });
        continue;
      }

      if (!Object.prototype.hasOwnProperty.call(rawOp, 'proposed_value')) {
        invalidCount += 1;
        issues.push({
          path: `${opPath}.proposed_value`,
          operationId,
          kind: 'ERROR',
          message: 'Відсутнє значення proposed_value для оновлення зв’язку.',
        });
        continue;
      }

      const relation = relationsById.get(targetRelationId)!;
      let proposedValue: unknown = rawOp.proposed_value;

      if (normalizedFieldKey === 'relationTypeCode') {
        const code = asTrimmedString(proposedValue);
        const typeDef = getRelationTypeDef(code, worldSchema);
        if (!code || !typeDef) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Невідомий тип зв’язку "${code || 'відсутній'}".`,
          });
          continue;
        }
        proposedValue = code;
      } else if (normalizedFieldKey === 'direction') {
        if (proposedValue !== 'directed' && proposedValue !== 'bidirectional') {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: 'Напрямок зв’язку має бути directed або bidirectional.',
          });
          continue;
        }
      } else if (normalizedFieldKey === 'knowledgePerspectives') {
        proposedValue = normalizePerspectives(proposedValue);
      } else if (normalizedFieldKey === 'sourceChapterId') {
        const cid = asTrimmedString(proposedValue) || null;
        if (cid && !validChapterIds.has(cid)) {
          invalidCount += 1;
          issues.push({
            path: `${opPath}.proposed_value`,
            operationId,
            kind: 'ERROR',
            message: `Розділ "${cid}" не знайдено в проєкті.`,
          });
          continue;
        }
        proposedValue = cid;
      }

      const previousValue = readRelationFieldValue(relation, normalizedFieldKey);
      const previousProvenance = relation.provenance;

      const exportedSnap =
        registeredExport.versions_snapshot.relations[relation.id];
      if (exportedSnap && exportedSnap.version !== relation.version) {
        conflictReasons.push(
          `Зв’язок змінено після експорту (була v${exportedSnap.version}, зараз v${relation.version})`
        );
      }

      if (isProtectedAuthorField(previousValue, previousProvenance)) {
        conflictReasons.push(
          'Захищене авторське поле (USER) — потрібне явне підтвердження'
        );
      }

      if (!permissions.allowUpdateRelations) {
        conflictReasons.push(
          'У «Дозволах ШІ» вимкнено оновлення зв’язків — потрібне явне підтвердження автора'
        );
      }

      const relTargetLabel = buildRelationTargetLabel(
        relation,
        worldEntities,
        worldSchema
      );
      const fieldLabel =
        RELATION_FIELD_LABELS[`relation:${normalizedFieldKey}`] ??
        normalizedFieldKey;

      const signature = computeOperationSignature('UPDATE_RELATION', {
        targetRelationId,
        fieldKey: normalizedFieldKey,
        proposedValue,
      });

      const dupByOpId =
        Boolean(rawOpId) &&
        (existingSessionOpIds.has(operationId) || seenBatchOpIds.has(operationId));
      const matchedExisting = existingSignatures.get(signature);
      const dupBySig = Boolean(matchedExisting) || seenBatchSignatures.has(signature);

      if (dupByOpId || dupBySig) {
        duplicatesSkipped += 1;
        issues.push({
          path: opPath,
          operationId,
          kind: 'DUPLICATE_SKIPPED',
          message:
            matchedExisting?.status === 'REJECTED'
              ? `Пропущено дублікат оновлення зв’язку (${relTargetLabel}): раніше відхилено автором.`
              : `Пропущено дублікат оновлення зв’язку «${relTargetLabel}».`,
        });
        continue;
      }

      seenBatchOpIds.add(operationId);
      seenBatchSignatures.add(signature);

      newProposals.push({
        id: createId('aiprop'),
        projectId: activeProject.id,
        importId,
        exportId,
        aiSessionId,
        operationId,
        signature,
        type: 'UPDATE_RELATION',
        factType,
        status: 'PENDING',
        payload: {
          targetRelationId,
          fieldKey: normalizedFieldKey,
          proposedValue,
          sourceChapterId,
          sourceQuote: sourceQuote ?? '',
        },
        targetLabel: relTargetLabel,
        fieldKey: `relation:${normalizedFieldKey}`,
        fieldLabel,
        previousValue,
        previousProvenance,
        proposedValue,
        sourceChapterId,
        sourceQuote,
        reason,
        hasConflict: conflictReasons.length > 0,
        conflictReasons,
        decidedAt: null,
        createdAt: now,
      });
    }
  }

  const session: AiImportSession = {
    import_id: importId,
    project_id: activeProject.id,
    export_id: exportId,
    ai_session_id: aiSessionId,
    imported_at: now,
    schema_fingerprint: schemaFingerprint,
    status: 'VALIDATED',
    summary: {
      total: rawOperations.length,
      pending: newProposals.length,
      accepted: 0,
      rejected: 0,
      postponed: 0,
      duplicatesSkipped,
      invalid: invalidCount,
    },
    issues,
    questions_for_author: questions,
    contradictions,
    tempIdMap: {},
    appliedSnapshots: [],
    rolledBackAt: null,
  };

  return {
    ok: true,
    session,
    proposals: newProposals,
  };
}

// ============================================================================
// Pure Proposal Application & Non-Destructive Rollback Helpers
// ============================================================================

export function buildEntityFromCreateProposal(
  proposal: AiProposal,
  projectId: string,
  schema: WorldSchema,
  editedOverride: Record<string, unknown> | undefined,
  now: string
): WorldEntity {
  const src = { ...proposal.payload, ...(editedOverride ?? {}) };
  const wasEdited = Boolean(editedOverride);
  const prov: ProvenanceStatus = wasEdited ? 'USER' : 'AI_IMPORTED';

  const categoryCode =
    asTrimmedString(src.categoryCode) ||
    asTrimmedString(proposal.payload.categoryCode) ||
    'LORE';
  const validSubtypes = getSubtypesForCategory(categoryCode, schema, true);
  const rawSub = asTrimmedString(src.subtypeCode);
  const subtypeCode =
    rawSub && validSubtypes.some((s) => s.code === rawSub) ? rawSub : null;

  const name = asTrimmedString(src.name) || 'Нова сутність';
  const summary = typeof src.summary === 'string' ? src.summary.trim() : '';
  const description =
    typeof src.description === 'string' ? src.description.trim() : '';
  const aliases = normalizeStringArray(src.aliases);
  const tags = normalizeStringArray(src.tags);
  const knowledgePerspectives = normalizePerspectives(
    src.knowledgePerspectives
  );
  const sourceChapterId =
    typeof src.sourceChapterId === 'string' && src.sourceChapterId.trim()
      ? src.sourceChapterId.trim()
      : null;
  const sourceQuote =
    typeof src.sourceQuote === 'string' && src.sourceQuote.trim()
      ? src.sourceQuote.trim()
      : undefined;

  const fieldProvenance: Record<string, ProvenanceStatus> = {
    name: prov,
    knowledgePerspectives: prov,
  };
  if (summary) fieldProvenance.summary = prov;
  if (description) fieldProvenance.description = prov;
  if (aliases.length > 0) fieldProvenance.aliases = prov;
  if (tags.length > 0) fieldProvenance.tags = prov;
  if (subtypeCode) fieldProvenance.subtypeCode = prov;
  if (sourceChapterId) fieldProvenance.sourceChapterId = prov;
  if (sourceQuote) fieldProvenance.sourceQuote = prov;

  return {
    id: createId('ent'),
    projectId,
    categoryCode,
    subtypeCode,
    parentId: null,
    name,
    aliases,
    summary,
    description,
    tags,
    knowledgePerspectives,
    imageDataUrl: null,
    fieldProvenance,
    sourceChapterId,
    sourceQuote,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyFieldUpdateToEntity(
  entity: WorldEntity,
  fieldKey: string,
  value: unknown,
  provenance: ProvenanceStatus,
  now: string
): WorldEntity {
  const nextProvenance: Record<string, ProvenanceStatus> = {
    ...(entity.fieldProvenance ?? {}),
  };

  if (fieldKey.startsWith('custom:')) {
    const code = fieldKey.slice('custom:'.length);
    const nextCustomFields: Record<string, WorldCustomFieldEntry> = {
      ...(entity.customFields ?? {}),
      [code]: {
        value: value as WorldFieldValue,
        provenance,
      },
    };
    return {
      ...entity,
      customFields: nextCustomFields,
      version: Math.max(1, entity.version) + 1,
      updatedAt: now,
    };
  }

  nextProvenance[fieldKey] = provenance;
  const updated: WorldEntity = {
    ...entity,
    fieldProvenance: nextProvenance,
    version: Math.max(1, entity.version) + 1,
    updatedAt: now,
  };

  switch (fieldKey) {
    case 'name':
      updated.name = asTrimmedString(value) || entity.name;
      break;
    case 'aliases':
      updated.aliases = normalizeStringArray(value);
      break;
    case 'summary':
      updated.summary = typeof value === 'string' ? value : String(value ?? '');
      break;
    case 'description':
      updated.description =
        typeof value === 'string' ? value : String(value ?? '');
      break;
    case 'tags':
      updated.tags = normalizeStringArray(value);
      break;
    case 'subtypeCode':
      updated.subtypeCode =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'parentId':
      updated.parentId =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'raceId':
      updated.raceId =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'speciesId':
      updated.speciesId =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'sourceChapterId':
      updated.sourceChapterId =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'sourceQuote':
      updated.sourceQuote =
        typeof value === 'string' && value.trim() ? value.trim() : undefined;
      break;
    case 'sourceNote':
      updated.sourceNote =
        typeof value === 'string' && value.trim() ? value.trim() : undefined;
      break;
    case 'knowledgePerspectives':
      updated.knowledgePerspectives = normalizePerspectives(value);
      break;
  }

  return updated;
}

export function applyFieldUpdateToRelation(
  relation: WorldRelation,
  fieldKey: string,
  value: unknown,
  provenance: ProvenanceStatus,
  now: string
): WorldRelation {
  const cleanKey = fieldKey.startsWith('relation:')
    ? fieldKey.slice('relation:'.length)
    : fieldKey;

  const updated: WorldRelation = {
    ...relation,
    provenance,
    version: Math.max(1, relation.version) + 1,
    updatedAt: now,
  };

  switch (cleanKey) {
    case 'description':
      updated.description =
        typeof value === 'string' ? value : String(value ?? '');
      break;
    case 'labelOverride':
      updated.labelOverride =
        typeof value === 'string' && value.trim() ? value.trim() : undefined;
      break;
    case 'relationTypeCode':
      if (typeof value === 'string' && value.trim()) {
        updated.relationTypeCode = value.trim();
      }
      break;
    case 'direction':
      if (value === 'directed' || value === 'bidirectional') {
        updated.direction = value;
      }
      break;
    case 'sourceChapterId':
      updated.sourceChapterId =
        typeof value === 'string' && value.trim() ? value.trim() : null;
      break;
    case 'sourceQuote':
      updated.sourceQuote =
        typeof value === 'string' && value.trim() ? value.trim() : undefined;
      break;
    case 'knowledgePerspectives':
      updated.knowledgePerspectives = normalizePerspectives(value);
      break;
  }

  return updated;
}

export function buildRelationFromCreateProposal(
  proposal: AiProposal,
  projectId: string,
  tempIdMap: Record<string, string>,
  schema: WorldSchema,
  editedOverride: Record<string, unknown> | undefined,
  now: string
): WorldRelation | null {
  const src = { ...proposal.payload, ...(editedOverride ?? {}) };
  const wasEdited = Boolean(editedOverride);
  const rawSource = asTrimmedString(src.sourceEntityId);
  const rawTarget = asTrimmedString(src.targetEntityId);

  const resolvedSource = tempIdMap[rawSource] ?? rawSource;
  const resolvedTarget = tempIdMap[rawTarget] ?? rawTarget;

  if (!resolvedSource || !resolvedTarget || resolvedSource === resolvedTarget) {
    return null;
  }

  const relationTypeCode = asTrimmedString(src.relationTypeCode);
  const typeDef = getRelationTypeDef(relationTypeCode, schema);
  const direction: RelationDirection =
    src.direction === 'directed' || src.direction === 'bidirectional'
      ? src.direction
      : typeDef?.direction ?? 'directed';

  const sourceChapterId =
    typeof src.sourceChapterId === 'string' && src.sourceChapterId.trim()
      ? src.sourceChapterId.trim()
      : null;
  const sourceQuote =
    typeof src.sourceQuote === 'string' && src.sourceQuote.trim()
      ? src.sourceQuote.trim()
      : undefined;
  const labelOverride =
    typeof src.labelOverride === 'string' && src.labelOverride.trim()
      ? src.labelOverride.trim()
      : undefined;
  const description =
    typeof src.description === 'string' ? src.description.trim() : '';

  return {
    id: createId('rel'),
    projectId,
    sourceEntityId: resolvedSource,
    targetEntityId: resolvedTarget,
    relationTypeCode,
    direction,
    labelOverride,
    description,
    sourceChapterId,
    sourceQuote,
    knowledgePerspectives: normalizePerspectives(src.knowledgePerspectives),
    history: [
      {
        id: createId('rhist'),
        timestamp: now,
        note: proposal.reason || 'Додано з AI-імпорту v2.0',
        chapterId: sourceChapterId,
      },
    ],
    provenance: wasEdited ? 'USER' : 'AI_IMPORTED',
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function recomputeSessionSummary(
  session: AiImportSession,
  allProposals: AiProposal[]
): AiImportSession {
  const sessionProps = allProposals.filter(
    (p) => p.importId === session.import_id
  );
  return {
    ...session,
    summary: {
      ...session.summary,
      pending: sessionProps.filter((p) => p.status === 'PENDING').length,
      accepted: sessionProps.filter(
        (p) => p.status === 'ACCEPTED' || p.status === 'EDITED_ACCEPTED'
      ).length,
      rejected: sessionProps.filter((p) => p.status === 'REJECTED').length,
      postponed: sessionProps.filter((p) => p.status === 'POSTPONED').length,
    },
  };
}

export interface SafeRollbackExecutionResult {
  nextEntities: WorldEntity[];
  nextRelations: WorldRelation[];
  updatedEntities: WorldEntity[];
  deletedEntityIds: string[];
  updatedRelations: WorldRelation[];
  deletedRelationIds: string[];
  changelogEntries: ChangelogEntry[];
  revertedCount: number;
  skippedDueToAuthorEdits: string[];
}

/**
 * Safely reverts only unchanged changes from the given import session in reverse order.
 * Any entity, relation, or field edited later by the author is preserved intact and reported.
 */
export function computeSafeSessionRollback(params: {
  session: AiImportSession;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  worldSchema: WorldSchema;
  now: string;
}): SafeRollbackExecutionResult {
  const { session, worldEntities, worldRelations, worldSchema, now } = params;

  let nextEntities = [...worldEntities];
  let nextRelations = [...worldRelations];
  const updatedEntityIds = new Set<string>();
  const deletedEntityIds: string[] = [];
  const updatedRelationIds = new Set<string>();
  const deletedRelationIds: string[] = [];
  const changelogEntries: ChangelogEntry[] = [];
  const skippedDueToAuthorEdits: string[] = [];
  let revertedCount = 0;

  // Track highest version touched by this session per target so multi-op sessions
  // on a newly created temp_id entity don't falsely look like external author edits.
  const maxSessionEntityVersion = new Map<string, number>();
  const maxSessionRelationVersion = new Map<string, number>();
  for (const snap of session.appliedSnapshots) {
    if (snap.targetType === 'entity') {
      maxSessionEntityVersion.set(
        snap.targetId,
        Math.max(
          maxSessionEntityVersion.get(snap.targetId) ?? 0,
          snap.appliedVersion
        )
      );
    } else {
      maxSessionRelationVersion.set(
        snap.targetId,
        Math.max(
          maxSessionRelationVersion.get(snap.targetId) ?? 0,
          snap.appliedVersion
        )
      );
    }
  }

  const reversed = [...session.appliedSnapshots].reverse();

  for (const snap of reversed) {
    if (snap.targetType === 'relation') {
      const rel = nextRelations.find((r) => r.id === snap.targetId);
      if (!rel) continue;

      if (snap.action === 'CREATED') {
        const maxSessVer = maxSessionRelationVersion.get(rel.id) ?? snap.appliedVersion;
        if (rel.version > maxSessVer) {
          const label = buildRelationTargetLabel(rel, nextEntities, worldSchema);
          skippedDueToAuthorEdits.push(
            `Зв’язок «${label}» (змінено автором після імпорту)`
          );
          continue;
        }
        nextRelations = nextRelations.filter((r) => r.id !== rel.id);
        updatedRelationIds.delete(rel.id);
        deletedRelationIds.push(rel.id);
        revertedCount += 1;
        continue;
      }

      if (snap.action === 'UPDATED' && snap.fieldKey) {
        const cleanKey = snap.fieldKey.startsWith('relation:')
          ? snap.fieldKey.slice('relation:'.length)
          : snap.fieldKey;
        const currentVal = readRelationFieldValue(rel, cleanKey);
        if (!areFieldValuesEqual(currentVal, snap.afterValue)) {
          const label = buildRelationTargetLabel(rel, nextEntities, worldSchema);
          skippedDueToAuthorEdits.push(
            `Поле зв’язку «${label}» (${cleanKey}) змінено автором`
          );
          continue;
        }

        const revertedRel = applyFieldUpdateToRelation(
          rel,
          cleanKey,
          snap.beforeValue,
          snap.beforeProvenance ?? 'USER',
          now
        );
        const diffs = diffWorldRelations(
          rel,
          revertedRel,
          nextEntities,
          worldSchema,
          'ROLLBACK',
          now
        );
        changelogEntries.push(...diffs);
        nextRelations = nextRelations.map((r) =>
          r.id === revertedRel.id ? revertedRel : r
        );
        updatedRelationIds.add(revertedRel.id);
        revertedCount += 1;
        continue;
      }
    }

    if (snap.targetType === 'entity') {
      const entity = nextEntities.find((e) => e.id === snap.targetId);
      if (!entity) continue;

      if (snap.action === 'CREATED') {
        const maxSessVer =
          maxSessionEntityVersion.get(entity.id) ?? snap.appliedVersion;
        if (entity.version > maxSessVer) {
          skippedDueToAuthorEdits.push(
            `Сутність «${entity.name}» (редаговано автором після імпорту)`
          );
          continue;
        }
        // Check if any remaining (author-created or later-edited) relation still references this entity
        const hasProtectedRelations = nextRelations.some(
          (r) =>
            r.sourceEntityId === entity.id || r.targetEntityId === entity.id
        );
        if (hasProtectedRelations) {
          skippedDueToAuthorEdits.push(
            `Сутність «${entity.name}» (має зв’язки, створені або змінені після імпорту)`
          );
          continue;
        }

        nextEntities = nextEntities.filter((e) => e.id !== entity.id);
        updatedEntityIds.delete(entity.id);
        deletedEntityIds.push(entity.id);
        revertedCount += 1;
        continue;
      }

      if (snap.action === 'UPDATED' && snap.fieldKey) {
        const currentVal = readEntityFieldValue(entity, snap.fieldKey);
        if (!areFieldValuesEqual(currentVal, snap.afterValue)) {
          skippedDueToAuthorEdits.push(
            `Поле «${ENTITY_FIELD_LABELS[snap.fieldKey] ?? snap.fieldKey}» сутності «${entity.name}» змінено автором`
          );
          continue;
        }

        const revertedEntity = applyFieldUpdateToEntity(
          entity,
          snap.fieldKey,
          snap.beforeValue,
          snap.beforeProvenance ?? 'USER',
          now
        );
        const diffs = diffWorldEntities(
          entity,
          revertedEntity,
          worldSchema,
          'ROLLBACK',
          now
        );
        changelogEntries.push(...diffs);
        nextEntities = nextEntities.map((e) =>
          e.id === revertedEntity.id ? revertedEntity : e
        );
        updatedEntityIds.add(revertedEntity.id);
        revertedCount += 1;
      }
    }
  }

  return {
    nextEntities,
    nextRelations,
    updatedEntities: nextEntities.filter((e) => updatedEntityIds.has(e.id)),
    deletedEntityIds,
    updatedRelations: nextRelations.filter((r) => updatedRelationIds.has(r.id)),
    deletedRelationIds,
    changelogEntries,
    revertedCount,
    skippedDueToAuthorEdits,
  };
}

export function buildEntityCreatedChangelogEntries(
  entity: WorldEntity,
  schema: WorldSchema,
  now: string
): ChangelogEntry[] {
  return [
    {
      id: createId('chg'),
      projectId: entity.projectId,
      timestamp: now,
      targetType: 'entity',
      targetId: entity.id,
      targetLabel: entity.name,
      fieldKey: 'name',
      fieldLabel: `Створення сутності (${getCategoryLabel(entity.categoryCode, schema)})`,
      oldValue: null,
      newValue: entity.name,
      newProvenance: getEntityFieldProvenance(entity, 'name'),
      actor: 'AI_IMPORT',
    },
  ];
}

export function buildRelationCreatedChangelogEntries(
  relation: WorldRelation,
  entities: WorldEntity[],
  schema: WorldSchema,
  now: string
): ChangelogEntry[] {
  return [
    {
      id: createId('chg'),
      projectId: relation.projectId,
      timestamp: now,
      targetType: 'relation',
      targetId: relation.id,
      targetLabel: buildRelationTargetLabel(relation, entities, schema),
      fieldKey: 'relation:created',
      fieldLabel: `Новий зв’язок (${getRelationDisplayLabel(relation, schema)})`,
      oldValue: null,
      newValue: buildRelationTargetLabel(relation, entities, schema),
      newProvenance: relation.provenance,
      actor: 'AI_IMPORT',
    },
  ];
}
