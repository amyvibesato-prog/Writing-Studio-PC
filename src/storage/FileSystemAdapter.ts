import {
  createDefaultWorldSchema,
  DEFAULT_EDITOR_SETTINGS,
  normalizeAiPermissions,
  type ActivityEvent,
  type AiExportRecord,
  type AiImportSession,
  type AiImportSessionFile,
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

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

const SETTINGS_STORAGE_KEY = 'writing_studio_pc_settings_v1';

export interface FileSystemSupportResult {
  supported: boolean;
  reason?: string;
}

export function checkFileSystemSupport(): FileSystemSupportResult {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'Середовище браузера недоступне.' };
  }
  const win = window as DirectoryPickerWindow;
  if (typeof win.showDirectoryPicker !== 'function') {
    return {
      supported: false,
      reason:
        'Ваш браузер не підтримує File System Access API (рекомендовано Chrome або Edge на ПК). Додаток продовжить працювати через сховище браузера (IndexedDB).',
    };
  }
  try {
    if (window.self !== window.top) {
      // Many embedded iframes disallow showDirectoryPicker via cross-origin policy
      return {
        supported: true,
        reason:
          'У вбудованому вікні перегляду доступ до локальної папки може бути заблокований браузером.',
      };
    }
  } catch {
    return {
      supported: false,
      reason:
        'Доступ до локальної папки заблоковано політикою безпеки вбудованого вікна (iframe). Дані надійно зберігаються у сховищі браузера (IndexedDB).',
    };
  }
  return { supported: true };
}

export async function pickLocalDirectory(): Promise<
  | { ok: true; handle: FileSystemDirectoryHandle }
  | { ok: false; cancelled?: boolean; error: string }
> {
  const win = window as DirectoryPickerWindow;
  if (typeof win.showDirectoryPicker !== 'function') {
    return {
      ok: false,
      error:
        'Цей браузер не підтримує вибір локальної папки (File System Access API). Продовжуємо роботу через IndexedDB.',
    };
  }

  try {
    const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
    return { ok: true, handle };
  } catch (err) {
    if (err instanceof DOMException) {
      if (err.name === 'AbortError') {
        return { ok: false, cancelled: true, error: '' };
      }
      if (err.name === 'SecurityError' || err.name === 'NotAllowedError') {
        return {
          ok: false,
          error:
            'Доступ до локальної папки заблоковано браузером або політикою iframe/sandbox. Додаток залишається в режимі сховища браузера (IndexedDB).',
        };
      }
    }
    return {
      ok: false,
      error:
        'Не вдалося відкрити локальну папку. Продовжуємо роботу через сховище браузера (IndexedDB).',
    };
  }
}

async function readTextFile(
  dir: FileSystemDirectoryHandle,
  fileName: string
): Promise<string | null> {
  try {
    const fileHandle = await dir.getFileHandle(fileName);
    const file = await fileHandle.getFile();
    return await file.text();
  } catch {
    return null;
  }
}

async function writeTextFile(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  content: string
): Promise<void> {
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

async function readJsonFile<T>(
  dir: FileSystemDirectoryHandle,
  fileName: string
): Promise<T | null> {
  const raw = await readTextFile(dir, fileName);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeJsonFile(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  data: unknown
): Promise<void> {
  await writeTextFile(dir, fileName, JSON.stringify(data, null, 2));
}

function sanitizeFileSegment(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/**
 * Local folder adapter layout:
 * - project.json
 * - manuscript/structure.json
 * - manuscript/chapters-meta.json
 * - manuscript/chapters/<chapter-id>.md
 * - notes/chapter-notes.json
 * - notes/fragment-notes.json
 * - world/schema.json, world/entities/*.json, world/relations.json
 * - history/changelog.jsonl
 * - activity/events.json
 */
export class FileSystemAdapter implements StorageAdapter {
  readonly mode = 'filesystem' as const;
  readonly label = 'Локальна папка';
  readonly folderName: string;

  private root: FileSystemDirectoryHandle;
  private cachedProjectId: string | null = null;

  constructor(root: FileSystemDirectoryHandle) {
    this.root = root;
    this.folderName = root.name;
  }

  async init(): Promise<void> {
    const project = await readJsonFile<BookProject>(this.root, 'project.json');
    this.cachedProjectId = project?.id ?? null;
  }

  private async getSubDir(
    ...segments: string[]
  ): Promise<FileSystemDirectoryHandle> {
    let current = this.root;
    for (const seg of segments) {
      current = await current.getDirectoryHandle(seg, { create: true });
    }
    return current;
  }

  async listProjects(): Promise<BookProject[]> {
    const project = await readJsonFile<BookProject>(this.root, 'project.json');
    if (!project) return [];
    this.cachedProjectId = project.id;
    return [
      {
        ...project,
        aiPermissions: project.aiPermissions
          ? normalizeAiPermissions(project.aiPermissions)
          : undefined,
      },
    ];
  }

  async getProject(projectId: string): Promise<BookProject | null> {
    const project = await readJsonFile<BookProject>(this.root, 'project.json');
    if (project && project.id === projectId) {
      return {
        ...project,
        aiPermissions: project.aiPermissions
          ? normalizeAiPermissions(project.aiPermissions)
          : undefined,
      };
    }
    return null;
  }

  async saveProject(project: BookProject): Promise<void> {
    this.cachedProjectId = project.id;
    await writeJsonFile(this.root, 'project.json', project);
  }

  async deleteProject(_projectId: string): Promise<void> {
    try {
      await this.root.removeEntry('project.json');
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('manuscript', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('notes', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('world', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('history', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('ai', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    try {
      await this.root.removeEntry('activity', { recursive: true });
    } catch {
      // Ignore if already absent
    }
    this.cachedProjectId = null;
  }

  async getStructure(_projectId: string): Promise<ManuscriptStructure> {
    try {
      const manuscriptDir = await this.root.getDirectoryHandle('manuscript');
      const data = await readJsonFile<ManuscriptStructure>(
        manuscriptDir,
        'structure.json'
      );
      return data && Array.isArray(data.parts) ? data : { parts: [] };
    } catch {
      return { parts: [] };
    }
  }

  async saveStructure(
    _projectId: string,
    structure: ManuscriptStructure
  ): Promise<void> {
    const manuscriptDir = await this.getSubDir('manuscript');
    await writeJsonFile(manuscriptDir, 'structure.json', structure);
  }

  async listChaptersMeta(_projectId: string): Promise<ChapterMeta[]> {
    try {
      const manuscriptDir = await this.root.getDirectoryHandle('manuscript');
      const data = await readJsonFile<ChapterMeta[]>(
        manuscriptDir,
        'chapters-meta.json'
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async saveChapterMeta(projectId: string, meta: ChapterMeta): Promise<void> {
    const list = await this.listChaptersMeta(projectId);
    const idx = list.findIndex((c) => c.id === meta.id);
    if (idx >= 0) {
      list[idx] = meta;
    } else {
      list.push(meta);
    }
    await this.saveAllChaptersMeta(projectId, list);
  }

  async saveAllChaptersMeta(
    _projectId: string,
    metas: ChapterMeta[]
  ): Promise<void> {
    const manuscriptDir = await this.getSubDir('manuscript');
    await writeJsonFile(manuscriptDir, 'chapters-meta.json', metas);
  }

  async deleteChapterMeta(projectId: string, chapterId: string): Promise<void> {
    const list = await this.listChaptersMeta(projectId);
    const filtered = list.filter((c) => c.id !== chapterId);
    await this.saveAllChaptersMeta(projectId, filtered);
  }

  async getChapterContent(
    _projectId: string,
    chapterId: string
  ): Promise<ChapterContent> {
    try {
      const chaptersDir = await this.getSubDir('manuscript', 'chapters');
      const fileName = `${sanitizeFileSegment(chapterId)}.md`;
      return (await readTextFile(chaptersDir, fileName)) ?? '';
    } catch {
      return '';
    }
  }

  async saveChapterContent(
    _projectId: string,
    chapterId: string,
    content: ChapterContent
  ): Promise<void> {
    const chaptersDir = await this.getSubDir('manuscript', 'chapters');
    const fileName = `${sanitizeFileSegment(chapterId)}.md`;
    await writeTextFile(chaptersDir, fileName, content);
  }

  async deleteChapterContent(
    _projectId: string,
    chapterId: string
  ): Promise<void> {
    try {
      const chaptersDir = await this.getSubDir('manuscript', 'chapters');
      await chaptersDir.removeEntry(`${sanitizeFileSegment(chapterId)}.md`);
    } catch {
      // Ignore missing file
    }
  }

  async getChapterNotes(
    _projectId: string
  ): Promise<Record<string, ChapterNote>> {
    try {
      const notesDir = await this.root.getDirectoryHandle('notes');
      const data = await readJsonFile<Record<string, ChapterNote>>(
        notesDir,
        'chapter-notes.json'
      );
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  async saveChapterNote(projectId: string, note: ChapterNote): Promise<void> {
    const notes = await this.getChapterNotes(projectId);
    notes[note.chapterId] = note;
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'chapter-notes.json', notes);
  }

  async deleteChapterNote(projectId: string, chapterId: string): Promise<void> {
    const notes = await this.getChapterNotes(projectId);
    delete notes[chapterId];
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'chapter-notes.json', notes);
  }

  async getWorldSchema(_projectId: string): Promise<WorldSchema> {
    try {
      const worldDir = await this.root.getDirectoryHandle('world');
      const data = await readJsonFile<WorldSchema>(worldDir, 'schema.json');
      return normalizeWorldSchema(data);
    } catch {
      return createDefaultWorldSchema();
    }
  }

  async saveWorldSchema(_projectId: string, schema: WorldSchema): Promise<void> {
    const worldDir = await this.getSubDir('world');
    await writeJsonFile(worldDir, 'schema.json', schema);
  }

  async listWorldEntities(projectId: string): Promise<WorldEntity[]> {
    try {
      const worldDir = await this.root.getDirectoryHandle('world');
      const entitiesDir = await worldDir.getDirectoryHandle('entities');
      const entities: WorldEntity[] = [];
      for await (const handle of entitiesDir.values()) {
        if (handle.kind === 'file' && handle.name.endsWith('.json')) {
          const data = await readJsonFile<WorldEntity>(entitiesDir, handle.name);
          if (data && typeof data.id === 'string' && typeof data.name === 'string') {
            entities.push({ ...data, projectId });
          }
        }
      }
      return entities;
    } catch {
      return [];
    }
  }

  async saveWorldEntity(projectId: string, entity: WorldEntity): Promise<void> {
    const entitiesDir = await this.getSubDir('world', 'entities');
    const fileName = `${sanitizeFileSegment(entity.id)}.json`;
    await writeJsonFile(entitiesDir, fileName, { ...entity, projectId });
  }

  async saveAllWorldEntities(
    projectId: string,
    entities: WorldEntity[]
  ): Promise<void> {
    const entitiesDir = await this.getSubDir('world', 'entities');
    for (const entity of entities) {
      const fileName = `${sanitizeFileSegment(entity.id)}.json`;
      await writeJsonFile(entitiesDir, fileName, { ...entity, projectId });
    }
  }

  async deleteWorldEntity(_projectId: string, entityId: string): Promise<void> {
    try {
      const worldDir = await this.root.getDirectoryHandle('world');
      const entitiesDir = await worldDir.getDirectoryHandle('entities');
      await entitiesDir.removeEntry(`${sanitizeFileSegment(entityId)}.json`);
    } catch {
      // Ignore missing file
    }
  }

  async listWorldRelations(projectId: string): Promise<WorldRelation[]> {
    try {
      const worldDir = await this.root.getDirectoryHandle('world');
      const data = await readJsonFile<WorldRelation[]>(
        worldDir,
        'relations.json'
      );
      if (!Array.isArray(data)) return [];
      return data
        .filter(
          (item): item is WorldRelation =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.sourceEntityId === 'string' &&
            typeof item.targetEntityId === 'string'
        )
        .map((rel) => ({ ...rel, projectId }))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
    } catch {
      return [];
    }
  }

  async saveWorldRelation(
    projectId: string,
    relation: WorldRelation
  ): Promise<void> {
    const existing = await this.listWorldRelations(projectId);
    const idx = existing.findIndex((r) => r.id === relation.id);
    const nextItem: WorldRelation = { ...relation, projectId };
    if (idx >= 0) {
      existing[idx] = nextItem;
    } else {
      existing.unshift(nextItem);
    }
    const worldDir = await this.getSubDir('world');
    await writeJsonFile(worldDir, 'relations.json', existing);
  }

  async saveAllWorldRelations(
    projectId: string,
    relations: WorldRelation[]
  ): Promise<void> {
    const existing = await this.listWorldRelations(projectId);
    const byId = new Map<string, WorldRelation>();
    for (const rel of existing) {
      byId.set(rel.id, rel);
    }
    for (const rel of relations) {
      byId.set(rel.id, { ...rel, projectId });
    }
    const worldDir = await this.getSubDir('world');
    await writeJsonFile(worldDir, 'relations.json', Array.from(byId.values()));
  }

  async deleteWorldRelation(
    projectId: string,
    relationId: string
  ): Promise<void> {
    const existing = await this.listWorldRelations(projectId);
    const filtered = existing.filter((r) => r.id !== relationId);
    const worldDir = await this.getSubDir('world');
    await writeJsonFile(worldDir, 'relations.json', filtered);
  }

  async listChangelog(projectId: string): Promise<ChangelogEntry[]> {
    try {
      const historyDir = await this.root.getDirectoryHandle('history');
      const raw = await readTextFile(historyDir, 'changelog.jsonl');
      if (!raw) return [];
      const entries: ChangelogEntry[] = [];
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as ChangelogEntry;
          if (
            parsed &&
            typeof parsed.id === 'string' &&
            typeof parsed.fieldKey === 'string' &&
            typeof parsed.targetId === 'string'
          ) {
            entries.push({ ...parsed, projectId });
          }
        } catch {
          // Ignore malformed JSONL lines safely
        }
      }
      return entries.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    } catch {
      return [];
    }
  }

  async appendChangelogEntries(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void> {
    if (entries.length === 0) return;
    const existing = await this.listChangelog(projectId);
    const merged = [
      ...entries.map((e) => ({ ...e, projectId })),
      ...existing,
    ].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    await this.saveAllChangelog(projectId, merged);
  }

  async saveAllChangelog(
    projectId: string,
    entries: ChangelogEntry[]
  ): Promise<void> {
    const historyDir = await this.getSubDir('history');
    const orderedChronological = [...entries]
      .map((e) => ({ ...e, projectId }))
      .sort(
        (a, b) =>
          new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    const jsonl =
      orderedChronological.length > 0
        ? `${orderedChronological.map((e) => JSON.stringify(e)).join('\n')}\n`
        : '';
    await writeTextFile(historyDir, 'changelog.jsonl', jsonl);
  }

  async listFragmentNotes(projectId: string): Promise<FragmentNote[]> {
    try {
      const notesDir = await this.root.getDirectoryHandle('notes');
      const data = await readJsonFile<FragmentNote[]>(
        notesDir,
        'fragment-notes.json'
      );
      if (!Array.isArray(data)) return [];
      return data
        .filter(
          (item): item is FragmentNote =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.chapterId === 'string' &&
            typeof item.quote === 'string'
        )
        .map((note) => ({ ...note, projectId }))
        .sort(
          (a, b) =>
            a.startOffset - b.startOffset ||
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
    } catch {
      return [];
    }
  }

  async saveFragmentNote(projectId: string, note: FragmentNote): Promise<void> {
    const existing = await this.listFragmentNotes(projectId);
    const idx = existing.findIndex((n) => n.id === note.id);
    const nextItem: FragmentNote = { ...note, projectId };
    if (idx >= 0) {
      existing[idx] = nextItem;
    } else {
      existing.push(nextItem);
    }
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'fragment-notes.json', existing);
  }

  async saveAllFragmentNotes(
    projectId: string,
    notes: FragmentNote[]
  ): Promise<void> {
    if (notes.length === 0) return;
    const existing = await this.listFragmentNotes(projectId);
    const byId = new Map<string, FragmentNote>();
    for (const item of existing) {
      byId.set(item.id, item);
    }
    for (const item of notes) {
      byId.set(item.id, { ...item, projectId });
    }
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(
      notesDir,
      'fragment-notes.json',
      Array.from(byId.values())
    );
  }

  async deleteFragmentNote(projectId: string, noteId: string): Promise<void> {
    const existing = await this.listFragmentNotes(projectId);
    const filtered = existing.filter((n) => n.id !== noteId);
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'fragment-notes.json', filtered);
  }

  async deleteFragmentNotesForChapter(
    projectId: string,
    chapterId: string
  ): Promise<void> {
    const existing = await this.listFragmentNotes(projectId);
    const filtered = existing.filter((n) => n.chapterId !== chapterId);
    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'fragment-notes.json', filtered);
  }

  async getActivityEvents(_projectId: string): Promise<ActivityEvent[]> {
    try {
      const activityDir = await this.root.getDirectoryHandle('activity');
      const data = await readJsonFile<ActivityEvent[]>(
        activityDir,
        'events.json'
      );
      if (!Array.isArray(data)) return [];
      return data.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    } catch {
      return [];
    }
  }

  async addActivityEvent(
    projectId: string,
    event: ActivityEvent
  ): Promise<void> {
    const events = await this.getActivityEvents(projectId);
    events.unshift({ ...event, projectId });
    const activityDir = await this.getSubDir('activity');
    await writeJsonFile(activityDir, 'events.json', events.slice(0, 200));
  }

  async listAiExports(projectId: string): Promise<AiExportRecord[]> {
    try {
      const aiDir = await this.root.getDirectoryHandle('ai');
      const exportsDir = await aiDir.getDirectoryHandle('exports');
      const records: AiExportRecord[] = [];
      const dirIterator = exportsDir as unknown as {
        values?: () => AsyncIterable<FileSystemHandle>;
      };
      if (typeof dirIterator.values === 'function') {
        for await (const handle of dirIterator.values()) {
          if (handle.kind === 'file' && handle.name.endsWith('.json')) {
            const data = await readJsonFile<AiExportRecord>(
              exportsDir,
              handle.name
            );
            if (
              data &&
              typeof data.export_id === 'string' &&
              data.project_id === projectId
            ) {
              records.push(data);
            }
          }
        }
      }
      return records.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    } catch {
      return [];
    }
  }

  async saveAiExport(
    projectId: string,
    record: AiExportRecord
  ): Promise<void> {
    const exportsDir = await this.getSubDir('ai', 'exports');
    const fileName = `${sanitizeFileSegment(record.export_id)}.json`;
    try {
      await exportsDir.getFileHandle(fileName);
      throw new Error(
        `Файл реєстру ${fileName} уже існує і не може бути перезаписаним.`
      );
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.includes('не може бути перезаписаним')
      ) {
        throw err;
      }
      // File does not exist yet — safe to create immutable record
    }
    await writeJsonFile(exportsDir, fileName, {
      ...record,
      project_id: projectId,
    });
  }

  private async readImportSessionFiles(
    projectId: string
  ): Promise<AiImportSessionFile[]> {
    try {
      const aiDir = await this.root.getDirectoryHandle('ai');
      const importsDir = await aiDir.getDirectoryHandle('imports');
      const items: AiImportSessionFile[] = [];
      const dirIterator = importsDir as unknown as {
        values?: () => AsyncIterable<FileSystemHandle>;
      };
      if (typeof dirIterator.values === 'function') {
        for await (const handle of dirIterator.values()) {
          if (handle.kind === 'file' && handle.name.endsWith('.json')) {
            const data = await readJsonFile<AiImportSessionFile>(
              importsDir,
              handle.name
            );
            if (
              data &&
              data.session &&
              data.session.project_id === projectId &&
              Array.isArray(data.proposals)
            ) {
              items.push(data);
            }
          }
        }
      }
      return items;
    } catch {
      return [];
    }
  }

  async listAiImports(projectId: string): Promise<AiImportSession[]> {
    const files = await this.readImportSessionFiles(projectId);
    return files
      .map((f) => f.session)
      .sort(
        (a, b) =>
          new Date(b.imported_at).getTime() - new Date(a.imported_at).getTime()
      );
  }

  async saveAiImport(
    projectId: string,
    session: AiImportSession
  ): Promise<void> {
    const importsDir = await this.getSubDir('ai', 'imports');
    const fileName = `${sanitizeFileSegment(session.import_id)}.json`;
    const existing = await readJsonFile<AiImportSessionFile>(
      importsDir,
      fileName
    );
    const payload: AiImportSessionFile = {
      session: { ...session, project_id: projectId },
      proposals: Array.isArray(existing?.proposals) ? existing.proposals : [],
    };
    await writeJsonFile(importsDir, fileName, payload);
  }

  async listAiProposals(projectId: string): Promise<AiProposal[]> {
    const files = await this.readImportSessionFiles(projectId);
    const all: AiProposal[] = [];
    for (const file of files) {
      for (const prop of file.proposals) {
        all.push({ ...prop, projectId });
      }
    }
    return all.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async saveAiProposal(projectId: string, proposal: AiProposal): Promise<void> {
    await this.saveAllAiProposals(projectId, [proposal]);
  }

  async saveAllAiProposals(
    projectId: string,
    proposals: AiProposal[]
  ): Promise<void> {
    if (proposals.length === 0) return;
    const importsDir = await this.getSubDir('ai', 'imports');
    const grouped = new Map<string, AiProposal[]>();
    for (const prop of proposals) {
      const list = grouped.get(prop.importId) ?? [];
      list.push({ ...prop, projectId });
      grouped.set(prop.importId, list);
    }

    for (const [importId, incomingList] of grouped.entries()) {
      const fileName = `${sanitizeFileSegment(importId)}.json`;
      const existing = await readJsonFile<AiImportSessionFile>(
        importsDir,
        fileName
      );
      if (!existing || !existing.session) continue;
      const byId = new Map<string, AiProposal>();
      for (const p of existing.proposals ?? []) {
        byId.set(p.id, p);
      }
      for (const p of incomingList) {
        byId.set(p.id, p);
      }
      await writeJsonFile(importsDir, fileName, {
        session: existing.session,
        proposals: Array.from(byId.values()),
      });
    }
  }

  async saveAiImportBackup(
    _projectId: string,
    importId: string,
    kind: 'pre' | 'post',
    snapshot: ProjectSnapshot
  ): Promise<void> {
    const backupsDir = await this.getSubDir('ai', 'backups');
    const fileName = `${sanitizeFileSegment(importId)}-${kind}.json`;
    await writeJsonFile(backupsDir, fileName, snapshot);
  }

  async getSettings(): Promise<EditorSettings> {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return normalizeEditorSettings(JSON.parse(raw));
      }
    } catch {
      // Fallback to default
    }
    return normalizeEditorSettings(null);
  }

  async saveSettings(settings: EditorSettings): Promise<void> {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
  }

  async getLastActiveProjectId(): Promise<string | null> {
    return this.cachedProjectId;
  }

  async setLastActiveProjectId(projectId: string | null): Promise<void> {
    this.cachedProjectId = projectId;
  }

  async exportProjectSnapshot(projectId: string): Promise<ProjectSnapshot> {
    const project = await this.getProject(projectId);
    if (!project) {
      throw new Error('У локальній папці не знайдено проєкт для експорту.');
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
    const now = new Date().toISOString();
    const project: BookProject = { ...snapshot.project, updatedAt: now };

    await this.saveProject(project);
    await this.saveStructure(project.id, snapshot.structure);
    await this.saveAllChaptersMeta(project.id, snapshot.chaptersMeta);

    for (const [chapterId, content] of Object.entries(snapshot.chaptersContent)) {
      await this.saveChapterContent(project.id, chapterId, content);
    }

    const notesDir = await this.getSubDir('notes');
    await writeJsonFile(notesDir, 'chapter-notes.json', snapshot.chapterNotes);
    await writeJsonFile(
      notesDir,
      'fragment-notes.json',
      (snapshot.fragmentNotes ?? []).map((note) => ({
        ...note,
        projectId: project.id,
      }))
    );

    try {
      await this.root.removeEntry('world', { recursive: true });
    } catch {
      // Ignore if absent
    }
    await this.saveWorldSchema(
      project.id,
      normalizeWorldSchema(snapshot.worldSchema ?? createDefaultWorldSchema())
    );
    if (snapshot.worldEntities && snapshot.worldEntities.length > 0) {
      await this.saveAllWorldEntities(
        project.id,
        snapshot.worldEntities.map((entity) => ({
          ...entity,
          projectId: project.id,
        }))
      );
    }
    const worldDir = await this.getSubDir('world');
    await writeJsonFile(
      worldDir,
      'relations.json',
      (snapshot.worldRelations ?? []).map((relation) => ({
        ...relation,
        projectId: project.id,
      }))
    );

    await this.saveAllChangelog(
      project.id,
      (snapshot.changelog ?? []).map((entry) => ({
        ...entry,
        projectId: project.id,
      }))
    );

    try {
      await this.root.removeEntry('ai', { recursive: true });
    } catch {
      // Ignore if absent
    }
    if (snapshot.aiExports && snapshot.aiExports.length > 0) {
      for (const exp of snapshot.aiExports) {
        await this.saveAiExport(project.id, {
          ...exp,
          project_id: project.id,
        });
      }
    }
    if (snapshot.aiImports && snapshot.aiImports.length > 0) {
      for (const imp of snapshot.aiImports) {
        await this.saveAiImport(project.id, {
          ...imp,
          project_id: project.id,
        });
      }
    }
    if (snapshot.aiProposals && snapshot.aiProposals.length > 0) {
      await this.saveAllAiProposals(
        project.id,
        snapshot.aiProposals.map((prop) => ({
          ...prop,
          projectId: project.id,
        }))
      );
    }

    const events: ActivityEvent[] = [
      {
        id: createId('ev'),
        projectId: project.id,
        timestamp: now,
        type: 'json_imported',
        message: `Імпортовано проєкт із резервної копії JSON: ${project.title}`,
      },
      ...snapshot.activityEvents.map((ev) => ({ ...ev, projectId: project.id })),
    ];
    const activityDir = await this.getSubDir('activity');
    await writeJsonFile(activityDir, 'events.json', events.slice(0, 200));

    return project;
  }
}
