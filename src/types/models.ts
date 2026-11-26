export type ChapterStatus = 'draft' | 'in_progress' | 'editing' | 'done';

export const CHAPTER_STATUS_LABELS: Record<ChapterStatus, string> = {
  draft: 'Чернетка',
  in_progress: 'У роботі',
  editing: 'Редактура',
  done: 'Готово',
};

export interface BookProject {
  id: string;
  title: string;
  author: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 2;
  protocolVersion: '2.0';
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
  targetType: 'entity' | 'relation';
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
}

export type EditorHotkeyAction = keyof EditorHotkeys;

export const DEFAULT_EDITOR_HOTKEYS: EditorHotkeys = {
  toggleTypographyMenu: 'Ctrl+KeyD',
  toggleDrawer: 'Ctrl+KeyB',
  toggleFocusMode: 'Ctrl+Shift+KeyF',
  toggleSearch: 'Ctrl+KeyF',
};

export const HOTKEY_ACTION_LABELS: Record<EditorHotkeyAction, string> = {
  toggleTypographyMenu: 'Меню типографіки та символів',
  toggleDrawer: 'Навігація та структура рукопису',
  toggleFocusMode: 'Режим фокусу',
  toggleSearch: 'Пошук у розділі',
};

export const HOTKEY_ACTION_ORDER: EditorHotkeyAction[] = [
  'toggleTypographyMenu',
  'toggleDrawer',
  'toggleFocusMode',
  'toggleSearch',
];

export interface EditorSettings {
  theme: EditorTheme;
  fontFamily: EditorFontFamily;
  fontSize: number; // 14-24 px
  lineHeight: number; // 1.4-2.0
  maxWidth: number; // 640-920 px
  scale?: number; // 85-130 (%)
  hotkeys?: EditorHotkeys;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  theme: 'dark',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.72,
  maxWidth: 740,
  scale: 100,
  hotkeys: { ...DEFAULT_EDITOR_HOTKEYS },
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
}

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'error' | 'warning';
  message: string;
}
