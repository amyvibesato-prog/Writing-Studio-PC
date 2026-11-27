import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Feather,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { DEFAULT_STYLE_LINTER_WORDS } from '../types/models';
import {
  analyzeChapterStyle,
  type StyleFilterKind,
  type StyleFinding,
  type StyleFindingKind,
} from '../utils/styleLinter';
import { OrnateCard } from './OrnateCard';
import { useI18n } from '../i18n/I18nContext';

interface StyleLinterCardProps {
  hasActiveChapter: boolean;
  chapterContent: string;
  customWords: string[];
  onUpdateCustomWords: (words: string[]) => void;
  onSelectSpan: (startOffset: number, endOffset: number) => void;
}

export function StyleLinterCard({
  hasActiveChapter,
  chapterContent,
  customWords,
  onUpdateCustomWords,
  onSelectSpan,
}: StyleLinterCardProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  // Collapsed by default so typing stays clutter-free
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<StyleFilterKind>('all');
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  const [newWordDraft, setNewWordDraft] = useState('');

  // Debounced text (500ms) so live typing in the editor never lags
  const [debouncedText, setDebouncedText] = useState(chapterContent);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(chapterContent);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [chapterContent]);

  // Sync immediately when opening the card
  const handleToggleExpand = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        setDebouncedText(chapterContent);
      }
      return next;
    });
  };

  const analysis = useMemo(() => {
    if (!hasActiveChapter) {
      return {
        findings: [] as StyleFinding[],
        counts: { all: 0, repetition: 0, cliche: 0, long_sentence: 0 },
      };
    }
    return analyzeChapterStyle(debouncedText, customWords, lang);
  }, [customWords, debouncedText, hasActiveChapter, lang]);

  const filteredFindings = useMemo(() => {
    if (filter === 'all') return analysis.findings;
    return analysis.findings.filter((f) => f.kind === filter);
  }, [analysis.findings, filter]);

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWordDraft.trim();
    if (!trimmed) return;
    const lower = trimmed.toLocaleLowerCase('uk-UA');
    if (customWords.some((w) => w.toLocaleLowerCase('uk-UA') === lower)) {
      setNewWordDraft('');
      return;
    }
    onUpdateCustomWords([...customWords, trimmed]);
    setNewWordDraft('');
  };

  const handleRemoveWord = (target: string) => {
    onUpdateCustomWords(customWords.filter((w) => w !== target));
  };

  const handleResetWords = () => {
    onUpdateCustomWords([...DEFAULT_STYLE_LINTER_WORDS]);
  };

  const filterTabs: { id: StyleFilterKind; label: string }[] = [
    { id: 'all', label: isEn ? 'All' : 'Усе' },
    { id: 'repetition', label: isEn ? 'Repetitions' : 'Повтори' },
    { id: 'cliche', label: isEn ? 'Dictionary' : 'Словник' },
    { id: 'long_sentence', label: isEn ? 'Long' : 'Довгі' },
  ];

  const findingKindBadges: Record<
    StyleFindingKind,
    { label: string; className: string }
  > = {
    repetition: {
      label: isEn ? 'Repetition' : 'Повтор',
      className:
        'bg-[#C9A66B]/15 border-[#C9A66B]/45 text-[var(--gold-primary)]',
    },
    cliche: {
      label: isEn ? 'Dictionary' : 'Словник',
      className:
        'bg-[#AD7726]/15 border-[#AD7726]/45 text-[#94631A] dark:text-[#DDA95F]',
    },
    long_sentence: {
      label: isEn ? 'Sentence' : 'Речення',
      className:
        'bg-[var(--bg-active)] border-[var(--gold-border-soft)] text-[var(--text-secondary)]',
    },
  };

  return (
    <OrnateCard contentClassName="p-3.5 flex flex-col">
      <button
        type="button"
        onClick={handleToggleExpand}
        aria-expanded={expanded}
        className="w-full h-7 flex items-center justify-between gap-2 text-left group"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Feather className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
            {isEn ? 'Style Linter' : 'Лінтер стилю'}
          </h2>
          {hasActiveChapter && (
            <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
              ({analysis.counts.all})
            </span>
          )}
        </span>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3">
          <p className="text-[11px] text-[var(--text-muted)]">
            {isEn
              ? 'Nearby repetitions, clichés, and long sentences'
              : 'Повтори поруч, кліше та довгі речення'}
          </p>
          {!hasActiveChapter ? (
            <p className="text-xs text-[var(--text-muted)]">
              {isEn
                ? 'Style analysis will appear once a chapter is selected.'
                : 'Аналіз стилю з’явиться після вибору розділу.'}
            </p>
          ) : (
            <>
              {/* Filter Tabs */}
              <div className="grid grid-cols-2 gap-1.5">
                {filterTabs.map((tab) => {
                  const active = filter === tab.id;
                  const count = analysis.counts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium flex items-center justify-between gap-1 border transition-colors ${
                        active
                          ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-primary)]'
                          : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="truncate">{tab.label}</span>
                      <span className="tabular-nums text-[10px] opacity-85">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Findings List */}
              {filteredFindings.length === 0 ? (
                <div className="p-3 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <CheckCircle2 className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                  <span>
                    {isEn
                      ? 'No style issues found — the prose reads cleanly!'
                      : 'Зауважень не знайдено — текст звучить чисто!'}
                  </span>
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                  {filteredFindings.map((item) => {
                    const badge = findingKindBadges[item.kind];
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectSpan(item.startOffset, item.endOffset)
                          }
                          title={
                            isEn
                              ? 'Click to highlight in chapter text'
                              : 'Натисніть, щоб виділити в тексті розділу'
                          }
                          className="w-full text-left p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80 hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                              {item.label}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div className="text-[10px] text-[var(--text-muted)]">
                            {item.detail}
                          </div>

                          <p className="text-[11px] font-editorial italic text-[var(--text-secondary)] leading-snug break-words border-l-2 border-[var(--gold-primary)]/60 pl-2">
                            <span>{item.snippet.prefix}</span>
                            <mark className="px-0.5 rounded bg-[#C9A66B]/25 text-[var(--text-primary)] not-italic font-medium">
                              {item.snippet.match}
                            </mark>
                            <span>{item.snippet.suffix}</span>
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Expandable Author Cliché Dictionary Mini-Section */}
              <div className="pt-2 border-t border-[var(--gold-divider)]/70">
                <button
                  type="button"
                  onClick={() => setDictionaryOpen((v) => !v)}
                  aria-expanded={dictionaryOpen}
                  className="w-full flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--gold-primary)] transition-colors"
                >
                  <span>
                    {isEn
                      ? `Cliché Dictionary (${customWords.length})`
                      : `Словник кліше (${customWords.length})`}
                  </span>
                  {dictionaryOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>

                {dictionaryOpen && (
                  <div className="mt-2.5 space-y-2.5">
                    <form
                      onSubmit={handleAddWord}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={newWordDraft}
                        onChange={(e) => setNewWordDraft(e.target.value)}
                        placeholder={
                          isEn ? 'Add word or phrase…' : 'Додати слово або фразу…'
                        }
                        aria-label={
                          isEn
                            ? 'New word or phrase for cliché dictionary'
                            : 'Нове слово або фраза для словника кліше'
                        }
                        className="flex-1 min-w-0 h-8 px-2.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
                      />
                      <button
                        type="submit"
                        disabled={!newWordDraft.trim()}
                        title={isEn ? 'Add to dictionary' : 'Додати до словника'}
                        aria-label={
                          isEn ? 'Add to dictionary' : 'Додати до словника'
                        }
                        className="h-8 w-8 rounded bg-[var(--bg-active)] border border-[var(--gold-border)] hover:border-[var(--gold-primary)] text-[var(--gold-primary)] inline-flex items-center justify-center disabled:opacity-40 transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>

                    {customWords.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {isEn
                          ? 'Dictionary is empty. Add filler words or clichés you want to track.'
                          : 'Словник порожній. Додайте слова-паразити або штампи, які хочете відстежувати.'}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {customWords.map((word) => (
                          <span
                            key={word}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[11px] text-[var(--text-secondary)]"
                          >
                            <span className="truncate max-w-[160px]">
                              {word}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveWord(word)}
                              title={
                                isEn ? `Remove “${word}”` : `Видалити «${word}»`
                              }
                              aria-label={
                                isEn ? `Remove ${word}` : `Видалити ${word}`
                              }
                              className="text-[var(--text-muted)] hover:text-[var(--danger-text)] transition-colors"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={handleResetWords}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isEn ? 'Reset' : 'Скинути'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </OrnateCard>
  );
}
