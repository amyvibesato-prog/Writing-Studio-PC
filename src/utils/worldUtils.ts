import {
  createDefaultWorldSchema,
  LOCATION_SUBTYPES,
  SYSTEM_RELATION_TYPES,
  SYSTEM_WORLD_CATEGORIES,
  WORLD_FIELD_TYPE_ORDER,
  type InterfaceLanguage,
  type RelationDirection,
  type RelationTypeDef,
  type WorldCategoryDef,
  type WorldCustomFieldEntry,
  type WorldEntity,
  type WorldFieldDef,
  type WorldFieldScope,
  type WorldFieldType,
  type WorldFieldValue,
  type WorldRegistryItem,
  type WorldRelation,
  type WorldSchema,
  type WorldSubtypeDef,
} from '../types/models';
import {
  getLocalizedCategoryLabel,
  getLocalizedRelationDisplayLabel,
  getLocalizedSubtypeLabel,
} from '../i18n/taxonomy';

export const MAX_ENTITY_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

const VALID_FIELD_TYPES = new Set<WorldFieldType>(WORLD_FIELD_TYPE_ORDER);
const VALID_FIELD_SCOPES = new Set<WorldFieldScope>([
  'shared',
  'category',
  'subtype',
]);

// ============================================================================
// Stable Immutable Code Generation (Ukrainian-friendly transliteration)
// ============================================================================

const UK_TRANSLIT_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'ye',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'yi',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: 'yu',
  я: 'ya',
  ё: 'yo',
  ъ: '',
  ы: 'y',
  э: 'e',
};

function slugifyCodeBase(label: string): string {
  const lower = label.trim().toLowerCase();
  let translit = '';
  for (const ch of lower) {
    if (ch in UK_TRANSLIT_MAP) {
      translit += UK_TRANSLIT_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      translit += ch;
    } else {
      translit += '_';
    }
  }
  return translit
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24)
    .toUpperCase();
}

export function generateStableSchemaCode(
  prefix: string,
  label: string,
  existingCodes: Set<string>
): string {
  const baseSlug = slugifyCodeBase(label);
  const shortRand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const base = baseSlug ? `${prefix}_${baseSlug}` : `${prefix}_${shortRand}`;

  if (!existingCodes.has(base)) {
    return base;
  }

  let idx = 2;
  while (existingCodes.has(`${base}_${idx}`)) {
    idx += 1;
  }
  return `${base}_${idx}`;
}

// ============================================================================
// World Schema Normalization (100% Backward Compatible with Stage 1 & 2A)
// ============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeWorldSchema(raw: unknown): WorldSchema {
  const base = createDefaultWorldSchema();
  if (!isRecord(raw)) {
    return base;
  }

  // 1. Categories: always preserve the 11 system categories (non-archivable) + custom categories
  const systemCatMap = new Map(
    SYSTEM_WORLD_CATEGORIES.map((c) => [c.code, { ...c }])
  );
  const customCategories: WorldCategoryDef[] = [];
  const seenCustomCatCodes = new Set<string>();

  if (Array.isArray(raw.categories)) {
    for (let i = 0; i < raw.categories.length; i++) {
      const item = raw.categories[i];
      if (!isRecord(item) || typeof item.code !== 'string') continue;
      const code = item.code.trim();
      if (!code) continue;

      if (systemCatMap.has(code)) {
        const sys = systemCatMap.get(code)!;
        // Preserve author display label override if valid, while keeping isSystem=true and archived=false
        if (typeof item.label === 'string' && item.label.trim()) {
          sys.label = item.label.trim();
        }
        if (typeof item.order === 'number' && Number.isFinite(item.order)) {
          sys.order = item.order;
        }
        sys.isSystem = true;
        sys.archived = false;
      } else if (!seenCustomCatCodes.has(code)) {
        const label =
          typeof item.label === 'string' && item.label.trim()
            ? item.label.trim()
            : code;
        seenCustomCatCodes.add(code);
        customCategories.push({
          code,
          label,
          isSystem: false,
          order:
            typeof item.order === 'number' && Number.isFinite(item.order)
              ? item.order
              : SYSTEM_WORLD_CATEGORIES.length + customCategories.length,
          archived: Boolean(item.archived),
        });
      }
    }
  }

  const categories = [
    ...Array.from(systemCatMap.values()),
    ...customCategories,
  ].sort((a, b) => a.order - b.order);

  const validCategoryCodes = new Set(categories.map((c) => c.code));

  // 2. Subtypes: always preserve 6 built-in LOCATION subtypes + custom multi-level subtypes
  const systemSubMap = new Map(
    LOCATION_SUBTYPES.map((s) => [`${s.categoryCode}::${s.code}`, { ...s }])
  );
  const customSubtypes: WorldSubtypeDef[] = [];
  const seenCustomSubKeys = new Set<string>();

  if (Array.isArray(raw.subtypes)) {
    for (let i = 0; i < raw.subtypes.length; i++) {
      const item = raw.subtypes[i];
      if (
        !isRecord(item) ||
        typeof item.code !== 'string' ||
        typeof item.categoryCode !== 'string'
      ) {
        continue;
      }
      const code = item.code.trim();
      const categoryCode = item.categoryCode.trim();
      if (!code || !categoryCode || !validCategoryCodes.has(categoryCode)) {
        continue;
      }

      const key = `${categoryCode}::${code}`;
      const parentSubtypeCode =
        typeof item.parentSubtypeCode === 'string' &&
        item.parentSubtypeCode.trim()
          ? item.parentSubtypeCode.trim()
          : null;

      if (systemSubMap.has(key)) {
        const sys = systemSubMap.get(key)!;
        if (typeof item.label === 'string' && item.label.trim()) {
          sys.label = item.label.trim();
        }
        if (typeof item.order === 'number' && Number.isFinite(item.order)) {
          sys.order = item.order;
        }
        sys.parentSubtypeCode = parentSubtypeCode;
        sys.isSystem = true;
        sys.archived = false;
      } else if (!seenCustomSubKeys.has(key)) {
        const label =
          typeof item.label === 'string' && item.label.trim()
            ? item.label.trim()
            : code;
        seenCustomSubKeys.add(key);
        customSubtypes.push({
          code,
          categoryCode,
          label,
          isSystem: false,
          order:
            typeof item.order === 'number' && Number.isFinite(item.order)
              ? item.order
              : LOCATION_SUBTYPES.length + customSubtypes.length,
          parentSubtypeCode,
          archived: Boolean(item.archived),
        });
      }
    }
  }

  const subtypes = [
    ...Array.from(systemSubMap.values()),
    ...customSubtypes,
  ].sort((a, b) => a.order - b.order);

  // Sanitize parentSubtypeCode chains to guarantee zero cycles or dangling refs
  for (const sub of subtypes) {
    if (
      sub.parentSubtypeCode &&
      !isValidParentSubtypeAssignment(
        sub.categoryCode,
        sub.code,
        sub.parentSubtypeCode,
        subtypes
      )
    ) {
      sub.parentSubtypeCode = null;
    }
  }

  // 3. Custom Fields
  const fields: WorldFieldDef[] = [];
  const seenFieldCodes = new Set<string>();
  if (Array.isArray(raw.fields)) {
    for (let i = 0; i < raw.fields.length; i++) {
      const item = raw.fields[i];
      if (!isRecord(item) || typeof item.code !== 'string') continue;
      const code = item.code.trim();
      if (!code || seenFieldCodes.has(code)) continue;

      const label =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : code;
      const type: WorldFieldType =
        typeof item.type === 'string' &&
        VALID_FIELD_TYPES.has(item.type as WorldFieldType)
          ? (item.type as WorldFieldType)
          : 'text';
      const scope: WorldFieldScope =
        typeof item.scope === 'string' &&
        VALID_FIELD_SCOPES.has(item.scope as WorldFieldScope)
          ? (item.scope as WorldFieldScope)
          : 'shared';

      const categoryCode =
        scope !== 'shared' &&
        typeof item.categoryCode === 'string' &&
        validCategoryCodes.has(item.categoryCode.trim())
          ? item.categoryCode.trim()
          : null;

      const rawSubtypeCode =
        typeof item.subtypeCode === 'string' ? item.subtypeCode.trim() : null;
      const subtypeCode =
        scope === 'subtype' &&
        categoryCode &&
        rawSubtypeCode &&
        subtypes.some(
          (s) => s.categoryCode === categoryCode && s.code === rawSubtypeCode
        )
          ? rawSubtypeCode
          : null;

      const options = Array.isArray(item.options)
        ? Array.from(
            new Set(
              item.options
                .filter((o): o is string => typeof o === 'string')
                .map((o) => o.trim())
                .filter(Boolean)
            )
          )
        : undefined;

      seenFieldCodes.add(code);
      fields.push({
        code,
        label,
        type,
        scope:
          scope === 'subtype' && !subtypeCode
            ? categoryCode
              ? 'category'
              : 'shared'
            : scope === 'category' && !categoryCode
            ? 'shared'
            : scope,
        categoryCode: scope === 'shared' ? null : categoryCode,
        subtypeCode: scope === 'subtype' ? subtypeCode : null,
        options:
          type === 'select' || type === 'multiselect' ? options ?? [] : undefined,
        placeholder:
          typeof item.placeholder === 'string' && item.placeholder.trim()
            ? item.placeholder.trim()
            : undefined,
        order:
          typeof item.order === 'number' && Number.isFinite(item.order)
            ? item.order
            : fields.length,
        archived: Boolean(item.archived),
      });
    }
  }
  fields.sort((a, b) => a.order - b.order);

  // 4. Registries (races & species)
  const normalizeRegistry = (list: unknown): WorldRegistryItem[] => {
    if (!Array.isArray(list)) return [];
    const items: WorldRegistryItem[] = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!isRecord(item)) continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `reg_${i + 1}`;
      if (seenIds.has(id)) continue;
      const name =
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : null;
      if (!name) continue;
      seenIds.add(id);
      items.push({
        id,
        code:
          typeof item.code === 'string' && item.code.trim()
            ? item.code.trim()
            : id.toUpperCase(),
        name,
        description:
          typeof item.description === 'string' ? item.description : '',
        archived: Boolean(item.archived),
      });
    }
    return items;
  };

  // 5. Relation Types (always preserve the 8 built-in system types + custom types)
  const systemRelMap = new Map<string, RelationTypeDef>(
    SYSTEM_RELATION_TYPES.map((rt) => [
      rt.code,
      {
        ...rt,
        allowedSourceCategories: [...rt.allowedSourceCategories],
        allowedTargetCategories: [...rt.allowedTargetCategories],
      },
    ])
  );
  const customRelationTypes: RelationTypeDef[] = [];
  const seenCustomRelCodes = new Set<string>();

  if (Array.isArray(raw.relationTypes)) {
    for (let i = 0; i < raw.relationTypes.length; i++) {
      const item = raw.relationTypes[i];
      if (!isRecord(item) || typeof item.code !== 'string') continue;
      const code = item.code.trim();
      if (!code || systemRelMap.has(code) || seenCustomRelCodes.has(code)) {
        continue;
      }

      const label =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : code;
      const reverseLabel =
        typeof item.reverseLabel === 'string' && item.reverseLabel.trim()
          ? item.reverseLabel.trim()
          : undefined;
      const direction: RelationDirection =
        item.direction === 'directed' || item.direction === 'bidirectional'
          ? item.direction
          : 'directed';

      const sanitizeAllowed = (arr: unknown): string[] => {
        if (!Array.isArray(arr)) return [];
        return Array.from(
          new Set(
            arr
              .filter((c): c is string => typeof c === 'string')
              .map((c) => c.trim())
              .filter((c) => validCategoryCodes.has(c))
          )
        );
      };

      seenCustomRelCodes.add(code);
      customRelationTypes.push({
        code,
        label,
        reverseLabel: direction === 'directed' ? reverseLabel : undefined,
        direction,
        allowedSourceCategories: sanitizeAllowed(item.allowedSourceCategories),
        allowedTargetCategories: sanitizeAllowed(item.allowedTargetCategories),
        isSystem: false,
        archived: Boolean(item.archived),
      });
    }
  }

  const relationTypes: RelationTypeDef[] = [
    ...Array.from(systemRelMap.values()),
    ...customRelationTypes,
  ];

  return {
    schemaVersion: 2,
    categories,
    subtypes,
    fields,
    races: normalizeRegistry(raw.races),
    species: normalizeRegistry(raw.species),
    relationTypes,
    updatedAt:
      typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
  };
}

// ============================================================================
// Labels & Ordered Lists
// ============================================================================

export function getCategoryLabel(
  categoryCode: string,
  schema?: WorldSchema | null,
  lang: InterfaceLanguage = 'uk'
): string {
  return getLocalizedCategoryLabel(categoryCode, schema ?? undefined, lang);
}

export function getSubtypeLabel(
  subtypeCode: string | null | undefined,
  schema?: WorldSchema | null,
  categoryCode?: string,
  lang: InterfaceLanguage = 'uk'
): string | null {
  return getLocalizedSubtypeLabel(
    subtypeCode,
    schema ?? undefined,
    categoryCode,
    lang
  );
}

export function getSubtypesForCategory(
  categoryCode: string,
  schema?: WorldSchema | null,
  includeArchived = false
): WorldSubtypeDef[] {
  const list = schema?.subtypes ?? LOCATION_SUBTYPES;
  return list
    .filter(
      (s) =>
        s.categoryCode === categoryCode && (includeArchived || !s.archived)
    )
    .sort((a, b) => a.order - b.order);
}

export function getOrderedCategories(
  schema?: WorldSchema | null,
  includeArchived = false
): WorldCategoryDef[] {
  const list = schema?.categories ?? SYSTEM_WORLD_CATEGORIES;
  return [...list]
    .filter((c) => includeArchived || !c.archived)
    .sort((a, b) => a.order - b.order);
}

// ============================================================================
// Multi-Level Subtype Hierarchy & Cycle Prevention
// ============================================================================

export function getSubtypeDescendantCodes(
  categoryCode: string,
  subtypeCode: string,
  subtypes: WorldSubtypeDef[]
): Set<string> {
  const catSubtypes = subtypes.filter((s) => s.categoryCode === categoryCode);
  const childrenByParent = new Map<string, string[]>();
  for (const s of catSubtypes) {
    if (!s.parentSubtypeCode) continue;
    const arr = childrenByParent.get(s.parentSubtypeCode);
    if (arr) {
      arr.push(s.code);
    } else {
      childrenByParent.set(s.parentSubtypeCode, [s.code]);
    }
  }

  const descendants = new Set<string>();
  const queue = [subtypeCode];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const kids = childrenByParent.get(curr);
    if (!kids) continue;
    for (const k of kids) {
      if (!descendants.has(k) && k !== subtypeCode) {
        descendants.add(k);
        queue.push(k);
      }
    }
  }
  return descendants;
}

export function isValidParentSubtypeAssignment(
  categoryCode: string,
  subtypeCode: string,
  candidateParentCode: string | null,
  subtypes: WorldSubtypeDef[]
): boolean {
  if (!candidateParentCode) return true;
  if (candidateParentCode === subtypeCode) return false;
  const target = subtypes.find(
    (s) => s.categoryCode === categoryCode && s.code === candidateParentCode
  );
  if (!target) return false;
  const descendants = getSubtypeDescendantCodes(
    categoryCode,
    subtypeCode,
    subtypes
  );
  return !descendants.has(candidateParentCode);
}

export function getValidParentSubtypeCandidates(
  categoryCode: string,
  subtypeCode: string | null,
  subtypes: WorldSubtypeDef[]
): WorldSubtypeDef[] {
  const forbidden = new Set<string>();
  if (subtypeCode) {
    forbidden.add(subtypeCode);
    for (const desc of getSubtypeDescendantCodes(
      categoryCode,
      subtypeCode,
      subtypes
    )) {
      forbidden.add(desc);
    }
  }

  return flattenSubtypeTree(categoryCode, subtypes, false)
    .map((node) => node.subtype)
    .filter((s) => !forbidden.has(s.code));
}

export function getSubtypeAncestorCodes(
  categoryCode: string,
  subtypeCode: string | null | undefined,
  subtypes: WorldSubtypeDef[]
): string[] {
  if (!subtypeCode) return [];
  const byCode = new Map(
    subtypes
      .filter((s) => s.categoryCode === categoryCode)
      .map((s) => [s.code, s])
  );
  const ancestors: string[] = [];
  const visited = new Set<string>([subtypeCode]);
  let curr = byCode.get(subtypeCode)?.parentSubtypeCode ?? null;

  while (curr && !visited.has(curr)) {
    visited.add(curr);
    const parent = byCode.get(curr);
    if (!parent) break;
    ancestors.unshift(parent.code);
    curr = parent.parentSubtypeCode ?? null;
  }
  return ancestors;
}

export interface FlattenedSubtypeNode {
  subtype: WorldSubtypeDef;
  depth: number;
}

export function flattenSubtypeTree(
  categoryCode: string,
  subtypes: WorldSubtypeDef[],
  includeArchived = false
): FlattenedSubtypeNode[] {
  const scoped = subtypes
    .filter(
      (s) =>
        s.categoryCode === categoryCode && (includeArchived || !s.archived)
    )
    .sort((a, b) => a.order - b.order);

  const validCodes = new Set(scoped.map((s) => s.code));
  const childrenMap = new Map<string | null, WorldSubtypeDef[]>();

  for (const s of scoped) {
    const parentKey =
      s.parentSubtypeCode && validCodes.has(s.parentSubtypeCode)
        ? s.parentSubtypeCode
        : null;
    const list = childrenMap.get(parentKey);
    if (list) {
      list.push(s);
    } else {
      childrenMap.set(parentKey, [s]);
    }
  }

  const result: FlattenedSubtypeNode[] = [];
  const visited = new Set<string>();

  const walk = (parentKey: string | null, depth: number) => {
    const nodes = childrenMap.get(parentKey) ?? [];
    for (const node of nodes) {
      if (visited.has(node.code)) continue;
      visited.add(node.code);
      result.push({ subtype: node, depth });
      walk(node.code, depth + 1);
    }
  };

  walk(null, 0);

  // Fallback for any disconnected nodes
  for (const node of scoped) {
    if (!visited.has(node.code)) {
      result.push({ subtype: node, depth: 0 });
    }
  }

  return result;
}

export function formatIndentedSubtypeLabel(
  label: string,
  depth: number
): string {
  if (depth <= 0) return label;
  return `${'— '.repeat(depth)}${label}`;
}

// ============================================================================
// Entity Parent Hierarchy & Cycle Prevention
// ============================================================================

export function getDescendantIds(
  entityId: string,
  entities: WorldEntity[]
): Set<string> {
  const descendants = new Set<string>();
  const childrenByParent = new Map<string, string[]>();

  for (const entity of entities) {
    if (!entity.parentId) continue;
    const list = childrenByParent.get(entity.parentId);
    if (list) {
      list.push(entity.id);
    } else {
      childrenByParent.set(entity.parentId, [entity.id]);
    }
  }

  const queue: string[] = [entityId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenByParent.get(current);
    if (!children) continue;
    for (const childId of children) {
      if (!descendants.has(childId) && childId !== entityId) {
        descendants.add(childId);
        queue.push(childId);
      }
    }
  }

  return descendants;
}

export function getValidParentCandidates(
  entity: WorldEntity,
  entities: WorldEntity[]
): WorldEntity[] {
  const forbidden = getDescendantIds(entity.id, entities);
  forbidden.add(entity.id);

  return entities
    .filter(
      (candidate) =>
        candidate.categoryCode === entity.categoryCode &&
        !forbidden.has(candidate.id)
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export function isValidParentAssignment(
  entityId: string,
  categoryCode: string,
  candidateParentId: string | null,
  entities: WorldEntity[]
): boolean {
  if (!candidateParentId) return true;
  if (candidateParentId === entityId) return false;
  const target = entities.find((e) => e.id === candidateParentId);
  if (!target || target.categoryCode !== categoryCode) return false;
  const descendants = getDescendantIds(entityId, entities);
  return !descendants.has(candidateParentId);
}

export function getDirectChildren(
  entityId: string,
  entities: WorldEntity[]
): WorldEntity[] {
  return entities
    .filter((e) => e.parentId === entityId)
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export function getAncestorChain(
  entity: WorldEntity,
  entitiesById: Map<string, WorldEntity>
): WorldEntity[] {
  const chain: WorldEntity[] = [];
  const visited = new Set<string>([entity.id]);
  let currentParentId = entity.parentId;

  while (currentParentId && !visited.has(currentParentId)) {
    visited.add(currentParentId);
    const parent = entitiesById.get(currentParentId);
    if (!parent) break;
    chain.unshift(parent);
    currentParentId = parent.parentId;
  }

  return chain;
}

// ============================================================================
// Custom Fields Resolution & Zero Data Loss Helpers
// ============================================================================

export function isNonEmptyFieldValue(value: WorldFieldValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length > 0;
  return false;
}

export function formatFieldValueForDisplay(
  value: WorldFieldValue,
  lang: InterfaceLanguage = 'uk'
): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') {
    return value ? (lang === 'en' ? 'Yes' : 'Так') : lang === 'en' ? 'No' : 'Ні';
  }
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.join(', ');
  return value;
}

export function getApplicableFieldsForEntity(
  entity: WorldEntity,
  schema: WorldSchema
): WorldFieldDef[] {
  const matchingSubtypeCodes = new Set<string>();
  if (entity.subtypeCode) {
    matchingSubtypeCodes.add(entity.subtypeCode);
    for (const anc of getSubtypeAncestorCodes(
      entity.categoryCode,
      entity.subtypeCode,
      schema.subtypes
    )) {
      matchingSubtypeCodes.add(anc);
    }
  }

  const scopeWeight: Record<WorldFieldScope, number> = {
    shared: 0,
    category: 1,
    subtype: 2,
  };

  return schema.fields
    .filter((f) => {
      if (f.archived) return false;
      if (f.scope === 'shared') return true;
      if (f.scope === 'category') {
        return f.categoryCode === entity.categoryCode;
      }
      if (f.scope === 'subtype') {
        return (
          f.categoryCode === entity.categoryCode &&
          Boolean(f.subtypeCode) &&
          matchingSubtypeCodes.has(f.subtypeCode!)
        );
      }
      return false;
    })
    .sort((a, b) => {
      const diff = scopeWeight[a.scope] - scopeWeight[b.scope];
      return diff !== 0 ? diff : a.order - b.order;
    });
}

export interface ArchivedFieldEntryView {
  code: string;
  label: string;
  reason: 'archived' | 'moved';
  entry: WorldCustomFieldEntry;
}

export function getArchivedOrOrphanedFieldEntries(
  entity: WorldEntity,
  schema: WorldSchema
): ArchivedFieldEntryView[] {
  if (!entity.customFields) return [];
  const activeCodes = new Set(
    getApplicableFieldsForEntity(entity, schema).map((f) => f.code)
  );
  const fieldsByCode = new Map(schema.fields.map((f) => [f.code, f]));

  const result: ArchivedFieldEntryView[] = [];
  for (const [code, entry] of Object.entries(entity.customFields)) {
    if (activeCodes.has(code)) continue;
    if (!entry || !isNonEmptyFieldValue(entry.value)) continue;
    const def = fieldsByCode.get(code);
    result.push({
      code,
      label: def?.label ?? code,
      reason: def && !def.archived ? 'moved' : 'archived',
    entry,
    });
  }
  return result;
}

export function extractSearchableCustomText(
  entity: WorldEntity,
  schema: WorldSchema
): string {
  const chunks: string[] = [];

  if (entity.raceId) {
    const race = schema.races.find((r) => r.id === entity.raceId);
    if (race) chunks.push(race.name);
  }
  if (entity.speciesId) {
    const sp = schema.species.find((s) => s.id === entity.speciesId);
    if (sp) chunks.push(sp.name);
  }
  if (entity.customFields) {
    for (const entry of Object.values(entity.customFields)) {
      if (!entry || entry.value === null || entry.value === undefined) continue;
      if (typeof entry.value === 'string') {
        chunks.push(entry.value);
      } else if (typeof entry.value === 'number') {
        chunks.push(String(entry.value));
      } else if (Array.isArray(entry.value)) {
        chunks.push(entry.value.join(' '));
      }
    }
  }

  return chunks.join(' ').toLowerCase();
}

// ============================================================================
// List Parsing & Local Image Validation
// ============================================================================

export function parseCommaSeparatedList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export function formatCommaSeparatedList(items: string[]): string {
  return items.join(', ');
}

export function parseSelectOptionsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\n,]/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export async function readLocalEntityImage(
  file: File,
  lang: InterfaceLanguage = 'uk'
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase());
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.test(file.name);

  if (!hasValidMime && !hasValidExt) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Unsupported image format. Please choose a .png, .jpg, .jpeg, or .webp file.'
          : 'Непідтримуваний формат зображення. Оберіть файл .png, .jpg, .jpeg або .webp.',
    };
  }

  if (file.size > MAX_ENTITY_IMAGE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      error:
        lang === 'en'
          ? `Image is too large (${sizeMb} MB). Maximum allowed size is 2 MB.`
          : `Зображення завелике (${sizeMb} МБ). Максимально допустимий розмір — 2 МБ.`,
    };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (
        typeof reader.result === 'string' &&
        reader.result.startsWith('data:image/')
      ) {
        resolve({ ok: true, dataUrl: reader.result });
      } else {
        resolve({
          ok: false,
          error:
            lang === 'en'
              ? 'Could not read the selected image.'
              : 'Не вдалося прочитати вибране зображення.',
        });
      }
    };
    reader.onerror = () => {
      resolve({
        ok: false,
        error:
          lang === 'en'
            ? 'Error reading local image file.'
            : 'Помилка читання локального файлу зображення.',
      });
    };
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// Stage 3: World Relations Helpers
// ============================================================================

export function getRelationTypeDef(
  code: string,
  schema?: WorldSchema | null
): RelationTypeDef | null {
  const fromSchema = schema?.relationTypes.find((rt) => rt.code === code);
  if (fromSchema) return fromSchema;
  return SYSTEM_RELATION_TYPES.find((rt) => rt.code === code) ?? null;
}

export function getOrderedRelationTypes(
  schema?: WorldSchema | null,
  includeArchived = false
): RelationTypeDef[] {
  const list = schema?.relationTypes ?? SYSTEM_RELATION_TYPES;
  return list.filter((rt) => includeArchived || !rt.archived);
}

export function getRelationDisplayLabel(
  relation: WorldRelation,
  schema?: WorldSchema | null,
  perspectiveEntityId?: string,
  lang: InterfaceLanguage = 'uk'
): string {
  return getLocalizedRelationDisplayLabel(
    relation,
    schema ?? undefined,
    perspectiveEntityId,
    lang
  );
}

export function isCategoryAllowedForRelation(
  categoryCode: string,
  allowedCategories: string[]
): boolean {
  return (
    allowedCategories.length === 0 || allowedCategories.includes(categoryCode)
  );
}

export function getValidSourceEntitiesForRelationType(
  typeDef: RelationTypeDef | null | undefined,
  entities: WorldEntity[],
  includeEntityId?: string | null
): WorldEntity[] {
  const allowed = typeDef?.allowedSourceCategories ?? [];
  return entities
    .filter(
      (e) =>
        e.id === includeEntityId ||
        isCategoryAllowedForRelation(e.categoryCode, allowed)
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export function getValidTargetEntitiesForRelationType(
  typeDef: RelationTypeDef | null | undefined,
  entities: WorldEntity[],
  excludeEntityId?: string | null,
  includeEntityId?: string | null
): WorldEntity[] {
  const allowed = typeDef?.allowedTargetCategories ?? [];
  return entities
    .filter(
      (e) =>
        e.id !== excludeEntityId &&
        (e.id === includeEntityId ||
          isCategoryAllowedForRelation(e.categoryCode, allowed))
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export function isRelationLinkedToChapter(
  relation: WorldRelation,
  chapterId: string
): boolean {
  if (!chapterId) return false;
  if (relation.sourceChapterId === chapterId) return true;
  return relation.history.some((h) => h.chapterId === chapterId);
}

export function getRelationsForEntity(
  entityId: string,
  relations: WorldRelation[]
): WorldRelation[] {
  return relations.filter(
    (r) => r.sourceEntityId === entityId || r.targetEntityId === entityId
  );
}

export function getRelationsForChapter(
  chapterId: string,
  relations: WorldRelation[]
): WorldRelation[] {
  return relations.filter((r) => isRelationLinkedToChapter(r, chapterId));
}

