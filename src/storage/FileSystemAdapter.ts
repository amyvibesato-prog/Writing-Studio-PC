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
 * Local folder adapter implementing the Stage 1 layout:
 * - project.json
 * - manuscript/structure.json
 * - manuscript/chapters-meta.json
 * - manuscript/chapters/<chapter-id>.md
 * - notes/chapter-notes.json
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
    return [project];
  }

  async getProject(projectId: string): Promise<BookProject | null> {
    const project = await readJsonFile<BookProject>(this.root, 'project.json');
    if (project && project.id === projectId) return project;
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

  async getSettings(): Promise<EditorSettings> {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_EDITOR_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // Fallback to default
    }
    return { ...DEFAULT_EDITOR_SETTINGS };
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
