import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CornerDownLeft,
  X,
} from 'lucide-react';
import type {
  ChapterMeta,
  ManuscriptStructure,
  WorldEntity,
  WorldRelation,
  WorldSchema,
} from '../types/models';
import {
  runGlobalBookSearch,
  type GlobalSearchResultItem,
  type GlobalSearchScope,
} from '../utils/globalSearch';
import {
  GlobalSearchIcon,
  InterlockingRingsIcon,
  QuillIcon,
  WorldCategoryIcon,
} from './Icons';
import { OrnateCard } from './OrnateCard';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/uk';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  chaptersContent: Record<string, string>;
  loadingChapters: boolean;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  hotkeyLabel: string;
  onSelectManuscriptMatch: (
    chapterId: string,
    startOffset: number,
    endOffset: number
  ) => void;
  onSelectWorldEntity: (entityId: string) => void;
  onSelectRelation: (relationId: string, queryHint: string) => void;
}

const SCOPE_TABS: { id: GlobalSearchScope; labelKey: TranslationKey }[] = [
  { id: 'all', labelKey: 'search.scopeAll' },
  { id: 'manuscript', labelKey: 'search.scopeManuscript' },
  { id: 'world', labelKey: 'search.scopeWorld' },
  { id: 'relations', labelKey: 'search.scopeRelations' },
];

export function GlobalSearchModal({
  open,
  onClose,
  structure,
  chaptersMeta,
  chaptersContent,
  loadingChapters,
  worldSchema,
  worldEntities,
  worldRelations,
  hotkeyLabel,
  onSelectManuscriptMatch,
  onSelectWorldEntity,
  onSelectRelation,
}: GlobalSearchModalProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<GlobalSearchScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 15);
    }
  }, [open]);

  const searchOutput = useMemo(
    () =>
      runGlobalBookSearch({
        query,
        scope,
        structure,
        chaptersMeta,
        chaptersContent,
        worldSchema,
        worldEntities,
        worldRelations,
        maxMatchesPerChapter: 3,
        lang,
      }),
    [
      query,
      scope,
      structure,
      chaptersMeta,
      chaptersContent,
      worldSchema,
      worldEntities,
      worldRelations,
      lang,
    ]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope]);

  // Keep active item scrolled into view during ArrowUp / ArrowDown navigation
  useEffect(() => {
    if (!open || searchOutput.results.length === 0) return;
    const container = resultsContainerRef.current;
    if (!container) return;
    const itemEl = container.querySelector<HTMLElement>(
      `[data-search-idx="${activeIndex}"]`
    );
    if (itemEl) {
      itemEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open, searchOutput.results.length]);

  const activateResult = (item: GlobalSearchResultItem) => {
    onClose();
    if (item.kind === 'manuscript') {
      onSelectManuscriptMatch(item.chapterId, item.startOffset, item.endOffset);
    } else if (item.kind === 'world') {
      onSelectWorldEntity(item.entityId);
    } else if (item.kind === 'relations') {
      onSelectRelation(item.relationId, item.sourceName);
    }
  };

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (searchOutput.results.length > 0) {
          setActiveIndex((prev) => (prev + 1) % searchOutput.results.length);
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (searchOutput.results.length > 0) {
          setActiveIndex(
            (prev) =>
              (prev - 1 + searchOutput.results.length) %
              searchOutput.results.length
          );
        }
        return;
      }

      if (e.key === 'Enter') {
        const target = searchOutput.results[activeIndex];
        if (target) {
          e.preventDefault();
          activateResult(target);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-[2px] pt-[9vh] px-4 pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('search.dialogAria')}
    >
      <div className="w-full max-w-2xl">
        <OrnateCard contentClassName="p-0 overflow-hidden flex flex-col max-h-[80vh]">
          {/* Search Input Header */}
          <div className="px-4 py-3.5 border-b border-[var(--gold-divider)] bg-[var(--bg-inset)] flex items-center gap-3">
            <GlobalSearchIcon className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.inputAria')}
              className="flex-1 min-w-0 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                title={t('search.clearQuery')}
                aria-label={t('search.clearQuery')}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title={t('search.closeEsc')}
              className="px-2 py-1 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] text-[11px] font-code text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--gold-primary)] transition-colors"
            >
              Esc
            </button>
          </div>

          {/* Scope Filter Tabs */}
          <div className="px-4 py-2.5 border-b border-[var(--gold-divider)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {SCOPE_TABS.map((tab) => {
                const active = scope === tab.id;
                const count = searchOutput.counts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScope(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--gold-primary)] border border-[var(--gold-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    }`}
                  >
                    <span>{t(tab.labelKey)}</span>
                    {query.trim().length > 0 && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          active
                            ? 'text-[var(--gold-primary)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {loadingChapters && (
              <span className="text-[11px] text-[var(--text-muted)]">
                {t('search.indexingChapters')}
              </span>
            )}
          </div>

          {/* Results List */}
          <div
            ref={resultsContainerRef}
            className="flex-1 overflow-y-auto divide-y divide-[var(--gold-divider)]"
          >
            {!query.trim() ? (
              <div className="px-6 py-10 text-center space-y-2">
                <GlobalSearchIcon className="w-8 h-8 text-[var(--gold-primary)]/70 mx-auto" />
                <div className="font-display text-lg font-medium text-[var(--text-primary)]">
                  {t('search.emptyTitle')}
                </div>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                  {t('search.emptyDesc')}
                </p>
              </div>
            ) : searchOutput.results.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-1.5">
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {t('search.noResultsTitle', { query: query.trim() })}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {t('search.noResultsDesc')}
                </p>
              </div>
            ) : (
              searchOutput.results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-search-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activateResult(item)}
                    className={`w-full px-4 py-3 text-left flex items-start justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-active)]'
                        : 'hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {/* Source Icon */}
                      <div className="mt-0.5 w-7 h-7 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0 text-[var(--gold-primary)]">
                        {item.kind === 'manuscript' ? (
                          <QuillIcon className="w-4 h-4" />
                        ) : item.kind === 'world' ? (
                          <WorldCategoryIcon
                            code={item.categoryCode}
                            className="w-4 h-4"
                          />
                        ) : (
                          <InterlockingRingsIcon className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        {/* Title + Source Badge Row */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {item.kind === 'manuscript' && (
                            <>
                              <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                                {item.chapterTitle}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--gold-primary)]">
                                {t('search.badgeChapter', {
                                  part: item.partTitle,
                                })}
                              </span>
                            </>
                          )}

                          {item.kind === 'world' && (
                            <>
                              <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                                {item.entityName}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--gold-primary)]">
                                {item.categoryLabel}
                                {item.subtypeLabel
                                  ? ` • ${item.subtypeLabel}`
                                  : ''}
                              </span>
                            </>
                          )}

                          {item.kind === 'relations' && (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)] truncate">
                                <span>{item.sourceName}</span>
                                {item.direction === 'bidirectional' ? (
                                  <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0" />
                                ) : (
                                  <ArrowRight className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0" />
                                )}
                                <span>{item.targetName}</span>
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--gold-primary)]">
                                {t('search.badgeRelation', {
                                  relation: item.relationLabel,
                                })}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Context Snippet with Antique-Gold Highlight */}
                        <div className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                          {item.snippet.fieldLabel && (
                            <span className="text-[var(--text-muted)] mr-1.5">
                              {item.snippet.fieldLabel}:
                            </span>
                          )}
                          <span>{item.snippet.prefix}</span>
                          <mark className="px-1 py-0.5 rounded bg-[#C9A66B]/25 text-[var(--text-primary)] font-medium">
                            {item.snippet.match}
                          </mark>
                          <span>{item.snippet.suffix}</span>
                        </div>
                      </div>
                    </div>

                    {/* Enter key indicator on active row */}
                    <div
                      className={`mt-1 shrink-0 inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      <CornerDownLeft className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Keyboard Hints */}
          <div className="px-4 py-2.5 border-t border-[var(--gold-divider)] bg-[var(--bg-inset)] flex items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]">
            <div className="flex items-center gap-3 flex-wrap">
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] font-code text-[var(--text-secondary)]">
                  ↑
                </kbd>{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] font-code text-[var(--text-secondary)]">
                  ↓
                </kbd>{' '}
                {t('search.hintNavigate')}
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] font-code text-[var(--text-secondary)]">
                  Enter
                </kbd>{' '}
                {t('search.hintOpen')}
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] font-code text-[var(--text-secondary)]">
                  Esc
                </kbd>{' '}
                {t('search.hintClose')}
              </span>
            </div>
            <span className="font-code text-[var(--text-muted)]">
              {hotkeyLabel}
            </span>
          </div>
        </OrnateCard>
      </div>
    </div>
  );
}
