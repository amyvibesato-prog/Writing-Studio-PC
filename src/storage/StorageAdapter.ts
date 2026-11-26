import type {
  ActivityEvent,
  AiExportRecord,
  AiImportSession,
  AiProposal,
  BookProject,
  ChangelogEntry,
  ChapterContent,
  ChapterMeta,
  ChapterNote,
  EditorSettings,
  FragmentNote,
  ManuscriptStructure,
  ProjectSnapshot,
  StorageMode,
  WorldEntity,
  WorldRelation,
  WorldSchema,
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

  getWorldSchema(projectId: string): Promise<WorldSchema>;
  saveWorldSchema(projectId: string, schema: WorldSchema): Promise<void>;

  listWorldEntities(projectId: string): Promise<WorldEntity[]>;
  saveWorldEntity(projectId: string, entity: WorldEntity): Promise<void>;
  saveAllWorldEntities(projectId: string, entities: WorldEntity[]): Promise<void>;
  deleteWorldEntity(projectId: string, entityId: string): Promise<void>;

  listWorldRelations(projectId: string): Promise<WorldRelation[]>;
  saveWorldRelation(projectId: string, relation: WorldRelation): Promise<void>;
  saveAllWorldRelations(
    projectId: string,
    relations: WorldRelation[]
  ): Promise<void>;
  deleteWorldRelation(projectId: string, relationId: string): Promise<void>;

  listChangelog(projectId: string): Promise<ChangelogEntry[]>;
  appendChangelogEntries(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void>;
  saveAllChangelog(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void>;

  listFragmentNotes(projectId: string): Promise<FragmentNote[]>;
  saveFragmentNote(projectId: string, note: FragmentNote): Promise<void>;
  saveAllFragmentNotes(projectId: string, notes: FragmentNote[]): Promise<void>;
  deleteFragmentNote(projectId: string, noteId: string): Promise<void>;
  deleteFragmentNotesForChapter(
    projectId: string,
    chapterId: string
  ): Promise<void>;

  getActivityEvents(projectId: string): Promise<ActivityEvent[]>;
  addActivityEvent(projectId: string, event: ActivityEvent): Promise<void>;

  listAiExports(projectId: string): Promise<AiExportRecord[]>;
  saveAiExport(projectId: string, record: AiExportRecord): Promise<void>;

  listAiImports(projectId: string): Promise<AiImportSession[]>;
  saveAiImport(projectId: string, session: AiImportSession): Promise<void>;

  listAiProposals(projectId: string): Promise<AiProposal[]>;
  saveAiProposal(projectId: string, proposal: AiProposal): Promise<void>;
  saveAllAiProposals(projectId: string, proposals: AiProposal[]): Promise<void>;

  saveAiImportBackup(
    projectId: string,
    importId: string,
    kind: 'pre' | 'post',
    snapshot: ProjectSnapshot
  ): Promise<void>;

  getSettings(): Promise<EditorSettings>;
  saveSettings(settings: EditorSettings): Promise<void>;

  getLastActiveProjectId(): Promise<string | null>;
  setLastActiveProjectId(projectId: string | null): Promise<void>;

  exportProjectSnapshot(projectId: string): Promise<ProjectSnapshot>;
  importProjectSnapshot(snapshot: ProjectSnapshot): Promise<BookProject>;
}
