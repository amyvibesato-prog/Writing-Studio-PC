import {
  createDefaultWorldSchema,
  DEFAULT_EDITOR_SETTINGS,
  normalizeAiPermissions,
  type ActivityEvent,
  type AiExportRecord,
  type AiImportSession,
  type AiProposal,
  type BookProject,
  type ChangelogEntry,
  type ChapterContent,
  type ChapterMeta,
  type ChapterNote,
  type EditorSettings,
  type FragmentNote,
  type ManuscriptStructure,
  type ProjectSnapshot,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import { createId } from '../utils/textMetrics';
import { normalizeWorldSchema } from '../utils/worldUtils';
import { normalizeEditorSettings } from '../utils/hotkeyUtils';
import type { StorageAdapter } from './StorageAdapter';

const DB_NAME = 'writing-studio-pc-db';
const DB_VERSION = 6;

const STORES = {
  projects: 'projects',
  structures: 'structures',
  chaptersMeta: 'chaptersMeta',
  chaptersContent: 'chaptersContent',
  chapterNotes: 'chapterNotes',
  worldSchemas: 'worldSchemas',
  worldEntities: 'worldEntities',
  worldRelations: 'worldRelations',
  changelog: 'changelog',
  fragmentNotes: 'fragmentNotes',
  activityEvents: 'activityEvents',
  aiExports: 'aiExports',
  aiImports: 'aiImports',
  aiProposals: 'aiProposals',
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

interface StoredWorldSchema {
  projectId: string;
  schema: WorldSchema;
}

interface StoredWorldEntity extends WorldEntity {
  compositeId: string;
}

interface StoredWorldRelation extends WorldRelation {
  compositeId: string;
}

interface StoredFragmentNote extends FragmentNote {
  compositeId: string;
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
        if (!db.objectStoreNames.contains(STORES.worldSchemas)) {
          db.createObjectStore(STORES.worldSchemas, { keyPath: 'projectId' });
        }
        if (!db.objectStoreNames.contains(STORES.worldEntities)) {
          const store = db.createObjectStore(STORES.worldEntities, {
            keyPath: 'compositeId',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.worldRelations)) {
          const store = db.createObjectStore(STORES.worldRelations, {
            keyPath: 'compositeId',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.changelog)) {
          const store = db.createObjectStore(STORES.changelog, {
            keyPath: 'id',
          });
          store.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.fragmentNotes)) {
          const store = db.createObjectStore(STORES.fragmentNotes, {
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
        if (!db.objectStoreNames.contains(STORES.aiExports)) {
          const store = db.createObjectStore(STORES.aiExports, {
            keyPath: 'export_id',
          });
          store.createIndex('by_project', 'project_id', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.aiImports)) {
          const store = db.createObjectStore(STORES.aiImports, {
            keyPath: 'import_id',
          });
          store.createIndex('by_project', 'project_id', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.aiProposals)) {
          const store = db.createObjectStore(STORES.aiProposals, {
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
    return all
      .map((p) => ({
        ...p,
        aiPermissions: p.aiPermissions
          ? normalizeAiPermissions(p.aiPermissions)
          : undefined,
      }))
      .sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }

  async getProject(projectId: string): Promise<BookProject | null> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.projects, 'readonly');
    const result = await requestToPromise<BookProject | undefined>(
      tx.objectStore(STORES.projects).get(projectId)
    );
    if (!result) return null;
    return {
      ...result,
      aiPermissions: result.aiPermissions
        ? normalizeAiPermissions(result.aiPermissions)
        : undefined,
    };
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
        STORES.worldSchemas,
        STORES.worldEntities,
        STORES.worldRelations,
        STORES.changelog,
        STORES.fragmentNotes,
        STORES.activityEvents,
        STORES.aiExports,
        STORES.aiImports,
        STORES.aiProposals,
      ],
      'readwrite'
    );

    tx.objectStore(STORES.projects).delete(projectId);
    tx.objectStore(STORES.structures).delete(projectId);
    tx.objectStore(STORES.worldSchemas).delete(projectId);

    const indexedStores = [
      STORES.chaptersMeta,
      STORES.chaptersContent,
      STORES.chapterNotes,
      STORES.worldEntities,
      STORES.worldRelations,
      STORES.changelog,
      STORES.fragmentNotes,
      STORES.activityEvents,
      STORES.aiExports,
      STORES.aiImports,
      STORES.aiProposals,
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

  async getWorldSchema(projectId: string): Promise<WorldSchema> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldSchemas, 'readonly');
    const record = await requestToPromise<StoredWorldSchema | undefined>(
      tx.objectStore(STORES.worldSchemas).get(projectId)
    );
    return normalizeWorldSchema(record?.schema);
  }

  async saveWorldSchema(projectId: string, schema: WorldSchema): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldSchemas, 'readwrite');
    const record: StoredWorldSchema = { projectId, schema };
    tx.objectStore(STORES.worldSchemas).put(record);
    await txDone(tx);
  }

  async listWorldEntities(projectId: string): Promise<WorldEntity[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldEntities, 'readonly');
    const index = tx.objectStore(STORES.worldEntities).index('by_project');
    const records = await requestToPromise<StoredWorldEntity[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.map(({ compositeId: _c, ...entity }) => entity);
  }

  async saveWorldEntity(projectId: string, entity: WorldEntity): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldEntities, 'readwrite');
    const record: StoredWorldEntity = {
      ...entity,
      projectId,
      compositeId: compositeKey(projectId, entity.id),
    };
    tx.objectStore(STORES.worldEntities).put(record);
    await txDone(tx);
  }

  async saveAllWorldEntities(
    projectId: string,
    entities: WorldEntity[]
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldEntities, 'readwrite');
    const store = tx.objectStore(STORES.worldEntities);
    for (const entity of entities) {
      const record: StoredWorldEntity = {
        ...entity,
        projectId,
        compositeId: compositeKey(projectId, entity.id),
      };
      store.put(record);
    }
    await txDone(tx);
  }

  async deleteWorldEntity(projectId: string, entityId: string): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldEntities, 'readwrite');
    tx.objectStore(STORES.worldEntities).delete(compositeKey(projectId, entityId));
    await txDone(tx);
  }

  async listWorldRelations(projectId: string): Promise<WorldRelation[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldRelations, 'readonly');
    const index = tx.objectStore(STORES.worldRelations).index('by_project');
    const records = await requestToPromise<StoredWorldRelation[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records
      .map(({ compositeId: _c, ...relation }) => relation)
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }

  async saveWorldRelation(
    projectId: string,
    relation: WorldRelation
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldRelations, 'readwrite');
    const record: StoredWorldRelation = {
      ...relation,
      projectId,
      compositeId: compositeKey(projectId, relation.id),
    };
    tx.objectStore(STORES.worldRelations).put(record);
    await txDone(tx);
  }

  async saveAllWorldRelations(
    projectId: string,
    relations: WorldRelation[]
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldRelations, 'readwrite');
    const store = tx.objectStore(STORES.worldRelations);
    for (const relation of relations) {
      const record: StoredWorldRelation = {
        ...relation,
        projectId,
        compositeId: compositeKey(projectId, relation.id),
      };
      store.put(record);
    }
    await txDone(tx);
  }

  async deleteWorldRelation(
    projectId: string,
    relationId: string
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.worldRelations, 'readwrite');
    tx.objectStore(STORES.worldRelations).delete(
      compositeKey(projectId, relationId)
    );
    await txDone(tx);
  }

  async listChangelog(projectId: string): Promise<ChangelogEntry[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.changelog, 'readonly');
    const index = tx.objectStore(STORES.changelog).index('by_project');
    const records = await requestToPromise<ChangelogEntry[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  async appendChangelogEntries(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void> {
    if (entries.length === 0) return;
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.changelog, 'readwrite');
    const store = tx.objectStore(STORES.changelog);
    for (const entry of entries) {
      store.put({ ...entry, projectId });
    }
    await txDone(tx);
  }

  async saveAllChangelog(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.changelog, 'readwrite');
    const store = tx.objectStore(STORES.changelog);
    const index = store.index('by_project');
    const keys = await requestToPromise<IDBValidKey[]>(
      index.getAllKeys(IDBKeyRange.only(projectId))
    );
    for (const key of keys) {
      store.delete(key);
    }
    for (const entry of entries) {
      store.put({ ...entry, projectId });
    }
    await txDone(tx);
  }

  async listFragmentNotes(projectId: string): Promise<FragmentNote[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.fragmentNotes, 'readonly');
    const index = tx.objectStore(STORES.fragmentNotes).index('by_project');
    const records = await requestToPromise<StoredFragmentNote[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records
      .map(({ compositeId: _c, ...note }) => note)
      .sort(
        (a, b) =>
          a.startOffset - b.startOffset ||
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
  }

  async saveFragmentNote(projectId: string, note: FragmentNote): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.fragmentNotes, 'readwrite');
    const record: StoredFragmentNote = {
      ...note,
      projectId,
      compositeId: compositeKey(projectId, note.id),
    };
    tx.objectStore(STORES.fragmentNotes).put(record);
    await txDone(tx);
  }

  async saveAllFragmentNotes(
    projectId: string,
    notes: FragmentNote[]
  ): Promise<void> {
    if (notes.length === 0) return;
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.fragmentNotes, 'readwrite');
    const store = tx.objectStore(STORES.fragmentNotes);
    for (const note of notes) {
      const record: StoredFragmentNote = {
        ...note,
        projectId,
        compositeId: compositeKey(projectId, note.id),
      };
      store.put(record);
    }
    await txDone(tx);
  }

  async deleteFragmentNote(projectId: string, noteId: string): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.fragmentNotes, 'readwrite');
    tx.objectStore(STORES.fragmentNotes).delete(compositeKey(projectId, noteId));
    await txDone(tx);
  }

  async deleteFragmentNotesForChapter(
    projectId: string,
    chapterId: string
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.fragmentNotes, 'readwrite');
    const store = tx.objectStore(STORES.fragmentNotes);
    const index = store.index('by_project');
    const records = await requestToPromise<StoredFragmentNote[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    for (const rec of records) {
      if (rec.chapterId === chapterId) {
        store.delete(rec.compositeId);
      }
    }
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

  async listAiExports(projectId: string): Promise<AiExportRecord[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiExports, 'readonly');
    const index = tx.objectStore(STORES.aiExports).index('by_project');
    const records = await requestToPromise<AiExportRecord[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async saveAiExport(
    projectId: string,
    record: AiExportRecord
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiExports, 'readwrite');
    const store = tx.objectStore(STORES.aiExports);
    const existing = await requestToPromise<AiExportRecord | undefined>(
      store.get(record.export_id)
    );
    if (existing) {
      throw new Error(
        `Запис експорту ${record.export_id} уже зафіксовано і не підлягає перезапису.`
      );
    }
    store.add({ ...record, project_id: projectId });
    await txDone(tx);
  }

  async listAiImports(projectId: string): Promise<AiImportSession[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiImports, 'readonly');
    const index = tx.objectStore(STORES.aiImports).index('by_project');
    const records = await requestToPromise<AiImportSession[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.sort(
      (a, b) =>
        new Date(b.imported_at).getTime() - new Date(a.imported_at).getTime()
    );
  }

  async saveAiImport(
    projectId: string,
    session: AiImportSession
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiImports, 'readwrite');
    tx.objectStore(STORES.aiImports).put({ ...session, project_id: projectId });
    await txDone(tx);
  }

  async listAiProposals(projectId: string): Promise<AiProposal[]> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiProposals, 'readonly');
    const index = tx.objectStore(STORES.aiProposals).index('by_project');
    const records = await requestToPromise<AiProposal[]>(
      index.getAll(IDBKeyRange.only(projectId))
    );
    return records.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async saveAiProposal(projectId: string, proposal: AiProposal): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiProposals, 'readwrite');
    tx.objectStore(STORES.aiProposals).put({ ...proposal, projectId });
    await txDone(tx);
  }

  async saveAllAiProposals(
    projectId: string,
    proposals: AiProposal[]
  ): Promise<void> {
    if (proposals.length === 0) return;
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.aiProposals, 'readwrite');
    const store = tx.objectStore(STORES.aiProposals);
    for (const proposal of proposals) {
      store.put({ ...proposal, projectId });
    }
    await txDone(tx);
  }

  async saveAiImportBackup(
    projectId: string,
    importId: string,
    kind: 'pre' | 'post',
    snapshot: ProjectSnapshot
  ): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readwrite');
    tx.objectStore(STORES.appState).put({
      key: `ai_backup::${projectId}::${importId}::${kind}`,
      value: snapshot,
    });
    await txDone(tx);
  }

  async getSettings(): Promise<EditorSettings> {
    const db = await this.ensureDb();
    const tx = db.transaction(STORES.appState, 'readonly');
    const record = await requestToPromise<StoredAppState | undefined>(
      tx.objectStore(STORES.appState).get('editor_settings')
    );
    return normalizeEditorSettings(record?.value);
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
    const [
      structure,
      chaptersMeta,
      chapterNotes,
      activityEvents,
      worldSchema,
      worldEntities,
      worldRelations,
      changelog,
      fragmentNotes,
      aiExports,
      aiImports,
      aiProposals,
    ] = await Promise.all([
      this.getStructure(projectId),
      this.listChaptersMeta(projectId),
      this.getChapterNotes(projectId),
      this.getActivityEvents(projectId),
      this.getWorldSchema(projectId),
      this.listWorldEntities(projectId),
      this.listWorldRelations(projectId),
      this.listChangelog(projectId),
      this.listFragmentNotes(projectId),
      this.listAiExports(projectId),
      this.listAiImports(projectId),
      this.listAiProposals(projectId),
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
      worldSchema,
      worldEntities,
      worldRelations,
      changelog,
      fragmentNotes,
      aiExports,
      aiImports,
      aiProposals,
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

    await this.saveWorldSchema(
      importedProject.id,
      normalizeWorldSchema(snapshot.worldSchema ?? createDefaultWorldSchema())
    );
    if (snapshot.worldEntities && snapshot.worldEntities.length > 0) {
      await this.saveAllWorldEntities(
        importedProject.id,
        snapshot.worldEntities.map((entity) => ({
          ...entity,
          projectId: importedProject.id,
        }))
      );
    }
    if (snapshot.worldRelations && snapshot.worldRelations.length > 0) {
      await this.saveAllWorldRelations(
        importedProject.id,
        snapshot.worldRelations.map((relation) => ({
          ...relation,
          projectId: importedProject.id,
        }))
      );
    }
    if (snapshot.changelog && snapshot.changelog.length > 0) {
      await this.saveAllChangelog(
        importedProject.id,
        snapshot.changelog.map((entry) => ({
          ...entry,
          id: existing ? createId('chg') : entry.id,
          projectId: importedProject.id,
        }))
      );
    }
    if (snapshot.fragmentNotes && snapshot.fragmentNotes.length > 0) {
      await this.saveAllFragmentNotes(
        importedProject.id,
        snapshot.fragmentNotes.map((note) => ({
          ...note,
          projectId: importedProject.id,
        }))
      );
    }
    const exportIdMap = new Map<string, string>();
    if (snapshot.aiExports && snapshot.aiExports.length > 0) {
      for (const exp of snapshot.aiExports) {
        const nextExportId = existing ? createId('exp') : exp.export_id;
        exportIdMap.set(exp.export_id, nextExportId);
        const exportRecord: AiExportRecord = {
          ...exp,
          export_id: nextExportId,
          project_id: importedProject.id,
        };
        try {
          await this.saveAiExport(importedProject.id, exportRecord);
        } catch {
          // If export_id somehow collided on same-id re-import, keep existing immutable record
        }
      }
    }
    const importIdMap = new Map<string, string>();
    if (snapshot.aiImports && snapshot.aiImports.length > 0) {
      for (const imp of snapshot.aiImports) {
        const nextImportId = existing ? createId('imp') : imp.import_id;
        importIdMap.set(imp.import_id, nextImportId);
        await this.saveAiImport(importedProject.id, {
          ...imp,
          import_id: nextImportId,
          export_id: exportIdMap.get(imp.export_id) ?? imp.export_id,
          project_id: importedProject.id,
        });
      }
    }
    if (snapshot.aiProposals && snapshot.aiProposals.length > 0) {
      await this.saveAllAiProposals(
        importedProject.id,
        snapshot.aiProposals.map((prop) => ({
          ...prop,
          id: existing ? createId('aiprop') : prop.id,
          importId: importIdMap.get(prop.importId) ?? prop.importId,
          exportId: exportIdMap.get(prop.exportId) ?? prop.exportId,
          projectId: importedProject.id,
        }))
      );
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
