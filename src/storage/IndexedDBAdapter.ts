import {
  DEFAULT_EDITOR_SETTINGS,
  type ActivityEvent,
  type BookProject,
  type ChapterContent,
  type ChapterMeta,
  type ChapterNote,
  type EditorSettings,
  type ManuscriptStructure,
  type ProjectSnapshot,
} from '../types/models';
import { createId } from '../utils/textMetrics';
import type { StorageAdapter } from './StorageAdapter';

const DB_NAME = 'writing-studio-pc-db';
const DB_VERSION = 1;

const STORES = {
  projects: 'projects',
  structures: 'structures',
  chaptersMeta: 'chaptersMeta',
  chaptersContent: 'chaptersContent',
  chapterNotes: 'chapterNotes',
  activityEvents: 'activityEvents',
  appState: 'appState',
} as const;

interface StoredStructure {
  projectId: string;
  structure: ManuscriptStructure;
}

interface StoredChapterMeta extends ChapterMeta {
  compositeId: string;
  projectId: string;
}

interface StoredChapterContent {
  compositeId: string;
  projectId: string;
  chapterId: string;
  content: string;
}

interface StoredChapterNote extends ChapterNote {
  compositeId: string;
  projectId: string;
}

interface StoredAppState {
  key: string;
  value: unknown;
}

function compositeKey(projectId: string, itemId: string): string {
  return `${projectId}::${itemId}`;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Помилка IndexedDB'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Помилка транзакції IndexedDB'));
    tx.onabort = () => reject(tx.error ?? new Error('Транзакцію IndexedDB скасовано'));
  });
}

export class IndexedDBAdapter implements StorageAdapter {
  readonly mode = 'indexeddb' as const;
  readonly label = 'Сховище браузера';

  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    if (typeof indexedDB === 'undefined') {
      throw new Error('Браузер не підтримує локальне сховище IndexedDB.');
    }

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.projects)) {
          db.createObjectStore(STORES.projects, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.structures)) {
          db.createObjectStore(STORES.structures, { keyPath: 'projectId' });
        }
        if (!db.objectStoreNames.contains(STORES.chaptersMeta)) {
          const store = db.createObjectStore(STORES.chaptersMeta, {
            keyPath: 'compositeId',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.chaptersContent)) {
          const store = db.createObjectStore(STORES.chaptersContent, {
            keyPath: 'compositeId',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.chapterNotes)) {
          const store = db.createObjectStore(STORES.chapterNotes, {
            keyPath: 'compositeId',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.activityEvents)) {
          const store = db.createObjectStore(STORES.activityEvents, {
            keyPath: 'id',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.appState)) {
          db.createObjectStore(STORES.appState, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Не вдалося відкрити локальну базу даних.'));
    });
  }

  private async ensureDb(): Promise<IDBDatabase> {
    if (!this.db) {
      await this.init();
    }
    return this.db!;
  }

  async listProjects(): Promise<BookProject[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.projects, 'readonly');
    const all = await requestToPromise<BookProject[]>(
      tx.objectStore(STORES.projects).getAll()
    );
    return all.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async getProject(projectId: string): Promise<BookProject | null> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.projects, 'readonly');
    const result = await requestToPromise<BookProject | undefined>(
      tx.objectStore(STORES.projects).get(projectId)
    );
    return result ?? null;
  }

  async saveProject(project: BookProject): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.projects, 'readwrite');
    tx.objectStore(STORES.projects).put(project);
    await txDone(tx);
  }

  async deleteProject(projectId: string): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(
      [
        STORES.projects,
        STORES.structures,
        STORES.chaptersMeta,
        STORES.chaptersContent,
        STORES.chapterNotes,
        STORES.activityEvents,
      ],
      'readwrite'
    );

    tx.objectStore(STORES.projects).delete(projectId);
    tx.objectStore(STORES.structures).delete(projectId);

    const indexedStores = [
      STORES.chaptersMeta,
      STORES.chaptersContent,
      STORES.chapterNotes,
      STORES.activityEvents,
    ] as const;

    for (const storeName of indexedStores) {
      const store = tx.objectStore(storeName);
      const index = store.index('by_project');
      const keys = await requestToPromise<IDBValidKey[]>(
        index.getAllKeys(IDBKeyRange.only(projectId))
      );
      for (const key of keys) {
        store.delete(key);
      }
    }

    await txDone(tx);
  }

  async getStructure(projectId: string): Promise<ManuscriptStructure> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.structures, 'readonly');
    const record = await requestToPromise<StoredStructure | undefined>(
      tx.objectStore(STORES.structures).get(projectId)
    );
    return record?.structure ?? { parts: [] };
  }

  async saveStructure(
    projectId: string,
    structure: ManuscriptStructure
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.structures, 'readwrite');
    const record: StoredStructure = { projectId, structure };
    tx.objectStore(STORES.structures).put(record);
    await txDone(tx);
  }

  async listChaptersMeta(projectId: string): Promise<ChapterMeta[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersMeta, 'readonly');
    const index = tx.objectStore(STORES.chaptersMeta).index('by_project');
    const records = await requestToPromise<StoredChapterMeta[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.map(
      ({ compositeId: _c, projectId: _p, ...meta }) => meta
    );
  }

  async saveChapterMeta(projectId: string, meta: ChapterMeta): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersMeta, 'readwrite');
    const record: StoredChapterMeta = {
      ...meta,
      compositeId: compositeKey(projectId, meta.id),
      projectId,
    };
    tx.objectStore(STORES.chaptersMeta).put(record);
    await txDone(tx);
  }

  async saveAllChaptersMeta(
    projectId: string,
    metas: ChapterMeta[]
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersMeta, 'readwrite');
    const store = tx.objectStore(STORES.chaptersMeta);
    for (const meta of metas) {
      const record: StoredChapterMeta = {
        ...meta,
        compositeId: compositeKey(projectId, meta.id),
        projectId,
      };
      store.put(record);
    }
    await txDone(tx);
  }

  async deleteChapterMeta(projectId: string, chapterId: string): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersMeta, 'readwrite');
    tx.objectStore(STORES.chaptersMeta).delete(compositeKey(projectId, chapterId));
    await txDone(tx);
  }

  async getChapterContent(
    projectId: string,
    chapterId: string
  ): Promise<ChapterContent> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersContent, 'readonly');
    const record = await requestToPromise<StoredChapterContent | undefined>(
      tx.objectStore(STORES.chaptersContent).get(compositeKey(projectId, chapterId))
    );
    return record?.content ?? '';
  }

  async saveChapterContent(
    projectId: string,
    chapterId: string,
    content: ChapterContent
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersContent, 'readwrite');
    const record: StoredChapterContent = {
      compositeId: compositeKey(projectId, chapterId),
      projectId,
      chapterId,
      content,
    };
    tx.objectStore(STORES.chaptersContent).put(record);
    await txDone(tx);
  }

  async deleteChapterContent(
    projectId: string,
    chapterId: string
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chaptersContent, 'readwrite');
    tx.objectStore(STORES.chaptersContent).delete(
      compositeKey(projectId, chapterId)
    );
    await txDone(tx);
  }

  async getChapterNotes(
    projectId: string
  ): Promise<Record<string, ChapterNote>> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chapterNotes, 'readonly');
    const index = tx.objectStore(STORES.chapterNotes).index('by_project');
    const records = await requestToPromise<StoredChapterNote[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    const map: Record<string, ChapterNote> = {};
    for (const { compositeId: _c, projectId: _p, ...note } of records) {
      map[note.chapterId] = note;
    }
    return map;
  }

  async saveChapterNote(projectId: string, note: ChapterNote): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chapterNotes, 'readwrite');
    const record: StoredChapterNote = {
      ...note,
      compositeId: compositeKey(projectId, note.chapterId),
      projectId,
    };
    tx.objectStore(STORES.chapterNotes).put(record);
    await txDone(tx);
  }

  async deleteChapterNote(projectId: string, chapterId: string): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.chapterNotes, 'readwrite');
    tx.objectStore(STORES.chapterNotes).delete(compositeKey(projectId, chapterId));
    await txDone(tx);
  }

  async getActivityEvents(projectId: string): Promise<ActivityEvent[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.activityEvents, 'readonly');
    const index = tx.objectStore(STORES.activityEvents).index('by_project');
    const records = await requestToPromise<ActivityEvent[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  async addActivityEvent(
    projectId: string,
    event: ActivityEvent
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.activityEvents, 'readwrite');
    tx.objectStore(STORES.activityEvents).put({ ...event, projectId });
    await txDone(tx);
  }

  async getSettings(): Promise<EditorSettings> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readonly');
    const record = await requestToPromise<StoredAppState | undefined>(
      tx.objectStore(STORES.appState).get('editor_settings')
    );
    if (record && typeof record.value === 'object' && record.value !== null) {
      return {
        ...DEFAULT_EDITOR_SETTINGS,
        ...(record.value as Partial<EditorSettings>),
      };
    }
    return { ...DEFAULT_EDITOR_SETTINGS };
  }

  async saveSettings(settings: EditorSettings): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readwrite');
    tx.objectStore(STORES.appState).put({
      key: 'editor_settings',
      value: settings,
    });
    await txDone(tx);
  }

  async getLastActiveProjectId(): Promise<string | null> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readonly');
    const record = await requestToPromise<StoredAppState | undefined>(
      tx.objectStore(STORES.appState).get('last_active_project_id')
    );
    return typeof record?.value === 'string' ? record.value : null;
  }

  async setLastActiveProjectId(projectId: string | null): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readwrite');
    tx.objectStore(STORES.appState).put({
      key: 'last_active_project_id',
      value: projectId,
    });
    await txDone(tx);
  }

  async exportProjectSnapshot(projectId: string): Promise<ProjectSnapshot> {
    const project = await this.getProject(projectId);
    if (!project) {
      throw new Error('Проєкт не знайдено для експорту.');
    }
    const [structure, chaptersMeta, chapterNotes, activityEvents] =
      await Promise.all([
        this.getStructure(projectId),
        this.listChaptersMeta(projectId),
        this.getChapterNotes(projectId),
        this.getActivityEvents(projectId),
      ]);

    const chaptersContent: Record<string, string> = {};
    for (const ch of chaptersMeta) {
      chaptersContent[ch.id] = await this.getChapterContent(projectId, ch.id);
    }

    return {
      format: 'writing-studio-pc-snapshot',
      schemaVersion: 2,
      protocolVersion: '2.0',
      exportedAt: new Date().toISOString(),
      project,
      structure,
      chaptersMeta,
      chaptersContent,
      chapterNotes,
      activityEvents,
    };
  }

  async importProjectSnapshot(snapshot: ProjectSnapshot): Promise<BookProject> {
    const existing = await this.getProject(snapshot.project.id);
    const now = new Date().toISOString();
    const importedProject: BookProject = existing
      ? {
          ...snapshot.project,
          id: createId('book'),
          title: `${snapshot.project.title} (відновлено)`,
          updatedAt: now,
        }
      : { ...snapshot.project, updatedAt: now };

    await this.saveProject(importedProject);
    await this.saveStructure(importedProject.id, snapshot.structure);
    await this.saveAllChaptersMeta(importedProject.id, snapshot.chaptersMeta);

    for (const [chapterId, content] of Object.entries(snapshot.chaptersContent)) {
      await this.saveChapterContent(importedProject.id, chapterId, content);
    }

    for (const note of Object.values(snapshot.chapterNotes)) {
      await this.saveChapterNote(importedProject.id, note);
    }

    for (const ev of snapshot.activityEvents) {
      await this.addActivityEvent(importedProject.id, {
        ...ev,
        id: existing ? createId('ev') : ev.id,
        projectId: importedProject.id,
      });
    }

    await this.addActivityEvent(importedProject.id, {
      id: createId('ev'),
      projectId: importedProject.id,
      timestamp: now,
      type: 'json_imported',
      message: `Імпортовано проєкт із резервної копії JSON: ${importedProject.title}`,
    });

    return importedProject;
  }
}
