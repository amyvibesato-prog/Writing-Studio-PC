import {
  createDefaultWorldSchema,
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
import type { NativeWorkspaceFsBridge } from '../types/desktopBridge';
import { createId } from '../utils/textMetrics';
import { normalizeWorldSchema } from '../utils/worldUtils';
import { normalizeEditorSettings } from '../utils/hotkeyUtils';
import type { StorageAdapter } from './StorageAdapter';

const WORKSPACE_PATH_STORAGE_KEY = 'writing_studio_pc_native_workspace_v1';
const SETTINGS_FALLBACK_KEY = 'writing_studio_pc_settings_v1';

function sanitizeFileSegment(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getFolderDisplayName(fullPath: string): string {
  const normalized = fullPath.replace(/[\\/]+$/, '');
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || normalized;
}

export function getSavedNativeWorkspacePath(): string | null {
  try {
    return localStorage.getItem(WORKSPACE_PATH_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSavedNativeWorkspacePath(folderPath: string): void {
  try {
    localStorage.setItem(WORKSPACE_PATH_STORAGE_KEY, folderPath);
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Native Electron filesystem adapter.
 *
 * Supports both:
 * 1) Multi-project workspace root (default: D:\WritingStudioData\):
 *    - settings.json
 *    - last-active.json
 *    - projects/<projectId>/project.json
 *    - projects/<projectId>/manuscript/...
 *    - projects/<projectId>/world/...
 *    - projects/<projectId>/notes/...
 *    - projects/<projectId>/history/changelog.jsonl
 *    - projects/<projectId>/activity/events.json
 *    - projects/<projectId>/ai/...
 * 2) Single-project folder (when root directly contains project.json).
 */
export class NativeFsAdapter implements StorageAdapter {
  readonly mode = 'filesystem' as const;
  readonly label = 'Локальна папка (ПК)';
  readonly folderName: string;
  readonly rootPath: string;

  private fs: NativeWorkspaceFsBridge;
  private singleProjectMode = false;
  private cachedLastProjectId: string | null = null;

  constructor(rootPath: string, fsBridge: NativeWorkspaceFsBridge) {
    this.rootPath = rootPath;
    this.folderName = getFolderDisplayName(rootPath);
    this.fs = fsBridge;
  }

  async init(): Promise<void> {
    this.singleProjectMode = await this.fs.exists(this.rootPath, [
      'project.json',
    ]);
    if (this.singleProjectMode) {
      const project = await this.readJson<BookProject>(['project.json']);
      this.cachedLastProjectId = project?.id ?? null;
    } else {
      const last = await this.readJson<{ projectId: string | null }>([
        'last-active.json',
      ]);
      this.cachedLastProjectId = last?.projectId ?? null;
    }
  }

  private projectPrefix(projectId: string): string[] {
    if (this.singleProjectMode) return [];
    return ['projects', sanitizeFileSegment(projectId)];
  }

  private async readText(segments: string[]): Promise<string | null> {
    return this.fs.readText(this.rootPath, segments);
  }

  private async writeText(segments: string[], content: string): Promise<void> {
    await this.fs.writeText(this.rootPath, segments, content);
  }

  private async readJson<T>(segments: string[]): Promise<T | null> {
    const raw = await this.readText(segments);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private async writeJson(segments: string[], data: unknown): Promise<void> {
    await this.writeText(segments, JSON.stringify(data, null, 2));
  }

  async listProjects(): Promise<BookProject[]> {
    if (this.singleProjectMode) {
      const project = await this.readJson<BookProject>(['project.json']);
      if (!project) return [];
      return [
        {
          ...project,
          aiPermissions: project.aiPermissions
            ? normalizeAiPermissions(project.aiPermissions)
            : undefined,
        },
      ];
    }

    const entries = await this.fs.listDir(this.rootPath, ['projects']);
    const projects: BookProject[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory) continue;
      const project = await this.readJson<BookProject>([
        'projects',
        entry.name,
        'project.json',
      ]);
      if (project && typeof project.id === 'string') {
        projects.push({
          ...project,
          aiPermissions: project.aiPermissions
            ? normalizeAiPermissions(project.aiPermissions)
            : undefined,
        });
      }
    }
    return projects.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  async getProject(projectId: string): Promise<BookProject | null> {
    const project = await this.readJson<BookProject>([
      ...this.projectPrefix(projectId),
      'project.json',
    ]);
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
    await this.writeJson(
      [...this.projectPrefix(project.id), 'project.json'],
      project
    );
  }

  async deleteProject(projectId: string): Promise<void> {
    if (this.singleProjectMode) {
      for (const seg of [
        'project.json',
        'manuscript',
        'notes',
        'world',
        'history',
        'ai',
        'activity',
      ]) {
        await this.fs.remove(this.rootPath, [seg]);
      }
      this.cachedLastProjectId = null;
      return;
    }
    await this.fs.remove(this.rootPath, this.projectPrefix(projectId));
    if (this.cachedLastProjectId === projectId) {
      await this.setLastActiveProjectId(null);
    }
  }

  async getStructure(projectId: string): Promise<ManuscriptStructure> {
    const data = await this.readJson<ManuscriptStructure>([
      ...this.projectPrefix(projectId),
      'manuscript',
      'structure.json',
    ]);
    return data && Array.isArray(data.parts) ? data : { parts: [] };
  }

  async saveStructure(
    projectId: string,
    structure: ManuscriptStructure
  ): Promise<void> {
    await this.writeJson(
      [...this.projectPrefix(projectId), 'manuscript', 'structure.json'],
      structure
    );
  }

  async listChaptersMeta(projectId: string): Promise<ChapterMeta[]> {
    const data = await this.readJson<ChapterMeta[]>([
      ...this.projectPrefix(projectId),
      'manuscript',
      'chapters-meta.json',
    ]);
    return Array.isArray(data) ? data : [];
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
    projectId: string,
    metas: ChapterMeta[]
  ): Promise<void> {
    await this.writeJson(
      [...this.projectPrefix(projectId), 'manuscript', 'chapters-meta.json'],
      metas
    );
  }

  async deleteChapterMeta(projectId: string, chapterId: string): Promise<void> {
    const list = await this.listChaptersMeta(projectId);
    await this.saveAllChaptersMeta(
      projectId,
      list.filter((c) => c.id !== chapterId)
    );
  }

  async getChapterContent(
    projectId: string,
    chapterId: string
  ): Promise<ChapterContent> {
    const content = await this.readText([
      ...this.projectPrefix(projectId),
      'manuscript',
      'chapters',
      `${sanitizeFileSegment(chapterId)}.md`,
    ]);
    return content ?? '';
  }

  async saveChapterContent(
    projectId: string,
    chapterId: string,
    content: ChapterContent
  ): Promise<void> {
    await this.writeText(
      [
        ...this.projectPrefix(projectId),
        'manuscript',
        'chapters',
        `${sanitizeFileSegment(chapterId)}.md`,
      ],
      content
    );
  }

  async deleteChapterContent(
    projectId: string,
    chapterId: string
  ): Promise<void> {
    await this.fs.remove(this.rootPath, [
      ...this.projectPrefix(projectId),
      'manuscript',
      'chapters',
      `${sanitizeFileSegment(chapterId)}.md`,
    ]);
  }

  async getChapterNotes(
    projectId: string
  ): Promise<Record<string, ChapterNote>> {
    const data = await this.readJson<Record<string, ChapterNote>>([
      ...this.projectPrefix(projectId),
      'notes',
      'chapter-notes.json',
    ]);
    return data && typeof data === 'object' ? data : {};
  }

  async saveChapterNote(projectId: string, note: ChapterNote): Promise<void> {
    const notes = await this.getChapterNotes(projectId);
    notes[note.chapterId] = note;
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'chapter-notes.json'],
      notes
    );
  }

  async deleteChapterNote(projectId: string, chapterId: string): Promise<void> {
    const notes = await this.getChapterNotes(projectId);
    delete notes[chapterId];
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'chapter-notes.json'],
      notes
    );
  }

  async getWorldSchema(projectId: string): Promise<WorldSchema> {
    const data = await this.readJson<WorldSchema>([
      ...this.projectPrefix(projectId),
      'world',
      'schema.json',
    ]);
    return data ? normalizeWorldSchema(data) : createDefaultWorldSchema();
  }

  async saveWorldSchema(projectId: string, schema: WorldSchema): Promise<void> {
    await this.writeJson(
      [...this.projectPrefix(projectId), 'world', 'schema.json'],
      schema
    );
  }

  async listWorldEntities(projectId: string): Promise<WorldEntity[]> {
    const prefix = [...this.projectPrefix(projectId), 'world', 'entities'];
    const entries = await this.fs.listDir(this.rootPath, prefix);
    const entities: WorldEntity[] = [];
    for (const entry of entries) {
      if (entry.isDirectory || !entry.name.endsWith('.json')) continue;
      const data = await this.readJson<WorldEntity>([...prefix, entry.name]);
      if (data && typeof data.id === 'string' && typeof data.name === 'string') {
        entities.push({ ...data, projectId });
      }
    }
    return entities;
  }

  async saveWorldEntity(projectId: string, entity: WorldEntity): Promise<void> {
    await this.writeJson(
      [
        ...this.projectPrefix(projectId),
        'world',
        'entities',
        `${sanitizeFileSegment(entity.id)}.json`,
      ],
      { ...entity, projectId }
    );
  }

  async saveAllWorldEntities(
    projectId: string,
    entities: WorldEntity[]
  ): Promise<void> {
    for (const entity of entities) {
      await this.saveWorldEntity(projectId, entity);
    }
  }

  async deleteWorldEntity(projectId: string, entityId: string): Promise<void> {
    await this.fs.remove(this.rootPath, [
      ...this.projectPrefix(projectId),
      'world',
      'entities',
      `${sanitizeFileSegment(entityId)}.json`,
    ]);
  }

  async listWorldRelations(projectId: string): Promise<WorldRelation[]> {
    const data = await this.readJson<WorldRelation[]>([
      ...this.projectPrefix(projectId),
      'world',
      'relations.json',
    ]);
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
    await this.writeJson(
      [...this.projectPrefix(projectId), 'world', 'relations.json'],
      existing
    );
  }

  async saveAllWorldRelations(
    projectId: string,
    relations: WorldRelation[]
  ): Promise<void> {
    const existing = await this.listWorldRelations(projectId);
    const byId = new Map<string, WorldRelation>();
    for (const rel of existing) byId.set(rel.id, rel);
    for (const rel of relations) byId.set(rel.id, { ...rel, projectId });
    await this.writeJson(
      [...this.projectPrefix(projectId), 'world', 'relations.json'],
      Array.from(byId.values())
    );
  }

  async deleteWorldRelation(
    projectId: string,
    relationId: string
  ): Promise<void> {
    const existing = await this.listWorldRelations(projectId);
    await this.writeJson(
      [...this.projectPrefix(projectId), 'world', 'relations.json'],
      existing.filter((r) => r.id !== relationId)
    );
  }

  async listChangelog(projectId: string): Promise<ChangelogEntry[]> {
    const raw = await this.readText([
      ...this.projectPrefix(projectId),
      'history',
      'changelog.jsonl',
    ]);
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
        // Ignore malformed JSONL lines
      }
    }
    return entries.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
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
    await this.writeText(
      [...this.projectPrefix(projectId), 'history', 'changelog.jsonl'],
      jsonl
    );
  }

  async listFragmentNotes(projectId: string): Promise<FragmentNote[]> {
    const data = await this.readJson<FragmentNote[]>([
      ...this.projectPrefix(projectId),
      'notes',
      'fragment-notes.json',
    ]);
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
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'fragment-notes.json'],
      existing
    );
  }

  async saveAllFragmentNotes(
    projectId: string,
    notes: FragmentNote[]
  ): Promise<void> {
    if (notes.length === 0) return;
    const existing = await this.listFragmentNotes(projectId);
    const byId = new Map<string, FragmentNote>();
    for (const item of existing) byId.set(item.id, item);
    for (const item of notes) byId.set(item.id, { ...item, projectId });
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'fragment-notes.json'],
      Array.from(byId.values())
    );
  }

  async deleteFragmentNote(projectId: string, noteId: string): Promise<void> {
    const existing = await this.listFragmentNotes(projectId);
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'fragment-notes.json'],
      existing.filter((n) => n.id !== noteId)
    );
  }

  async deleteFragmentNotesForChapter(
    projectId: string,
    chapterId: string
  ): Promise<void> {
    const existing = await this.listFragmentNotes(projectId);
    await this.writeJson(
      [...this.projectPrefix(projectId), 'notes', 'fragment-notes.json'],
      existing.filter((n) => n.chapterId !== chapterId)
    );
  }

  async getActivityEvents(projectId: string): Promise<ActivityEvent[]> {
    const data = await this.readJson<ActivityEvent[]>([
      ...this.projectPrefix(projectId),
      'activity',
      'events.json',
    ]);
    if (!Array.isArray(data)) return [];
    return data.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  async addActivityEvent(
    projectId: string,
    event: ActivityEvent
  ): Promise<void> {
    const events = await this.getActivityEvents(projectId);
    events.unshift({ ...event, projectId });
    await this.writeJson(
      [...this.projectPrefix(projectId), 'activity', 'events.json'],
      events.slice(0, 200)
    );
  }

  async listAiExports(projectId: string): Promise<AiExportRecord[]> {
    const prefix = [...this.projectPrefix(projectId), 'ai', 'exports'];
    const entries = await this.fs.listDir(this.rootPath, prefix);
    const records: AiExportRecord[] = [];
    for (const entry of entries) {
      if (entry.isDirectory || !entry.name.endsWith('.json')) continue;
      const data = await this.readJson<AiExportRecord>([...prefix, entry.name]);
      if (
        data &&
        typeof data.export_id === 'string' &&
        data.project_id === projectId
      ) {
        records.push(data);
      }
    }
    return records.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async saveAiExport(
    projectId: string,
    record: AiExportRecord
  ): Promise<void> {
    const target = [
      ...this.projectPrefix(projectId),
      'ai',
      'exports',
      `${sanitizeFileSegment(record.export_id)}.json`,
    ];
    if (await this.fs.exists(this.rootPath, target)) {
      throw new Error(
        `Файл реєстру ${sanitizeFileSegment(record.export_id)}.json уже існує і не може бути перезаписаним.`
      );
    }
    await this.writeJson(target, { ...record, project_id: projectId });
  }

  private async readImportSessionFiles(
    projectId: string
  ): Promise<AiImportSessionFile[]> {
    const prefix = [...this.projectPrefix(projectId), 'ai', 'imports'];
    const entries = await this.fs.listDir(this.rootPath, prefix);
    const items: AiImportSessionFile[] = [];
    for (const entry of entries) {
      if (entry.isDirectory || !entry.name.endsWith('.json')) continue;
      const data = await this.readJson<AiImportSessionFile>([
        ...prefix,
        entry.name,
      ]);
      if (
        data &&
        data.session &&
        data.session.project_id === projectId &&
        Array.isArray(data.proposals)
      ) {
        items.push(data);
      }
    }
    return items;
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
    const target = [
      ...this.projectPrefix(projectId),
      'ai',
      'imports',
      `${sanitizeFileSegment(session.import_id)}.json`,
    ];
    const existing = await this.readJson<AiImportSessionFile>(target);
    await this.writeJson(target, {
      session: { ...session, project_id: projectId },
      proposals: Array.isArray(existing?.proposals) ? existing.proposals : [],
    });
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
    const grouped = new Map<string, AiProposal[]>();
    for (const prop of proposals) {
      const list = grouped.get(prop.importId) ?? [];
      list.push({ ...prop, projectId });
      grouped.set(prop.importId, list);
    }

    for (const [importId, incomingList] of grouped.entries()) {
      const target = [
        ...this.projectPrefix(projectId),
        'ai',
        'imports',
        `${sanitizeFileSegment(importId)}.json`,
      ];
      const existing = await this.readJson<AiImportSessionFile>(target);
      if (!existing || !existing.session) continue;
      const byId = new Map<string, AiProposal>();
      for (const p of existing.proposals ?? []) byId.set(p.id, p);
      for (const p of incomingList) byId.set(p.id, p);
      await this.writeJson(target, {
        session: existing.session,
        proposals: Array.from(byId.values()),
      });
    }
  }

  async saveAiImportBackup(
    projectId: string,
    importId: string,
    kind: 'pre' | 'post',
    snapshot: ProjectSnapshot
  ): Promise<void> {
    await this.writeJson(
      [
        ...this.projectPrefix(projectId),
        'ai',
        'backups',
        `${sanitizeFileSegment(importId)}-${kind}.json`,
      ],
      snapshot
    );
  }

  async getSettings(): Promise<EditorSettings> {
    const diskSettings = await this.readJson<EditorSettings>(['settings.json']);
    if (diskSettings) {
      return normalizeEditorSettings(diskSettings);
    }
    try {
      const raw = localStorage.getItem(SETTINGS_FALLBACK_KEY);
      if (raw) {
        return normalizeEditorSettings(JSON.parse(raw));
      }
    } catch {
      // Fallback to defaults
    }
    return normalizeEditorSettings(null);
  }

  async saveSettings(settings: EditorSettings): Promise<void> {
    await this.writeJson(['settings.json'], settings);
    try {
      localStorage.setItem(SETTINGS_FALLBACK_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues
    }
  }

  async getLastActiveProjectId(): Promise<string | null> {
    return this.cachedLastProjectId;
  }

  async setLastActiveProjectId(projectId: string | null): Promise<void> {
    this.cachedLastProjectId = projectId;
    if (!this.singleProjectMode) {
      await this.writeJson(['last-active.json'], { projectId });
    }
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
    const prefix = this.projectPrefix(project.id);

    await this.saveProject(project);
    await this.saveStructure(project.id, snapshot.structure);
    await this.saveAllChaptersMeta(project.id, snapshot.chaptersMeta);

    for (const [chapterId, content] of Object.entries(
      snapshot.chaptersContent
    )) {
      await this.saveChapterContent(project.id, chapterId, content);
    }

    await this.writeJson(
      [...prefix, 'notes', 'chapter-notes.json'],
      snapshot.chapterNotes
    );
    await this.writeJson(
      [...prefix, 'notes', 'fragment-notes.json'],
      (snapshot.fragmentNotes ?? []).map((note) => ({
        ...note,
        projectId: project.id,
      }))
    );

    await this.fs.remove(this.rootPath, [...prefix, 'world']);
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
    await this.writeJson(
      [...prefix, 'world', 'relations.json'],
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

    await this.fs.remove(this.rootPath, [...prefix, 'ai']);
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
    await this.writeJson(
      [...prefix, 'activity', 'events.json'],
      events.slice(0, 200)
    );

    return project;
  }
}
