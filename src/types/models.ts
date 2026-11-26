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

export type EditorTheme = 'dark' | 'light';
export type EditorFontFamily = 'serif' | 'sans' | 'mono';

export interface EditorSettings {
  theme: EditorTheme;
  fontFamily: EditorFontFamily;
  fontSize: number; // 14-24 px
  lineHeight: number; // 1.4-2.0
  maxWidth: number; // 640-920 px
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  theme: 'dark',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.72,
  maxWidth: 740,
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
}

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'error' | 'warning';
  message: string;
}
