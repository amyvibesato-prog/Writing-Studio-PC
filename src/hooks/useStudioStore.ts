import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDefaultWorldSchema,
  DEFAULT_EDITOR_SETTINGS,
  normalizeAiPermissions,
  type ActiveScreen,
  type ActivityEvent,
  type ActivityEventType,
  type AiExportPackageV2,
  type AiExportRecord,
  type AiExportSelection,
  type AiImportAppliedSnapshot,
  type AiImportSession,
  type AiProjectPermissions,
  type AiProposal,
  type BookProject,
  type ChangelogEntry,
  type ChapterMeta,
  type ChapterNote,
  type ChapterStatus,
  type EditorSettings,
  type FragmentNote,
  type KnowledgePerspective,
  type ManuscriptStructure,
  type Part,
  type ProjectSnapshot,
  type ProvenanceStatus,
  type RelationDirection,
  type RelationHistoryEntry,
  type SaveStatus,
  type ToastNotice,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import type { StorageAdapter } from '../storage/StorageAdapter';
import { IndexedDBAdapter } from '../storage/IndexedDBAdapter';
import {
  FileSystemAdapter,
  pickLocalDirectory,
} from '../storage/FileSystemAdapter';
import {
  getSavedNativeWorkspacePath,
  NativeFsAdapter,
  setSavedNativeWorkspacePath,
} from '../storage/NativeFsAdapter';
import { validateProjectSnapshot } from '../storage/backupValidation';
import {
  countWords,
  createId,
  parseMarkdownImport,
  pluralizeUk,
  type ParsedMdChapter,
} from '../utils/textMetrics';
import '../types/desktopBridge';
import {
  getCategoryLabel,
  getRelationDisplayLabel,
  getSubtypesForCategory,
  isValidParentAssignment,
} from '../utils/worldUtils';
import {
  applyEntityFieldRollback,
  applyRelationFieldRollback,
  buildRelationTargetLabel,
  diffWorldEntities,
  diffWorldRelations,
  diffWorldSchemas,
  ENTITY_CORE_PROVENANCE_FIELDS,
  getEntityFieldProvenance,
} from '../utils/provenanceUtils';
import {
  createFragmentNoteFromSelection,
  reanchorFragmentNoteToSelection,
  reconcileChapterFragmentNotes,
} from '../utils/fragmentNoteUtils';
import { normalizeEditorSettings } from '../utils/hotkeyUtils';
import { buildAiExportV2 } from '../utils/aiProtocolExport';
import {
  applyFieldUpdateToEntity,
  applyFieldUpdateToRelation,
  buildEntityCreatedChangelogEntries,
  buildEntityFromCreateProposal,
  buildRelationCreatedChangelogEntries,
  buildRelationFromCreateProposal,
  computeSafeSessionRollback,
  readEntityFieldValue,
  readRelationFieldValue,
  recomputeSessionSummary,
  validateAndParseAiImportPackage,
} from '../utils/aiProtocolImport';
import {
  buildBookExportFilename,
  buildBookMarkdown,
  buildBookPlainText,
  buildBookPrintHtml,
  computeBookExportPreviewStats,
  printBookAsPdf,
  triggerTextFileDownload,
  type BookExportFormat,
  type BookExportOptions,
} from '../utils/bookExport';
import { buildProjectZipBackup } from '../utils/zipArchive';
import {
  getLocalizedFieldLabel,
  localizeToastMessage,
} from '../i18n/taxonomy';

const AUTOSAVE_DELAY_MS = 600;

export interface ActiveIssuedAiExport {
  record: AiExportRecord;
  pkg: AiExportPackageV2;
  jsonString: string;
}

interface PendingContentSave {
  projectId: string;
  chapterId: string;
  content: string;
}

interface PendingNoteSave {
  projectId: string;
  chapterId: string;
  content: string;
}

interface PendingEntitySave {
  projectId: string;
  entity: WorldEntity;
}

interface FilePickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

export interface LinkedDocumentPullPreview {
  fileName: string;
  chapters: ParsedMdChapter[];
  updatedCount: number;
  createdCount: number;
}

export function useStudioStore() {
  const indexedDbRef = useRef<IndexedDBAdapter | null>(null);
  const adapterRef = useRef<StorageAdapter | null>(null);
  const linkedDocHandlesRef = useRef<Map<string, FileSystemFileHandle>>(
    new Map()
  );
  const linkedDocFallbackTextRef = useRef<
    Map<string, { fileName: string; text: string }>
  >(new Map());
  const backupDirHandleRef = useRef<FileSystemDirectoryHandle | null>(null);

  const [initialized, setInitialized] = useState(false);
  const [storageMode, setStorageMode] = useState<'indexeddb' | 'filesystem'>(
    'indexeddb'
  );
  const [storageLabel, setStorageLabel] = useState('Сховище браузера');
  const [folderName, setFolderName] = useState<string | undefined>(undefined);

  const [settings, setSettings] = useState<EditorSettings>(
    DEFAULT_EDITOR_SETTINGS
  );
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('dashboard');

  const [projects, setProjects] = useState<BookProject[]>([]);
  const [activeProject, setActiveProject] = useState<BookProject | null>(null);
  const [structure, setStructure] = useState<ManuscriptStructure>({ parts: [] });
  const [chaptersMeta, setChaptersMeta] = useState<ChapterMeta[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [chapterContent, setChapterContent] = useState<string>('');
  const [chapterNotesMap, setChapterNotesMap] = useState<
    Record<string, ChapterNote>
  >({});
  const [activityEvents, setActivityEvents] = useState<ActivityEvent[]>([]);
  const [worldSchema, setWorldSchema] = useState<WorldSchema>(() =>
    createDefaultWorldSchema()
  );
  const [worldEntities, setWorldEntities] = useState<WorldEntity[]>([]);
  const [worldRelations, setWorldRelations] = useState<WorldRelation[]>([]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [fragmentNotes, setFragmentNotes] = useState<FragmentNote[]>([]);
  const [aiExports, setAiExports] = useState<AiExportRecord[]>([]);
  const [aiImports, setAiImports] = useState<AiImportSession[]>([]);
  const [aiProposals, setAiProposals] = useState<AiProposal[]>([]);
  const [activeIssuedExport, setActiveIssuedExport] =
    useState<ActiveIssuedAiExport | null>(null);
  const [activeEntityId, setActiveEntityId] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Refs for race-free debounced autosave flushing
  const contentTimerRef = useRef<number | null>(null);
  const pendingContentRef = useRef<PendingContentSave | null>(null);
  const noteTimerRef = useRef<number | null>(null);
  const pendingNoteRef = useRef<PendingNoteSave | null>(null);
  const entityTimerRef = useRef<number | null>(null);
  const pendingEntityRef = useRef<PendingEntitySave | null>(null);
  const chaptersMetaRef = useRef<ChapterMeta[]>(chaptersMeta);
  const activeProjectRef = useRef<BookProject | null>(activeProject);
  const activityEventsRef = useRef<ActivityEvent[]>(activityEvents);
  const worldEntitiesRef = useRef<WorldEntity[]>(worldEntities);
  const worldRelationsRef = useRef<WorldRelation[]>(worldRelations);
  const worldSchemaRef = useRef<WorldSchema>(worldSchema);
  const changelogRef = useRef<ChangelogEntry[]>(changelog);
  const fragmentNotesRef = useRef<FragmentNote[]>(fragmentNotes);
  const aiExportsRef = useRef<AiExportRecord[]>(aiExports);
  const aiImportsRef = useRef<AiImportSession[]>(aiImports);
  const aiProposalsRef = useRef<AiProposal[]>(aiProposals);
  const chapterContentRef = useRef<string>(chapterContent);
  const persistedEntitiesSnapshotRef = useRef<Map<string, WorldEntity>>(
    new Map()
  );

  useEffect(() => {
    chaptersMetaRef.current = chaptersMeta;
  }, [chaptersMeta]);

  useEffect(() => {
    activeProjectRef.current = activeProject;
  }, [activeProject]);

  useEffect(() => {
    activityEventsRef.current = activityEvents;
  }, [activityEvents]);

  useEffect(() => {
    worldEntitiesRef.current = worldEntities;
  }, [worldEntities]);

  useEffect(() => {
    worldRelationsRef.current = worldRelations;
  }, [worldRelations]);

  useEffect(() => {
    worldSchemaRef.current = worldSchema;
  }, [worldSchema]);

  useEffect(() => {
    changelogRef.current = changelog;
  }, [changelog]);

  useEffect(() => {
    fragmentNotesRef.current = fragmentNotes;
  }, [fragmentNotes]);

  useEffect(() => {
    aiExportsRef.current = aiExports;
  }, [aiExports]);

  useEffect(() => {
    aiImportsRef.current = aiImports;
  }, [aiImports]);

  useEffect(() => {
    aiProposalsRef.current = aiProposals;
  }, [aiProposals]);

  useEffect(() => {
    chapterContentRef.current = chapterContent;
  }, [chapterContent]);

  // Apply Dark/Light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const languageRef = useRef(settings.language);
  useEffect(() => {
    languageRef.current = settings.language;
  }, [settings.language]);

  const pushToast = useCallback(
    (kind: ToastNotice['kind'], message: string) => {
      const id = createId('toast');
      const localized = localizeToastMessage(message, languageRef.current);
      setToasts((prev) => [...prev.slice(-3), { id, kind, message: localized }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const recordEvent = useCallback(
    async (
      projectId: string,
      type: ActivityEventType,
      message: string,
      dedupeMinutes = 0
    ) => {
      const adapter = adapterRef.current;
      if (!adapter) return;

      if (dedupeMinutes > 0) {
        const latest = activityEventsRef.current[0];
        if (
          latest &&
          latest.projectId === projectId &&
          latest.type === type &&
          latest.message === message
        ) {
          const diffMs = Date.now() - new Date(latest.timestamp).getTime();
          if (diffMs < dedupeMinutes * 60_000) {
            return;
          }
        }
      }

      const event: ActivityEvent = {
        id: createId('ev'),
        projectId,
        timestamp: new Date().toISOString(),
        type,
        message,
      };
      try {
        await adapter.addActivityEvent(projectId, event);
        if (activeProjectRef.current?.id === projectId) {
          setActivityEvents((prev) => [event, ...prev].slice(0, 200));
        }
      } catch {
        // Activity logging should never break writing
      }
    },
    []
  );

  const flushChapterContent = useCallback(async () => {
    if (contentTimerRef.current !== null) {
      window.clearTimeout(contentTimerRef.current);
      contentTimerRef.current = null;
    }
    const pending = pendingContentRef.current;
    if (!pending) return;
    pendingContentRef.current = null;

    const adapter = adapterRef.current;
    if (!adapter) return;

    try {
      setSaveStatus('saving');
      await adapter.saveChapterContent(
        pending.projectId,
        pending.chapterId,
        pending.content
      );

      // Persist reconciled fragment notes strictly separate from pure .md chapter text
      const chapterFragNotes = fragmentNotesRef.current.filter(
        (n) => n.chapterId === pending.chapterId
      );
      if (chapterFragNotes.length > 0) {
        const { notes: reconciled } = reconcileChapterFragmentNotes(
          chapterFragNotes,
          pending.content
        );
        const byId = new Map(reconciled.map((n) => [n.id, n]));
        const nextAll = fragmentNotesRef.current.map((n) => byId.get(n.id) ?? n);
        fragmentNotesRef.current = nextAll;
        if (activeProjectRef.current?.id === pending.projectId) {
          setFragmentNotes(nextAll);
        }
        await adapter.saveAllFragmentNotes(pending.projectId, reconciled);
      }

      const now = new Date().toISOString();
      const words = countWords(pending.content);
      const currentMeta = chaptersMetaRef.current.find(
        (c) => c.id === pending.chapterId
      );

      if (currentMeta) {
        const updatedMeta: ChapterMeta = {
          ...currentMeta,
          wordCount: words,
          updatedAt: now,
        };
        await adapter.saveChapterMeta(pending.projectId, updatedMeta);
        if (activeProjectRef.current?.id === pending.projectId) {
          setChaptersMeta((prev) =>
            prev.map((c) => (c.id === updatedMeta.id ? updatedMeta : c))
          );
        }
        const isEn = languageRef.current === 'en';
        await recordEvent(
          pending.projectId,
          'chapter_updated',
          isEn
            ? `Updated chapter: ${updatedMeta.title}`
            : `Оновлено розділ: ${updatedMeta.title}`,
          5
        );
      }

      if (activeProjectRef.current?.id === pending.projectId) {
        const updatedProj: BookProject = {
          ...activeProjectRef.current,
          updatedAt: now,
        };
        await adapter.saveProject(updatedProj);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
      }

      setLastSavedAt(now);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка збереження розділу: ${err.message}`
          : 'Не вдалося зберегти зміни розділу.'
      );
    }
  }, [pushToast, recordEvent]);

  const flushChapterNote = useCallback(async () => {
    if (noteTimerRef.current !== null) {
      window.clearTimeout(noteTimerRef.current);
      noteTimerRef.current = null;
    }
    const pending = pendingNoteRef.current;
    if (!pending) return;
    pendingNoteRef.current = null;

    const adapter = adapterRef.current;
    if (!adapter) return;

    try {
      setSaveStatus('saving');
      const now = new Date().toISOString();
      const note: ChapterNote = {
        chapterId: pending.chapterId,
        content: pending.content,
        updatedAt: now,
      };
      await adapter.saveChapterNote(pending.projectId, note);
      if (activeProjectRef.current?.id === pending.projectId) {
        setChapterNotesMap((prev) => ({ ...prev, [note.chapterId]: note }));
      }
      setLastSavedAt(now);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка збереження нотаток: ${err.message}`
          : 'Не вдалося зберегти локальні нотатки.'
      );
    }
  }, [pushToast]);

  const flushWorldEntity = useCallback(async () => {
    if (entityTimerRef.current !== null) {
      window.clearTimeout(entityTimerRef.current);
      entityTimerRef.current = null;
    }
    const pending = pendingEntityRef.current;
    if (!pending) return;
    pendingEntityRef.current = null;

    const adapter = adapterRef.current;
    if (!adapter) return;

    try {
      setSaveStatus('saving');
      const now = new Date().toISOString();
      const persistedEntity: WorldEntity = {
        ...pending.entity,
        name:
          pending.entity.name.trim() ||
          (languageRef.current === 'en' ? 'Untitled' : 'Без назви'),
        version: Math.max(1, pending.entity.version) + 1,
        updatedAt: now,
      };
      const prevPersisted = persistedEntitiesSnapshotRef.current.get(
        persistedEntity.id
      );
      const diffEntries = prevPersisted
        ? diffWorldEntities(
            prevPersisted,
            persistedEntity,
            worldSchemaRef.current,
            'USER',
            now
          )
        : [];

      await adapter.saveWorldEntity(pending.projectId, persistedEntity);
      persistedEntitiesSnapshotRef.current.set(
        persistedEntity.id,
        persistedEntity
      );

      if (diffEntries.length > 0) {
        await adapter.appendChangelogEntries(pending.projectId, diffEntries);
        if (activeProjectRef.current?.id === pending.projectId) {
          const nextChangelog = [...diffEntries, ...changelogRef.current];
          changelogRef.current = nextChangelog;
          setChangelog(nextChangelog);
        }
      }

      if (activeProjectRef.current?.id === pending.projectId) {
        setWorldEntities((prev) =>
          prev.map((e) =>
            e.id === persistedEntity.id
              ? {
                  ...e,
                  version: persistedEntity.version,
                  updatedAt: persistedEntity.updatedAt,
                }
              : e
          )
        );
        const updatedProj: BookProject = {
          ...activeProjectRef.current,
          updatedAt: now,
        };
        await adapter.saveProject(updatedProj);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
      }

      const lang = languageRef.current === 'en' ? 'en' : 'uk';
      const catLabel = getCategoryLabel(
        persistedEntity.categoryCode,
        worldSchemaRef.current,
        lang
      );
      await recordEvent(
        pending.projectId,
        'entity_updated',
        lang === 'en'
          ? `Updated entity "${persistedEntity.name}" (${catLabel})`
          : `Оновлено сутність «${persistedEntity.name}» (${catLabel})`,
        5
      );

      setLastSavedAt(now);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка збереження сутності: ${err.message}`
          : 'Не вдалося зберегти зміни сутності світу.'
      );
    }
  }, [pushToast, recordEvent]);

  const flushAllPending = useCallback(async () => {
    await Promise.all([
      flushChapterContent(),
      flushChapterNote(),
      flushWorldEntity(),
    ]);
  }, [flushChapterContent, flushChapterNote, flushWorldEntity]);

  // Flush on page hide / beforeunload
  useEffect(() => {
    const handleBeforeUnload = () => {
      void flushAllPending();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushAllPending();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushAllPending]);

  const loadProjectData = useCallback(
    async (adapter: StorageAdapter, project: BookProject | null) => {
      if (!project) {
        setActiveProject(null);
        setStructure({ parts: [] });
        setChaptersMeta([]);
        setActiveChapterId(null);
        setChapterContent('');
        setChapterNotesMap({});
        setActivityEvents([]);
        setWorldSchema(createDefaultWorldSchema());
        setWorldEntities([]);
        setWorldRelations([]);
        setChangelog([]);
        setFragmentNotes([]);
        setAiExports([]);
        setAiImports([]);
        setAiProposals([]);
        setActiveIssuedExport(null);
        persistedEntitiesSnapshotRef.current = new Map();
        setActiveEntityId(null);
        setLastSavedAt(null);
        return;
      }

      const [
        struct,
        metas,
        notes,
        events,
        loadedWorldSchema,
        loadedEntities,
        loadedRelations,
        loadedChangelog,
        loadedFragmentNotes,
        loadedAiExports,
        loadedAiImports,
        loadedAiProposals,
      ] = await Promise.all([
        adapter.getStructure(project.id),
        adapter.listChaptersMeta(project.id),
        adapter.getChapterNotes(project.id),
        adapter.getActivityEvents(project.id),
        adapter.getWorldSchema(project.id),
        adapter.listWorldEntities(project.id),
        adapter.listWorldRelations(project.id),
        adapter.listChangelog(project.id),
        adapter.listFragmentNotes(project.id),
        adapter.listAiExports(project.id),
        adapter.listAiImports(project.id),
        adapter.listAiProposals(project.id),
      ]);

      setActiveProject(project);
      setStructure(struct);
      setChaptersMeta(metas);
      setChapterNotesMap(notes);
      setActivityEvents(events);
      setWorldSchema(loadedWorldSchema);
      setWorldEntities(loadedEntities);
      setWorldRelations(loadedRelations);
      setChangelog(loadedChangelog);
      setFragmentNotes(loadedFragmentNotes);
      setAiExports(loadedAiExports);
      setAiImports(loadedAiImports);
      setAiProposals(loadedAiProposals);
      setActiveIssuedExport(null);
      persistedEntitiesSnapshotRef.current = new Map(
        loadedEntities.map((e) => [e.id, e])
      );
      setActiveEntityId(null);
      await adapter.setLastActiveProjectId(project.id);

      // Pick most recently edited chapter or first chapter in structure
      let initialChapterId: string | null = null;
      if (metas.length > 0) {
        const sorted = [...metas].sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
        initialChapterId = sorted[0].id;
      } else {
        const firstFromTree = struct.parts.find((p) => p.chapterIds.length > 0)
          ?.chapterIds[0];
        initialChapterId = firstFromTree ?? null;
      }

      setActiveChapterId(initialChapterId);
      if (initialChapterId) {
        const content = await adapter.getChapterContent(
          project.id,
          initialChapterId
        );
        setChapterContent(content);
      } else {
        setChapterContent('');
      }
      setLastSavedAt(project.updatedAt);
      setSaveStatus('saved');
    },
    []
  );

  const hydrateFromAdapter = useCallback(
    async (adapter: StorageAdapter) => {
      await adapter.init();
      adapterRef.current = adapter;
      setStorageMode(adapter.mode);
      setStorageLabel(adapter.label);
      setFolderName(adapter.folderName);

      const [loadedSettings, loadedProjects, lastProjectId] = await Promise.all(
        [
          adapter.getSettings(),
          adapter.listProjects(),
          adapter.getLastActiveProjectId(),
        ]
      );

      setSettings(loadedSettings);
      setProjects(loadedProjects);

      const selected =
        loadedProjects.find((p) => p.id === lastProjectId) ??
        loadedProjects[0] ??
        null;

      await loadProjectData(adapter, selected);
      setInitialized(true);
    },
    [loadProjectData]
  );

  // Initial boot: Native Electron FS (D:\WritingStudioData) when running as .exe, else IndexedDB
  useEffect(() => {
    const boot = async () => {
      try {
        const idb = new IndexedDBAdapter();
        indexedDbRef.current = idb;

        const bridge = window.writingStudioDesktop;
        if (bridge?.isDesktopApp && bridge.fs && bridge.getDefaultWorkspacePath) {
          const workspacePath =
            getSavedNativeWorkspacePath() ||
            (await bridge.getDefaultWorkspacePath());
          setSavedNativeWorkspacePath(workspacePath);
          const nativeAdapter = new NativeFsAdapter(workspacePath, bridge.fs);
          await hydrateFromAdapter(nativeAdapter);
          return;
        }

        await hydrateFromAdapter(idb);
      } catch (err) {
        setInitialized(true);
        pushToast(
          'error',
          err instanceof Error
            ? err.message
            : 'Не вдалося ініціалізувати локальне сховище.'
        );
      }
    };
    void boot();
  }, [hydrateFromAdapter, pushToast]);

  // Settings
  const updateSettings = useCallback(
    async (partial: Partial<EditorSettings>) => {
      setSettings((prev) => {
        const next = normalizeEditorSettings({
          ...prev,
          ...partial,
          hotkeys: partial.hotkeys
            ? { ...(prev.hotkeys ?? {}), ...partial.hotkeys }
            : prev.hotkeys,
        });
        void adapterRef.current?.saveSettings(next);
        void indexedDbRef.current?.saveSettings(next);
        return next;
      });
    },
    []
  );

  const toggleTheme = useCallback(() => {
    void updateSettings({
      theme: settings.theme === 'dark' ? 'light' : 'dark',
    });
  }, [settings.theme, updateSettings]);

  // Storage mode switching
  const connectLocalFolder = useCallback(async () => {
    await flushAllPending();
    const bridge = window.writingStudioDesktop;
    if (bridge?.isDesktopApp && bridge.fs && bridge.pickWorkspaceFolder) {
      const picked = await bridge.pickWorkspaceFolder();
      if (!picked) return;
      try {
        setSavedNativeWorkspacePath(picked.path);
        const nativeAdapter = new NativeFsAdapter(picked.path, bridge.fs);
        await hydrateFromAdapter(nativeAdapter);
        pushToast('success', `Підключено локальну папку «${picked.name}».`);
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося відкрити локальну папку: ${err.message}`
            : 'Помилка підключення локальної папки.'
        );
      }
      return;
    }

    const res = await pickLocalDirectory();
    if (!res.ok) {
      if (!res.cancelled && res.error) {
        pushToast('warning', res.error);
      }
      return;
    }
    try {
      const fsAdapter = new FileSystemAdapter(res.handle);
      await hydrateFromAdapter(fsAdapter);
      pushToast(
        'success',
        `Підключено локальну папку «${res.handle.name}».`
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `Не вдалося відкрити локальну папку: ${err.message}`
          : 'Помилка підключення локальної папки. Залишаємося на IndexedDB.'
      );
    }
  }, [flushAllPending, hydrateFromAdapter, pushToast]);

  const switchToIndexedDb = useCallback(async () => {
    await flushAllPending();
    try {
      const idb = indexedDbRef.current ?? new IndexedDBAdapter();
      indexedDbRef.current = idb;
      await hydrateFromAdapter(idb);
      pushToast('info', 'Перемкнуто на сховище браузера (IndexedDB).');
    } catch {
      pushToast('error', 'Не вдалося перемкнутися на IndexedDB.');
    }
  }, [flushAllPending, hydrateFromAdapter, pushToast]);

  // Project CRUD
  const selectProject = useCallback(
    async (projectId: string) => {
      if (activeProject?.id === projectId) return;
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return;
      const target = projects.find((p) => p.id === projectId) ?? null;
      await loadProjectData(adapter, target);
    },
    [activeProject?.id, flushAllPending, loadProjectData, projects]
  );

  const createProject = useCallback(
    async (data: { title: string; author: string; description: string }) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return null;

      const now = new Date().toISOString();
      const project: BookProject = {
        id: createId('book'),
        title: data.title,
        author: data.author,
        description: data.description,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 2,
        protocolVersion: '2.0',
      };

      try {
        await adapter.saveProject(project);
        await adapter.saveStructure(project.id, { parts: [] });
        await adapter.saveWorldSchema(project.id, createDefaultWorldSchema());
        await adapter.addActivityEvent(project.id, {
          id: createId('ev'),
          projectId: project.id,
          timestamp: now,
          type: 'project_created',
          message:
            languageRef.current === 'en'
              ? `Created book: ${project.title}`
              : `Створено книгу: ${project.title}`,
        });

        const updatedList = await adapter.listProjects();
        setProjects(updatedList);
        await loadProjectData(adapter, project);
        setActiveScreen('dashboard');
        pushToast('success', `Книгу «${project.title}» створено.`);
        return project;
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося створити книгу: ${err.message}`
            : 'Помилка створення книги.'
        );
        return null;
      }
    },
    [flushAllPending, loadProjectData, pushToast]
  );

  const updateProjectMeta = useCallback(
    async (data: { title: string; author: string; description: string }) => {
      const adapter = adapterRef.current;
      const current = activeProjectRef.current;
      if (!adapter || !current) return;

      const now = new Date().toISOString();
      const updated: BookProject = {
        ...current,
        title: data.title,
        author: data.author,
        description: data.description,
        updatedAt: now,
      };
      try {
        await adapter.saveProject(updated);
        setActiveProject(updated);
        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
        await recordEvent(
          updated.id,
          'project_updated',
          languageRef.current === 'en'
            ? `Updated book settings: ${updated.title}`
            : `Оновлено параметри книги: ${updated.title}`
        );
        pushToast('success', 'Параметри книги збережено.');
      } catch {
        pushToast('error', 'Не вдалося оновити параметри книги.');
      }
    },
    [pushToast, recordEvent]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return;
      try {
        const deletedTitle =
          projects.find((p) => p.id === projectId)?.title ?? '';
        await adapter.deleteProject(projectId);
        const remaining = await adapter.listProjects();
        setProjects(remaining);
        const nextProject = remaining[0] ?? null;
        await loadProjectData(adapter, nextProject);
        setActiveScreen('dashboard');
        pushToast(
          'info',
          deletedTitle
            ? `Книгу «${deletedTitle}» видалено.`
            : 'Книгу видалено.'
        );
      } catch {
        pushToast('error', 'Не вдалося видалити книгу.');
      }
    },
    [flushAllPending, loadProjectData, projects, pushToast]
  );

  // Chapter Selection & Editing
  const selectChapter = useCallback(
    async (chapterId: string) => {
      if (chapterId === activeChapterId) return;
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      setActiveChapterId(chapterId);
      try {
        const content = await adapter.getChapterContent(proj.id, chapterId);
        setChapterContent(content);
      } catch {
        setChapterContent('');
        pushToast('error', 'Не вдалося завантажити текст розділу.');
      }
    },
    [activeChapterId, flushAllPending, pushToast]
  );

  const openChapterInEditor = useCallback(
    async (chapterId: string) => {
      await selectChapter(chapterId);
      setActiveScreen('manuscript');
    },
    [selectChapter]
  );

  const loadAllChaptersContent = useCallback(async (): Promise<
    Record<string, string>
  > => {
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return {};

    const result: Record<string, string> = {};
    for (const ch of chaptersMetaRef.current) {
      if (ch.id === activeChapterId) {
        result[ch.id] = chapterContentRef.current;
      } else {
        try {
          result[ch.id] =
            (await adapter.getChapterContent(proj.id, ch.id)) ?? '';
        } catch {
          result[ch.id] = '';
        }
      }
    }
    return result;
  }, [activeChapterId]);

  const handleChapterContentChange = useCallback(
    (newContent: string) => {
      const proj = activeProjectRef.current;
      if (!proj || !activeChapterId) return;

      setChapterContent(newContent);
      chapterContentRef.current = newContent;
      setSaveStatus('saving');

      // Reconcile fragment note anchors live against pure Markdown text (never modifying content)
      const chapterFragNotes = fragmentNotesRef.current.filter(
        (n) => n.chapterId === activeChapterId
      );
      if (chapterFragNotes.length > 0) {
        const { notes: reconciled, changed } = reconcileChapterFragmentNotes(
          chapterFragNotes,
          newContent
        );
        if (changed.length > 0) {
          const byId = new Map(reconciled.map((n) => [n.id, n]));
          const nextAll = fragmentNotesRef.current.map(
            (n) => byId.get(n.id) ?? n
          );
          fragmentNotesRef.current = nextAll;
          setFragmentNotes(nextAll);
        }
      }

      // Keep live wordCount in metadata responsive without waiting for debounce
      const words = countWords(newContent);
      setChaptersMeta((prev) =>
        prev.map((c) =>
          c.id === activeChapterId ? { ...c, wordCount: words } : c
        )
      );

      pendingContentRef.current = {
        projectId: proj.id,
        chapterId: activeChapterId,
        content: newContent,
      };

      if (contentTimerRef.current !== null) {
        window.clearTimeout(contentTimerRef.current);
      }
      contentTimerRef.current = window.setTimeout(() => {
        void flushChapterContent();
      }, AUTOSAVE_DELAY_MS);
    },
    [activeChapterId, flushChapterContent]
  );

  const handleChapterNoteChange = useCallback(
    (newNote: string) => {
      const proj = activeProjectRef.current;
      if (!proj || !activeChapterId) return;

      const now = new Date().toISOString();
      setChapterNotesMap((prev) => ({
        ...prev,
        [activeChapterId]: {
          chapterId: activeChapterId,
          content: newNote,
          updatedAt: prev[activeChapterId]?.updatedAt ?? now,
        },
      }));
      setSaveStatus('saving');

      pendingNoteRef.current = {
        projectId: proj.id,
        chapterId: activeChapterId,
        content: newNote,
      };

      if (noteTimerRef.current !== null) {
        window.clearTimeout(noteTimerRef.current);
      }
      noteTimerRef.current = window.setTimeout(() => {
        void flushChapterNote();
      }, AUTOSAVE_DELAY_MS);
    },
    [activeChapterId, flushChapterNote]
  );

  // Part CRUD
  const createPart = useCallback(
    async (title: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      const newPart: Part = {
        id: createId('part'),
        title,
        order: structure.parts.length,
        chapterIds: [],
      };
      const nextStructure: ManuscriptStructure = {
        parts: [...structure.parts, newPart],
      };

      try {
        await adapter.saveStructure(proj.id, nextStructure);
        setStructure(nextStructure);
        await recordEvent(
          proj.id,
          'part_created',
          languageRef.current === 'en'
            ? `Created part: ${title}`
            : `Створено частину: ${title}`
        );
        return newPart;
      } catch {
        pushToast('error', 'Не вдалося створити частину.');
        return null;
      }
    },
    [pushToast, recordEvent, structure.parts]
  );

  const renamePart = useCallback(
    async (partId: string, title: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const nextStructure: ManuscriptStructure = {
        parts: structure.parts.map((p) =>
          p.id === partId ? { ...p, title } : p
        ),
      };
      try {
        await adapter.saveStructure(proj.id, nextStructure);
        setStructure(nextStructure);
        await recordEvent(
          proj.id,
          'part_updated',
          languageRef.current === 'en'
            ? `Renamed part to "${title}"`
            : `Перейменовано частину на «${title}»`
        );
      } catch {
        pushToast('error', 'Не вдалося перейменувати частину.');
      }
    },
    [pushToast, recordEvent, structure.parts]
  );

  const movePart = useCallback(
    async (partId: string, direction: 'up' | 'down') => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const idx = structure.parts.findIndex((p) => p.id === partId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= structure.parts.length) return;

      const copy = [...structure.parts];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      const nextStructure: ManuscriptStructure = {
        parts: copy.map((p, i) => ({ ...p, order: i })),
      };

      try {
        await adapter.saveStructure(proj.id, nextStructure);
        setStructure(nextStructure);
      } catch {
        pushToast('error', 'Не вдалося змінити порядок частин.');
      }
    },
    [pushToast, structure.parts]
  );

  const deletePart = useCallback(
    async (partId: string) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const partToDelete = structure.parts.find((p) => p.id === partId);
      if (!partToDelete) return;

      const nextParts = structure.parts
        .filter((p) => p.id !== partId)
        .map((p, i) => ({ ...p, order: i }));
      const nextStructure: ManuscriptStructure = { parts: nextParts };

      try {
        for (const chId of partToDelete.chapterIds) {
          await adapter.deleteChapterMeta(proj.id, chId);
          await adapter.deleteChapterContent(proj.id, chId);
          await adapter.deleteChapterNote(proj.id, chId);
          await adapter.deleteFragmentNotesForChapter(proj.id, chId);
        }
        await adapter.saveStructure(proj.id, nextStructure);

        const removedIds = new Set(partToDelete.chapterIds);
        const remainingMetas = chaptersMeta.filter((c) => !removedIds.has(c.id));

        if (removedIds.size > 0) {
          const remainingFragmentNotes = fragmentNotesRef.current.filter(
            (n) => !removedIds.has(n.chapterId)
          );
          if (remainingFragmentNotes.length !== fragmentNotesRef.current.length) {
            fragmentNotesRef.current = remainingFragmentNotes;
            setFragmentNotes(remainingFragmentNotes);
          }
        }

        // Safely clear chapter references from relations without deleting relations
        if (removedIds.size > 0) {
          const now = new Date().toISOString();
          const touchedRelations: WorldRelation[] = [];
          const nextRelations = worldRelationsRef.current.map((rel) => {
            const clearSource =
              rel.sourceChapterId && removedIds.has(rel.sourceChapterId);
            const hasHistoryRef = rel.history.some(
              (h) => h.chapterId && removedIds.has(h.chapterId)
            );
            if (!clearSource && !hasHistoryRef) return rel;
            const cleaned: WorldRelation = {
              ...rel,
              sourceChapterId: clearSource ? null : rel.sourceChapterId,
              history: hasHistoryRef
                ? rel.history.map((h) =>
                    h.chapterId && removedIds.has(h.chapterId)
                      ? { ...h, chapterId: null }
                      : h
                  )
                : rel.history,
              updatedAt: now,
            };
            touchedRelations.push(cleaned);
            return cleaned;
          });
          if (touchedRelations.length > 0) {
            await adapter.saveAllWorldRelations(proj.id, touchedRelations);
            worldRelationsRef.current = nextRelations;
            setWorldRelations(nextRelations);
          }

          // Safely clear sourceChapterId from entities referencing deleted chapters (never delete entity)
          const touchedEntities: WorldEntity[] = [];
          const nextEntities = worldEntitiesRef.current.map((ent) => {
            if (!ent.sourceChapterId || !removedIds.has(ent.sourceChapterId)) {
              return ent;
            }
            const cleaned: WorldEntity = {
              ...ent,
              sourceChapterId: null,
              version: Math.max(1, ent.version) + 1,
              updatedAt: now,
            };
            touchedEntities.push(cleaned);
            persistedEntitiesSnapshotRef.current.set(cleaned.id, cleaned);
            return cleaned;
          });
          if (touchedEntities.length > 0) {
            await adapter.saveAllWorldEntities(proj.id, touchedEntities);
            worldEntitiesRef.current = nextEntities;
            setWorldEntities(nextEntities);
          }
        }

        setStructure(nextStructure);
        setChaptersMeta(remainingMetas);
        setChapterNotesMap((prev) => {
          const next = { ...prev };
          for (const chId of removedIds) delete next[chId];
          return next;
        });

        if (activeChapterId && removedIds.has(activeChapterId)) {
          const fallbackId =
            nextParts.find((p) => p.chapterIds.length > 0)?.chapterIds[0] ??
            null;
          setActiveChapterId(fallbackId);
          if (fallbackId) {
            const content = await adapter.getChapterContent(proj.id, fallbackId);
            setChapterContent(content);
          } else {
            setChapterContent('');
          }
        }

        await recordEvent(
          proj.id,
          'part_deleted',
          languageRef.current === 'en'
            ? `Deleted part: ${partToDelete.title}`
            : `Видалено частину: ${partToDelete.title}`
        );
      } catch {
        pushToast('error', 'Не вдалося видалити частину.');
      }
    },
    [
      activeChapterId,
      chaptersMeta,
      flushAllPending,
      pushToast,
      recordEvent,
      structure.parts,
    ]
  );

  // Chapter CRUD
  const createChapter = useCallback(
    async (partId?: string, title?: string) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      let parts = [...structure.parts];
      let targetPart = parts.find((p) => p.id === partId) ?? parts[0];

      const isEn = languageRef.current === 'en';
      if (!targetPart) {
        targetPart = {
          id: createId('part'),
          title: isEn ? 'Part I' : 'Частина I',
          order: 0,
          chapterIds: [],
        };
        parts = [targetPart];
      }

      const now = new Date().toISOString();
      const chapterTitle =
        title?.trim() ||
        (isEn
          ? `Chapter ${chaptersMeta.length + 1}`
          : `Розділ ${chaptersMeta.length + 1}`);
      const newChapter: ChapterMeta = {
        id: createId('ch'),
        partId: targetPart.id,
        title: chapterTitle,
        order: targetPart.chapterIds.length,
        status: 'draft',
        wordCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      const nextStructure: ManuscriptStructure = {
        parts: parts.map((p) =>
          p.id === targetPart!.id
            ? { ...p, chapterIds: [...p.chapterIds, newChapter.id] }
            : p
        ),
      };

      try {
        await adapter.saveStructure(proj.id, nextStructure);
        await adapter.saveChapterMeta(proj.id, newChapter);
        await adapter.saveChapterContent(proj.id, newChapter.id, '');

        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        setStructure(nextStructure);
        setChaptersMeta((prev) => [...prev, newChapter]);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setActiveChapterId(newChapter.id);
        setChapterContent('');
        setLastSavedAt(now);
        setActiveScreen('manuscript');

        await recordEvent(
          proj.id,
          'chapter_created',
          isEn
            ? `Created chapter: ${newChapter.title}`
            : `Створено розділ: ${newChapter.title}`
        );
        return newChapter;
      } catch {
        pushToast('error', 'Не вдалося створити розділ.');
        return null;
      }
    },
    [chaptersMeta.length, flushAllPending, pushToast, recordEvent, structure.parts]
  );

  const renameChapter = useCallback(
    async (chapterId: string, newTitle: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const target = chaptersMetaRef.current.find((c) => c.id === chapterId);
      if (!target) return;

      const now = new Date().toISOString();
      const updated: ChapterMeta = {
        ...target,
        title: newTitle,
        updatedAt: now,
      };

      try {
        await adapter.saveChapterMeta(proj.id, updated);
        setChaptersMeta((prev) =>
          prev.map((c) => (c.id === chapterId ? updated : c))
        );
        setLastSavedAt(now);
        await recordEvent(
          proj.id,
          'chapter_updated',
          languageRef.current === 'en'
            ? `Renamed chapter to "${newTitle}"`
            : `Перейменовано розділ на «${newTitle}»`
        );
      } catch {
        pushToast('error', 'Не вдалося перейменувати розділ.');
      }
    },
    [pushToast, recordEvent]
  );

  const updateChapterStatus = useCallback(
    async (chapterId: string, status: ChapterStatus) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const target = chaptersMetaRef.current.find((c) => c.id === chapterId);
      if (!target) return;

      const now = new Date().toISOString();
      const updated: ChapterMeta = {
        ...target,
        status,
        updatedAt: now,
      };
      try {
        await adapter.saveChapterMeta(proj.id, updated);
        setChaptersMeta((prev) =>
          prev.map((c) => (c.id === chapterId ? updated : c))
        );
        setLastSavedAt(now);
      } catch {
        pushToast('error', 'Не вдалося оновити статус розділу.');
      }
    },
    [pushToast]
  );

  const moveChapterOrder = useCallback(
    async (partId: string, chapterId: string, direction: 'up' | 'down') => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const part = structure.parts.find((p) => p.id === partId);
      if (!part) return;
      const idx = part.chapterIds.indexOf(chapterId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= part.chapterIds.length) return;

      const nextChapterIds = [...part.chapterIds];
      const [moved] = nextChapterIds.splice(idx, 1);
      nextChapterIds.splice(targetIdx, 0, moved);

      const nextStructure: ManuscriptStructure = {
        parts: structure.parts.map((p) =>
          p.id === partId ? { ...p, chapterIds: nextChapterIds } : p
        ),
      };

      const orderMap = new Map<string, number>();
      nextChapterIds.forEach((id, i) => orderMap.set(id, i));
      const updatedMetas = chaptersMeta.map((c) =>
        orderMap.has(c.id) ? { ...c, order: orderMap.get(c.id)! } : c
      );

      try {
        await adapter.saveStructure(proj.id, nextStructure);
        await adapter.saveAllChaptersMeta(proj.id, updatedMetas);
        setStructure(nextStructure);
        setChaptersMeta(updatedMetas);
      } catch {
        pushToast('error', 'Не вдалося змінити порядок розділів.');
      }
    },
    [chaptersMeta, pushToast, structure.parts]
  );

  const moveChapterToPart = useCallback(
    async (chapterId: string, targetPartId: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const chapter = chaptersMeta.find((c) => c.id === chapterId);
      if (!chapter || chapter.partId === targetPartId) return;

      const nextParts = structure.parts.map((p) => {
        if (p.id === chapter.partId) {
          return {
            ...p,
            chapterIds: p.chapterIds.filter((id) => id !== chapterId),
          };
        }
        if (p.id === targetPartId) {
          return {
            ...p,
            chapterIds: [...p.chapterIds, chapterId],
          };
        }
        return p;
      });

      const targetPart = nextParts.find((p) => p.id === targetPartId);
      const updatedChapter: ChapterMeta = {
        ...chapter,
        partId: targetPartId,
        order: targetPart ? targetPart.chapterIds.length - 1 : 0,
        updatedAt: new Date().toISOString(),
      };

      try {
        await adapter.saveStructure(proj.id, { parts: nextParts });
        await adapter.saveChapterMeta(proj.id, updatedChapter);
        setStructure({ parts: nextParts });
        setChaptersMeta((prev) =>
          prev.map((c) => (c.id === chapterId ? updatedChapter : c))
        );
      } catch {
        pushToast('error', 'Не вдалося перемістити розділ до іншої частини.');
      }
    },
    [chaptersMeta, pushToast, structure.parts]
  );

  const deleteChapter = useCallback(
    async (chapterId: string) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const target = chaptersMeta.find((c) => c.id === chapterId);
      if (!target) return;

      const nextStructure: ManuscriptStructure = {
        parts: structure.parts.map((p) => ({
          ...p,
          chapterIds: p.chapterIds.filter((id) => id !== chapterId),
        })),
      };

      try {
        await adapter.deleteChapterMeta(proj.id, chapterId);
        await adapter.deleteChapterContent(proj.id, chapterId);
        await adapter.deleteChapterNote(proj.id, chapterId);
        await adapter.deleteFragmentNotesForChapter(proj.id, chapterId);
        await adapter.saveStructure(proj.id, nextStructure);

        const remainingFragmentNotes = fragmentNotesRef.current.filter(
          (n) => n.chapterId !== chapterId
        );
        if (remainingFragmentNotes.length !== fragmentNotesRef.current.length) {
          fragmentNotesRef.current = remainingFragmentNotes;
          setFragmentNotes(remainingFragmentNotes);
        }

        // Safely clear chapter references in relations without deleting relations
        const now = new Date().toISOString();
        const touchedRelations: WorldRelation[] = [];
        const nextRelations = worldRelationsRef.current.map((rel) => {
          const clearSource = rel.sourceChapterId === chapterId;
          const hasHistoryRef = rel.history.some(
            (h) => h.chapterId === chapterId
          );
          if (!clearSource && !hasHistoryRef) return rel;
          const cleaned: WorldRelation = {
            ...rel,
            sourceChapterId: clearSource ? null : rel.sourceChapterId,
            history: hasHistoryRef
              ? rel.history.map((h) =>
                  h.chapterId === chapterId ? { ...h, chapterId: null } : h
                )
              : rel.history,
            updatedAt: now,
          };
          touchedRelations.push(cleaned);
          return cleaned;
        });
        if (touchedRelations.length > 0) {
          await adapter.saveAllWorldRelations(proj.id, touchedRelations);
          worldRelationsRef.current = nextRelations;
          setWorldRelations(nextRelations);
        }

        // Safely clear sourceChapterId on any WorldEntity referencing deleted chapter (never delete entity)
        const touchedEntities: WorldEntity[] = [];
        const nextEntities = worldEntitiesRef.current.map((ent) => {
          if (ent.sourceChapterId !== chapterId) return ent;
          const cleaned: WorldEntity = {
            ...ent,
            sourceChapterId: null,
            version: Math.max(1, ent.version) + 1,
            updatedAt: now,
          };
          touchedEntities.push(cleaned);
          persistedEntitiesSnapshotRef.current.set(cleaned.id, cleaned);
          return cleaned;
        });
        if (touchedEntities.length > 0) {
          await adapter.saveAllWorldEntities(proj.id, touchedEntities);
          worldEntitiesRef.current = nextEntities;
          setWorldEntities(nextEntities);
        }

        const remainingMetas = chaptersMeta.filter((c) => c.id !== chapterId);
        setStructure(nextStructure);
        setChaptersMeta(remainingMetas);
        setChapterNotesMap((prev) => {
          const copy = { ...prev };
          delete copy[chapterId];
          return copy;
        });

        if (activeChapterId === chapterId) {
          const fallbackId =
            nextStructure.parts.find((p) => p.chapterIds.length > 0)
              ?.chapterIds[0] ?? null;
          setActiveChapterId(fallbackId);
          if (fallbackId) {
            const content = await adapter.getChapterContent(proj.id, fallbackId);
            setChapterContent(content);
          } else {
            setChapterContent('');
          }
        }

        await recordEvent(
          proj.id,
          'chapter_deleted',
          languageRef.current === 'en'
            ? `Deleted chapter: ${target.title}`
            : `Видалено розділ: ${target.title}`
        );
      } catch {
        pushToast('error', 'Не вдалося видалити розділ.');
      }
    },
    [
      activeChapterId,
      chaptersMeta,
      flushAllPending,
      pushToast,
      recordEvent,
      structure.parts,
    ]
  );

  // Markdown Import (.md)
  const importMarkdownChapters = useCallback(
    async (payload: {
      fileName: string;
      chapters: ParsedMdChapter[];
      targetPartId: string | 'new';
      newBookTitle?: string;
    }) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return;

      const now = new Date().toISOString();
      let proj = activeProjectRef.current;
      let currentStruct: ManuscriptStructure = structure;
      let currentMetas: ChapterMeta[] = chaptersMeta;

      try {
        const isEn = languageRef.current === 'en';
        if (!proj || payload.newBookTitle) {
          const bookTitle =
            payload.newBookTitle?.trim() ||
            payload.fileName.replace(/\.(md|markdown|txt)$/i, '').trim() ||
            (isEn ? 'Imported Book' : 'Імпортована книга');
          proj = {
            id: createId('book'),
            title: bookTitle,
            author: '',
            description: '',
            createdAt: now,
            updatedAt: now,
            schemaVersion: 2,
            protocolVersion: '2.0',
          };
          await adapter.saveProject(proj);
          await adapter.saveWorldSchema(proj.id, createDefaultWorldSchema());
          currentStruct = { parts: [] };
          currentMetas = [];
        }

        let parts = [...currentStruct.parts];
        let targetPart: Part | undefined;

        if (payload.targetPartId !== 'new') {
          targetPart = parts.find((p) => p.id === payload.targetPartId);
        }

        if (!targetPart) {
          targetPart = {
            id: createId('part'),
            title:
              parts.length === 0
                ? isEn
                  ? 'Part I'
                  : 'Частина I'
                : isEn
                  ? `Part ${parts.length + 1}`
                  : `Частина ${parts.length + 1}`,
            order: parts.length,
            chapterIds: [],
          };
          parts.push(targetPart);
        }

        const createdMetas: ChapterMeta[] = [];
        const newIds: string[] = [];

        for (let i = 0; i < payload.chapters.length; i++) {
          const item = payload.chapters[i];
          const chId = createId('ch');
          const meta: ChapterMeta = {
            id: chId,
            partId: targetPart.id,
            title: item.title,
            order: targetPart.chapterIds.length + i,
            status: 'draft',
            wordCount: countWords(item.content),
            createdAt: now,
            updatedAt: now,
          };
          await adapter.saveChapterMeta(proj.id, meta);
          await adapter.saveChapterContent(proj.id, chId, item.content);
          createdMetas.push(meta);
          newIds.push(chId);
        }

        const nextStructure: ManuscriptStructure = {
          parts: parts.map((p) =>
            p.id === targetPart!.id
              ? { ...p, chapterIds: [...p.chapterIds, ...newIds] }
              : p
          ),
        };
        await adapter.saveStructure(proj.id, nextStructure);

        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const count = createdMetas.length;
        await adapter.addActivityEvent(updatedProj.id, {
          id: createId('ev'),
          projectId: updatedProj.id,
          timestamp: now,
          type: 'md_imported',
          message: isEn
            ? `Imported ${payload.fileName}: ${count} ${count === 1 ? 'chapter' : 'chapters'}`
            : `Імпортовано ${payload.fileName}: ${count} ${pluralizeUk(
                count,
                'розділ',
                'розділи',
                'розділів'
              )}`,
        });

        const updatedList = await adapter.listProjects();
        setProjects(updatedList);
        await loadProjectData(adapter, updatedProj);

        // Open the first imported chapter directly in Editor
        if (createdMetas[0]) {
          setActiveChapterId(createdMetas[0].id);
          setChapterContent(payload.chapters[0].content);
        }
        setActiveScreen('manuscript');

        pushToast(
          'success',
          `Імпортовано ${count} ${pluralizeUk(
            count,
            'розділ',
            'розділи',
            'розділів'
          )} із файлу «${payload.fileName}».`
        );
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка імпорту .md: ${err.message}`
            : 'Не вдалося імпортувати файл .md.'
        );
      }
    },
    [chaptersMeta, flushAllPending, loadProjectData, pushToast, structure]
  );

  // JSON Backup Export & Import
  const exportJsonBackup = useCallback(async () => {
    await flushAllPending();
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return;

    try {
      const baseSnapshot = await adapter.exportProjectSnapshot(proj.id);
      const snapshot: ProjectSnapshot = {
        ...baseSnapshot,
        styleLinterWords: settings.styleLinterWords,
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const safeName = proj.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, '-')
        .replace(/^-+|-+$/g, '') || 'book';
      const dateTag = new Date().toISOString().slice(0, 10);

      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName}-backup-${dateTag}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      await recordEvent(
        proj.id,
        'json_exported',
        languageRef.current === 'en'
          ? `Exported JSON backup (${proj.title})`
          : `Експортовано резервну копію JSON (${proj.title})`
      );
      pushToast('success', 'Резервну копію JSON збережено.');
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка експорту JSON: ${err.message}`
          : 'Не вдалося створити резервну копію JSON.'
      );
    }
  }, [flushAllPending, pushToast, recordEvent, settings.styleLinterWords]);

  const importJsonBackupFile = useCallback(
    async (file: File) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return;

      let parsedRaw: unknown;
      try {
        const text = await file.text();
        parsedRaw = JSON.parse(text);
      } catch {
        pushToast(
          'error',
          'Обраний файл не є коректним JSON. Наявні дані не змінено.'
        );
        return;
      }

      const validation = validateProjectSnapshot(parsedRaw);
      if (!validation.ok) {
        pushToast('error', `${validation.error} Наявні дані не змінено.`);
        return;
      }

      try {
        const restored = await adapter.importProjectSnapshot(
          validation.snapshot
        );
        if (Array.isArray(validation.snapshot.styleLinterWords)) {
          await updateSettings({
            styleLinterWords: validation.snapshot.styleLinterWords,
          });
        }
        const updatedList = await adapter.listProjects();
        setProjects(updatedList);
        await loadProjectData(adapter, restored);
        setActiveScreen('dashboard');
        pushToast(
          'success',
          `Проєкт «${restored.title}» відновлено з резервної копії JSON.`
        );
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка відновлення з JSON: ${err.message}`
            : 'Не вдалося відновити резервну копію.'
        );
      }
    },
    [flushAllPending, loadProjectData, pushToast, updateSettings]
  );

  // Stage 6C + 7D: Full Project ZIP Backup & Verified Restore (with Dedicated Backup Folder support)
  const selectBackupFolder = useCallback(async () => {
    try {
      if (
        typeof window !== 'undefined' &&
        typeof window.writingStudioDesktop?.pickBackupFolder === 'function'
      ) {
        const res = await window.writingStudioDesktop.pickBackupFolder();
        if (!res) return;
        backupDirHandleRef.current = null;
        await updateSettings({
          backupFolderName: res.name,
          backupFolderPath: res.path,
        });
        pushToast('success', `Папку для бекапів «${res.name}» обрано.`);
        return;
      }

      const win = window as FilePickerWindow;
      if (typeof win.showDirectoryPicker === 'function') {
        const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
        backupDirHandleRef.current = handle;
        await updateSettings({
          backupFolderName: handle.name,
          backupFolderPath: null,
        });
        pushToast('success', `Папку для бекапів «${handle.name}» підключено.`);
        return;
      }

      pushToast(
        'info',
        'Цей браузер не підтримує прямий вибір папки. ZIP-бекапи зберігатимуться через стандартне завантаження браузера.'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      pushToast(
        'info',
        'Вибір локальної папки заблоковано пісочницею браузера. ZIP-бекапи зберігатимуться через стандартне завантаження браузера.'
      );
    }
  }, [pushToast, updateSettings]);

  const clearBackupFolder = useCallback(async () => {
    backupDirHandleRef.current = null;
    await updateSettings({
      backupFolderName: null,
      backupFolderPath: null,
    });
    pushToast(
      'info',
      'Папку для бекапів скинуто — використовується стандартне завантаження браузера.'
    );
  }, [pushToast, updateSettings]);

  const exportProjectZip = useCallback(async () => {
    await flushAllPending();
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return;

    try {
      const baseSnapshot = await adapter.exportProjectSnapshot(proj.id);
      const snapshot: ProjectSnapshot = {
        ...baseSnapshot,
        styleLinterWords: settings.styleLinterWords,
      };
      const { blob } = await buildProjectZipBackup(snapshot);
      const safeName =
        proj.title
          .toLowerCase()
          .replace(/[^\p{L}\p{N}_-]+/gu, '-')
          .replace(/^-+|-+$/g, '') || 'book';
      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `${safeName}-backup-${dateTag}.zip`;

      // 1. Electron Desktop Bridge direct write to backup folder
      if (
        settings.backupFolderPath &&
        typeof window !== 'undefined' &&
        typeof window.writingStudioDesktop?.writeBinaryFile === 'function'
      ) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await window.writingStudioDesktop.writeBinaryFile(
          settings.backupFolderPath,
          filename,
          bytes
        );
        await recordEvent(
          proj.id,
          'json_exported',
          languageRef.current === 'en'
            ? `Saved project ZIP backup to backup folder (${filename})`
            : `Збережено ZIP-архів проєкту в папку бекапів (${filename})`
        );
        pushToast(
          'success',
          `ZIP-бекап збережено в папку «${
            settings.backupFolderName || settings.backupFolderPath
          }» (${filename}).`
        );
        return;
      }

      // 2. Browser File System Access API directory handle direct write
      if (backupDirHandleRef.current) {
        try {
          const fileHandle = await backupDirHandleRef.current.getFileHandle(
            filename,
            { create: true }
          );
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();

          await recordEvent(
            proj.id,
            'json_exported',
            languageRef.current === 'en'
              ? `Saved project ZIP backup to "${backupDirHandleRef.current.name}" (${filename})`
              : `Збережено ZIP-архів проєкту в папку «${backupDirHandleRef.current.name}» (${filename})`
          );
          pushToast(
            'success',
            `ZIP-бекап збережено в папку «${backupDirHandleRef.current.name}» (${filename}).`
          );
          return;
        } catch {
          // Fall back to standard browser download if permission expired
          backupDirHandleRef.current = null;
        }
      }

      // 3. Standard browser download fallback
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      await recordEvent(
        proj.id,
        'json_exported',
        languageRef.current === 'en'
          ? `Exported project ZIP archive (${filename})`
          : `Експортовано ZIP-архів проєкту (${filename})`
      );
      pushToast('success', `ZIP-бекап «${filename}» успішно збережено.`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка створення ZIP-бекапу: ${err.message}`
          : 'Не вдалося створити ZIP-бекап проєкту.'
      );
    }
  }, [
    flushAllPending,
    pushToast,
    recordEvent,
    settings.backupFolderName,
    settings.backupFolderPath,
    settings.styleLinterWords,
  ]);

  const restoreVerifiedProjectSnapshot = useCallback(
    async (snapshot: ProjectSnapshot) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      if (!adapter) return;

      try {
        const restored = await adapter.importProjectSnapshot(snapshot);
        if (Array.isArray(snapshot.styleLinterWords)) {
          await updateSettings({
            styleLinterWords: snapshot.styleLinterWords,
          });
        }
        const updatedList = await adapter.listProjects();
        setProjects(updatedList);
        await loadProjectData(adapter, restored);
        setActiveScreen('dashboard');
        pushToast(
          'success',
          `Проєкт «${restored.title}» успішно відновлено з перевіреного ZIP-архіву.`
        );
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка відновлення з ZIP: ${err.message}`
            : 'Не вдалося відновити проєкт із ZIP-архіву.'
        );
      }
    },
    [flushAllPending, loadProjectData, pushToast, updateSettings]
  );

  // Stage 6B: Offline Book Manuscript Export (.md / .txt / .html / Print-PDF)
  const exportBookManuscript = useCallback(
    async (format: BookExportFormat, options: BookExportOptions) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const stats = computeBookExportPreviewStats(
        structure,
        chaptersMeta,
        options.chapterFilter
      );
      if (stats.chaptersCount === 0) {
        pushToast(
          'warning',
          options.chapterFilter === 'ready_only'
            ? 'Немає розділів зі статусом «Готово» для експорту книги.'
            : 'У книзі немає розділів для експорту.'
        );
        return;
      }

      try {
        // Strictly load ONLY pure chapter Markdown content — never ChapterNote or FragmentNote
        const chaptersContent: Record<string, string> = {};
        for (const group of stats.orderedParts) {
          for (const ch of group.chapters) {
            const rawContent = await adapter.getChapterContent(proj.id, ch.id);
            chaptersContent[ch.id] = rawContent ?? '';
          }
        }

        const buildInput = {
          project: proj,
          structure,
          chaptersMeta,
          chaptersContent,
          options,
        };

        if (format === 'md') {
          const mdText = buildBookMarkdown(buildInput);
          const filename = buildBookExportFilename(proj.title, 'md');
          triggerTextFileDownload(
            mdText,
            filename,
            'text/markdown;charset=utf-8'
          );
          pushToast('success', `Рукопис книги збережено у файл «${filename}».`);
          return;
        }

        if (format === 'txt') {
          const txtContent = buildBookPlainText(buildInput);
          const filename = buildBookExportFilename(proj.title, 'txt');
          triggerTextFileDownload(
            txtContent,
            filename,
            'text/plain;charset=utf-8'
          );
          pushToast('success', `Рукопис книги збережено у файл «${filename}».`);
          return;
        }

        if (format === 'html') {
          const htmlDoc = buildBookPrintHtml(buildInput);
          const filename = buildBookExportFilename(proj.title, 'html');
          triggerTextFileDownload(
            htmlDoc,
            filename,
            'text/html;charset=utf-8'
          );
          pushToast(
            'success',
            `Друковану версію книги збережено у файл «${filename}».`
          );
          return;
        }

        if (format === 'print_pdf') {
          const htmlDoc = buildBookPrintHtml(buildInput);
          const printRes = printBookAsPdf(htmlDoc);
          if (!printRes.ok) {
            const fallbackFilename = buildBookExportFilename(
              proj.title,
              'html'
            );
            triggerTextFileDownload(
              htmlDoc,
              fallbackFilename,
              'text/html;charset=utf-8'
            );
            pushToast(
              'info',
              printRes.error ||
                `Збережено «${fallbackFilename}» — відкрийте файл у браузері та натисніть Ctrl+P для збереження у PDF.`
            );
          } else {
            pushToast(
              'info',
              'Відкрито системне вікно друку. Оберіть «Зберегти як PDF» для експорту у PDF.'
            );
          }
        }
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка експорту книги: ${err.message}`
            : 'Не вдалося експортувати рукопис книги.'
        );
      }
    },
    [chaptersMeta, flushAllPending, pushToast, structure]
  );

  // World Encyclopedia CRUD (Stage 2A)
  const selectWorldEntity = useCallback(
    async (entityId: string | null) => {
      if (entityId === activeEntityId) return;
      await flushWorldEntity();
      setActiveEntityId(entityId);
    },
    [activeEntityId, flushWorldEntity]
  );

  const createWorldEntity = useCallback(
    async (options?: {
      categoryCode?: string;
      subtypeCode?: string | null;
      name?: string;
    }) => {
      await flushWorldEntity();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      const schema = worldSchemaRef.current;
      const categoryCode =
        options?.categoryCode &&
        schema.categories.some((c) => c.code === options.categoryCode)
          ? options.categoryCode
          : 'LORE';

      const validSubtypes = getSubtypesForCategory(categoryCode, schema);
      const subtypeCode =
        options?.subtypeCode &&
        validSubtypes.some((s) => s.code === options.subtypeCode)
          ? options.subtypeCode
          : null;

      const now = new Date().toISOString();
      const entityName =
        options?.name?.trim() ||
        (languageRef.current === 'en' ? 'New Entity' : 'Нова сутність');

      const newEntity: WorldEntity = {
        id: createId('ent'),
        projectId: proj.id,
        categoryCode,
        subtypeCode,
        parentId: null,
        name: entityName,
        aliases: [],
        summary: '',
        description: '',
        tags: [],
        knowledgePerspectives: ['author'],
        imageDataUrl: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };

      try {
        setSaveStatus('saving');
        await adapter.saveWorldEntity(proj.id, newEntity);
        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const nextList = [newEntity, ...worldEntitiesRef.current];
        worldEntitiesRef.current = nextList;
        persistedEntitiesSnapshotRef.current.set(newEntity.id, newEntity);
        setWorldEntities(nextList);
        setActiveEntityId(newEntity.id);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const lang = languageRef.current === 'en' ? 'en' : 'uk';
        const catLabel = getCategoryLabel(categoryCode, schema, lang);
        await recordEvent(
          proj.id,
          'entity_created',
          lang === 'en'
            ? `Created entity "${newEntity.name}" (${catLabel})`
            : `Створено сутність «${newEntity.name}» (${catLabel})`
        );
        return newEntity;
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося створити сутність: ${err.message}`
            : 'Не вдалося створити сутність світу.'
        );
        return null;
      }
    },
    [flushWorldEntity, pushToast, recordEvent]
  );

  const updateWorldEntity = useCallback(
    (
      entityId: string,
      patch: Partial<Omit<WorldEntity, 'id' | 'projectId' | 'createdAt' | 'version'>>,
      immediate = false
    ) => {
      const proj = activeProjectRef.current;
      const adapter = adapterRef.current;
      if (!proj) return;

      const currentList = worldEntitiesRef.current;
      const target = currentList.find((e) => e.id === entityId);
      if (!target) return;

      const schema = worldSchemaRef.current;
      const nextCategory = patch.categoryCode ?? target.categoryCode;
      const categoryChanged = nextCategory !== target.categoryCode;

      const validSubtypes = getSubtypesForCategory(nextCategory, schema, true);
      let nextSubtype =
        patch.subtypeCode !== undefined ? patch.subtypeCode : target.subtypeCode;
      if (
        nextSubtype &&
        !validSubtypes.some((s) => s.code === nextSubtype)
      ) {
        nextSubtype = null;
      }

      let nextParentId =
        patch.parentId !== undefined ? patch.parentId : target.parentId;
      if (
        nextParentId &&
        !isValidParentAssignment(entityId, nextCategory, nextParentId, currentList)
      ) {
        nextParentId = null;
      }

      // Automatically mark author-edited core fields as USER provenance unless explicitly toggled
      const nextFieldProvenance: Record<string, ProvenanceStatus> = {
        ...(target.fieldProvenance ?? {}),
        ...(patch.fieldProvenance ?? {}),
      };
      for (const fieldKey of ENTITY_CORE_PROVENANCE_FIELDS) {
        if (
          Object.prototype.hasOwnProperty.call(patch, fieldKey) &&
          (!patch.fieldProvenance ||
            !Object.prototype.hasOwnProperty.call(
              patch.fieldProvenance,
              fieldKey
            ))
        ) {
          nextFieldProvenance[fieldKey] = 'USER';
        }
      }

      const nextEntity: WorldEntity = {
        ...target,
        ...patch,
        categoryCode: nextCategory,
        subtypeCode: nextSubtype,
        parentId: nextParentId,
        fieldProvenance:
          Object.keys(nextFieldProvenance).length > 0
            ? nextFieldProvenance
            : undefined,
      };

      // If category changed, detach any direct children that belonged to the previous category
      const now = new Date().toISOString();
      const detachedChildren: WorldEntity[] = [];
      const nextList = currentList.map((item) => {
        if (item.id === entityId) return nextEntity;
        if (categoryChanged && item.parentId === entityId) {
          const detached: WorldEntity = {
            ...item,
            parentId: null,
            version: Math.max(1, item.version) + 1,
            updatedAt: now,
          };
          detachedChildren.push(detached);
          return detached;
        }
        return item;
      });

      worldEntitiesRef.current = nextList;
      setWorldEntities(nextList);
      setSaveStatus('saving');

      if (detachedChildren.length > 0 && adapter) {
        void adapter.saveAllWorldEntities(proj.id, detachedChildren);
      }

      // If another entity was pending, flush it first before queuing the new one
      if (
        pendingEntityRef.current &&
        pendingEntityRef.current.entity.id !== entityId
      ) {
        void flushWorldEntity();
      }

      pendingEntityRef.current = {
        projectId: proj.id,
        entity: nextEntity,
      };

      if (entityTimerRef.current !== null) {
        window.clearTimeout(entityTimerRef.current);
        entityTimerRef.current = null;
      }

      if (immediate) {
        void flushWorldEntity();
      } else {
        entityTimerRef.current = window.setTimeout(() => {
          void flushWorldEntity();
        }, AUTOSAVE_DELAY_MS);
      }
    },
    [flushWorldEntity]
  );

  const deleteWorldEntity = useCallback(
    async (entityId: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      // Cancel pending autosave for the entity being deleted; flush any other pending entity
      if (pendingEntityRef.current?.entity.id === entityId) {
        if (entityTimerRef.current !== null) {
          window.clearTimeout(entityTimerRef.current);
          entityTimerRef.current = null;
        }
        pendingEntityRef.current = null;
      } else {
        await flushWorldEntity();
      }

      const currentList = worldEntitiesRef.current;
      const target = currentList.find((e) => e.id === entityId);
      if (!target) return;

      const now = new Date().toISOString();
      const updatedChildren: WorldEntity[] = [];
      const remaining = currentList
        .filter((e) => e.id !== entityId)
        .map((e) => {
          if (e.parentId === entityId) {
            const unlinked: WorldEntity = {
              ...e,
              parentId: null,
              version: Math.max(1, e.version) + 1,
              updatedAt: now,
            };
            updatedChildren.push(unlinked);
            return unlinked;
          }
          return e;
        });

      // Identify all relations referencing this entity so zero dangling refs remain
      const orphanedRelations = worldRelationsRef.current.filter(
        (r) => r.sourceEntityId === entityId || r.targetEntityId === entityId
      );
      const remainingRelations = worldRelationsRef.current.filter(
        (r) => r.sourceEntityId !== entityId && r.targetEntityId !== entityId
      );

      try {
        setSaveStatus('saving');
        if (updatedChildren.length > 0) {
          await adapter.saveAllWorldEntities(proj.id, updatedChildren);
        }
        for (const rel of orphanedRelations) {
          await adapter.deleteWorldRelation(proj.id, rel.id);
        }
        await adapter.deleteWorldEntity(proj.id, entityId);

        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        worldEntitiesRef.current = remaining;
        persistedEntitiesSnapshotRef.current.delete(entityId);
        for (const child of updatedChildren) {
          persistedEntitiesSnapshotRef.current.set(child.id, child);
        }
        setWorldEntities(remaining);
        if (orphanedRelations.length > 0) {
          worldRelationsRef.current = remainingRelations;
          setWorldRelations(remainingRelations);
        }
        if (activeEntityId === entityId) {
          setActiveEntityId(null);
        }
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const lang = languageRef.current === 'en' ? 'en' : 'uk';
        const catLabel = getCategoryLabel(
          target.categoryCode,
          worldSchemaRef.current,
          lang
        );
        await recordEvent(
          proj.id,
          'entity_deleted',
          lang === 'en'
            ? `Deleted entity "${target.name}" (${catLabel})`
            : `Видалено сутність «${target.name}» (${catLabel})`
        );
        pushToast(
          'info',
          orphanedRelations.length > 0
            ? `Сутність «${target.name}» та ${orphanedRelations.length} ${pluralizeUk(
                orphanedRelations.length,
                "пов'язаний зв'язок",
                "пов'язані зв'язки",
                "пов'язаних зв'язків"
              )} видалено.`
            : `Сутність «${target.name}» видалено.`
        );
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося видалити сутність світу.');
      }
    },
    [activeEntityId, flushWorldEntity, pushToast, recordEvent]
  );

  // World Schema & Registries Management (Stage 2B)
  const updateWorldSchema = useCallback(
    async (
      updater: (prev: WorldSchema) => WorldSchema,
      activityMessage?: string
    ) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const now = new Date().toISOString();
      const prevSchema = worldSchemaRef.current;
      const nextSchema: WorldSchema = {
        ...updater(prevSchema),
        schemaVersion: 2,
        updatedAt: now,
      };

      const schemaDiffs = diffWorldSchemas(
        prevSchema,
        nextSchema,
        proj.id,
        'USER',
        now
      );

      try {
        setSaveStatus('saving');
        worldSchemaRef.current = nextSchema;
        setWorldSchema(nextSchema);
        await adapter.saveWorldSchema(proj.id, nextSchema);

        if (schemaDiffs.length > 0) {
          await adapter.appendChangelogEntries(proj.id, schemaDiffs);
          const nextChangelog = [...schemaDiffs, ...changelogRef.current];
          changelogRef.current = nextChangelog;
          setChangelog(nextChangelog);
        }

        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        if (activityMessage) {
          await recordEvent(
            proj.id,
            'world_schema_updated',
            activityMessage,
            1
          );
        }
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка збереження схеми світу: ${err.message}`
            : 'Не вдалося зберегти зміни схеми світу.'
        );
      }
    },
    [pushToast, recordEvent]
  );

  const deleteRegistryItem = useCallback(
    async (kind: 'races' | 'species', itemId: string) => {
      await flushWorldEntity();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const prevSchema = worldSchemaRef.current;
      const target = prevSchema[kind].find((item) => item.id === itemId);
      if (!target) return;

      const now = new Date().toISOString();
      const nextSchema: WorldSchema = {
        ...prevSchema,
        [kind]: prevSchema[kind].filter((item) => item.id !== itemId),
        updatedAt: now,
      };

      const fieldKey = kind === 'races' ? 'raceId' : 'speciesId';
      const affectedEntities: WorldEntity[] = [];
      const nextEntities = worldEntitiesRef.current.map((entity) => {
        if (entity[fieldKey] === itemId) {
          const updated: WorldEntity = {
            ...entity,
            [fieldKey]: null,
            version: Math.max(1, entity.version) + 1,
            updatedAt: now,
          };
          affectedEntities.push(updated);
          return updated;
        }
        return entity;
      });

      const schemaDiffs = diffWorldSchemas(
        prevSchema,
        nextSchema,
        proj.id,
        'USER',
        now
      );

      try {
        setSaveStatus('saving');
        await adapter.saveWorldSchema(proj.id, nextSchema);
        if (schemaDiffs.length > 0) {
          await adapter.appendChangelogEntries(proj.id, schemaDiffs);
          const nextChangelog = [...schemaDiffs, ...changelogRef.current];
          changelogRef.current = nextChangelog;
          setChangelog(nextChangelog);
        }
        if (affectedEntities.length > 0) {
          await adapter.saveAllWorldEntities(proj.id, affectedEntities);
        }

        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        worldSchemaRef.current = nextSchema;
        setWorldSchema(nextSchema);
        if (affectedEntities.length > 0) {
          worldEntitiesRef.current = nextEntities;
          for (const ent of affectedEntities) {
            persistedEntitiesSnapshotRef.current.set(ent.id, ent);
          }
          setWorldEntities(nextEntities);
        }
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const isEn = languageRef.current === 'en';
        const kindLabel = isEn
          ? kind === 'races'
            ? 'race / people'
            : 'species / breed'
          : kind === 'races'
            ? 'расу / народ'
            : 'вид / породу';
        await recordEvent(
          proj.id,
          'world_schema_updated',
          isEn
            ? `Deleted ${kindLabel} "${target.name}" from registry`
            : `Видалено ${kindLabel} «${target.name}» із довідника`
        );
        pushToast('info', `Запис «${target.name}» видалено з довідника.`);
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося видалити запис із довідника.');
      }
    },
    [flushWorldEntity, pushToast, recordEvent]
  );

  // World Relations CRUD (Stage 3)
  const openEntityInWorld = useCallback(
    async (entityId: string) => {
      await flushAllPending();
      setActiveEntityId(entityId);
      setActiveScreen('world');
    },
    [flushAllPending]
  );

  const createWorldRelation = useCallback(
    async (input: {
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
    }) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      if (
        !input.sourceEntityId ||
        !input.targetEntityId ||
        input.sourceEntityId === input.targetEntityId
      ) {
        pushToast(
          'error',
          'Неможливо створити зв’язок сутності самої із собою.'
        );
        return null;
      }

      const now = new Date().toISOString();
      const newRelation: WorldRelation = {
        id: createId('rel'),
        projectId: proj.id,
        sourceEntityId: input.sourceEntityId,
        targetEntityId: input.targetEntityId,
        relationTypeCode: input.relationTypeCode,
        direction: input.direction,
        labelOverride: input.labelOverride?.trim() || undefined,
        description: input.description.trim(),
        sourceChapterId: input.sourceChapterId || null,
        sourceQuote: input.sourceQuote?.trim() || undefined,
        knowledgePerspectives:
          input.knowledgePerspectives.length > 0
            ? input.knowledgePerspectives
            : ['author'],
        history: input.history,
        provenance: 'USER',
        version: 1,
        createdAt: now,
        updatedAt: now,
      };

      try {
        setSaveStatus('saving');
        await adapter.saveWorldRelation(proj.id, newRelation);
        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const nextList = [newRelation, ...worldRelationsRef.current];
        worldRelationsRef.current = nextList;
        setWorldRelations(nextList);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const lang = languageRef.current === 'en' ? 'en' : 'uk';
        const fallbackEntityName = lang === 'en' ? 'Entity' : 'Сутність';
        const srcName =
          worldEntitiesRef.current.find((e) => e.id === newRelation.sourceEntityId)
            ?.name ?? fallbackEntityName;
        const tgtName =
          worldEntitiesRef.current.find((e) => e.id === newRelation.targetEntityId)
            ?.name ?? fallbackEntityName;
        const relLabel = getRelationDisplayLabel(
          newRelation,
          worldSchemaRef.current,
          undefined,
          lang
        );
        const arrow = newRelation.direction === 'bidirectional' ? '↔' : '→';
        await recordEvent(
          proj.id,
          'relation_created',
          lang === 'en'
            ? `Created relationship: ${srcName} ${arrow} ${tgtName} (${relLabel})`
            : `Створено зв'язок: ${srcName} ${arrow} ${tgtName} (${relLabel})`
        );
        pushToast('success', "Зв'язок збережено.");
        return newRelation;
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося створити зв'язок: ${err.message}`
            : "Не вдалося створити зв'язок."
        );
        return null;
      }
    },
    [pushToast, recordEvent]
  );

  const updateWorldRelation = useCallback(
    async (
      relationId: string,
      patch: {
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
      }
    ) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      const existing = worldRelationsRef.current.find(
        (r) => r.id === relationId
      );
      if (!existing) return null;

      if (
        !patch.sourceEntityId ||
        !patch.targetEntityId ||
        patch.sourceEntityId === patch.targetEntityId
      ) {
        pushToast(
          'error',
          'Неможливо пов’язати сутність саму із собою.'
        );
        return null;
      }

      const now = new Date().toISOString();
      const updated: WorldRelation = {
        ...existing,
        sourceEntityId: patch.sourceEntityId,
        targetEntityId: patch.targetEntityId,
        relationTypeCode: patch.relationTypeCode,
        direction: patch.direction,
        labelOverride: patch.labelOverride?.trim() || undefined,
        description: patch.description.trim(),
        sourceChapterId: patch.sourceChapterId || null,
        sourceQuote: patch.sourceQuote?.trim() || undefined,
        knowledgePerspectives:
          patch.knowledgePerspectives.length > 0
            ? patch.knowledgePerspectives
            : ['author'],
        history: patch.history,
        provenance: 'USER',
        version: Math.max(1, existing.version) + 1,
        updatedAt: now,
      };

      const diffEntries = diffWorldRelations(
        existing,
        updated,
        worldEntitiesRef.current,
        worldSchemaRef.current,
        'USER',
        now
      );

      try {
        setSaveStatus('saving');
        await adapter.saveWorldRelation(proj.id, updated);
        if (diffEntries.length > 0) {
          await adapter.appendChangelogEntries(proj.id, diffEntries);
          const nextChangelog = [...diffEntries, ...changelogRef.current];
          changelogRef.current = nextChangelog;
          setChangelog(nextChangelog);
        }
        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const nextList = worldRelationsRef.current.map((r) =>
          r.id === relationId ? updated : r
        );
        worldRelationsRef.current = nextList;
        setWorldRelations(nextList);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');
        pushToast('success', "Зміни зв'язку збережено.");
        return updated;
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося оновити зв'язок: ${err.message}`
            : "Не вдалося оновити зв'язок."
        );
        return null;
      }
    },
    [pushToast]
  );

  const deleteWorldRelation = useCallback(
    async (relationId: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const target = worldRelationsRef.current.find((r) => r.id === relationId);
      if (!target) return;

      const now = new Date().toISOString();
      try {
        setSaveStatus('saving');
        await adapter.deleteWorldRelation(proj.id, relationId);
        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const nextList = worldRelationsRef.current.filter(
          (r) => r.id !== relationId
        );
        worldRelationsRef.current = nextList;
        setWorldRelations(nextList);
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const lang = languageRef.current === 'en' ? 'en' : 'uk';
        const fallbackEntityName = lang === 'en' ? 'Entity' : 'Сутність';
        const srcName =
          worldEntitiesRef.current.find((e) => e.id === target.sourceEntityId)
            ?.name ?? fallbackEntityName;
        const tgtName =
          worldEntitiesRef.current.find((e) => e.id === target.targetEntityId)
            ?.name ?? fallbackEntityName;
        const relLabel = getRelationDisplayLabel(
          target,
          worldSchemaRef.current,
          undefined,
          lang
        );
        await recordEvent(
          proj.id,
          'relation_deleted',
          lang === 'en'
            ? `Deleted relationship: ${srcName} — ${tgtName} (${relLabel})`
            : `Видалено зв'язок: ${srcName} — ${tgtName} (${relLabel})`
        );
        pushToast('info', "Зв'язок видалено.");
      } catch {
        setSaveStatus('error');
        pushToast('error', "Не вдалося видалити зв'язок.");
      }
    },
    [pushToast, recordEvent]
  );

  // ============================================================================
  // Stage 4: Single-Field Changelog Rollback
  // ============================================================================
  const rollbackChangelogEntry = useCallback(
    async (entryId: string): Promise<boolean> => {
      await flushWorldEntity();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return false;

      const entry = changelogRef.current.find((c) => c.id === entryId);
      if (!entry) {
        pushToast('warning', 'Запис історії змін не знайдено.');
        return false;
      }

      const now = new Date().toISOString();

      if (entry.targetType === 'schema') {
        pushToast(
          'info',
          'Структурні записи схеми світу є інформаційними та не підлягають точковому відкату.'
        );
        return false;
      }

      if (entry.targetType === 'entity') {
        const target = worldEntitiesRef.current.find(
          (e) => e.id === entry.targetId
        );
        if (!target) {
          pushToast(
            'warning',
            'Неможливо відкотити поле: цільову сутність уже видалено.'
          );
          return false;
        }

        const { updated, previousValue, previousProvenance } =
          applyEntityFieldRollback(target, entry, now);

        const rollbackLog: ChangelogEntry = {
          id: createId('chg'),
          projectId: proj.id,
          timestamp: now,
          targetType: 'entity',
          targetId: updated.id,
          targetLabel: updated.name,
          fieldKey: entry.fieldKey,
          fieldLabel: entry.fieldLabel,
          oldValue: previousValue,
          newValue: entry.oldValue,
          oldProvenance: previousProvenance,
          newProvenance: entry.oldProvenance ?? 'USER',
          actor: 'ROLLBACK',
        };

        try {
          setSaveStatus('saving');
          await adapter.saveWorldEntity(proj.id, updated);
          await adapter.appendChangelogEntries(proj.id, [rollbackLog]);
          const updatedProj: BookProject = { ...proj, updatedAt: now };
          await adapter.saveProject(updatedProj);

          persistedEntitiesSnapshotRef.current.set(updated.id, updated);
          const nextEntities = worldEntitiesRef.current.map((e) =>
            e.id === updated.id ? updated : e
          );
          worldEntitiesRef.current = nextEntities;
          setWorldEntities(nextEntities);

          const nextChangelog = [rollbackLog, ...changelogRef.current];
          changelogRef.current = nextChangelog;
          setChangelog(nextChangelog);

          setActiveProject(updatedProj);
          setProjects((prev) =>
            prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
          );
          setLastSavedAt(now);
          setSaveStatus('saved');

          const lang = languageRef.current === 'en' ? 'en' : 'uk';
          const locFieldLabel = getLocalizedFieldLabel(
            entry.fieldKey,
            entry.fieldLabel,
            lang
          );
          await recordEvent(
            proj.id,
            'changelog_rollback',
            lang === 'en'
              ? `Rolled back field "${locFieldLabel}" of entity "${updated.name}"`
              : `Відкочено поле «${locFieldLabel}» сутності «${updated.name}»`
          );
          pushToast('success', `Поле «${entry.fieldLabel}» відновлено.`);
          return true;
        } catch {
          setSaveStatus('error');
          pushToast('error', 'Не вдалося виконати відкат поля сутності.');
          return false;
        }
      }

      // Relation rollback
      const targetRel = worldRelationsRef.current.find(
        (r) => r.id === entry.targetId
      );
      if (!targetRel) {
        pushToast(
          'warning',
          'Неможливо відкотити поле: цільовий зв’язок уже видалено.'
        );
        return false;
      }

      const { updated, previousValue, previousProvenance } =
        applyRelationFieldRollback(targetRel, entry, now);

      const rollbackLog: ChangelogEntry = {
        id: createId('chg'),
        projectId: proj.id,
        timestamp: now,
        targetType: 'relation',
        targetId: updated.id,
        targetLabel: buildRelationTargetLabel(
          updated,
          worldEntitiesRef.current,
          worldSchemaRef.current
        ),
        fieldKey: entry.fieldKey,
        fieldLabel: entry.fieldLabel,
        oldValue: previousValue,
        newValue: entry.oldValue,
        oldProvenance: previousProvenance,
        newProvenance: entry.oldProvenance ?? updated.provenance,
        actor: 'ROLLBACK',
      };

      try {
        setSaveStatus('saving');
        await adapter.saveWorldRelation(proj.id, updated);
        await adapter.appendChangelogEntries(proj.id, [rollbackLog]);
        const updatedProj: BookProject = { ...proj, updatedAt: now };
        await adapter.saveProject(updatedProj);

        const nextRelations = worldRelationsRef.current.map((r) =>
          r.id === updated.id ? updated : r
        );
        worldRelationsRef.current = nextRelations;
        setWorldRelations(nextRelations);

        const nextChangelog = [rollbackLog, ...changelogRef.current];
        changelogRef.current = nextChangelog;
        setChangelog(nextChangelog);

        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        const lang = languageRef.current === 'en' ? 'en' : 'uk';
        const locFieldLabel = getLocalizedFieldLabel(
          entry.fieldKey,
          entry.fieldLabel,
          lang
        );
        await recordEvent(
          proj.id,
          'changelog_rollback',
          lang === 'en'
            ? `Rolled back field "${locFieldLabel}" of relationship "${rollbackLog.targetLabel}"`
            : `Відкочено поле «${locFieldLabel}» зв’язку «${rollbackLog.targetLabel}»`
        );
        pushToast('success', `Поле «${entry.fieldLabel}» відновлено.`);
        return true;
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося виконати відкат поля зв’язку.');
        return false;
      }
    },
    [flushWorldEntity, pushToast, recordEvent]
  );

  // ============================================================================
  // Stage 4: Fragment-Anchored Manuscript Notes (Strictly Detached from .md)
  // ============================================================================
  const createFragmentNote = useCallback(
    async (
      chapterId: string,
      startOffset: number,
      endOffset: number,
      noteText: string
    ) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      const content = chapterContentRef.current;
      const created = createFragmentNoteFromSelection({
        projectId: proj.id,
        chapterId,
        content,
        startOffset,
        endOffset,
        noteText,
      });
      if (!created) {
        pushToast(
          'warning',
          'Виділіть непорожній фрагмент тексту та введіть текст нотатки.'
        );
        return null;
      }

      try {
        setSaveStatus('saving');
        await adapter.saveFragmentNote(proj.id, created);
        const nextList = [...fragmentNotesRef.current, created].sort(
          (a, b) =>
            a.startOffset - b.startOffset ||
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        fragmentNotesRef.current = nextList;
        setFragmentNotes(nextList);
        setLastSavedAt(created.updatedAt);
        setSaveStatus('saved');
        pushToast('success', 'Фрагментну нотатку збережено.');
        return created;
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося зберегти фрагментну нотатку.');
        return null;
      }
    },
    [pushToast]
  );

  const updateFragmentNoteText = useCallback(
    async (noteId: string, noteText: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const existing = fragmentNotesRef.current.find((n) => n.id === noteId);
      if (!existing) return;

      const trimmed = noteText.trim();
      if (!trimmed) {
        pushToast('warning', 'Текст нотатки не може бути порожнім.');
        return;
      }

      const now = new Date().toISOString();
      const updated: FragmentNote = {
        ...existing,
        noteText: trimmed,
        updatedAt: now,
      };

      try {
        setSaveStatus('saving');
        await adapter.saveFragmentNote(proj.id, updated);
        const nextList = fragmentNotesRef.current.map((n) =>
          n.id === noteId ? updated : n
        );
        fragmentNotesRef.current = nextList;
        setFragmentNotes(nextList);
        setLastSavedAt(now);
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося оновити фрагментну нотатку.');
      }
    },
    [pushToast]
  );

  const reanchorFragmentNote = useCallback(
    async (noteId: string, startOffset: number, endOffset: number) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return false;

      const existing = fragmentNotesRef.current.find((n) => n.id === noteId);
      if (!existing) return false;

      const reanchored = reanchorFragmentNoteToSelection(
        existing,
        chapterContentRef.current,
        startOffset,
        endOffset
      );
      if (!reanchored) {
        pushToast(
          'warning',
          'Спочатку виділіть фрагмент тексту в редакторі для переприв’язки.'
        );
        return false;
      }

      try {
        setSaveStatus('saving');
        await adapter.saveFragmentNote(proj.id, reanchored);
        const nextList = fragmentNotesRef.current
          .map((n) => (n.id === noteId ? reanchored : n))
          .sort(
            (a, b) =>
              a.startOffset - b.startOffset ||
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        fragmentNotesRef.current = nextList;
        setFragmentNotes(nextList);
        setLastSavedAt(reanchored.updatedAt);
        setSaveStatus('saved');
        pushToast('success', 'Нотатку переприв’язано до виділеного фрагмента.');
        return true;
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося переприв’язати нотатку.');
        return false;
      }
    },
    [pushToast]
  );

  const deleteFragmentNote = useCallback(
    async (noteId: string) => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      try {
        setSaveStatus('saving');
        await adapter.deleteFragmentNote(proj.id, noteId);
        const nextList = fragmentNotesRef.current.filter((n) => n.id !== noteId);
        fragmentNotesRef.current = nextList;
        setFragmentNotes(nextList);
        setSaveStatus('saved');
        pushToast('info', 'Фрагментну нотатку видалено.');
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося видалити фрагментну нотатку.');
      }
    },
    [pushToast]
  );

  // ============================================================================
  // Stage 5A: AI Protocol v2.0 Export, Immutable Registry & Permissions
  // ============================================================================
  const createAiExportPackage = useCallback(
    async (selection: AiExportSelection): Promise<ActiveIssuedAiExport | null> => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      try {
        setSaveStatus('saving');
        const allMetas = chaptersMetaRef.current;
        const targetIds =
          selection.scope === 'full'
            ? allMetas.map((c) => c.id)
            : selection.chapterIds;

        const chaptersContent: Record<string, string> = {};
        if (selection.includeChapterText) {
          for (const chId of targetIds) {
            chaptersContent[chId] = await adapter.getChapterContent(proj.id, chId);
          }
        }

        const built = await buildAiExportV2({
          project: proj,
          structure,
          chaptersMeta: allMetas,
          chaptersContent,
          worldSchema: worldSchemaRef.current,
          worldEntities: worldEntitiesRef.current,
          worldRelations: worldRelationsRef.current,
          aiImports: aiImportsRef.current,
          aiProposals: aiProposalsRef.current,
          selection,
        });

        // Persist immutable record to Export Registry FIRST before issuing UI payload
        await adapter.saveAiExport(proj.id, built.record);

        const nextExports = [built.record, ...aiExportsRef.current];
        aiExportsRef.current = nextExports;
        setAiExports(nextExports);

        const issued: ActiveIssuedAiExport = {
          record: built.record,
          pkg: built.pkg,
          jsonString: built.jsonString,
        };
        setActiveIssuedExport(issued);
        setLastSavedAt(built.record.created_at);
        setSaveStatus('saved');

        await recordEvent(
          proj.id,
          'ai_export_created',
          languageRef.current === 'en'
            ? `Created AI package v2.0 (${built.record.export_id}): ${built.record.counts.chapters} ch., ${built.record.counts.entities} ent., ${built.record.counts.relations} rel.`
            : `Сформовано AI-пакет v2.0 (${built.record.export_id}): ${built.record.counts.chapters} розд., ${built.record.counts.entities} сутн., ${built.record.counts.relations} зв.`
        );
        pushToast(
          'success',
          `Пакет ${built.record.export_id} зафіксовано в локальному реєстрі.`
        );
        return issued;
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка формування AI-пакета: ${err.message}`
            : 'Не вдалося сформувати пакет протоколу AI v2.0.'
        );
        return null;
      }
    },
    [flushAllPending, pushToast, recordEvent, structure]
  );

  const updateAiPermissions = useCallback(
    async (
      nextOrUpdater:
        | AiProjectPermissions
        | ((prev: AiProjectPermissions) => AiProjectPermissions),
      actionLabel?: string
    ) => {
      const resolvedActionLabel =
        actionLabel ??
        (languageRef.current === 'en'
          ? 'Updated AI permissions'
          : 'Оновлено дозволи ШІ');
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const now = new Date().toISOString();
      const prevPerms = normalizeAiPermissions(proj.aiPermissions);
      const rawNext =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(prevPerms)
          : nextOrUpdater;
      const nextPerms: AiProjectPermissions = {
        ...normalizeAiPermissions(rawNext),
        updatedAt: now,
      };

      const updatedProj: BookProject = {
        ...proj,
        aiPermissions: nextPerms,
        updatedAt: now,
      };

      const summarizePerms = (p: AiProjectPermissions) => ({
        allowCreateEntities: p.allowCreateEntities,
        allowUpdateEntities: p.allowUpdateEntities,
        allowCreateRelations: p.allowCreateRelations,
        allowUpdateRelations: p.allowUpdateRelations,
        allowedEntityCategories: p.allowedEntityCategories,
        source: p.source,
      });

      const changelogEntry: ChangelogEntry = {
        id: createId('chg'),
        projectId: proj.id,
        timestamp: now,
        targetType: 'schema',
        targetId: 'ai_permissions',
        targetLabel: 'Політика дозволів ШІ',
        fieldKey: 'ai_permissions',
        fieldLabel: 'Дозволи ШІ',
        oldValue: summarizePerms(prevPerms),
        newValue: summarizePerms(nextPerms),
        actor: 'USER',
      };

      try {
        setSaveStatus('saving');
        await adapter.saveProject(updatedProj);
        await adapter.appendChangelogEntries(proj.id, [changelogEntry]);

        const nextChangelog = [changelogEntry, ...changelogRef.current];
        changelogRef.current = nextChangelog;
        setChangelog(nextChangelog);

        activeProjectRef.current = updatedProj;
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        setLastSavedAt(now);
        setSaveStatus('saved');

        await recordEvent(
          proj.id,
          'ai_permissions_updated',
          resolvedActionLabel,
          1
        );
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка збереження дозволів ШІ: ${err.message}`
            : 'Не вдалося зберегти дозволи ШІ.'
        );
      }
    },
    [pushToast, recordEvent]
  );

  // ============================================================================
  // Stage 5B: AI Protocol v2.0 Import, Proposal Queue & Safe Session Rollback
  // ============================================================================
  const importAiResponseJson = useCallback(
    async (
      rawText: string
    ): Promise<{ ok: boolean; error?: string; session?: AiImportSession }> => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) {
        return { ok: false, error: 'Немає активного проєкту.' };
      }

      try {
        setSaveStatus('saving');
        const result = await validateAndParseAiImportPackage({
          rawText,
          activeProject: proj,
          worldSchema: worldSchemaRef.current,
          worldEntities: worldEntitiesRef.current,
          worldRelations: worldRelationsRef.current,
          chaptersMeta: chaptersMetaRef.current,
          aiExports: aiExportsRef.current,
          existingProposals: aiProposalsRef.current,
        });

        if (result.session) {
          await adapter.saveAiImport(proj.id, result.session);
          if (result.proposals.length > 0) {
            await adapter.saveAllAiProposals(proj.id, result.proposals);
          }

          const nextImports = [result.session, ...aiImportsRef.current];
          aiImportsRef.current = nextImports;
          setAiImports(nextImports);

          if (result.proposals.length > 0) {
            const nextProposals = [...result.proposals, ...aiProposalsRef.current];
            aiProposalsRef.current = nextProposals;
            setAiProposals(nextProposals);
          }
        }

        if (!result.ok || !result.session) {
          setSaveStatus('saved');
          pushToast(
            'error',
            result.error ?? 'Пакет відповіді ШІ відхилено валідатором.'
          );
          return {
            ok: false,
            error: result.error,
            session: result.session,
          };
        }

        setLastSavedAt(result.session.imported_at);
        setSaveStatus('saved');

        const { pending, duplicatesSkipped, invalid } = result.session.summary;
        await recordEvent(
          proj.id,
          'ai_import_validated',
          languageRef.current === 'en'
            ? `Imported AI response (${result.session.import_id}): ${pending} proposals for review, ${duplicatesSkipped} duplicates skipped, ${invalid} rejected by validation.`
            : `Імпортовано відповідь ШІ (${result.session.import_id}): ${pending} пропозицій на розгляд, ${duplicatesSkipped} дублік. пропущено, ${invalid} відхилено валідацією.`
        );
        pushToast(
          pending > 0 ? 'success' : 'info',
          pending > 0
            ? `Перевірено ${result.session.import_id}: створено ${pending} карток пропозицій.`
            : `Перевірено ${result.session.import_id}: нових пропозицій не додано (дублікати: ${duplicatesSkipped}, помилки: ${invalid}).`
        );

        return { ok: true, session: result.session };
      } catch (err) {
        setSaveStatus('error');
        const message =
          err instanceof Error
            ? `Помилка імпорту JSON ШІ: ${err.message}`
            : 'Не вдалося перевірити відповідь ШІ.';
        pushToast('error', message);
        return { ok: false, error: message };
      }
    },
    [flushAllPending, pushToast, recordEvent]
  );

  const acceptAiProposal = useCallback(
    async (
      proposalId: string,
      editedOverride?: Record<string, unknown>
    ): Promise<boolean> => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return false;

      const proposal = aiProposalsRef.current.find((p) => p.id === proposalId);
      if (!proposal) return false;
      if (proposal.status !== 'PENDING' && proposal.status !== 'POSTPONED') {
        return false;
      }

      const session = aiImportsRef.current.find(
        (s) => s.import_id === proposal.importId
      );
      if (!session) return false;
      if (session.status === 'ROLLED_BACK') {
        pushToast('warning', 'Цей сеанс імпорту вже відкочено.');
        return false;
      }

      // Check temp_id dependency before accepting
      if (proposal.dependsOnTempIds && proposal.dependsOnTempIds.length > 0) {
        const unresolved = proposal.dependsOnTempIds.filter((tid) => {
          const resolvedId = session.tempIdMap[tid];
          return (
            !resolvedId ||
            !worldEntitiesRef.current.some((e) => e.id === resolvedId)
          );
        });
        if (unresolved.length > 0) {
          pushToast(
            'warning',
            `Спочатку прийміть створення нової сутності (${unresolved.join(', ')}).`
          );
          return false;
        }
      }

      const now = new Date().toISOString();
      const wasEdited = Boolean(
        editedOverride && Object.keys(editedOverride).length > 0
      );
      const prov: ProvenanceStatus = wasEdited ? 'USER' : 'AI_IMPORTED';

      try {
        setSaveStatus('saving');

        // Guarantee pre-import snapshot exists before first mutation of the session
        if (session.appliedSnapshots.length === 0) {
          const preSnap = await adapter.exportProjectSnapshot(proj.id);
          if (preSnap) {
            await adapter.saveAiImportBackup(
              proj.id,
              session.import_id,
              'pre',
              preSnap
            );
          }
        }

        let nextTempIdMap = { ...session.tempIdMap };
        let appliedSnapshot: AiImportAppliedSnapshot | null = null;
        let resolvedEntityId = proposal.resolvedEntityId ?? null;
        let resolvedRelationId = proposal.resolvedRelationId ?? null;
        let appliedValue: unknown = proposal.proposedValue;
        const newChangelog: ChangelogEntry[] = [];

        if (proposal.type === 'CREATE_ENTITY') {
          const entity = buildEntityFromCreateProposal(
            proposal,
            proj.id,
            worldSchemaRef.current,
            editedOverride,
            now
          );
          await adapter.saveWorldEntity(proj.id, entity);

          const chg = buildEntityCreatedChangelogEntries(
            entity,
            worldSchemaRef.current,
            now
          );
          newChangelog.push(...chg);

          const nextEntities = [...worldEntitiesRef.current, entity];
          worldEntitiesRef.current = nextEntities;
          setWorldEntities(nextEntities);
          persistedEntitiesSnapshotRef.current.set(entity.id, entity);

          if (proposal.tempId) {
            nextTempIdMap[proposal.tempId] = entity.id;
          }
          resolvedEntityId = entity.id;
          appliedValue = entity.name;
          appliedSnapshot = {
            proposalId: proposal.id,
            targetType: 'entity',
            targetId: entity.id,
            action: 'CREATED',
            appliedVersion: entity.version,
          };
        } else if (proposal.type === 'UPDATE_ENTITY_FIELD') {
          const targetId = String(proposal.payload.targetEntityId ?? '');
          const targetEntity = worldEntitiesRef.current.find(
            (e) => e.id === targetId
          );
          if (!targetEntity) {
            setSaveStatus('saved');
            pushToast(
              'error',
              'Цільову сутність не знайдено — можливо, її було видалено.'
            );
            return false;
          }

          const fieldKey = String(
            proposal.payload.fieldKey ?? proposal.fieldKey ?? ''
          );
          const nextVal =
            editedOverride &&
            Object.prototype.hasOwnProperty.call(editedOverride, 'proposedValue')
              ? editedOverride.proposedValue
              : proposal.proposedValue;

          const beforeVal = readEntityFieldValue(targetEntity, fieldKey);
          const beforeProv = getEntityFieldProvenance(targetEntity, fieldKey);
          const updatedEntity = applyFieldUpdateToEntity(
            targetEntity,
            fieldKey,
            nextVal,
            prov,
            now
          );

          await adapter.saveWorldEntity(proj.id, updatedEntity);
          const chg = diffWorldEntities(
            targetEntity,
            updatedEntity,
            worldSchemaRef.current,
            wasEdited ? 'USER' : 'AI_IMPORT',
            now
          );
          newChangelog.push(...chg);

          const nextEntities = worldEntitiesRef.current.map((e) =>
            e.id === updatedEntity.id ? updatedEntity : e
          );
          worldEntitiesRef.current = nextEntities;
          setWorldEntities(nextEntities);
          persistedEntitiesSnapshotRef.current.set(
            updatedEntity.id,
            updatedEntity
          );

          resolvedEntityId = updatedEntity.id;
          appliedValue = readEntityFieldValue(updatedEntity, fieldKey);
          appliedSnapshot = {
            proposalId: proposal.id,
            targetType: 'entity',
            targetId: updatedEntity.id,
            action: 'UPDATED',
            fieldKey,
            beforeValue: beforeVal,
            beforeProvenance: beforeProv,
            afterValue: appliedValue,
            appliedVersion: updatedEntity.version,
          };
        } else if (proposal.type === 'CREATE_RELATION') {
          const relation = buildRelationFromCreateProposal(
            proposal,
            proj.id,
            nextTempIdMap,
            worldSchemaRef.current,
            editedOverride,
            now
          );
          if (
            !relation ||
            !worldEntitiesRef.current.some(
              (e) => e.id === relation.sourceEntityId
            ) ||
            !worldEntitiesRef.current.some(
              (e) => e.id === relation.targetEntityId
            )
          ) {
            setSaveStatus('saved');
            pushToast(
              'error',
              'Не вдалося створити зв’язок: одну зі сторін не знайдено.'
            );
            return false;
          }

          await adapter.saveWorldRelation(proj.id, relation);
          const chg = buildRelationCreatedChangelogEntries(
            relation,
            worldEntitiesRef.current,
            worldSchemaRef.current,
            now
          );
          newChangelog.push(...chg);

          const nextRelations = [...worldRelationsRef.current, relation];
          worldRelationsRef.current = nextRelations;
          setWorldRelations(nextRelations);

          resolvedRelationId = relation.id;
          appliedValue = buildRelationTargetLabel(
            relation,
            worldEntitiesRef.current,
            worldSchemaRef.current
          );
          appliedSnapshot = {
            proposalId: proposal.id,
            targetType: 'relation',
            targetId: relation.id,
            action: 'CREATED',
            appliedVersion: relation.version,
          };
        } else if (proposal.type === 'UPDATE_RELATION') {
          const targetRelId = String(proposal.payload.targetRelationId ?? '');
          const targetRel = worldRelationsRef.current.find(
            (r) => r.id === targetRelId
          );
          if (!targetRel) {
            setSaveStatus('saved');
            pushToast(
              'error',
              'Цільовий зв’язок не знайдено — можливо, його було видалено.'
            );
            return false;
          }

          const rawField = String(
            proposal.payload.fieldKey ?? proposal.fieldKey ?? ''
          );
          const cleanKey = rawField.startsWith('relation:')
            ? rawField.slice('relation:'.length)
            : rawField;
          const nextVal =
            editedOverride &&
            Object.prototype.hasOwnProperty.call(editedOverride, 'proposedValue')
              ? editedOverride.proposedValue
              : proposal.proposedValue;

          const beforeVal = readRelationFieldValue(targetRel, cleanKey);
          const beforeProv = targetRel.provenance;
          const updatedRel = applyFieldUpdateToRelation(
            targetRel,
            cleanKey,
            nextVal,
            prov,
            now
          );

          await adapter.saveWorldRelation(proj.id, updatedRel);
          const chg = diffWorldRelations(
            targetRel,
            updatedRel,
            worldEntitiesRef.current,
            worldSchemaRef.current,
            wasEdited ? 'USER' : 'AI_IMPORT',
            now
          );
          newChangelog.push(...chg);

          const nextRelations = worldRelationsRef.current.map((r) =>
            r.id === updatedRel.id ? updatedRel : r
          );
          worldRelationsRef.current = nextRelations;
          setWorldRelations(nextRelations);

          resolvedRelationId = updatedRel.id;
          appliedValue = readRelationFieldValue(updatedRel, cleanKey);
          appliedSnapshot = {
            proposalId: proposal.id,
            targetType: 'relation',
            targetId: updatedRel.id,
            action: 'UPDATED',
            fieldKey: `relation:${cleanKey}`,
            beforeValue: beforeVal,
            beforeProvenance: beforeProv,
            afterValue: appliedValue,
            appliedVersion: updatedRel.version,
          };
        }

        if (newChangelog.length > 0) {
          await adapter.appendChangelogEntries(proj.id, newChangelog);
          const nextChg = [...newChangelog.reverse(), ...changelogRef.current];
          changelogRef.current = nextChg;
          setChangelog(nextChg);
        }

        const updatedProposal: AiProposal = {
          ...proposal,
          status: wasEdited ? 'EDITED_ACCEPTED' : 'ACCEPTED',
          appliedValue,
          resolvedEntityId,
          resolvedRelationId,
          decidedAt: now,
        };

        const nextProposals = aiProposalsRef.current.map((p) =>
          p.id === updatedProposal.id ? updatedProposal : p
        );
        aiProposalsRef.current = nextProposals;
        setAiProposals(nextProposals);

        const nextSessionBase: AiImportSession = {
          ...session,
          tempIdMap: nextTempIdMap,
          appliedSnapshots: appliedSnapshot
            ? [...session.appliedSnapshots, appliedSnapshot]
            : session.appliedSnapshots,
        };
        const updatedSession = recomputeSessionSummary(
          nextSessionBase,
          nextProposals
        );

        await adapter.saveAiProposal(proj.id, updatedProposal);
        await adapter.saveAiImport(proj.id, updatedSession);

        const nextImports = aiImportsRef.current.map((s) =>
          s.import_id === updatedSession.import_id ? updatedSession : s
        );
        aiImportsRef.current = nextImports;
        setAiImports(nextImports);

        const postSnap = await adapter.exportProjectSnapshot(proj.id);
        if (postSnap) {
          await adapter.saveAiImportBackup(
            proj.id,
            updatedSession.import_id,
            'post',
            postSnap
          );
        }

        setLastSavedAt(now);
        setSaveStatus('saved');

        await recordEvent(
          proj.id,
          'ai_proposal_accepted',
          languageRef.current === 'en'
            ? `${wasEdited ? 'Edited and accepted' : 'Accepted'} AI proposal: "${proposal.targetLabel}"`
            : `${wasEdited ? 'Змінено і прийнято' : 'Прийнято'} AI-пропозицію: «${proposal.targetLabel}»`
        );
        pushToast(
          'success',
          wasEdited
            ? `Пропозицію відредаговано та застосовано: «${proposal.targetLabel}».`
            : `Пропозицію прийнято: «${proposal.targetLabel}».`
        );
        return true;
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка застосування пропозиції: ${err.message}`
            : 'Не вдалося застосувати пропозицію ШІ.'
        );
        return false;
      }
    },
    [flushAllPending, pushToast, recordEvent]
  );

  const rejectAiProposal = useCallback(
    async (proposalId: string, rejectionNote?: string): Promise<void> => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const proposal = aiProposalsRef.current.find((p) => p.id === proposalId);
      if (!proposal) return;
      if (proposal.status !== 'PENDING' && proposal.status !== 'POSTPONED') {
        return;
      }

      const now = new Date().toISOString();
      const updatedProposal: AiProposal = {
        ...proposal,
        status: 'REJECTED',
        rejectionNote: rejectionNote?.trim() || undefined,
        decidedAt: now,
      };

      const nextProposals = aiProposalsRef.current.map((p) =>
        p.id === updatedProposal.id ? updatedProposal : p
      );
      aiProposalsRef.current = nextProposals;
      setAiProposals(nextProposals);

      const session = aiImportsRef.current.find(
        (s) => s.import_id === proposal.importId
      );
      const updatedSession = session
        ? recomputeSessionSummary(session, nextProposals)
        : null;

      try {
        setSaveStatus('saving');
        await adapter.saveAiProposal(proj.id, updatedProposal);
        if (updatedSession) {
          await adapter.saveAiImport(proj.id, updatedSession);
          const nextImports = aiImportsRef.current.map((s) =>
            s.import_id === updatedSession.import_id ? updatedSession : s
          );
          aiImportsRef.current = nextImports;
          setAiImports(nextImports);
        }
        setLastSavedAt(now);
        setSaveStatus('saved');

        await recordEvent(
          proj.id,
          'ai_proposal_rejected',
          languageRef.current === 'en'
            ? `Rejected AI proposal: "${proposal.targetLabel}"`
            : `Відхилено AI-пропозицію: «${proposal.targetLabel}»`
        );
        pushToast('info', `Пропозицію відхилено: «${proposal.targetLabel}».`);
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося зберегти відхилення пропозиції.');
      }
    },
    [pushToast, recordEvent]
  );

  const postponeAiProposal = useCallback(
    async (proposalId: string): Promise<void> => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const proposal = aiProposalsRef.current.find((p) => p.id === proposalId);
      if (!proposal || proposal.status !== 'PENDING') return;

      const now = new Date().toISOString();
      const updatedProposal: AiProposal = {
        ...proposal,
        status: 'POSTPONED',
        decidedAt: now,
      };

      const nextProposals = aiProposalsRef.current.map((p) =>
        p.id === updatedProposal.id ? updatedProposal : p
      );
      aiProposalsRef.current = nextProposals;
      setAiProposals(nextProposals);

      const session = aiImportsRef.current.find(
        (s) => s.import_id === proposal.importId
      );
      const updatedSession = session
        ? recomputeSessionSummary(session, nextProposals)
        : null;

      try {
        setSaveStatus('saving');
        await adapter.saveAiProposal(proj.id, updatedProposal);
        if (updatedSession) {
          await adapter.saveAiImport(proj.id, updatedSession);
          const nextImports = aiImportsRef.current.map((s) =>
            s.import_id === updatedSession.import_id ? updatedSession : s
          );
          aiImportsRef.current = nextImports;
          setAiImports(nextImports);
        }
        setLastSavedAt(now);
        setSaveStatus('saved');
        pushToast('info', 'Пропозицію відкладено.');
      } catch {
        setSaveStatus('error');
        pushToast('error', 'Не вдалося відкласти пропозицію.');
      }
    },
    [pushToast]
  );

  const rollbackAiImportSession = useCallback(
    async (importId: string): Promise<void> => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      const session = aiImportsRef.current.find((s) => s.import_id === importId);
      if (!session || session.status === 'ROLLED_BACK') return;

      const now = new Date().toISOString();
      try {
        setSaveStatus('saving');
        const rollbackResult = computeSafeSessionRollback({
          session,
          worldEntities: worldEntitiesRef.current,
          worldRelations: worldRelationsRef.current,
          worldSchema: worldSchemaRef.current,
          now,
        });

        for (const ent of rollbackResult.updatedEntities) {
          await adapter.saveWorldEntity(proj.id, ent);
        }
        for (const entId of rollbackResult.deletedEntityIds) {
          await adapter.deleteWorldEntity(proj.id, entId);
        }
        for (const rel of rollbackResult.updatedRelations) {
          await adapter.saveWorldRelation(proj.id, rel);
        }
        for (const relId of rollbackResult.deletedRelationIds) {
          await adapter.deleteWorldRelation(proj.id, relId);
        }
        if (rollbackResult.changelogEntries.length > 0) {
          await adapter.appendChangelogEntries(
            proj.id,
            rollbackResult.changelogEntries
          );
          const nextChg = [
            ...rollbackResult.changelogEntries.reverse(),
            ...changelogRef.current,
          ];
          changelogRef.current = nextChg;
          setChangelog(nextChg);
        }

        worldEntitiesRef.current = rollbackResult.nextEntities;
        setWorldEntities(rollbackResult.nextEntities);
        persistedEntitiesSnapshotRef.current = new Map(
          rollbackResult.nextEntities.map((e) => [e.id, e])
        );

        if (
          activeEntityId &&
          rollbackResult.deletedEntityIds.includes(activeEntityId)
        ) {
          setActiveEntityId(null);
        }

        worldRelationsRef.current = rollbackResult.nextRelations;
        setWorldRelations(rollbackResult.nextRelations);

        // Pending/Postponed proposals from a rolled-back session move back out of queue as rejected by rollback
        const nextProposals = aiProposalsRef.current.map((p) => {
          if (p.importId !== importId) return p;
          if (p.status === 'PENDING' || p.status === 'POSTPONED') {
            return {
              ...p,
              status: 'REJECTED' as const,
              rejectionNote: 'Сеанс імпорту відкочено автором',
              decidedAt: now,
            };
          }
          return p;
        });
        aiProposalsRef.current = nextProposals;
        setAiProposals(nextProposals);

        const changedProposals = nextProposals.filter(
          (p) => p.importId === importId
        );
        if (changedProposals.length > 0) {
          await adapter.saveAllAiProposals(proj.id, changedProposals);
        }

        const rolledSession: AiImportSession = recomputeSessionSummary(
          {
            ...session,
            status: 'ROLLED_BACK',
            rolledBackAt: now,
          },
          nextProposals
        );
        await adapter.saveAiImport(proj.id, rolledSession);

        const nextImports = aiImportsRef.current.map((s) =>
          s.import_id === importId ? rolledSession : s
        );
        aiImportsRef.current = nextImports;
        setAiImports(nextImports);

        setLastSavedAt(now);
        setSaveStatus('saved');

        const skippedCount = rollbackResult.skippedDueToAuthorEdits.length;
        await recordEvent(
          proj.id,
          'ai_session_rolled_back',
          languageRef.current === 'en'
            ? `Rolled back AI import ${importId}: reverted ${rollbackResult.revertedCount} changes${
                skippedCount > 0
                  ? `, preserved ${skippedCount} later author edits`
                  : ''
              }.`
            : `Відкочено AI-імпорт ${importId}: повернено ${rollbackResult.revertedCount} змін${
                skippedCount > 0
                  ? `, збережено ${skippedCount} пізніших авторських правок`
                  : ''
              }.`
        );

        if (skippedCount > 0) {
          pushToast(
            'warning',
            `Сеанс ${importId} відкочено (${rollbackResult.revertedCount} змін). Збережено авторські правки: ${rollbackResult.skippedDueToAuthorEdits.slice(0, 2).join('; ')}.`
          );
        } else {
          pushToast(
            'success',
            `Сеанс ${importId} безпечно відкочено (повернено ${rollbackResult.revertedCount} змін).`
          );
        }
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка відкату сеансу: ${err.message}`
            : 'Не вдалося виконати відкат сеансу імпорту.'
        );
      }
    },
    [activeEntityId, flushAllPending, pushToast, recordEvent]
  );

  // Stage 7D: Linked Source Document (.md / .txt) Pull & Push
  const buildPullPreview = useCallback(
    (rawText: string, fileName: string): LinkedDocumentPullPreview => {
      const parsed = parseMarkdownImport(rawText, fileName);
      const rawChapters = parsed.hasH2Headings
        ? parsed.splitChapters
        : [parsed.singleChapter];

      const chapters: ParsedMdChapter[] = rawChapters
        .map((ch) => ({
          title: ch.title.trim() || 'Розділ',
          // Strip trailing --- horizontal rule separator added by buildBookMarkdown
          content: ch.content.replace(/(?:\r?\n)+---\s*$/, '').trim(),
        }))
        .filter((ch) => ch.title.length > 0 || ch.content.length > 0);

      const existingTitles = new Set(
        chaptersMetaRef.current.map((m) =>
          m.title.trim().toLocaleLowerCase('uk-UA')
        )
      );

      let updatedCount = 0;
      let createdCount = 0;
      const seenInImport = new Set<string>();

      for (const ch of chapters) {
        const normTitle = ch.title.toLocaleLowerCase('uk-UA');
        if (existingTitles.has(normTitle) && !seenInImport.has(normTitle)) {
          updatedCount += 1;
          seenInImport.add(normTitle);
        } else {
          createdCount += 1;
        }
      }

      return {
        fileName,
        chapters,
        updatedCount,
        createdCount,
      };
    },
    []
  );

  const pickLinkedDocument = useCallback(async (): Promise<{
    status: 'linked' | 'fallback_input' | 'cancelled';
  }> => {
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return { status: 'cancelled' };

    try {
      // 1. Electron Desktop Bridge native file picker
      if (
        typeof window !== 'undefined' &&
        typeof window.writingStudioDesktop?.pickDocumentFile === 'function'
      ) {
        const picked = await window.writingStudioDesktop.pickDocumentFile();
        if (!picked) return { status: 'cancelled' };

        const now = new Date().toISOString();
        const updatedProj: BookProject = {
          ...proj,
          updatedAt: now,
          linkedDocument: {
            fileName: picked.name,
            filePath: picked.path,
            lastSyncedAt: proj.linkedDocument?.lastSyncedAt ?? null,
            lastDirection: proj.linkedDocument?.lastDirection ?? null,
          },
        };
        await adapter.saveProject(updatedProj);
        activeProjectRef.current = updatedProj;
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        pushToast(
          'success',
          `Документ «${picked.name}» прив’язано до книги.`
        );
        return { status: 'linked' };
      }

      // 2. Browser File System Access API
      const win = window as FilePickerWindow;
      if (typeof win.showOpenFilePicker === 'function') {
        const handles = await win.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'Рукопис (.md, .txt)',
              accept: {
                'text/markdown': ['.md', '.markdown'],
                'text/plain': ['.txt'],
              },
            },
          ],
        });
        const handle = handles?.[0];
        if (!handle) return { status: 'cancelled' };

        linkedDocHandlesRef.current.set(proj.id, handle);
        const now = new Date().toISOString();
        const updatedProj: BookProject = {
          ...proj,
          updatedAt: now,
          linkedDocument: {
            fileName: handle.name,
            filePath: null,
            lastSyncedAt: proj.linkedDocument?.lastSyncedAt ?? null,
            lastDirection: proj.linkedDocument?.lastDirection ?? null,
          },
        };
        await adapter.saveProject(updatedProj);
        activeProjectRef.current = updatedProj;
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );
        pushToast(
          'success',
          `Документ «${handle.name}» прив’язано до книги.`
        );
        return { status: 'linked' };
      }

      return { status: 'fallback_input' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
      return { status: 'fallback_input' };
    }
  }, [pushToast]);

  const bindFallbackLinkedDocumentFile = useCallback(
    async (
      file: File
    ): Promise<LinkedDocumentPullPreview | null> => {
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return null;

      try {
        const text = await file.text();
        linkedDocFallbackTextRef.current.set(proj.id, {
          fileName: file.name,
          text,
        });

        const now = new Date().toISOString();
        const updatedProj: BookProject = {
          ...proj,
          updatedAt: now,
          linkedDocument: {
            fileName: file.name,
            filePath: null,
            lastSyncedAt: proj.linkedDocument?.lastSyncedAt ?? null,
            lastDirection: proj.linkedDocument?.lastDirection ?? null,
          },
        };
        await adapter.saveProject(updatedProj);
        activeProjectRef.current = updatedProj;
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );

        return buildPullPreview(text, file.name);
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error
            ? `Не вдалося прочитати файл: ${err.message}`
            : 'Не вдалося прочитати обраний документ.'
        );
        return null;
      }
    },
    [buildPullPreview, pushToast]
  );

  const preparePullFromLinkedDocument = useCallback(async (): Promise<
    | { status: 'ready'; preview: LinkedDocumentPullPreview }
    | { status: 'needs_file' }
    | { status: 'error' }
  > => {
    const proj = activeProjectRef.current;
    const linked = proj?.linkedDocument;
    if (!proj || !linked) return { status: 'needs_file' };

    try {
      // 1. Electron desktop bridge readTextFile
      if (
        linked.filePath &&
        typeof window !== 'undefined' &&
        typeof window.writingStudioDesktop?.readTextFile === 'function'
      ) {
        const text = await window.writingStudioDesktop.readTextFile(
          linked.filePath
        );
        return {
          status: 'ready',
          preview: buildPullPreview(text, linked.fileName),
        };
      }

      // 2. Session FileSystemFileHandle
      const handle = linkedDocHandlesRef.current.get(proj.id);
      if (handle) {
        const file = await handle.getFile();
        const text = await file.text();
        return {
          status: 'ready',
          preview: buildPullPreview(text, handle.name),
        };
      }

      // 3. Session fallback file content
      const fallback = linkedDocFallbackTextRef.current.get(proj.id);
      if (fallback) {
        return {
          status: 'ready',
          preview: buildPullPreview(fallback.text, fallback.fileName),
        };
      }

      return { status: 'needs_file' };
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка читання пов’язаного документа: ${err.message}`
          : 'Не вдалося прочитати пов’язаний документ.'
      );
      return { status: 'error' };
    }
  }, [buildPullPreview, pushToast]);

  const applyPullFromLinkedDocument = useCallback(
    async (preview: LinkedDocumentPullPreview) => {
      await flushAllPending();
      const adapter = adapterRef.current;
      const proj = activeProjectRef.current;
      if (!adapter || !proj) return;

      if (preview.chapters.length === 0) {
        pushToast('warning', 'У документі не знайдено тексту для синхронізації.');
        return;
      }

      const now = new Date().toISOString();
      try {
        setSaveStatus('saving');

        const nextMetas = [...chaptersMetaRef.current];
        const parts = [...structure.parts];
        let targetPart = parts[0];
        if (!targetPart) {
          targetPart = {
            id: createId('part'),
            title: 'Частина I',
            order: 0,
            chapterIds: [],
          };
          parts.push(targetPart);
        }

        const matchedMetaIds = new Set<string>();
        const newChapterIds: string[] = [];
        let firstTouchedId: string | null = null;
        let activeChapterNewContent: string | null = null;

        for (const incoming of preview.chapters) {
          const normTitle = incoming.title.trim().toLocaleLowerCase('uk-UA');
          const existingIdx = nextMetas.findIndex(
            (m) =>
              !matchedMetaIds.has(m.id) &&
              m.title.trim().toLocaleLowerCase('uk-UA') === normTitle
          );

          if (existingIdx !== -1) {
            const existing = nextMetas[existingIdx];
            matchedMetaIds.add(existing.id);
            const updatedMeta: ChapterMeta = {
              ...existing,
              title: incoming.title.trim() || existing.title,
              wordCount: countWords(incoming.content),
              updatedAt: now,
            };
            nextMetas[existingIdx] = updatedMeta;
            await adapter.saveChapterMeta(proj.id, updatedMeta);
            await adapter.saveChapterContent(
              proj.id,
              updatedMeta.id,
              incoming.content
            );
            if (!firstTouchedId) firstTouchedId = updatedMeta.id;
            if (activeChapterId === updatedMeta.id) {
              activeChapterNewContent = incoming.content;
            }
          } else {
            const chId = createId('ch');
            const newMeta: ChapterMeta = {
              id: chId,
              partId: targetPart.id,
              title: incoming.title.trim() || `Розділ ${nextMetas.length + 1}`,
              order: targetPart.chapterIds.length + newChapterIds.length,
              status: 'draft',
              wordCount: countWords(incoming.content),
              createdAt: now,
              updatedAt: now,
            };
            nextMetas.push(newMeta);
            newChapterIds.push(chId);
            await adapter.saveChapterMeta(proj.id, newMeta);
            await adapter.saveChapterContent(proj.id, chId, incoming.content);
            if (!firstTouchedId) firstTouchedId = chId;
          }
        }

        const nextStructure: ManuscriptStructure = {
          parts: parts.map((p) =>
            p.id === targetPart!.id
              ? { ...p, chapterIds: [...p.chapterIds, ...newChapterIds] }
              : p
          ),
        };
        await adapter.saveStructure(proj.id, nextStructure);

        const updatedProj: BookProject = {
          ...proj,
          updatedAt: now,
          linkedDocument: {
            fileName: preview.fileName,
            filePath: proj.linkedDocument?.filePath ?? null,
            lastSyncedAt: now,
            lastDirection: 'pull',
          },
        };
        await adapter.saveProject(updatedProj);

        chaptersMetaRef.current = nextMetas;
        setChaptersMeta(nextMetas);
        setStructure(nextStructure);
        activeProjectRef.current = updatedProj;
        setActiveProject(updatedProj);
        setProjects((prev) =>
          prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
        );

        if (activeChapterNewContent !== null) {
          setChapterContent(activeChapterNewContent);
        } else if (!activeChapterId && firstTouchedId) {
          const content = await adapter.getChapterContent(
            proj.id,
            firstTouchedId
          );
          setActiveChapterId(firstTouchedId);
          setChapterContent(content);
        }

        setLastSavedAt(now);
        setSaveStatus('saved');

        await recordEvent(
          proj.id,
          'md_imported',
          languageRef.current === 'en'
            ? `Synced from "${preview.fileName}": updated ${preview.updatedCount}, added ${preview.createdCount}`
            : `Синхронізовано з «${preview.fileName}»: оновлено ${preview.updatedCount}, додано ${preview.createdCount}`
        );
        pushToast(
          'success',
          `Підтягнуто з «${preview.fileName}»: оновлено ${preview.updatedCount}, нових розділів — ${preview.createdCount}.`
        );
      } catch (err) {
        setSaveStatus('error');
        pushToast(
          'error',
          err instanceof Error
            ? `Помилка синхронізації з файлом: ${err.message}`
            : 'Не вдалося оновити розділи з пов’язаного документа.'
        );
      }
    },
    [
      activeChapterId,
      flushAllPending,
      pushToast,
      recordEvent,
      structure.parts,
    ]
  );

  const pushToLinkedDocument = useCallback(async () => {
    await flushAllPending();
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return;

    const stats = computeBookExportPreviewStats(structure, chaptersMeta, 'all');
    if (stats.chaptersCount === 0) {
      pushToast('warning', 'У книзі ще немає розділів для запису у файл.');
      return;
    }

    try {
      const chaptersContent: Record<string, string> = {};
      for (const group of stats.orderedParts) {
        for (const ch of group.chapters) {
          const rawContent = await adapter.getChapterContent(proj.id, ch.id);
          chaptersContent[ch.id] = rawContent ?? '';
        }
      }

      // Clean manuscript prose with ## Chapter headings, strictly excluding private notes
      const mdText = buildBookMarkdown({
        project: proj,
        structure,
        chaptersMeta,
        chaptersContent,
        options: {
          chapterFilter: 'all',
          includeTitlePage: false,
          includeTableOfContents: false,
          includePartHeadings: false,
          chapterPageBreaks: false,
        },
      });

      const linked = proj.linkedDocument;
      const targetFileName =
        linked?.fileName || buildBookExportFilename(proj.title, 'md');
      const now = new Date().toISOString();

      let wroteDirectly = false;

      // 1. Electron Desktop Bridge direct write
      if (
        linked?.filePath &&
        typeof window !== 'undefined' &&
        typeof window.writingStudioDesktop?.writeTextFile === 'function'
      ) {
        await window.writingStudioDesktop.writeTextFile(
          linked.filePath,
          mdText
        );
        wroteDirectly = true;
      } else {
        // 2. Browser FileSystemFileHandle direct write
        const handle = linkedDocHandlesRef.current.get(proj.id);
        if (handle && typeof handle.createWritable === 'function') {
          const writable = await handle.createWritable();
          await writable.write(mdText);
          await writable.close();
          wroteDirectly = true;
        }
      }

      // Keep in-memory fallback text in sync too
      linkedDocFallbackTextRef.current.set(proj.id, {
        fileName: targetFileName,
        text: mdText,
      });

      if (!wroteDirectly) {
        triggerTextFileDownload(
          mdText,
          targetFileName,
          'text/markdown;charset=utf-8'
        );
      }

      const updatedProj: BookProject = {
        ...proj,
        updatedAt: now,
        linkedDocument: {
          fileName: targetFileName,
          filePath: linked?.filePath ?? null,
          lastSyncedAt: now,
          lastDirection: 'push',
        },
      };
      await adapter.saveProject(updatedProj);
      activeProjectRef.current = updatedProj;
      setActiveProject(updatedProj);
      setProjects((prev) =>
        prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
      );

      if (wroteDirectly) {
        pushToast(
          'success',
          `Рукопис успішно записано у файл «${targetFileName}» (без приватних нотаток).`
        );
      } else {
        pushToast(
          'info',
          `Прямий запис недоступний у пісочниці браузера — оновлений файл «${targetFileName}» завантажено.`
        );
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? `Помилка запису у файл: ${err.message}`
          : 'Не вдалося записати рукопис у пов’язаний документ.'
      );
    }
  }, [chaptersMeta, flushAllPending, pushToast, structure]);

  const unlinkProjectDocument = useCallback(async () => {
    const adapter = adapterRef.current;
    const proj = activeProjectRef.current;
    if (!adapter || !proj) return;

    linkedDocHandlesRef.current.delete(proj.id);
    linkedDocFallbackTextRef.current.delete(proj.id);

    const now = new Date().toISOString();
    const updatedProj: BookProject = {
      ...proj,
      updatedAt: now,
      linkedDocument: null,
    };
    await adapter.saveProject(updatedProj);
    activeProjectRef.current = updatedProj;
    setActiveProject(updatedProj);
    setProjects((prev) =>
      prev.map((p) => (p.id === updatedProj.id ? updatedProj : p))
    );
    pushToast(
      'info',
      'Пов’язаний документ відв’язано. Розділи книги залишилися без змін.'
    );
  }, [pushToast]);

  const activeNote = activeChapterId
    ? chapterNotesMap[activeChapterId] ?? null
    : null;

  return {
    initialized,
    storageMode,
    storageLabel,
    folderName,
    settings,
    activeScreen,
    setActiveScreen,
    projects,
    activeProject,
    structure,
    chaptersMeta,
    activeChapterId,
    chapterContent,
    chapterNote: activeNote?.content ?? '',
    noteUpdatedAt: activeNote?.updatedAt ?? null,
    activityEvents,
    worldSchema,
    worldEntities,
    worldRelations,
    changelog,
    fragmentNotes,
    aiExports,
    aiImports,
    aiProposals,
    activeIssuedExport,
    activeEntityId,
    saveStatus,
    lastSavedAt,
    toasts,
    pushToast,
    dismissToast,
    updateSettings,
    toggleTheme,
    connectLocalFolder,
    switchToIndexedDb,
    selectProject,
    createProject,
    updateProjectMeta,
    deleteProject,
    selectChapter,
    openChapterInEditor,
    openEntityInWorld,
    handleChapterContentChange,
    flushChapterContent,
    handleChapterNoteChange,
    flushChapterNote,
    createPart,
    renamePart,
    movePart,
    deletePart,
    createChapter,
    renameChapter,
    updateChapterStatus,
    moveChapterOrder,
    moveChapterToPart,
    deleteChapter,
    selectWorldEntity,
    createWorldEntity,
    updateWorldEntity,
    flushWorldEntity,
    deleteWorldEntity,
    updateWorldSchema,
    deleteRegistryItem,
    createWorldRelation,
    updateWorldRelation,
    deleteWorldRelation,
    rollbackChangelogEntry,
    createFragmentNote,
    updateFragmentNoteText,
    reanchorFragmentNote,
    deleteFragmentNote,
    createAiExportPackage,
    updateAiPermissions,
    importAiResponseJson,
    acceptAiProposal,
    rejectAiProposal,
    postponeAiProposal,
    rollbackAiImportSession,
    importMarkdownChapters,
    exportJsonBackup,
    importJsonBackupFile,
    exportProjectZip,
    restoreVerifiedProjectSnapshot,
    exportBookManuscript,
    loadAllChaptersContent,
    selectBackupFolder,
    clearBackupFolder,
    pickLinkedDocument,
    bindFallbackLinkedDocumentFile,
    preparePullFromLinkedDocument,
    applyPullFromLinkedDocument,
    pushToLinkedDocument,
    unlinkProjectDocument,
  };
}
