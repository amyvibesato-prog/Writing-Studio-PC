import type {
  ActivityEvent,
  BookProject,
  ChapterMeta,
  ChapterNote,
  ChapterStatus,
  ManuscriptStructure,
  Part,
  ProjectSnapshot,
} from '../types/models';
import { countWords, createId } from '../utils/textMetrics';

const VALID_STATUSES: ChapterStatus[] = ['draft', 'in_progress', 'editing', 'done'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateProjectSnapshot(
  raw: unknown
): { ok: true; snapshot: ProjectSnapshot } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: 'Файл не містить коректного JSON-об’єкта резервної копії.',
    };
  }

  if (!isRecord(raw.project)) {
    return {
      ok: false,
      error: 'У резервній копії відсутні дані проєкту (поле "project").',
    };
  }

  const rawProject = raw.project;
  const title =
    typeof rawProject.title === 'string' && rawProject.title.trim()
      ? rawProject.title.trim()
      : null;

  if (!title) {
    return {
      ok: false,
      error: 'У резервній копії відсутня коректна назва книги.',
    };
  }

  if (!isRecord(raw.structure) || !Array.isArray(raw.structure.parts)) {
    return {
      ok: false,
      error: 'У резервній копії відсутня або пошкоджена структура рукопису.',
    };
  }

  const now = new Date().toISOString();
  const project: BookProject = {
    id:
      typeof rawProject.id === 'string' && rawProject.id.trim()
        ? rawProject.id.trim()
        : createId('book'),
    title,
    author: typeof rawProject.author === 'string' ? rawProject.author : '',
    description:
      typeof rawProject.description === 'string' ? rawProject.description : '',
    createdAt:
      typeof rawProject.createdAt === 'string' ? rawProject.createdAt : now,
    updatedAt:
      typeof rawProject.updatedAt === 'string' ? rawProject.updatedAt : now,
    schemaVersion: 2,
    protocolVersion: '2.0',
  };

  const parts: Part[] = [];
  for (let i = 0; i < raw.structure.parts.length; i++) {
    const item = raw.structure.parts[i];
    if (!isRecord(item)) {
      return {
        ok: false,
        error: `Пошкоджений запис частини #${i + 1} у структурі рукопису.`,
      };
    }
    const partId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : createId('part');
    const partTitle =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : `Частина ${i + 1}`;
    const chapterIds = Array.isArray(item.chapterIds)
      ? item.chapterIds.filter((cid): cid is string => typeof cid === 'string')
      : [];
    parts.push({
      id: partId,
      title: partTitle,
      order: typeof item.order === 'number' ? item.order : i,
      chapterIds,
    });
  }

  const structure: ManuscriptStructure = { parts };

  const chaptersContent: Record<string, string> = {};
  if (isRecord(raw.chaptersContent)) {
    for (const [chapterId, body] of Object.entries(raw.chaptersContent)) {
      if (typeof body === 'string') {
        chaptersContent[chapterId] = body;
      }
    }
  }

  const chaptersMeta: ChapterMeta[] = [];
  if (Array.isArray(raw.chaptersMeta)) {
    for (let i = 0; i < raw.chaptersMeta.length; i++) {
      const item = raw.chaptersMeta[i];
      if (!isRecord(item) || typeof item.id !== 'string') continue;
      const status: ChapterStatus =
        typeof item.status === 'string' &&
        VALID_STATUSES.includes(item.status as ChapterStatus)
          ? (item.status as ChapterStatus)
          : 'draft';
      const content = chaptersContent[item.id] ?? '';
      chaptersMeta.push({
        id: item.id,
        partId:
          typeof item.partId === 'string' && item.partId
            ? item.partId
            : parts[0]?.id ?? '',
        title:
          typeof item.title === 'string' && item.title.trim()
            ? item.title.trim()
            : `Розділ ${i + 1}`,
        order: typeof item.order === 'number' ? item.order : i,
        status,
        wordCount:
          typeof item.wordCount === 'number'
            ? item.wordCount
            : countWords(content),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      });
    }
  }

  const chapterNotes: Record<string, ChapterNote> = {};
  if (isRecord(raw.chapterNotes)) {
    for (const [chapterId, noteRaw] of Object.entries(raw.chapterNotes)) {
      if (isRecord(noteRaw) && typeof noteRaw.content === 'string') {
        chapterNotes[chapterId] = {
          chapterId,
          content: noteRaw.content,
          updatedAt:
            typeof noteRaw.updatedAt === 'string' ? noteRaw.updatedAt : now,
        };
      }
    }
  }

  const activityEvents: ActivityEvent[] = [];
  if (Array.isArray(raw.activityEvents)) {
    for (const ev of raw.activityEvents) {
      if (
        isRecord(ev) &&
        typeof ev.message === 'string' &&
        typeof ev.timestamp === 'string'
      ) {
        activityEvents.push({
          id: typeof ev.id === 'string' ? ev.id : createId('ev'),
          projectId: project.id,
          timestamp: ev.timestamp,
          message: ev.message,
          type:
            typeof ev.type === 'string'
              ? (ev.type as ActivityEvent['type'])
              : 'project_updated',
        });
      }
    }
  }

  return {
    ok: true,
    snapshot: {
      format: 'writing-studio-pc-snapshot',
      schemaVersion: 2,
      protocolVersion: '2.0',
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : now,
      project,
      structure,
      chaptersMeta,
      chaptersContent,
      chapterNotes,
      activityEvents,
    },
  };
}
