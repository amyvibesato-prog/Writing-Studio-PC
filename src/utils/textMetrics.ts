export interface TextMetrics {
  words: number;
  charsWithSpaces: number;
  charsWithoutSpaces: number;
  readingMinutes: number;
}

export interface SubheadingItem {
  id: string;
  title: string;
  lineIndex: number;
  charOffset: number;
}

export interface ParsedMdChapter {
  title: string;
  content: string;
}

export interface ParsedMdImport {
  hasH2Headings: boolean;
  splitChapters: ParsedMdChapter[];
  singleChapter: ParsedMdChapter;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Matches Ukrainian/Latin/numeric words including apostrophes and internal hyphens
  const matches = trimmed.match(/[\p{L}\p{N}]+(?:['’ʼ-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function computeTextMetrics(text: string): TextMetrics {
  const words = countWords(text);
  const charsWithSpaces = text.length;
  const charsWithoutSpaces = text.replace(/\s/g, '').length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.round(words / 200));
  return {
    words,
    charsWithSpaces,
    charsWithoutSpaces,
    readingMinutes,
  };
}

export function formatNumberUk(
  value: number,
  lang: InterfaceLanguage = 'uk'
): string {
  return value
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : ' ');
}

export function pluralizeUk(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  const abs = Math.abs(count) % 100;
  const lastDigit = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (lastDigit > 1 && lastDigit < 5) return few;
  if (lastDigit === 1) return one;
  return many;
}

import type { InterfaceLanguage } from '../types/models';

export function formatReadingTimeUk(
  minutes: number,
  words: number,
  lang: InterfaceLanguage = 'uk'
): string {
  if (words === 0) return lang === 'en' ? '0 min read' : '0 хв читання';
  if (words < 120) return lang === 'en' ? '< 1 min read' : '< 1 хв читання';
  return lang === 'en' ? `~${minutes} min read` : `~${minutes} хв читання`;
}

export function formatTimeShortUk(
  iso: string,
  lang: InterfaceLanguage = 'uk'
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(lang === 'en' ? 'en-US' : 'uk-UA', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShortUk(
  iso: string,
  lang: InterfaceLanguage = 'uk'
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatRelativeDateTimeUk(
  iso: string,
  lang: InterfaceLanguage = 'uk'
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const now = new Date();
  const timeStr = formatTimeShortUk(iso, lang);

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return lang === 'en' ? `today, ${timeStr}` : `сьогодні, ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) {
    return lang === 'en' ? `yesterday, ${timeStr}` : `вчора, ${timeStr}`;
  }

  return `${formatDateShortUk(iso, lang)}, ${timeStr}`;
}

export function extractSubheadings(markdown: string): SubheadingItem[] {
  if (!markdown) return [];
  const lines = markdown.split('\n');
  const items: SubheadingItem[] = [];
  let charOffset = 0;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
    } else if (!inFence) {
      const match = line.match(/^###\s+(.+?)\s*#*$/);
      if (match && match[1].trim()) {
        items.push({
          id: `h3-${i}-${charOffset}`,
          title: match[1].trim(),
          lineIndex: i,
          charOffset,
        });
      }
    }
    charOffset += line.length + 1;
  }

  return items;
}

export function parseMarkdownImport(
  rawText: string,
  fileName: string
): ParsedMdImport {
  // Normalize CRLF and strip UTF-8 BOM if present
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const fallbackTitle =
    fileName.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Імпортований розділ';

  const lines = cleaned.split('\n');
  const h2Indices: { lineIndex: number; title: string }[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) {
      const match = line.match(/^##\s+(.+?)\s*#*$/);
      if (match && match[1].trim()) {
        h2Indices.push({ lineIndex: i, title: match[1].trim() });
      }
    }
  }

  const singleChapter: ParsedMdChapter = {
    title: fallbackTitle,
    content: cleaned.trim(),
  };

  if (h2Indices.length === 0) {
    return {
      hasH2Headings: false,
      splitChapters: [singleChapter],
      singleChapter,
    };
  }

  const splitChapters: ParsedMdChapter[] = [];

  // Preserve any non-empty prologue text before the first ## heading
  const beforeFirst = lines.slice(0, h2Indices[0].lineIndex).join('\n').trim();
  if (beforeFirst) {
    const h1Match = beforeFirst.match(/^#\s+(.+?)$/m);
    const prologueBody = h1Match
      ? beforeFirst.replace(/^#\s+.+?\n?/, '').trim()
      : beforeFirst;
    if (prologueBody) {
      splitChapters.push({
        title: h1Match ? h1Match[1].trim() : 'Пролог',
        content: prologueBody,
      });
    }
  }

  for (let idx = 0; idx < h2Indices.length; idx++) {
    const current = h2Indices[idx];
    const nextLineIndex =
      idx + 1 < h2Indices.length ? h2Indices[idx + 1].lineIndex : lines.length;
    const bodyLines = lines.slice(current.lineIndex + 1, nextLineIndex);
    splitChapters.push({
      title: current.title,
      content: bodyLines.join('\n').trim(),
    });
  }

  return {
    hasH2Headings: true,
    splitChapters,
    singleChapter,
  };
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function findSearchMatches(
  text: string,
  query: string
): { start: number; end: number }[] {
  const needle = query.trim();
  if (!needle || !text) return [];
  const lowerText = text.toLocaleLowerCase('uk-UA');
  const lowerNeedle = needle.toLocaleLowerCase('uk-UA');
  const results: { start: number; end: number }[] = [];
  let pos = 0;
  while (pos <= lowerText.length - lowerNeedle.length) {
    const idx = lowerText.indexOf(lowerNeedle, pos);
    if (idx === -1) break;
    results.push({ start: idx, end: idx + needle.length });
    pos = idx + Math.max(1, lowerNeedle.length);
  }
  return results;
}
