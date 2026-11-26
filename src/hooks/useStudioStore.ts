import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_EDITOR_SETTINGS,
  type ActiveScreen,
  type ActivityEvent,
  type ActivityEventType,
  type BookProject,
  type ChapterMeta,
  type ChapterNote,
  type ChapterStatus,
  type EditorSettings,
  type ManuscriptStructure,
  type Part,
  type SaveStatus,
  type ToastNotice,
} from '../types/models';
import type { StorageAdapter } from '../storage/StorageAdapter';
import { IndexedDBAdapter } from '../storage/IndexedDBAdapter';
import {
  FileSystemAdapter,
  pickLocalDirectory,
} from '../storage/FileSystemAdapter';
import { validateProjectSnapshot } from '../storage/backupValidation';
import {
  countWords,
  createId,
  pluralizeUk,
  type ParsedMdChapter,
} from '../utils/textMetrics';

const AUTOSAVE_DELAY_MS = 600;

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

export function useStudioStore() {
  const indexedDbRef = useRef<IndexedDBAdapter | null>(null);
  const adapterRef = useRef<StorageAdapter | null>(null);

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

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Refs for race-free debounced autosave flushing
  const contentTimerRef = useRef<number | null>(null);
  const pendingContentRef = useRef<PendingContentSave | null>(null);
  const noteTimerRef = useRef<number | null>(null);
  const pendingNoteRef = useRef<PendingNoteSave | null>(null);
  const chaptersMetaRef = useRef<ChapterMeta[]>(chaptersMeta);
  const activeProjectRef = useRef<BookProject | null>(activeProject);
  const activityEventsRef = useRef<ActivityEvent[]>(activityEvents);

  useEffect(() => {
    chaptersMetaRef.current = chaptersMeta;
  }, [chaptersMeta]);

  useEffect(() => {
    activeProjectRef.current = activeProject;
  }, [activeProject]);

  useEffect(() => {
    activityEventsRef.current = activityEvents;
  }, [activityEvents]);

  // Apply Dark/Light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const pushToast = useCallback(
    (kind: ToastNotice['kind'], message: string) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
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
        await recordEvent(
          pending.projectId,
          'chapter_updated',
          `Оновлено розділ: ${updatedMeta.title}`,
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

  const flushAllPending = useCallback(async () => {
    await Promise.all([flushChapterContent(), flushChapterNote()]);
  }, [flushChapterContent, flushChapterNote]);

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
        setLastSavedAt(null);
        return;
      }

      const [struct, metas, notes, events] = await Promise.all([
        adapter.getStructure(project.id),
        adapter.listChaptersMeta(project.id),
        adapter.getChapterNotes(project.id),
        adapter.getActivityEvents(project.id),
      ]);

      setActiveProject(project);
      setStructure(struct);
      setChaptersMeta(metas);
      setChapterNotesMap(notes);
      setActivityEvents(events);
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

  // Initial boot on IndexedDB
  useEffect(() => {
    const boot = async () => {
      try {
        const idb = new IndexedDBAdapter();
        indexedDbRef.current = idb;
        await hydrateFromAdapter(idb);
      } catch (err) {
        setInitialized(true);
        pushToast(
          'error',
          err instanceof Error
            ? err.message
            : 'Не вдалося ініціалізувати локальне сховище браузера.'
        );
      }
    };
    void boot();
  }, [hydrateFromAdapter, pushToast]);

  // Settings
  const updateSettings = useCallback(
    async (partial: Partial<EditorSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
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
        await adapter.addActivityEvent(project.id, {
          id: createId('ev'),
          projectId: project.id,
          timestamp: now,
          type: 'project_created',
          message: `Створено книгу: ${project.title}`,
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
          `Оновлено параметри книги: ${updated.title}`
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

  const handleChapterContentChange = useCallback(
    (newContent: string) => {
      const proj = activeProjectRef.current;
      if (!proj || !activeChapterId) return;

      setChapterContent(newContent);
      setSaveStatus('saving');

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
        await recordEvent(proj.id, 'part_created', `Створено частину: ${title}`);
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
          `Перейменовано частину на «${title}»`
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
        }
        await adapter.saveStructure(proj.id, nextStructure);

        const removedIds = new Set(partToDelete.chapterIds);
        const remainingMetas = chaptersMeta.filter((c) => !removedIds.has(c.id));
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
          `Видалено частину: ${partToDelete.title}`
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

      if (!targetPart) {
        targetPart = {
          id: createId('part'),
          title: 'Частина I',
          order: 0,
          chapterIds: [],
        };
        parts = [targetPart];
      }

      const now = new Date().toISOString();
      const chapterTitle =
        title?.trim() || `Розділ ${chaptersMeta.length + 1}`;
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
          `Створено розділ: ${newChapter.title}`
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
          `Перейменовано розділ на «${newTitle}»`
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
        await adapter.saveStructure(proj.id, nextStructure);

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
          `Видалено розділ: ${target.title}`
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
        if (!proj || payload.newBookTitle) {
          const bookTitle =
            payload.newBookTitle?.trim() ||
            payload.fileName.replace(/\.(md|markdown|txt)$/i, '').trim() ||
            'Імпортована книга';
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
                ? 'Частина I'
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
          message: `Імпортовано ${payload.fileName}: ${count} ${pluralizeUk(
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
      const snapshot = await adapter.exportProjectSnapshot(proj.id);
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
        `Експортовано резервну копію JSON (${proj.title})`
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
  }, [flushAllPending, pushToast, recordEvent]);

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
    [flushAllPending, loadProjectData, pushToast]
  );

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
    saveStatus,
    lastSavedAt,
    toasts,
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
    importMarkdownChapters,
    exportJsonBackup,
    importJsonBackupFile,
  };
}
