import type { FragmentNote, FragmentNoteStatus } from '../types/models';
import { createId } from './textMetrics';

export const FRAGMENT_CONTEXT_WINDOW = 40;

export function extractAnchorContext(
  content: string,
  startOffset: number,
  endOffset: number
): { prefixContext: string; suffixContext: string } {
  const safeStart = Math.max(0, Math.min(startOffset, content.length));
  const safeEnd = Math.max(safeStart, Math.min(endOffset, content.length));
  const prefixContext = content.slice(
    Math.max(0, safeStart - FRAGMENT_CONTEXT_WINDOW),
    safeStart
  );
  const suffixContext = content.slice(
    safeEnd,
    Math.min(content.length, safeEnd + FRAGMENT_CONTEXT_WINDOW)
  );
  return { prefixContext, suffixContext };
}

export function createFragmentNoteFromSelection(params: {
  projectId: string;
  chapterId: string;
  content: string;
  startOffset: number;
  endOffset: number;
  noteText: string;
}): FragmentNote | null {
  const { projectId, chapterId, content, noteText } = params;
  const startOffset = Math.max(0, Math.min(params.startOffset, content.length));
  const endOffset = Math.max(startOffset, Math.min(params.endOffset, content.length));
  const quote = content.slice(startOffset, endOffset);
  if (!quote.trim() || !noteText.trim()) return null;

  const { prefixContext, suffixContext } = extractAnchorContext(
    content,
    startOffset,
    endOffset
  );
  const now = new Date().toISOString();

  return {
    id: createId('fnote'),
    projectId,
    chapterId,
    quote,
    prefixContext,
    suffixContext,
    startOffset,
    endOffset,
    noteText: noteText.trim(),
    status: 'anchored',
    createdAt: now,
    updatedAt: now,
  };
}

export function reanchorFragmentNoteToSelection(
  note: FragmentNote,
  content: string,
  startOffset: number,
  endOffset: number
): FragmentNote | null {
  const safeStart = Math.max(0, Math.min(startOffset, content.length));
  const safeEnd = Math.max(safeStart, Math.min(endOffset, content.length));
  const quote = content.slice(safeStart, safeEnd);
  if (!quote.trim()) return null;

  const { prefixContext, suffixContext } = extractAnchorContext(
    content,
    safeStart,
    safeEnd
  );

  return {
    ...note,
    quote,
    prefixContext,
    suffixContext,
    startOffset: safeStart,
    endOffset: safeEnd,
    status: 'anchored',
    updatedAt: new Date().toISOString(),
  };
}

function commonSuffixLength(a: string, b: string): number {
  let i = a.length - 1;
  let j = b.length - 1;
  let count = 0;
  while (i >= 0 && j >= 0 && a[i] === b[j]) {
    count++;
    i--;
    j--;
  }
  return count;
}

function commonPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let count = 0;
  while (count < len && a[count] === b[count]) {
    count++;
  }
  return count;
}

export interface ResolvedAnchor {
  status: FragmentNoteStatus;
  startOffset: number;
  endOffset: number;
  prefixContext: string;
  suffixContext: string;
}

/**
 * Resolves a FragmentNote's offset inside pure Markdown chapter content without
 * ever mutating the chapter text or deleting lost-anchor notes.
 */
export function resolveFragmentNotePosition(
  note: FragmentNote,
  content: string
): ResolvedAnchor {
  const quote = note.quote;
  if (!quote) {
    return {
      status: 'orphaned',
      startOffset: note.startOffset,
      endOffset: note.endOffset,
      prefixContext: note.prefixContext,
      suffixContext: note.suffixContext,
    };
  }

  // 1. Exact check at stored [startOffset, endOffset]
  if (
    note.startOffset >= 0 &&
    note.endOffset <= content.length &&
    note.endOffset - note.startOffset === quote.length &&
    content.slice(note.startOffset, note.endOffset) === quote
  ) {
    const { prefixContext, suffixContext } = extractAnchorContext(
      content,
      note.startOffset,
      note.endOffset
    );
    return {
      status: 'anchored',
      startOffset: note.startOffset,
      endOffset: note.endOffset,
      prefixContext,
      suffixContext,
    };
  }

  // 2. Collect all exact quote occurrences in the chapter
  const occurrences: number[] = [];
  let searchFrom = 0;
  while (searchFrom <= content.length - quote.length) {
    const idx = content.indexOf(quote, searchFrom);
    if (idx === -1) break;
    occurrences.push(idx);
    searchFrom = idx + 1;
  }

  if (occurrences.length === 0) {
    return {
      status: 'orphaned',
      startOffset: note.startOffset,
      endOffset: note.endOffset,
      prefixContext: note.prefixContext,
      suffixContext: note.suffixContext,
    };
  }

  // 3. Unique occurrence -> relocate cleanly
  if (occurrences.length === 1) {
    const idx = occurrences[0];
    const end = idx + quote.length;
    const { prefixContext, suffixContext } = extractAnchorContext(
      content,
      idx,
      end
    );
    return {
      status: 'anchored',
      startOffset: idx,
      endOffset: end,
      prefixContext,
      suffixContext,
    };
  }

  // 4. Multiple occurrences -> disambiguate using prefixContext + suffixContext + offset proximity
  let bestIdx = occurrences[0];
  let bestScore = -1;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const idx of occurrences) {
    const end = idx + quote.length;
    const candidatePrefix = content.slice(
      Math.max(0, idx - FRAGMENT_CONTEXT_WINDOW),
      idx
    );
    const candidateSuffix = content.slice(
      end,
      Math.min(content.length, end + FRAGMENT_CONTEXT_WINDOW)
    );

    const prefixScore = note.prefixContext
      ? commonSuffixLength(candidatePrefix, note.prefixContext)
      : 0;
    const suffixScore = note.suffixContext
      ? commonPrefixLength(candidateSuffix, note.suffixContext)
      : 0;
    const totalScore = prefixScore + suffixScore;
    const distance = Math.abs(idx - note.startOffset);

    if (
      totalScore > bestScore ||
      (totalScore === bestScore && distance < bestDistance)
    ) {
      bestScore = totalScore;
      bestDistance = distance;
      bestIdx = idx;
    }
  }

  const end = bestIdx + quote.length;
  const { prefixContext, suffixContext } = extractAnchorContext(
    content,
    bestIdx,
    end
  );
  return {
    status: 'anchored',
    startOffset: bestIdx,
    endOffset: end,
    prefixContext,
    suffixContext,
  };
}

export function reconcileChapterFragmentNotes(
  chapterNotes: FragmentNote[],
  content: string
): { notes: FragmentNote[]; changed: FragmentNote[] } {
  const changed: FragmentNote[] = [];
  const nextNotes = chapterNotes.map((note) => {
    const resolved = resolveFragmentNotePosition(note, content);
    const didChange =
      resolved.status !== note.status ||
      resolved.startOffset !== note.startOffset ||
      resolved.endOffset !== note.endOffset ||
      resolved.prefixContext !== note.prefixContext ||
      resolved.suffixContext !== note.suffixContext;

    if (!didChange) return note;

    const updated: FragmentNote = {
      ...note,
      status: resolved.status,
      startOffset: resolved.startOffset,
      endOffset: resolved.endOffset,
      prefixContext: resolved.prefixContext,
      suffixContext: resolved.suffixContext,
    };
    changed.push(updated);
    return updated;
  });

  return { notes: nextNotes, changed };
}
