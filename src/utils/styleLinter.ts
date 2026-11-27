export type StyleFindingKind = 'repetition' | 'cliche' | 'long_sentence';

export type StyleFilterKind = 'all' | StyleFindingKind;

export interface StyleFindingSnippet {
  prefix: string;
  match: string;
  suffix: string;
}

export interface StyleFinding {
  id: string;
  kind: StyleFindingKind;
  label: string;
  detail: string;
  startOffset: number;
  endOffset: number;
  snippet: StyleFindingSnippet;
}

export interface StyleAnalysisResult {
  findings: StyleFinding[];
  counts: {
    all: number;
    repetition: number;
    cliche: number;
    long_sentence: number;
  };
}

/**
 * Built-in set of common Ukrainian stop-words (pronouns, conjunctions, auxiliary words >= 4 chars)
 * excluded from nearby repetition warnings.
 */
const UKRAINIAN_STOP_WORDS = new Set<string>([
  'вона',
  'вони',
  'його',
  'цього',
  'який',
  'яка',
  'яке',
  'які',
  'коли',
  'після',
  'перед',
  'через',
  'тільки',
  'якщо',
  'тоді',
  'мене',
  'тебе',
  'себе',
  'свій',
  'своя',
  'своє',
  'свої',
  'було',
  'була',
  'були',
  'буде',
  'може',
  'дуже',
  'навіть',
  'також',
  'просто',
  'більш',
  'ніби',
]);

const REPETITION_WINDOW_WORDS = 25;
const LONG_SENTENCE_THRESHOLD_WORDS = 35;
const SNIPPET_RADIUS = 38;

function cleanInlineWhitespace(str: string): string {
  return str.replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' ');
}

function buildFindingSnippet(
  text: string,
  startOffset: number,
  endOffset: number,
  maxMatchChars = 84
): StyleFindingSnippet {
  const from = Math.max(0, startOffset - SNIPPET_RADIUS);
  const to = Math.min(text.length, endOffset + SNIPPET_RADIUS);

  const rawPrefix = text.slice(from, startOffset);
  const rawMatch = text.slice(startOffset, endOffset);
  const rawSuffix = text.slice(endOffset, to);

  const cleanedMatch = cleanInlineWhitespace(rawMatch);
  const match =
    cleanedMatch.length > maxMatchChars
      ? `${cleanedMatch.slice(0, maxMatchChars).trimEnd()}…`
      : cleanedMatch;

  return {
    prefix: (from > 0 ? '…' : '') + cleanInlineWhitespace(rawPrefix),
    match,
    suffix: cleanInlineWhitespace(rawSuffix) + (to < text.length ? '…' : ''),
  };
}

interface WordToken {
  word: string;
  lower: string;
  start: number;
  end: number;
  index: number;
}

const WORD_REGEX = /[\p{L}\p{N}]+(?:['’ʼ-][\p{L}\p{N}]+)*/gu;
const WORD_CHAR_REGEX = /[\p{L}\p{N}'’ʼ_-]/u;

function isWordBoundary(text: string, start: number, end: number): boolean {
  const prevChar = start > 0 ? text[start - 1] : '';
  const nextChar = end < text.length ? text[end] : '';
  if (prevChar && WORD_CHAR_REGEX.test(prevChar)) return false;
  if (nextChar && WORD_CHAR_REGEX.test(nextChar)) return false;
  return true;
}

/**
 * Pure offline style analysis for Ukrainian prose:
 * 1. Nearby word repetitions within 25 words (length >= 4, excluding stop-words)
 * 2. Author custom cliché / filler dictionary matches
 * 3. Overly long sentences (> 35 words)
 */
import type { InterfaceLanguage } from '../types/models';

export function analyzeChapterStyle(
  text: string,
  customPhrases: string[],
  lang: InterfaceLanguage = 'uk'
): StyleAnalysisResult {
  if (!text || !text.trim()) {
    return {
      findings: [],
      counts: {
        all: 0,
        repetition: 0,
        cliche: 0,
        long_sentence: 0,
      },
    };
  }

  const findings: StyleFinding[] = [];
  let repetitionCount = 0;
  let clicheCount = 0;
  let longSentenceCount = 0;

  // 1. Tokenize all words with character offsets
  const tokens: WordToken[] = [];
  WORD_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  let wordIdx = 0;

  while ((match = WORD_REGEX.exec(text)) !== null) {
    const rawWord = match[0];
    const start = match.index;
    const end = start + rawWord.length;
    tokens.push({
      word: rawWord,
      lower: rawWord.toLocaleLowerCase('uk-UA'),
      start,
      end,
      index: wordIdx++,
    });
  }

  // 1A. Detect nearby repetitions within REPETITION_WINDOW_WORDS (25 words)
  // Track last seen token for each lowercased word >= 4 chars
  const lastSeenByWord = new Map<string, WordToken>();

  for (const token of tokens) {
    if (token.lower.length < 4 || UKRAINIAN_STOP_WORDS.has(token.lower)) {
      continue;
    }

    const prev = lastSeenByWord.get(token.lower);
    if (prev) {
      const distanceWords = token.index - prev.index;
      if (distanceWords > 0 && distanceWords <= REPETITION_WINDOW_WORDS) {
        repetitionCount++;
        findings.push({
          id: `rep-${token.start}-${token.end}`,
          kind: 'repetition',
          label:
            lang === 'en'
              ? `Repetition “${token.word}”`
              : `Повтор «${token.word}»`,
          detail:
            lang === 'en'
              ? `${distanceWords} ${
                  distanceWords === 1 ? 'word' : 'words'
                } after previous occurrence`
              : `Через ${distanceWords} ${
                  distanceWords === 1
                    ? 'слово'
                    : distanceWords >= 2 && distanceWords <= 4
                    ? 'слова'
                    : 'слів'
                } після попереднього вживання`,
          startOffset: token.start,
          endOffset: token.end,
          snippet: buildFindingSnippet(text, token.start, token.end),
        });
      }
    }

    lastSeenByWord.set(token.lower, token);
  }

  // 2. Detect custom cliché / filler words & phrases
  const textLower = text.toLocaleLowerCase('uk-UA');
  const seenPhrases = new Set<string>();

  for (const rawPhrase of customPhrases) {
    const phrase = rawPhrase.trim();
    if (!phrase) continue;
    const needle = phrase.toLocaleLowerCase('uk-UA');
    if (seenPhrases.has(needle)) continue;
    seenPhrases.add(needle);

    let searchFrom = 0;
    while (searchFrom < textLower.length) {
      const idx = textLower.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const end = idx + needle.length;

      if (isWordBoundary(text, idx, end)) {
        const matchedSurface = text.slice(idx, end);
        clicheCount++;
        findings.push({
          id: `cliche-${idx}-${end}`,
          kind: 'cliche',
          label:
            lang === 'en'
              ? `Cliché “${matchedSurface}”`
              : `Кліше «${matchedSurface}»`,
          detail:
            lang === 'en' ? 'From author dictionary' : 'Зі словника автора',
          startOffset: idx,
          endOffset: end,
          snippet: buildFindingSnippet(text, idx, end),
        });
      }

      searchFrom = end;
    }
  }

  // 3. Detect overly long sentences (> 35 words)
  // Split cleanly on '.', '!', '?', '…', or paragraph breaks '\n\n'
  const SENTENCE_SPLIT_REGEX = /[.!?…]+|\r?\n\s*\r?\n/g;
  let sentenceStart = 0;

  const evaluateSentenceSpan = (spanStart: number, spanEnd: number) => {
    if (spanEnd <= spanStart) return;
    const rawSlice = text.slice(spanStart, spanEnd);
    const trimmed = rawSlice.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed === '* * *') return;

    // Trim leading/trailing whitespace offsets so selection highlights the exact sentence
    const leadingWs = rawSlice.length - rawSlice.trimStart().length;
    const trailingWs = rawSlice.length - rawSlice.trimEnd().length;
    const exactStart = spanStart + leadingWs;
    const exactEnd = Math.max(exactStart, spanEnd - trailingWs);

    const sentenceWords = trimmed.match(WORD_REGEX);
    const wordCount = sentenceWords ? sentenceWords.length : 0;

    if (wordCount > LONG_SENTENCE_THRESHOLD_WORDS) {
      longSentenceCount++;
      findings.push({
        id: `long-${exactStart}-${exactEnd}`,
        kind: 'long_sentence',
        label:
          lang === 'en'
            ? `Long sentence (${wordCount} words)`
            : `Довге речення (${wordCount} слів)`,
        detail:
          lang === 'en'
            ? `Exceeds ${LONG_SENTENCE_THRESHOLD_WORDS}-word threshold`
            : `Перевищує поріг ${LONG_SENTENCE_THRESHOLD_WORDS} слів`,
        startOffset: exactStart,
        endOffset: exactEnd,
        snippet: buildFindingSnippet(text, exactStart, exactEnd, 72),
      });
    }
  };

  let splitMatch: RegExpExecArray | null;
  while ((splitMatch = SENTENCE_SPLIT_REGEX.exec(text)) !== null) {
    const splitEnd = splitMatch.index + splitMatch[0].length;
    const isParagraphBreak = /\r?\n/.test(splitMatch[0]);
    evaluateSentenceSpan(
      sentenceStart,
      isParagraphBreak ? splitMatch.index : splitEnd
    );
    sentenceStart = splitEnd;
  }

  if (sentenceStart < text.length) {
    evaluateSentenceSpan(sentenceStart, text.length);
  }

  // Sort findings in manuscript reading order
  findings.sort((a, b) => a.startOffset - b.startOffset);

  return {
    findings,
    counts: {
      all: findings.length,
      repetition: repetitionCount,
      cliche: clicheCount,
      long_sentence: longSentenceCount,
    },
  };
}
