import type {
  ActivityEvent,
  BookProject,
  ChapterContent,
  ChapterMeta,
  ChapterNote,
  EditorSettings,
  ManuscriptStructure,
  ProjectSnapshot,
  StorageMode,
} from '../types/models';

export interface StorageAdapter {
  readonly mode: StorageMode;
  readonly label: string;
  readonly folderName?: string;

  init(): Promise<void>;

  listProjects(): Promise<BookProject[]>;
  getProject(projectId: string): Promise<BookProject | null>;
  saveProject(project: BookProject): Promise<void>;
  deleteProject(projectId: string): Promise<void>;

  getStructure(projectId: string): Promise<ManuscriptStructure>;
  saveStructure(projectId: string, structure: ManuscriptStructure): Promise<void>;

  listChaptersMeta(projectId: string): Promise<ChapterMeta[]>;
  saveChapterMeta(projectId: string, meta: ChapterMeta): Promise<void>;
  saveAllChaptersMeta(projectId: string, metas: ChapterMeta[]): Promise<void>;
  deleteChapterMeta(projectId: string, chapterId: string): Promise<void>;

  getChapterContent(projectId: string, chapterId: string): Promise<ChapterContent>;
  saveChapterContent(
    projectId: string,
    chapterId: string,
    content: ChapterContent
  ): Promise<void>;
  deleteChapterContent(projectId: string, chapterId: string): Promise<void>;

  getChapterNotes(projectId: string): Promise<Record<string, ChapterNote>>;
  saveChapterNote(projectId: string, note: ChapterNote): Promise<void>;
  deleteChapterNote(projectId: string, chapterId: string): Promise<void>;

  getActivityEvents(projectId: string): Promise<ActivityEvent[]>;
  addActivityEvent(projectId: string, event: ActivityEvent): Promise<void>;

  getSettings(): Promise<EditorSettings>;
  saveSettings(settings: EditorSettings): Promise<void>;

  getLastActiveProjectId(): Promise<string | null>;
  setLastActiveProjectId(projectId: string | null): Promise<void>;

  exportProjectSnapshot(projectId: string): Promise<ProjectSnapshot>;
  importProjectSnapshot(snapshot: ProjectSnapshot): Promise<BookProject>;
}
