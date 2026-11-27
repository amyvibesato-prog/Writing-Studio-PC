import {
  KNOWLEDGE_PERSPECTIVE_LABELS,
  PROVENANCE_LABELS,
  RELATION_DIRECTION_LABELS,
  WORLD_FIELD_TYPE_LABELS,
  type ChangelogActor,
  type ChangelogEntry,
  type ChapterMeta,
  type KnowledgePerspective,
  type ProvenanceStatus,
  type RelationDirection,
  type RelationHistoryEntry,
  type WorldEntity,
  type WorldFieldDef,
  type WorldFieldValue,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import { createId } from './textMetrics';
import {
  formatFieldValueForDisplay,
  getCategoryLabel,
  getRelationDisplayLabel,
  getRelationTypeDef,
  getSubtypeLabel,
} from './worldUtils';

export interface ProvenanceVisualStyle {
  label: string;
  dotDark: string;
  dotLight: string;
  textDark: string;
  textLight: string;
}

export const PROVENANCE_STYLES: Record<ProvenanceStatus, ProvenanceVisualStyle> = {
  USER: {
    label: PROVENANCE_LABELS.USER,
    dotDark: '#C9A66B',
    dotLight: '#9E7C44',
    textDark: '#C9A66B',
    textLight: '#8C6F41',
  },
  AI_IMPORTED: {
    label: PROVENANCE_LABELS.AI_IMPORTED,
    dotDark: '#6B93A6',
    dotLight: '#497387',
    textDark: '#82A8BA',
    textLight: '#3D6578',
  },
  SYSTEM: {
    label: PROVENANCE_LABELS.SYSTEM,
    dotDark: '#9A8D7A',
    dotLight: '#7C6E5B',
    textDark: '#9A8D7A',
    textLight: '#6F6251',
  },
  PENDING: {
    label: PROVENANCE_LABELS.PENDING,
    dotDark: '#D49B4B',
    dotLight: '#AD7726',
    textDark: '#DDA95F',
    textLight: '#94631A',
  },
  UNVERIFIED: {
    label: PROVENANCE_LABELS.UNVERIFIED,
    dotDark: '#C46D5E',
    dotLight: '#A95244',
    textDark: '#D17F71',
    textLight: '#964336',
  },
};

export const VALID_PROVENANCE_STATUSES: ProvenanceStatus[] = [
  'USER',
  'AI_IMPORTED',
  'SYSTEM',
  'PENDING',
  'UNVERIFIED',
];

export const ENTITY_CORE_PROVENANCE_FIELDS = [
  'name',
  'aliases',
  'summary',
  'description',
  'subtypeCode',
  'parentId',
  'raceId',
  'speciesId',
  'sourceChapterId',
  'sourceQuote',
  'sourceNote',
  'tags',
  'knowledgePerspectives',
] as const;

export type EntityCoreProvenanceField =
  (typeof ENTITY_CORE_PROVENANCE_FIELDS)[number];

export const ENTITY_FIELD_LABELS: Record<string, string> = {
  name: 'Назва сутності',
  categoryCode: 'Категорія',
  subtypeCode: 'Підтип',
  parentId: 'Батьківська сутність',
  raceId: 'Раса / народ',
  speciesId: 'Вид / порода',
  sourceChapterId: 'Розділ-джерело',
  sourceQuote: 'Цитата / фрагмент',
  sourceNote: 'Коментар джерела',
  summary: 'Короткий опис',
  description: 'Детальний опис',
  aliases: 'Альтернативні назви',
  tags: 'Теги',
  knowledgePerspectives: 'Перспектива знань',
};

export const RELATION_FIELD_LABELS: Record<string, string> = {
  'relation:sourceEntityId': 'Джерело зв’язку',
  'relation:targetEntityId': 'Ціль зв’язку',
  'relation:relationTypeCode': 'Тип зв’язку',
  'relation:direction': 'Напрямок зв’язку',
  'relation:labelOverride': 'Власний підпис',
  'relation:description': 'Опис зв’язку',
  'relation:sourceChapterId': 'Розділ-джерело',
  'relation:sourceQuote': 'Цитата з тексту',
  'relation:knowledgePerspectives': 'Перспектива знань',
  'relation:history': 'Історія етапів зв’язку',
};

// ============================================================================
// Author-Protection Guards (Reusable for Stage 5 AI Import)
// ============================================================================

export const PROTECTED_LOCAL_ASSET_KEYS = [
  'imageDataUrl',
  'chapterNotes',
  'fragmentNotes',
] as const;

export type ProtectedLocalAssetKey = (typeof PROTECTED_LOCAL_ASSET_KEYS)[number];

export const AUTHOR_PROTECTION_RULES = {
  /** Automated imports must never delete entities created or owned by the author. */
  allowAutoDeleteUserEntities: false,
  /** Automated imports must never delete relations created or owned by the author. */
  allowAutoDeleteUserRelations: false,
  /** Local assets and author notes are strictly isolated from automated AI imports. */
  protectedLocalAssets: PROTECTED_LOCAL_ASSET_KEYS,
} as const;

export function isValueNonEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return false;
}

/**
 * Returns true if the field is author-owned (`USER`) and currently holds a non-empty value.
 * Stage 5 AI import must treat such fields as protected and route changes to proposals instead
 * of overwriting automatically.
 */
export function isProtectedAuthorField(
  value: unknown,
  provenance?: ProvenanceStatus
): boolean {
  return provenance === 'USER' && isValueNonEmpty(value);
}

/**
 * Returns false for any non-empty author-owned (`USER`) field so automated imports
 * can never silently overwrite the author's canon.
 */
export function canAutoOverwriteField(
  currentValue: unknown,
  currentProvenance?: ProvenanceStatus
): boolean {
  return !isProtectedAuthorField(currentValue, currentProvenance);
}

export function isProtectedLocalAssetKey(key: string): boolean {
  return (PROTECTED_LOCAL_ASSET_KEYS as readonly string[]).includes(key);
}

export function canAutoDeleteEntity(entity: WorldEntity): boolean {
  if (!AUTHOR_PROTECTION_RULES.allowAutoDeleteUserEntities) {
    const nameProv = getEntityFieldProvenance(entity, 'name');
    if (nameProv === 'USER') return false;
    const hasAnyUserCore = ENTITY_CORE_PROVENANCE_FIELDS.some(
      (field) => getEntityFieldProvenance(entity, field) === 'USER'
    );
    if (hasAnyUserCore) return false;
  }
  return false;
}

export function canAutoDeleteRelation(relation: WorldRelation): boolean {
  if (
    !AUTHOR_PROTECTION_RULES.allowAutoDeleteUserRelations &&
    relation.provenance === 'USER'
  ) {
    return false;
  }
  return false;
}

// ============================================================================
// Provenance Accessors
// ============================================================================

export function getEntityFieldProvenance(
  entity: WorldEntity,
  fieldKey: string
): ProvenanceStatus {
  if (fieldKey.startsWith('custom:')) {
    const code = fieldKey.slice('custom:'.length);
    return entity.customFields?.[code]?.provenance ?? 'USER';
  }
  return entity.fieldProvenance?.[fieldKey] ?? 'USER';
}

export function getEntityCustomFieldProvenance(
  entity: WorldEntity,
  fieldCode: string
): ProvenanceStatus {
  return entity.customFields?.[fieldCode]?.provenance ?? 'USER';
}

export function toggleAuthorVerificationStatus(
  current: ProvenanceStatus
): ProvenanceStatus {
  return current === 'UNVERIFIED' ? 'USER' : 'UNVERIFIED';
}

// ============================================================================
// Changelog Diff & Rollback Helpers
// ============================================================================

function normalizeComparable(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map((item) => normalizeComparable(item));
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = normalizeComparable((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function areFieldValuesEqual(a: unknown, b: unknown): boolean {
  return (
    JSON.stringify(normalizeComparable(a)) ===
    JSON.stringify(normalizeComparable(b))
  );
}

function cloneValue<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

const TRACKED_ENTITY_CORE_KEYS = [
  'name',
  'categoryCode',
  'subtypeCode',
  'parentId',
  'raceId',
  'speciesId',
  'sourceChapterId',
  'sourceQuote',
  'sourceNote',
  'summary',
  'description',
  'aliases',
  'tags',
  'knowledgePerspectives',
] as const;

function normalizeTrackedEntityValue(
  key: (typeof TRACKED_ENTITY_CORE_KEYS)[number],
  raw: unknown
): unknown {
  if (key === 'sourceQuote' || key === 'sourceNote') {
    return typeof raw === 'string' && raw.length > 0 ? raw : null;
  }
  return raw ?? null;
}

export function diffWorldEntities(
  prev: WorldEntity,
  next: WorldEntity,
  schema: WorldSchema,
  actor: ChangelogActor = 'USER',
  timestamp = new Date().toISOString()
): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  const targetLabel = next.name.trim() || prev.name.trim() || 'Без назви';

  for (const key of TRACKED_ENTITY_CORE_KEYS) {
    const oldVal = normalizeTrackedEntityValue(key, prev[key]);
    const newVal = normalizeTrackedEntityValue(key, next[key]);
    if (areFieldValuesEqual(oldVal, newVal)) continue;

    entries.push({
      id: createId('chg'),
      projectId: next.projectId,
      timestamp,
      targetType: 'entity',
      targetId: next.id,
      targetLabel,
      fieldKey: key,
      fieldLabel: ENTITY_FIELD_LABELS[key] ?? key,
      oldValue: cloneValue(oldVal),
      newValue: cloneValue(newVal),
      oldProvenance: getEntityFieldProvenance(prev, key),
      newProvenance: getEntityFieldProvenance(next, key),
      actor,
    });
  }

  const allCustomCodes = new Set<string>([
    ...Object.keys(prev.customFields ?? {}),
    ...Object.keys(next.customFields ?? {}),
  ]);

  for (const code of allCustomCodes) {
    const prevEntry = prev.customFields?.[code];
    const nextEntry = next.customFields?.[code];
    const oldVal = prevEntry?.value ?? null;
    const newVal = nextEntry?.value ?? null;
    if (areFieldValuesEqual(oldVal, newVal)) continue;

    const fieldDef = schema.fields.find((f) => f.code === code);
    entries.push({
      id: createId('chg'),
      projectId: next.projectId,
      timestamp,
      targetType: 'entity',
      targetId: next.id,
      targetLabel,
      fieldKey: `custom:${code}`,
      fieldLabel: fieldDef ? fieldDef.label : code,
      oldValue: cloneValue(oldVal),
      newValue: cloneValue(newVal),
      oldProvenance: prevEntry?.provenance ?? 'USER',
      newProvenance: nextEntry?.provenance ?? 'USER',
      actor,
    });
  }

  return entries;
}

const TRACKED_RELATION_KEYS = [
  'sourceEntityId',
  'targetEntityId',
  'relationTypeCode',
  'direction',
  'labelOverride',
  'description',
  'sourceChapterId',
  'sourceQuote',
  'knowledgePerspectives',
  'history',
] as const;

export function buildRelationTargetLabel(
  relation: WorldRelation,
  entities: WorldEntity[],
  schema: WorldSchema
): string {
  const srcName =
    entities.find((e) => e.id === relation.sourceEntityId)?.name ?? 'Сутність';
  const tgtName =
    entities.find((e) => e.id === relation.targetEntityId)?.name ?? 'Сутність';
  const label = getRelationDisplayLabel(relation, schema);
  const arrow = relation.direction === 'bidirectional' ? '↔' : '→';
  return `${srcName} ${arrow} ${tgtName} (${label})`;
}

export function diffWorldRelations(
  prev: WorldRelation,
  next: WorldRelation,
  entities: WorldEntity[],
  schema: WorldSchema,
  actor: ChangelogActor = 'USER',
  timestamp = new Date().toISOString()
): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  const targetLabel = buildRelationTargetLabel(next, entities, schema);

  for (const key of TRACKED_RELATION_KEYS) {
    const oldVal = prev[key] ?? null;
    const newVal = next[key] ?? null;
    if (areFieldValuesEqual(oldVal, newVal)) continue;

    const fieldKey = `relation:${key}`;
    entries.push({
      id: createId('chg'),
      projectId: next.projectId,
      timestamp,
      targetType: 'relation',
      targetId: next.id,
      targetLabel,
      fieldKey,
      fieldLabel: RELATION_FIELD_LABELS[fieldKey] ?? key,
      oldValue: cloneValue(oldVal),
      newValue: cloneValue(newVal),
      oldProvenance: prev.provenance,
      newProvenance: next.provenance,
      actor,
    });
  }

  return entries;
}

function formatFieldScopeLabel(field: WorldFieldDef, schema: WorldSchema): string {
  if (field.scope === 'shared') return 'Спільне для всіх';
  if (field.scope === 'category') {
    const catName = field.categoryCode
      ? getCategoryLabel(field.categoryCode, schema)
      : 'Категорія';
    return `Категорія: ${catName}`;
  }
  const catName = field.categoryCode
    ? getCategoryLabel(field.categoryCode, schema)
    : 'Категорія';
  const subName =
    getSubtypeLabel(field.subtypeCode, schema, field.categoryCode ?? undefined) ??
    field.subtypeCode ??
    'Підтип';
  return `Підтип: ${catName} → ${subName}`;
}

export function diffWorldSchemas(
  prevSchema: WorldSchema,
  nextSchema: WorldSchema,
  projectId: string,
  actor: ChangelogActor = 'USER',
  timestamp = new Date().toISOString()
): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  const pushSchemaEntry = (
    fieldKey: string,
    fieldLabel: string,
    oldValue: unknown,
    newValue: unknown
  ) => {
    entries.push({
      id: createId('chg'),
      projectId,
      timestamp,
      targetType: 'schema',
      targetId: 'world-schema',
      targetLabel: 'Схема світу',
      fieldKey,
      fieldLabel,
      oldValue: cloneValue(oldValue),
      newValue: cloneValue(newValue),
      actor,
    });
  };

  // 1. Categories
  const prevCats = new Map(prevSchema.categories.map((c) => [c.code, c]));
  for (const nextCat of nextSchema.categories) {
    const prevCat = prevCats.get(nextCat.code);
    if (!prevCat) {
      pushSchemaEntry(
        `schema:category:${nextCat.code}:created`,
        `Категорія «${nextCat.label}»`,
        null,
        nextCat.label
      );
      continue;
    }
    if (prevCat.label !== nextCat.label) {
      pushSchemaEntry(
        `schema:category:${nextCat.code}:label`,
        `Категорія «${nextCat.label}» (назва)`,
        prevCat.label,
        nextCat.label
      );
    }
    if (Boolean(prevCat.archived) !== Boolean(nextCat.archived)) {
      pushSchemaEntry(
        `schema:category:${nextCat.code}:archived`,
        `Категорія «${nextCat.label}» (статус)`,
        prevCat.archived ? 'В архіві' : 'Активна',
        nextCat.archived ? 'В архіві' : 'Активна'
      );
    }
  }

  // 2. Subtypes
  const prevSubs = new Map(
    prevSchema.subtypes.map((s) => [`${s.categoryCode}::${s.code}`, s])
  );
  for (const nextSub of nextSchema.subtypes) {
    const key = `${nextSub.categoryCode}::${nextSub.code}`;
    const prevSub = prevSubs.get(key);
    const catLabel = getCategoryLabel(nextSub.categoryCode, nextSchema);
    if (!prevSub) {
      pushSchemaEntry(
        `schema:subtype:${nextSub.categoryCode}:${nextSub.code}:created`,
        `Підтип «${nextSub.label}» (${catLabel})`,
        null,
        nextSub.label
      );
      continue;
    }
    if (prevSub.label !== nextSub.label) {
      pushSchemaEntry(
        `schema:subtype:${nextSub.categoryCode}:${nextSub.code}:label`,
        `Підтип «${nextSub.label}» (назва)`,
        prevSub.label,
        nextSub.label
      );
    }
    if ((prevSub.parentSubtypeCode ?? null) !== (nextSub.parentSubtypeCode ?? null)) {
      const oldParent = prevSub.parentSubtypeCode
        ? getSubtypeLabel(
            prevSub.parentSubtypeCode,
            prevSchema,
            prevSub.categoryCode
          ) ?? prevSub.parentSubtypeCode
        : null;
      const newParent = nextSub.parentSubtypeCode
        ? getSubtypeLabel(
            nextSub.parentSubtypeCode,
            nextSchema,
            nextSub.categoryCode
          ) ?? nextSub.parentSubtypeCode
        : null;
      pushSchemaEntry(
        `schema:subtype:${nextSub.categoryCode}:${nextSub.code}:parent`,
        `Підтип «${nextSub.label}» (батьківський підтип)`,
        oldParent,
        newParent
      );
    }
    if (Boolean(prevSub.archived) !== Boolean(nextSub.archived)) {
      pushSchemaEntry(
        `schema:subtype:${nextSub.categoryCode}:${nextSub.code}:archived`,
        `Підтип «${nextSub.label}» (статус)`,
        prevSub.archived ? 'В архіві' : 'Активний',
        nextSub.archived ? 'В архіві' : 'Активний'
      );
    }
  }

  // 3. Custom Fields
  const prevFields = new Map(prevSchema.fields.map((f) => [f.code, f]));
  for (const nextField of nextSchema.fields) {
    const prevField = prevFields.get(nextField.code);
    if (!prevField) {
      pushSchemaEntry(
        `schema:field:${nextField.code}:created`,
        `Поле «${nextField.label}»`,
        null,
        `${nextField.label} (${WORLD_FIELD_TYPE_LABELS[nextField.type]})`
      );
      continue;
    }
    if (prevField.label !== nextField.label) {
      pushSchemaEntry(
        `schema:field:${nextField.code}:label`,
        `Поле «${nextField.label}» (назва)`,
        prevField.label,
        nextField.label
      );
    }
    if (
      prevField.scope !== nextField.scope ||
      (prevField.categoryCode ?? null) !== (nextField.categoryCode ?? null) ||
      (prevField.subtypeCode ?? null) !== (nextField.subtypeCode ?? null)
    ) {
      pushSchemaEntry(
        `schema:field:${nextField.code}:scope`,
        `Поле «${nextField.label}» (область дії)`,
        formatFieldScopeLabel(prevField, prevSchema),
        formatFieldScopeLabel(nextField, nextSchema)
      );
    }
    if (!areFieldValuesEqual(prevField.options ?? [], nextField.options ?? [])) {
      pushSchemaEntry(
        `schema:field:${nextField.code}:options`,
        `Поле «${nextField.label}» (варіанти вибору)`,
        prevField.options ?? [],
        nextField.options ?? []
      );
    }
    if (Boolean(prevField.archived) !== Boolean(nextField.archived)) {
      pushSchemaEntry(
        `schema:field:${nextField.code}:archived`,
        `Поле «${nextField.label}» (статус)`,
        prevField.archived ? 'В архіві' : 'Активне',
        nextField.archived ? 'В архіві' : 'Активне'
      );
    }
  }

  // 4. Relation Types
  const prevRelTypes = new Map(prevSchema.relationTypes.map((rt) => [rt.code, rt]));
  for (const nextRt of nextSchema.relationTypes) {
    const prevRt = prevRelTypes.get(nextRt.code);
    if (!prevRt) {
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:created`,
        `Тип зв’язку «${nextRt.label}»`,
        null,
        `${nextRt.label} (${RELATION_DIRECTION_LABELS[nextRt.direction]})`
      );
      continue;
    }
    if (prevRt.label !== nextRt.label) {
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:label`,
        `Тип зв’язку «${nextRt.label}» (назва)`,
        prevRt.label,
        nextRt.label
      );
    }
    if ((prevRt.reverseLabel ?? '') !== (nextRt.reverseLabel ?? '')) {
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:reverseLabel`,
        `Тип зв’язку «${nextRt.label}» (зворотний підпис)`,
        prevRt.reverseLabel || null,
        nextRt.reverseLabel || null
      );
    }
    if (prevRt.direction !== nextRt.direction) {
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:direction`,
        `Тип зв’язку «${nextRt.label}» (напрямок)`,
        RELATION_DIRECTION_LABELS[prevRt.direction],
        RELATION_DIRECTION_LABELS[nextRt.direction]
      );
    }
    if (
      !areFieldValuesEqual(
        prevRt.allowedSourceCategories,
        nextRt.allowedSourceCategories
      ) ||
      !areFieldValuesEqual(
        prevRt.allowedTargetCategories,
        nextRt.allowedTargetCategories
      )
    ) {
      const formatAllowed = (src: string[], tgt: string[], s: WorldSchema) => {
        const srcText =
          src.length === 0
            ? 'Усі'
            : src.map((c) => getCategoryLabel(c, s)).join(', ');
        const tgtText =
          tgt.length === 0
            ? 'Усі'
            : tgt.map((c) => getCategoryLabel(c, s)).join(', ');
        return `${srcText} → ${tgtText}`;
      };
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:categories`,
        `Тип зв’язку «${nextRt.label}» (дозволені категорії)`,
        formatAllowed(
          prevRt.allowedSourceCategories,
          prevRt.allowedTargetCategories,
          prevSchema
        ),
        formatAllowed(
          nextRt.allowedSourceCategories,
          nextRt.allowedTargetCategories,
          nextSchema
        )
      );
    }
    if (Boolean(prevRt.archived) !== Boolean(nextRt.archived)) {
      pushSchemaEntry(
        `schema:relationType:${nextRt.code}:archived`,
        `Тип зв’язку «${nextRt.label}» (статус)`,
        prevRt.archived ? 'В архіві' : 'Активний',
        nextRt.archived ? 'В архіві' : 'Активний'
      );
    }
  }

  // 5. Registries: Races & Species
  const registryKinds = [
    { key: 'races' as const, noun: 'Раса / народ', activeWord: 'Активна' },
    { key: 'species' as const, noun: 'Вид / порода', activeWord: 'Активний' },
  ];

  for (const { key, noun, activeWord } of registryKinds) {
    const prevMap = new Map(prevSchema[key].map((item) => [item.id, item]));
    const nextMap = new Map(nextSchema[key].map((item) => [item.id, item]));

    for (const nextItem of nextSchema[key]) {
      const prevItem = prevMap.get(nextItem.id);
      if (!prevItem) {
        pushSchemaEntry(
          `schema:${key}:${nextItem.id}:created`,
          `${noun} «${nextItem.name}»`,
          null,
          nextItem.name
        );
        continue;
      }
      if (prevItem.name !== nextItem.name) {
        pushSchemaEntry(
          `schema:${key}:${nextItem.id}:name`,
          `${noun} «${nextItem.name}» (назва)`,
          prevItem.name,
          nextItem.name
        );
      }
      if ((prevItem.description ?? '') !== (nextItem.description ?? '')) {
        pushSchemaEntry(
          `schema:${key}:${nextItem.id}:description`,
          `${noun} «${nextItem.name}» (опис)`,
          prevItem.description || null,
          nextItem.description || null
        );
      }
      if (Boolean(prevItem.archived) !== Boolean(nextItem.archived)) {
        pushSchemaEntry(
          `schema:${key}:${nextItem.id}:archived`,
          `${noun} «${nextItem.name}» (статус)`,
          prevItem.archived ? 'В архіві' : activeWord,
          nextItem.archived ? 'В архіві' : activeWord
        );
      }
    }

    for (const prevItem of prevSchema[key]) {
      if (!nextMap.has(prevItem.id)) {
        pushSchemaEntry(
          `schema:${key}:${prevItem.id}:deleted`,
          `${noun} «${prevItem.name}» (видалення)`,
          prevItem.name,
          null
        );
      }
    }
  }

  return entries;
}

export function applyEntityFieldRollback(
  entity: WorldEntity,
  entry: ChangelogEntry,
  now = new Date().toISOString()
): { updated: WorldEntity; previousValue: unknown; previousProvenance: ProvenanceStatus } {
  const restoredProvenance: ProvenanceStatus = entry.oldProvenance ?? 'USER';

  if (entry.fieldKey.startsWith('custom:')) {
    const code = entry.fieldKey.slice('custom:'.length);
    const previousValue = cloneValue(entity.customFields?.[code]?.value ?? null);
    const previousProvenance = entity.customFields?.[code]?.provenance ?? 'USER';
    const nextCustom = { ...(entity.customFields ?? {}) };

    if (entry.oldValue === null || entry.oldValue === undefined) {
      delete nextCustom[code];
    } else {
      nextCustom[code] = {
        value: cloneValue(entry.oldValue as WorldFieldValue),
        provenance: restoredProvenance,
      };
    }

    const updated: WorldEntity = {
      ...entity,
      customFields: Object.keys(nextCustom).length > 0 ? nextCustom : undefined,
      version: Math.max(1, entity.version) + 1,
      updatedAt: now,
    };
    return { updated, previousValue, previousProvenance };
  }

  const key = entry.fieldKey;
  const previousValue = cloneValue(
    (entity as unknown as Record<string, unknown>)[key] ?? null
  );
  const previousProvenance = getEntityFieldProvenance(entity, key);
  const nextProvenanceMap: Record<string, ProvenanceStatus> = {
    ...(entity.fieldProvenance ?? {}),
    [key]: restoredProvenance,
  };

  const restored = cloneValue(entry.oldValue);
  const patched: WorldEntity = {
    ...entity,
    fieldProvenance: nextProvenanceMap,
    version: Math.max(1, entity.version) + 1,
    updatedAt: now,
  };

  switch (key) {
    case 'name':
      patched.name =
        typeof restored === 'string' && restored.trim()
          ? restored.trim()
          : 'Без назви';
      break;
    case 'categoryCode':
      if (typeof restored === 'string' && restored.trim()) {
        patched.categoryCode = restored.trim();
      }
      break;
    case 'subtypeCode':
      patched.subtypeCode = typeof restored === 'string' ? restored : null;
      break;
    case 'parentId':
      patched.parentId = typeof restored === 'string' ? restored : null;
      break;
    case 'raceId':
      patched.raceId = typeof restored === 'string' ? restored : null;
      break;
    case 'speciesId':
      patched.speciesId = typeof restored === 'string' ? restored : null;
      break;
    case 'sourceChapterId':
      patched.sourceChapterId =
        typeof restored === 'string' && restored.trim()
          ? restored.trim()
          : null;
      break;
    case 'sourceQuote':
      patched.sourceQuote = typeof restored === 'string' ? restored : undefined;
      break;
    case 'sourceNote':
      patched.sourceNote = typeof restored === 'string' ? restored : undefined;
      break;
    case 'summary':
      patched.summary = typeof restored === 'string' ? restored : '';
      break;
    case 'description':
      patched.description = typeof restored === 'string' ? restored : '';
      break;
    case 'aliases':
      patched.aliases = Array.isArray(restored)
        ? restored.filter((item): item is string => typeof item === 'string')
        : [];
      break;
    case 'tags':
      patched.tags = Array.isArray(restored)
        ? restored.filter((item): item is string => typeof item === 'string')
        : [];
      break;
    case 'knowledgePerspectives':
      patched.knowledgePerspectives = Array.isArray(restored)
        ? (restored as KnowledgePerspective[])
        : ['author'];
      break;
    default:
      break;
  }

  return { updated: patched, previousValue, previousProvenance };
}

export function applyRelationFieldRollback(
  relation: WorldRelation,
  entry: ChangelogEntry,
  now = new Date().toISOString()
): { updated: WorldRelation; previousValue: unknown; previousProvenance: ProvenanceStatus } {
  const key = entry.fieldKey.startsWith('relation:')
    ? entry.fieldKey.slice('relation:'.length)
    : entry.fieldKey;
  const previousValue = cloneValue(
    (relation as unknown as Record<string, unknown>)[key] ?? null
  );
  const previousProvenance = relation.provenance;
  const restored = cloneValue(entry.oldValue);

  const patched: WorldRelation = {
    ...relation,
    provenance: entry.oldProvenance ?? relation.provenance,
    version: Math.max(1, relation.version) + 1,
    updatedAt: now,
  };

  switch (key) {
    case 'sourceEntityId':
      if (typeof restored === 'string' && restored.trim()) {
        patched.sourceEntityId = restored;
      }
      break;
    case 'targetEntityId':
      if (typeof restored === 'string' && restored.trim()) {
        patched.targetEntityId = restored;
      }
      break;
    case 'relationTypeCode':
      if (typeof restored === 'string' && restored.trim()) {
        patched.relationTypeCode = restored;
      }
      break;
    case 'direction':
      if (restored === 'directed' || restored === 'bidirectional') {
        patched.direction = restored as RelationDirection;
      }
      break;
    case 'labelOverride':
      patched.labelOverride =
        typeof restored === 'string' && restored.trim() ? restored : undefined;
      break;
    case 'description':
      patched.description = typeof restored === 'string' ? restored : '';
      break;
    case 'sourceChapterId':
      patched.sourceChapterId = typeof restored === 'string' ? restored : null;
      break;
    case 'sourceQuote':
      patched.sourceQuote =
        typeof restored === 'string' && restored.trim() ? restored : undefined;
      break;
    case 'knowledgePerspectives':
      patched.knowledgePerspectives = Array.isArray(restored)
        ? (restored as KnowledgePerspective[])
        : ['author'];
      break;
    case 'history':
      patched.history = Array.isArray(restored)
        ? (restored as RelationHistoryEntry[])
        : [];
      break;
    default:
      break;
  }

  return { updated: patched, previousValue, previousProvenance };
}

export interface ChangelogFormatContext {
  schema: WorldSchema;
  entities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  lang?: 'uk' | 'en';
}

export function formatChangelogValue(
  fieldKey: string,
  value: unknown,
  ctx?: ChangelogFormatContext,
  langOverride?: 'uk' | 'en'
): string {
  const lang = langOverride ?? ctx?.lang ?? 'uk';
  const emptyStr = lang === 'en' ? '— (empty)' : '— (порожньо)';

  if (value === null || value === undefined) return emptyStr;

  if (typeof value === 'boolean') {
    return value ? (lang === 'en' ? 'Yes' : 'Так') : lang === 'en' ? 'No' : 'Ні';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : emptyStr;
  }

  if (typeof value === 'string') {
    if (!value.trim()) return emptyStr;
    if (ctx) {
      if (fieldKey === 'categoryCode') {
        return getCategoryLabel(value, ctx.schema, lang);
      }
      if (fieldKey === 'subtypeCode') {
        return getSubtypeLabel(value, ctx.schema, undefined, lang) ?? value;
      }
      if (
        fieldKey === 'parentId' ||
        fieldKey === 'relation:sourceEntityId' ||
        fieldKey === 'relation:targetEntityId'
      ) {
        return ctx.entities.find((e) => e.id === value)?.name ?? value;
      }
      if (fieldKey === 'raceId') {
        return ctx.schema.races.find((r) => r.id === value)?.name ?? value;
      }
      if (fieldKey === 'speciesId') {
        return ctx.schema.species.find((s) => s.id === value)?.name ?? value;
      }
      if (fieldKey === 'relation:relationTypeCode') {
        const rt = getRelationTypeDef(value, ctx.schema);
        return rt
          ? getRelationDisplayLabel(
              {
                id: '',
                projectId: '',
                sourceEntityId: '',
                targetEntityId: '',
                relationTypeCode: value,
                direction: rt.direction,
                description: '',
                knowledgePerspectives: ['author'],
                history: [],
                provenance: 'USER',
                version: 1,
                createdAt: '',
                updatedAt: '',
              },
              ctx.schema,
              undefined,
              lang
            )
          : value;
      }
      if (fieldKey === 'relation:direction') {
        if (value === 'directed') {
          return lang === 'en' ? 'Directed (A → B)' : 'Спрямований (A → B)';
        }
        if (value === 'bidirectional') {
          return lang === 'en' ? 'Bidirectional (A ↔ B)' : 'Двосторонній (A ↔ B)';
        }
        return (
          RELATION_DIRECTION_LABELS[value as RelationDirection] ?? value
        );
      }
      if (
        fieldKey === 'sourceChapterId' ||
        fieldKey === 'relation:sourceChapterId'
      ) {
        return ctx.chaptersMeta.find((c) => c.id === value)?.title ?? value;
      }
    }
    return value;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return emptyStr;
    if (
      fieldKey === 'knowledgePerspectives' ||
      fieldKey === 'relation:knowledgePerspectives'
    ) {
      const kpMap: Record<KnowledgePerspective, { uk: string; en: string }> = {
        author: { uk: 'Знає автор', en: 'Author Knows' },
        reader: { uk: 'Знає читач', en: 'Reader Knows' },
        character: { uk: 'Знають персонажі', en: 'Characters Know' },
      };
      return value
        .map(
          (item) =>
            kpMap[item as KnowledgePerspective]?.[lang] ??
            KNOWLEDGE_PERSPECTIVE_LABELS[item as KnowledgePerspective] ??
            String(item)
        )
        .join(', ');
    }
    if (fieldKey === 'relation:history') {
      const items = value as RelationHistoryEntry[];
      return items
        .map((entry, idx) => `${idx + 1}. ${entry.note}`)
        .join('\n');
    }
    return value.map((item) => String(item)).join(', ');
  }

  return formatFieldValueForDisplay(value as WorldFieldValue, lang);
}
