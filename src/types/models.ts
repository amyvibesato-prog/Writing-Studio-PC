export type ChapterStatus = 'draft' | 'in_progress' | 'editing' | 'done';

export const CHAPTER_STATUS_LABELS: Record<ChapterStatus, string> = {
  draft: 'Чернетка',
  in_progress: 'У роботі',
  editing: 'Редактура',
  done: 'Готово',
};

export interface AiProjectPermissions {
  allowCreateEntities: boolean;
  allowUpdateEntities: boolean;
  allowCreateRelations: boolean;
  allowUpdateRelations: boolean;
  allowedEntityCategories: string[];
  updatedAt: string;
  source: 'DEFAULT' | 'USER';
}

export function createDefaultAiPermissions(
  timestamp = new Date().toISOString()
): AiProjectPermissions {
  return {
    allowCreateEntities: false,
    allowUpdateEntities: false,
    allowCreateRelations: false,
    allowUpdateRelations: false,
    allowedEntityCategories: [],
    updatedAt: timestamp,
    source: 'DEFAULT',
  };
}

export function normalizeAiPermissions(raw: unknown): AiProjectPermissions {
  const now = new Date().toISOString();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultAiPermissions(now);
  }
  const obj = raw as Record<string, unknown>;
  const allowedCategories = Array.isArray(obj.allowedEntityCategories)
    ? Array.from(
        new Set(
          obj.allowedEntityCategories
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
        )
      )
    : [];

  return {
    allowCreateEntities: obj.allowCreateEntities === true,
    allowUpdateEntities: obj.allowUpdateEntities === true,
    allowCreateRelations: obj.allowCreateRelations === true,
    allowUpdateRelations: obj.allowUpdateRelations === true,
    allowedEntityCategories: allowedCategories,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
        ? obj.updatedAt
        : now,
    source: obj.source === 'USER' ? 'USER' : 'DEFAULT',
  };
}

export interface LinkedDocumentInfo {
  fileName: string;
  filePath?: string | null;
  lastSyncedAt?: string | null;
  lastDirection?: 'pull' | 'push' | null;
}

export interface BookProject {
  id: string;
  title: string;
  author: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 2;
  protocolVersion: '2.0';
  aiPermissions?: AiProjectPermissions;
  linkedDocument?: LinkedDocumentInfo | null;
}

export interface Part {
  id: string;
  title: string;
  order: number;
  chapterIds: string[];
}

export interface ManuscriptStructure {
  parts: Part[];
}

export interface ChapterMeta {
  id: string;
  partId: string;
  title: string;
  order: number;
  status: ChapterStatus;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export type ChapterContent = string;

export interface ChapterNote {
  chapterId: string;
  content: string;
  updatedAt: string;
}

export type ActivityEventType =
  | 'project_created'
  | 'project_updated'
  | 'part_created'
  | 'part_updated'
  | 'part_deleted'
  | 'chapter_created'
  | 'chapter_updated'
  | 'chapter_deleted'
  | 'entity_created'
  | 'entity_updated'
  | 'entity_deleted'
  | 'world_schema_updated'
  | 'relation_created'
  | 'relation_updated'
  | 'relation_deleted'
  | 'changelog_rollback'
  | 'ai_export_created'
  | 'ai_permissions_updated'
  | 'ai_import_validated'
  | 'ai_proposal_accepted'
  | 'ai_proposal_rejected'
  | 'ai_session_rolled_back'
  | 'md_imported'
  | 'json_exported'
  | 'json_imported';

export interface ActivityEvent {
  id: string;
  projectId: string;
  timestamp: string;
  message: string;
  type: ActivityEventType;
}

// ============================================================================
// World Encyclopedia (Stage 2A + 2B) — Compatible with Android & Future Stages
// ============================================================================

export type WorldCategoryCode =
  | 'LORE'
  | 'CHARACTER'
  | 'LOCATION'
  | 'ITEM'
  | 'ORGANIZATION'
  | 'EVENT'
  | 'CREATURE'
  | 'MAGIC'
  | 'RELIGION'
  | 'PLOT_THEME'
  | 'WORLD_CONCEPT';

export type LocationSubtypeCode =
  | 'COUNTRY'
  | 'REGION'
  | 'SETTLEMENT'
  | 'NATURAL_AREA'
  | 'DUNGEON_CAVE'
  | 'BUILDING';

export type KnowledgePerspective = 'author' | 'reader' | 'character';

export const KNOWLEDGE_PERSPECTIVE_LABELS: Record<KnowledgePerspective, string> = {
  author: 'Автор',
  reader: 'Читач',
  character: 'Персонаж',
};

export const KNOWLEDGE_PERSPECTIVE_ORDER: KnowledgePerspective[] = [
  'author',
  'reader',
  'character',
];

export type WorldFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'date_text';

export const WORLD_FIELD_TYPE_LABELS: Record<WorldFieldType, string> = {
  text: 'Текст',
  textarea: 'Великий текст',
  number: 'Число',
  boolean: 'Прапорець',
  select: 'Вибір зі списку',
  multiselect: 'Мультивибір',
  date_text: 'Дата / епоха',
};

export const WORLD_FIELD_TYPE_ORDER: WorldFieldType[] = [
  'text',
  'textarea',
  'number',
  'boolean',
  'select',
  'multiselect',
  'date_text',
];

export type WorldFieldScope = 'shared' | 'category' | 'subtype';

export const WORLD_FIELD_SCOPE_LABELS: Record<WorldFieldScope, string> = {
  shared: 'Спільне для всіх',
  category: 'Для категорії',
  subtype: 'Для підтипу',
};

export type ProvenanceStatus =
  | 'USER'
  | 'AI_IMPORTED'
  | 'SYSTEM'
  | 'PENDING'
  | 'UNVERIFIED';

export type WorldFieldProvenance = ProvenanceStatus;

export const PROVENANCE_LABELS: Record<ProvenanceStatus, string> = {
  USER: 'Автор',
  AI_IMPORTED: 'ШІ',
  SYSTEM: 'Система',
  PENDING: 'На розгляді',
  UNVERIFIED: 'Не перевірено',
};

export type WorldFieldValue = string | number | boolean | string[] | null;

export interface WorldCustomFieldEntry {
  value: WorldFieldValue;
  provenance?: ProvenanceStatus;
}

// ============================================================================
// Stage 4: Changelog & Fragment-Anchored Notes
// ============================================================================

export type ChangelogActor = 'USER' | 'SYSTEM' | 'AI_IMPORT' | 'ROLLBACK';

export const CHANGELOG_ACTOR_LABELS: Record<ChangelogActor, string> = {
  USER: 'Автор',
  SYSTEM: 'Система',
  AI_IMPORT: 'Імпорт ШІ',
  ROLLBACK: 'Відкат',
};

export interface ChangelogEntry {
  id: string;
  projectId: string;
  timestamp: string;
  targetType: 'entity' | 'relation' | 'schema';
  targetId: string;
  targetLabel: string;
  fieldKey: string;
  fieldLabel: string;
  oldValue: unknown;
  newValue: unknown;
  oldProvenance?: ProvenanceStatus;
  newProvenance?: ProvenanceStatus;
  actor: ChangelogActor;
}

export type FragmentNoteStatus = 'anchored' | 'orphaned';

export interface FragmentNote {
  id: string;
  projectId: string;
  chapterId: string;
  quote: string;
  prefixContext: string;
  suffixContext: string;
  startOffset: number;
  endOffset: number;
  noteText: string;
  status: FragmentNoteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WorldCategoryDef {
  code: string;
  label: string;
  isSystem: boolean;
  order: number;
  archived?: boolean;
}

export interface WorldSubtypeDef {
  code: string;
  categoryCode: string;
  label: string;
  isSystem: boolean;
  order: number;
  parentSubtypeCode?: string | null;
  archived?: boolean;
}

export interface WorldFieldDef {
  code: string;
  label: string;
  type: WorldFieldType;
  scope: WorldFieldScope;
  categoryCode?: string | null;
  subtypeCode?: string | null;
  options?: string[];
  placeholder?: string;
  order: number;
  archived?: boolean;
}

export interface WorldRegistryItem {
  id: string;
  code: string;
  name: string;
  description: string;
  archived?: boolean;
}

export type RelationDirection = 'directed' | 'bidirectional';

export const RELATION_DIRECTION_LABELS: Record<RelationDirection, string> = {
  directed: 'Спрямований (→)',
  bidirectional: 'Двосторонній (↔)',
};

export interface RelationTypeDef {
  code: string;
  label: string;
  reverseLabel?: string;
  direction: RelationDirection;
  allowedSourceCategories: string[];
  allowedTargetCategories: string[];
  isSystem?: boolean;
  archived?: boolean;
}

export interface RelationHistoryEntry {
  id: string;
  timestamp: string;
  note: string;
  chapterId?: string | null;
}

export interface WorldRelation {
  id: string;
  projectId: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationTypeCode: string;
  direction: RelationDirection;
  labelOverride?: string;
  description: string;
  sourceChapterId?: string | null;
  sourceQuote?: string;
  knowledgePerspectives: KnowledgePerspective[];
  history: RelationHistoryEntry[];
  provenance: WorldFieldProvenance;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorldSchema {
  schemaVersion: 2;
  categories: WorldCategoryDef[];
  subtypes: WorldSubtypeDef[];
  fields: WorldFieldDef[];
  races: WorldRegistryItem[];
  species: WorldRegistryItem[];
  relationTypes: RelationTypeDef[];
  updatedAt: string;
}

export const SYSTEM_WORLD_CATEGORIES: WorldCategoryDef[] = [
  { code: 'LORE', label: 'Лор / Історія', isSystem: true, order: 0 },
  { code: 'CHARACTER', label: 'Персонажі', isSystem: true, order: 1 },
  { code: 'LOCATION', label: 'Локації', isSystem: true, order: 2 },
  { code: 'ITEM', label: 'Предмети', isSystem: true, order: 3 },
  { code: 'ORGANIZATION', label: 'Організації', isSystem: true, order: 4 },
  { code: 'EVENT', label: 'Події', isSystem: true, order: 5 },
  { code: 'CREATURE', label: 'Створіння', isSystem: true, order: 6 },
  { code: 'MAGIC', label: 'Магія', isSystem: true, order: 7 },
  { code: 'RELIGION', label: 'Релігія', isSystem: true, order: 8 },
  { code: 'PLOT_THEME', label: 'Сюжет і теми', isSystem: true, order: 9 },
  { code: 'WORLD_CONCEPT', label: 'Концепти світу', isSystem: true, order: 10 },
];

export const LOCATION_SUBTYPES: WorldSubtypeDef[] = [
  {
    code: 'COUNTRY',
    categoryCode: 'LOCATION',
    label: 'Країна / держава',
    isSystem: true,
    order: 0,
    parentSubtypeCode: null,
  },
  {
    code: 'REGION',
    categoryCode: 'LOCATION',
    label: 'Регіон / провінція',
    isSystem: true,
    order: 1,
    parentSubtypeCode: null,
  },
  {
    code: 'SETTLEMENT',
    categoryCode: 'LOCATION',
    label: 'Місто / поселення',
    isSystem: true,
    order: 2,
    parentSubtypeCode: null,
  },
  {
    code: 'NATURAL_AREA',
    categoryCode: 'LOCATION',
    label: 'Природна місцевість',
    isSystem: true,
    order: 3,
    parentSubtypeCode: null,
  },
  {
    code: 'DUNGEON_CAVE',
    categoryCode: 'LOCATION',
    label: 'Печера / підземелля',
    isSystem: true,
    order: 4,
    parentSubtypeCode: null,
  },
  {
    code: 'BUILDING',
    categoryCode: 'LOCATION',
    label: 'Будівля / споруда',
    isSystem: true,
    order: 5,
    parentSubtypeCode: null,
  },
];

export const SYSTEM_RELATION_TYPES: RelationTypeDef[] = [
  {
    code: 'ALLY',
    label: 'Союзник',
    direction: 'bidirectional',
    allowedSourceCategories: [],
    allowedTargetCategories: [],
    isSystem: true,
    archived: false,
  },
  {
    code: 'ENEMY',
    label: 'Ворог',
    direction: 'bidirectional',
    allowedSourceCategories: [],
    allowedTargetCategories: [],
    isSystem: true,
    archived: false,
  },
  {
    code: 'FAMILY',
    label: 'Родина / спорідненість',
    direction: 'bidirectional',
    allowedSourceCategories: ['CHARACTER'],
    allowedTargetCategories: ['CHARACTER'],
    isSystem: true,
    archived: false,
  },
  {
    code: 'MEMBER_OF',
    label: 'Учасник організації',
    reverseLabel: 'Має учасника',
    direction: 'directed',
    allowedSourceCategories: ['CHARACTER'],
    allowedTargetCategories: ['ORGANIZATION'],
    isSystem: true,
    archived: false,
  },
  {
    code: 'LOCATED_IN',
    label: 'Знаходиться в',
    reverseLabel: 'Містить',
    direction: 'directed',
    allowedSourceCategories: [],
    allowedTargetCategories: ['LOCATION'],
    isSystem: true,
    archived: false,
  },
  {
    code: 'OWNS',
    label: 'Володіє',
    reverseLabel: 'Належить',
    direction: 'directed',
    allowedSourceCategories: ['CHARACTER', 'ORGANIZATION'],
    allowedTargetCategories: ['ITEM', 'LOCATION'],
    isSystem: true,
    archived: false,
  },
  {
    code: 'INVOLVED_IN',
    label: 'Учасник події',
    reverseLabel: "Пов'язано з",
    direction: 'directed',
    allowedSourceCategories: [],
    allowedTargetCategories: ['EVENT'],
    isSystem: true,
    archived: false,
  },
  {
    code: 'MENTOR_OF',
    label: 'Наставник для',
    reverseLabel: 'Учень',
    direction: 'directed',
    allowedSourceCategories: ['CHARACTER'],
    allowedTargetCategories: ['CHARACTER'],
    isSystem: true,
    archived: false,
  },
];

export function createDefaultWorldSchema(): WorldSchema {
  return {
    schemaVersion: 2,
    categories: SYSTEM_WORLD_CATEGORIES.map((c) => ({ ...c })),
    subtypes: LOCATION_SUBTYPES.map((s) => ({ ...s })),
    fields: [],
    races: [],
    species: [],
    relationTypes: SYSTEM_RELATION_TYPES.map((rt) => ({
      ...rt,
      allowedSourceCategories: [...rt.allowedSourceCategories],
      allowedTargetCategories: [...rt.allowedTargetCategories],
    })),
    updatedAt: new Date().toISOString(),
  };
}

export interface WorldEntity {
  id: string;
  projectId: string;
  categoryCode: string;
  subtypeCode: string | null;
  parentId: string | null;
  name: string;
  aliases: string[];
  summary: string;
  description: string;
  tags: string[];
  knowledgePerspectives: KnowledgePerspective[];
  imageDataUrl: string | null;
  fieldProvenance?: Record<string, ProvenanceStatus>;
  customFields?: Record<string, WorldCustomFieldEntry>;
  raceId?: string | null;
  speciesId?: string | null;
  sourceChapterId?: string | null;
  sourceQuote?: string;
  sourceNote?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type EditorTheme = 'dark' | 'light';
export type EditorFontFamily = 'serif' | 'sans' | 'mono';

export interface EditorHotkeys {
  toggleTypographyMenu: string;
  toggleDrawer: string;
  toggleFocusMode: string;
  toggleSearch: string;
  toggleGlobalSearch: string;
}

export type EditorHotkeyAction = keyof EditorHotkeys;

export const DEFAULT_EDITOR_HOTKEYS: EditorHotkeys = {
  toggleTypographyMenu: 'Ctrl+KeyD',
  toggleDrawer: 'Ctrl+KeyB',
  toggleFocusMode: 'Ctrl+Shift+KeyF',
  toggleSearch: 'Ctrl+KeyF',
  toggleGlobalSearch: 'Ctrl+KeyK',
};

export const HOTKEY_ACTION_LABELS: Record<EditorHotkeyAction, string> = {
  toggleTypographyMenu: 'Меню типографіки та символів',
  toggleDrawer: 'Навігація та структура рукопису',
  toggleFocusMode: 'Режим фокусу',
  toggleSearch: 'Пошук у розділі',
  toggleGlobalSearch: 'Глобальний пошук по книзі',
};

export const HOTKEY_ACTION_ORDER: EditorHotkeyAction[] = [
  'toggleTypographyMenu',
  'toggleDrawer',
  'toggleFocusMode',
  'toggleSearch',
  'toggleGlobalSearch',
];

export const DEFAULT_STYLE_LINTER_WORDS: string[] = [
  'раптом',
  'начебто',
  'якимось чином',
  'несподівано',
  'серце забилося швидше',
  'повітря наповнилося',
];

export type InterfaceLanguage = 'uk' | 'en';

export interface EditorSettings {
  language?: InterfaceLanguage;
  theme: EditorTheme;
  fontFamily: EditorFontFamily;
  fontSize: number; // 14-24 px
  lineHeight: number; // 1.4-2.0
  maxWidth: number; // 640-1500 px
  scale?: number; // 85-130 (%)
  typographyMenuAutoClose?: boolean;
  customContextMenu?: boolean;
  alwaysCustomContextMenu?: boolean;
  hotkeys?: EditorHotkeys;
  styleLinterWords?: string[];
  backupFolderName?: string | null;
  backupFolderPath?: string | null;
  showTechnicalDetails?: boolean;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  language: 'uk',
  theme: 'dark',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.72,
  maxWidth: 740,
  scale: 100,
  typographyMenuAutoClose: true,
  customContextMenu: true,
  alwaysCustomContextMenu: false,
  hotkeys: { ...DEFAULT_EDITOR_HOTKEYS },
  styleLinterWords: [...DEFAULT_STYLE_LINTER_WORDS],
  backupFolderName: null,
  backupFolderPath: null,
  showTechnicalDetails: false,
};

export type StorageMode = 'indexeddb' | 'filesystem';

export type SaveStatus = 'saved' | 'saving' | 'error';

export type ActiveScreen =
  | 'dashboard'
  | 'manuscript'
  | 'world'
  | 'relations'
  | 'analysis'
  | 'settings';

// ============================================================================
// Stage 5A: AI Protocol v2.0 Export & Immutable Export Registry
// ============================================================================

export type AiExportScope = 'full' | 'selective';

export interface AiExportSelection {
  scope: AiExportScope;
  chapterIds: string[];
  categoryCodes: string[];
  includeRelations: boolean;
  includeChapterText: boolean;
}

export interface CanonicalSchemaSnapshot {
  schemaVersion: 2;
  categories: {
    code: string;
    label: string;
    isSystem: boolean;
    order: number;
    archived: boolean;
  }[];
  subtypes: {
    code: string;
    categoryCode: string;
    label: string;
    isSystem: boolean;
    order: number;
    parentSubtypeCode: string | null;
    archived: boolean;
  }[];
  fields: {
    code: string;
    label: string;
    type: WorldFieldType;
    scope: WorldFieldScope;
    categoryCode: string | null;
    subtypeCode: string | null;
    options: string[];
    placeholder: string | null;
    order: number;
    archived: boolean;
  }[];
  races: {
    id: string;
    code: string;
    name: string;
    description: string;
    archived: boolean;
  }[];
  species: {
    id: string;
    code: string;
    name: string;
    description: string;
    archived: boolean;
  }[];
  relationTypes: {
    code: string;
    label: string;
    reverseLabel: string | null;
    direction: RelationDirection;
    allowedSourceCategories: string[];
    allowedTargetCategories: string[];
    isSystem: boolean;
    archived: boolean;
  }[];
}

export interface AiExportVersionsSnapshot {
  chapters: Record<
    string,
    {
      title: string;
      updatedAt: string;
      wordCount: number;
    }
  >;
  entities: Record<
    string,
    {
      name: string;
      version: number;
      updatedAt: string;
    }
  >;
  relations: Record<
    string,
    {
      relationTypeCode: string;
      version: number;
      updatedAt: string;
    }
  >;
}

export interface AiExportRecord {
  export_id: string;
  ai_session_id: string;
  project_id: string;
  protocol_version: '2.0';
  schema_fingerprint: string;
  created_at: string;
  scope: AiExportScope;
  selected_chapter_ids: string[];
  selected_category_codes: string[];
  include_relations: boolean;
  include_chapter_text?: boolean;
  counts: {
    chapters: number;
    entities: number;
    relations: number;
  };
  versions_snapshot: AiExportVersionsSnapshot;
}

export interface AiExportPackageChapterMeta {
  id: string;
  partId: string;
  title: string;
  order: number;
  status: ChapterStatus;
  wordCount: number;
  updatedAt: string;
}

export interface AiExportPackageChapter extends AiExportPackageChapterMeta {
  content: string;
}

export interface AiExportPackageEntity {
  id: string;
  categoryCode: string;
  subtypeCode: string | null;
  parentId: string | null;
  name: string;
  aliases: string[];
  summary: string;
  description: string;
  tags: string[];
  knowledgePerspectives: KnowledgePerspective[];
  fieldProvenance?: Record<string, ProvenanceStatus>;
  customFields?: Record<string, WorldCustomFieldEntry>;
  raceId: string | null;
  speciesId: string | null;
  sourceChapterId: string | null;
  sourceQuote?: string;
  sourceNote?: string;
  version: number;
  updatedAt: string;
}

export interface AiExportPackageRelation {
  id: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationTypeCode: string;
  direction: RelationDirection;
  labelOverride?: string;
  description: string;
  sourceChapterId: string | null;
  sourceQuote?: string;
  knowledgePerspectives: KnowledgePerspective[];
  history: RelationHistoryEntry[];
  provenance: WorldFieldProvenance;
  version: number;
  updatedAt: string;
}

export interface AiPreviousImportRejectedSummary {
  operation_id: string;
  signature: string;
  type: AiOperationType;
  target_label: string;
  field_key?: string | null;
  rejection_note?: string;
  reason: string;
}

export interface AiPreviousImportHistorySummary {
  import_id: string;
  ai_session_id: string;
  export_id: string;
  imported_at: string;
  status: 'VALIDATED' | 'REJECTED_PACKAGE' | 'ROLLED_BACK';
  counts: {
    accepted: number;
    rejected: number;
    pending: number;
    postponed: number;
  };
  rejected_operations: AiPreviousImportRejectedSummary[];
}

export interface AiExportPackageV2 {
  protocol_version: '2.0';
  export_id: string;
  ai_session_id: string;
  exported_at: string;
  schema_fingerprint: string;
  project: {
    id: string;
    title: string;
    author: string;
    description: string;
    schemaVersion: 2;
    protocolVersion: '2.0';
  };
  ai_contract: {
    protocol_version: '2.0';
    required_response_keys: string[];
    workflow_steps: string[];
    rules: string[];
    response_schema_example: Record<string, unknown>;
  };
  ai_permissions: AiProjectPermissions;
  project_schema: CanonicalSchemaSnapshot;
  manuscript: {
    include_chapter_text: boolean;
    structure: {
      parts: Part[];
      chapters: AiExportPackageChapterMeta[];
    };
    parts: Part[];
    chapters: AiExportPackageChapter[];
  };
  world: {
    entities: AiExportPackageEntity[];
    relations: AiExportPackageRelation[];
  };
  versions_snapshot: AiExportVersionsSnapshot;
  previous_imports_history: AiPreviousImportHistorySummary[];
}

// ============================================================================
// Stage 5B: AI Protocol v2.0 Response Import, Validation, Proposals & Rollback
// ============================================================================

export type AiProposalStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'EDITED_ACCEPTED'
  | 'REJECTED'
  | 'POSTPONED';

export type AiFactType = 'DIRECT_FACT' | 'INFERENCE' | 'SUPPLEMENT';

export type AiOperationType =
  | 'CREATE_ENTITY'
  | 'UPDATE_ENTITY_FIELD'
  | 'CREATE_RELATION'
  | 'UPDATE_RELATION';

export const AI_PROPOSAL_STATUS_LABELS: Record<AiProposalStatus, string> = {
  PENDING: 'На розгляді',
  ACCEPTED: 'Прийнято',
  EDITED_ACCEPTED: 'Прийнято зі змінами',
  REJECTED: 'Відхилено',
  POSTPONED: 'Відкладено',
};

export const AI_FACT_TYPE_LABELS: Record<AiFactType, string> = {
  DIRECT_FACT: 'Прямий факт',
  INFERENCE: 'Висновок',
  SUPPLEMENT: 'Доповнення',
};

export const AI_OPERATION_TYPE_LABELS: Record<AiOperationType, string> = {
  CREATE_ENTITY: 'Нова сутність',
  UPDATE_ENTITY_FIELD: 'Оновлення поля',
  CREATE_RELATION: 'Новий зв’язок',
  UPDATE_RELATION: 'Оновлення зв’язку',
};

export interface AiValidationIssue {
  path: string;
  operationId?: string;
  kind: 'ERROR' | 'DUPLICATE_SKIPPED' | 'CONFLICT';
  message: string;
}

export interface AiAuthorQuestion {
  id: string;
  question: string;
  context?: string;
  source_chapter_id?: string | null;
}

export interface AiContradictionReport {
  id: string;
  title: string;
  description: string;
  severity?: 'low' | 'medium' | 'high';
  source_chapter_id?: string | null;
  related_entity_ids?: string[];
}

export interface AiImportAppliedSnapshot {
  proposalId: string;
  targetType: 'entity' | 'relation';
  targetId: string;
  action: 'CREATED' | 'UPDATED';
  fieldKey?: string;
  beforeValue?: unknown;
  beforeProvenance?: ProvenanceStatus;
  afterValue?: unknown;
  appliedVersion: number;
}

export interface AiProposal {
  id: string;
  projectId: string;
  importId: string;
  exportId: string;
  aiSessionId: string;
  operationId: string;
  signature: string;
  type: AiOperationType;
  factType: AiFactType;
  status: AiProposalStatus;
  payload: Record<string, unknown>;
  tempId?: string | null;
  dependsOnTempIds?: string[];
  resolvedEntityId?: string | null;
  resolvedRelationId?: string | null;
  targetLabel: string;
  fieldKey?: string | null;
  fieldLabel?: string | null;
  previousValue?: unknown;
  previousProvenance?: ProvenanceStatus;
  proposedValue?: unknown;
  appliedValue?: unknown;
  sourceChapterId?: string | null;
  sourceQuote?: string;
  reason: string;
  hasConflict: boolean;
  conflictReasons: string[];
  rejectionNote?: string;
  decidedAt?: string | null;
  createdAt: string;
}

export interface AiImportSession {
  import_id: string;
  project_id: string;
  export_id: string;
  ai_session_id: string;
  imported_at: string;
  schema_fingerprint: string;
  status: 'VALIDATED' | 'REJECTED_PACKAGE' | 'ROLLED_BACK';
  summary: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    postponed: number;
    duplicatesSkipped: number;
    invalid: number;
  };
  issues: AiValidationIssue[];
  questions_for_author: AiAuthorQuestion[];
  contradictions: AiContradictionReport[];
  tempIdMap: Record<string, string>;
  appliedSnapshots: AiImportAppliedSnapshot[];
  rolledBackAt?: string | null;
}

export interface AiImportSessionFile {
  session: AiImportSession;
  proposals: AiProposal[];
}

export interface ProjectSnapshot {
  format: 'writing-studio-pc-snapshot';
  schemaVersion: 2;
  protocolVersion: '2.0';
  exportedAt: string;
  project: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  chaptersContent: Record<string, ChapterContent>;
  chapterNotes: Record<string, ChapterNote>;
  activityEvents: ActivityEvent[];
  worldSchema?: WorldSchema;
  worldEntities?: WorldEntity[];
  worldRelations?: WorldRelation[];
  changelog?: ChangelogEntry[];
  fragmentNotes?: FragmentNote[];
  aiExports?: AiExportRecord[];
  aiImports?: AiImportSession[];
  aiProposals?: AiProposal[];
  styleLinterWords?: string[];
}

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'error' | 'warning';
  message: string;
}
