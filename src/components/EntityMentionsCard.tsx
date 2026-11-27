import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Columns2,
  Sparkles,
} from 'lucide-react';
import type { WorldEntity, WorldSchema } from '../types/models';
import { detectEntityMentions } from '../utils/entityMentions';
import { getCategoryLabel } from '../utils/worldUtils';
import { WorldCategoryIcon } from './Icons';
import { OrnateCard } from './OrnateCard';
import { useI18n } from '../i18n/I18nContext';

interface EntityMentionsCardProps {
  hasActiveChapter: boolean;
  chapterContent: string;
  worldEntities: WorldEntity[];
  worldSchema: WorldSchema;
  onSelectSpan: (startOffset: number, endOffset: number) => void;
  onOpenEntity: (entityId: string) => void;
  onOpenInSplitView?: (entityId: string) => void;
}

export function EntityMentionsCard({
  hasActiveChapter,
  chapterContent,
  worldEntities,
  worldSchema,
  onSelectSpan,
  onOpenEntity,
  onOpenInSplitView,
}: EntityMentionsCardProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  // Collapsed by default as required
  const [expanded, setExpanded] = useState(false);
  const [previewEntityId, setPreviewEntityId] = useState<string | null>(null);
  const [occurrenceIndices, setOccurrenceIndices] = useState<
    Record<string, number>
  >({});

  // Debounced text (400ms) so live typing in the editor never lags
  const [debouncedText, setDebouncedText] = useState(chapterContent);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(chapterContent);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [chapterContent]);

  const handleToggleExpand = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        setDebouncedText(chapterContent);
      }
      return next;
    });
  };

  const mentions = useMemo(() => {
    if (!hasActiveChapter) return [];
    return detectEntityMentions(debouncedText, worldEntities);
  }, [debouncedText, hasActiveChapter, worldEntities]);

  const handleCycleOccurrence = (
    e: React.MouseEvent,
    entityId: string,
    occurrences: Array<{ startOffset: number; endOffset: number }>
  ) => {
    e.stopPropagation();
    if (occurrences.length === 0) return;

    const currentIdx = occurrenceIndices[entityId] ?? -1;
    const nextIdx = (currentIdx + 1) % occurrences.length;
    setOccurrenceIndices((prev) => ({ ...prev, [entityId]: nextIdx }));

    const target = occurrences[nextIdx];
    if (target) {
      onSelectSpan(target.startOffset, target.endOffset);
    }
  };

  const handleToggleEntityRow = (entityId: string) => {
    setPreviewEntityId((prev) => (prev === entityId ? null : entityId));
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
          <Sparkles className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
            {isEn ? 'Mentioned Entities' : 'Згадані сутності'}
          </h2>
          {hasActiveChapter && (
            <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
              ({mentions.length})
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
        <div className="mt-3 space-y-2.5">
          {!hasActiveChapter ? (
            <p className="text-xs text-[var(--text-muted)]">
              {isEn
                ? 'Entity mentions will appear once a chapter is selected.'
                : 'Згадки сутностей з’являться після вибору розділу.'}
            </p>
          ) : mentions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {isEn
                ? 'No mentions of World entities found in this chapter yet'
                : 'У цьому розділі ще не знайдено згадок сутностей зі «Світу»'}
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {mentions.map(({ entity, count, occurrences }) => {
                const isPreviewOpen = previewEntityId === entity.id;
                const categoryLabel = getCategoryLabel(
                  entity.categoryCode,
                  worldSchema,
                  lang
                );
                const currentIdx = occurrenceIndices[entity.id];
                const summaryOrDesc =
                  entity.summary.trim() ||
                  (entity.description.trim().length > 180
                    ? `${entity.description.trim().slice(0, 180)}…`
                    : entity.description.trim());

                return (
                  <li
                    key={entity.id}
                    className="rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80 hover:border-[var(--gold-border)] transition-colors overflow-hidden"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleEntityRow(entity.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleEntityRow(entity.id);
                        }
                      }}
                      aria-expanded={isPreviewOpen}
                      className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-hover)]/60 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <WorldCategoryIcon
                          code={entity.categoryCode}
                          className="w-4 h-4 text-[var(--gold-primary)] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {entity.name}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">
                            {categoryLabel}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) =>
                          handleCycleOccurrence(e, entity.id, occurrences)
                        }
                        title={
                          typeof currentIdx === 'number'
                            ? isEn
                              ? `Mention ${(currentIdx % count) + 1} of ${count} — click to jump to next in text`
                              : `Згадка ${(currentIdx % count) + 1} з ${count} — натисніть для переходу до наступної в тексті`
                            : isEn
                            ? `Mentions found: ${count} — click to highlight in chapter text`
                            : `Знайдено згадок: ${count} — натисніть, щоб виділити в тексті розділу`
                        }
                        className="px-2 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[11px] font-medium text-[var(--gold-primary)] tabular-nums shrink-0 transition-colors"
                      >
                        ×{count}
                      </button>
                    </div>

                    {isPreviewOpen && (
                      <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[var(--gold-divider)]/60 bg-[var(--bg-surface)]/45 space-y-2">
                        {entity.aliases.length > 0 && (
                          <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                            <span className="font-medium text-[var(--text-secondary)]">
                              {isEn ? 'Aliases / Names: ' : 'Псевдоніми / назви: '}
                            </span>
                            <span>{entity.aliases.join(', ')}</span>
                          </div>
                        )}

                        {summaryOrDesc ? (
                          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed break-words">
                            {summaryOrDesc}
                          </p>
                        ) : (
                          <p className="text-[11px] italic text-[var(--text-muted)]">
                            {isEn
                              ? 'Entity description is not filled in yet.'
                              : 'Опис сутності ще не заповнено.'}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) =>
                              handleCycleOccurrence(e, entity.id, occurrences)
                            }
                            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors"
                          >
                            {isEn
                              ? `Find in text (×${count})`
                              : `Знайти в тексті (×${count})`}
                          </button>

                          <div className="flex items-center gap-2">
                            {onOpenInSplitView && (
                              <button
                                type="button"
                                onClick={() => onOpenInSplitView(entity.id)}
                                title={
                                  isEn
                                    ? 'Open this entity card side-by-side with the chapter'
                                    : 'Відкрити картку цієї сутності поруч із текстом розділу'
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[11px] font-medium text-[var(--gold-primary)] hover:text-[var(--gold-bright)] transition-colors"
                              >
                                <Columns2 className="w-3 h-3" />
                                <span>{isEn ? 'In Split-View' : 'У Split-View'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenEntity(entity.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--gold-primary)] hover:text-[var(--gold-bright)] transition-colors"
                            >
                              <span>
                                {isEn ? 'Open in World' : 'Відкрити в Світі'}
                              </span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </OrnateCard>
  );
}
