import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  History,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  CHANGELOG_ACTOR_LABELS,
  type ChangelogActor,
  type ChangelogEntry,
  type ChapterMeta,
  type WorldEntity,
  type WorldSchema,
} from '../types/models';
import { ModalShell, ConfirmModal } from './Modals';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatRelativeDateTimeUk, pluralizeUk } from '../utils/textMetrics';
import { formatChangelogValue } from '../utils/provenanceUtils';

interface ChangelogModalProps {
  open: boolean;
  title?: string;
  entries: ChangelogEntry[];
  schema: WorldSchema;
  entities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  /** When provided, scopes the view to a single entity or relation. */
  scopedTarget?: {
    targetType: 'entity' | 'relation';
    targetId: string;
    targetLabel: string;
  } | null;
  onRollback: (entryId: string) => Promise<boolean> | void;
  onClose: () => void;
}

const TARGET_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'ALL', label: 'Усі об’єкти' },
  { value: 'entity', label: 'Сутності світу' },
  { value: 'relation', label: "Зв'язки" },
  { value: 'schema', label: 'Схема світу' },
];

const ACTOR_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'ALL', label: 'Усі джерела змін' },
  { value: 'USER', label: CHANGELOG_ACTOR_LABELS.USER },
  { value: 'ROLLBACK', label: CHANGELOG_ACTOR_LABELS.ROLLBACK },
  { value: 'AI_IMPORT', label: CHANGELOG_ACTOR_LABELS.AI_IMPORT },
  { value: 'SYSTEM', label: CHANGELOG_ACTOR_LABELS.SYSTEM },
];

export function ChangelogModal({
  open,
  title,
  entries,
  schema,
  entities,
  chaptersMeta,
  scopedTarget = null,
  onRollback,
  onClose,
}: ChangelogModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState<string>('ALL');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [confirmEntry, setConfirmEntry] = useState<ChangelogEntry | null>(null);

  const formatCtx = useMemo(
    () => ({ schema, entities, chaptersMeta }),
    [schema, entities, chaptersMeta]
  );

  const scopedEntries = useMemo(() => {
    if (!scopedTarget) return entries;
    return entries.filter(
      (e) =>
        e.targetType === scopedTarget.targetType &&
        e.targetId === scopedTarget.targetId
    );
  }, [entries, scopedTarget]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedEntries.filter((entry) => {
      if (
        !scopedTarget &&
        targetFilter !== 'ALL' &&
        entry.targetType !== targetFilter
      ) {
        return false;
      }
      if (actorFilter !== 'ALL' && entry.actor !== (actorFilter as ChangelogActor)) {
        return false;
      }
      if (q) {
        const oldStr = formatChangelogValue(
          entry.fieldKey,
          entry.oldValue,
          formatCtx
        );
        const newStr = formatChangelogValue(
          entry.fieldKey,
          entry.newValue,
          formatCtx
        );
        const haystack = [
          entry.targetLabel,
          entry.fieldLabel,
          CHANGELOG_ACTOR_LABELS[entry.actor],
          oldStr,
          newStr,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [scopedEntries, scopedTarget, targetFilter, actorFilter, searchQuery, formatCtx]);

  const modalTitle =
    title ??
    (scopedTarget ? `Історія змін — ${scopedTarget.targetLabel}` : 'Журнал змін');

  return (
    <>
      <ModalShell
        open={open}
        title={modalTitle}
        onClose={onClose}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          {/* Subtitle & Count */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>
              Локальний журнал змін полів (history/changelog.jsonl) · автоматично
              фіксує збережені правки
            </span>
            <span className="tabular-nums font-medium text-[var(--text-secondary)]">
              {filteredEntries.length}{' '}
              {pluralizeUk(filteredEntries.length, 'запис', 'записи', 'записів')}
              {filteredEntries.length !== scopedEntries.length
                ? ` із ${scopedEntries.length}`
                : ''}
            </span>
          </div>

          {/* Uniform h-10 Filter Bar */}
          {scopedEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Пошук за полем, назвою або текстом змін…"
                  aria-label="Пошук у журналі змін"
                  className="h-10 box-border w-full pl-9 pr-8 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Очистити пошук"
                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] absolute right-1 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {!scopedTarget && (
                <CustomSelect
                  value={targetFilter}
                  options={TARGET_FILTER_OPTIONS}
                  onChange={setTargetFilter}
                  ariaLabel="Фільтр за типом об’єкта"
                  className="w-[170px] shrink-0"
                />
              )}

              <CustomSelect
                value={actorFilter}
                options={ACTOR_FILTER_OPTIONS}
                onChange={setActorFilter}
                ariaLabel="Фільтр за джерелом змін"
                className="w-[175px] shrink-0"
              />
            </div>
          )}

          {/* Entries List */}
          <div className="max-h-[58vh] overflow-y-auto pr-1 space-y-3">
            {scopedEntries.length === 0 ? (
              <div className="py-10 px-6 rounded-lg bg-[var(--bg-inset)]/60 border border-[var(--gold-border-soft)] text-center">
                <History className="w-8 h-8 text-[var(--gold-primary)]/70 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Змін ще не зафіксовано
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto leading-relaxed">
                  Після збереження редагувань у картках сутностей, зв’язків або
                  схемі світу тут з’являться записи формату «Було → Стало».
                </p>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="py-8 px-6 rounded-lg bg-[var(--bg-inset)]/60 border border-[var(--gold-border-soft)] text-center text-sm text-[var(--text-muted)]">
                За поточними фільтрами записів не знайдено.
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const oldText = formatChangelogValue(
                  entry.fieldKey,
                  entry.oldValue,
                  formatCtx
                );
                const newText = formatChangelogValue(
                  entry.fieldKey,
                  entry.newValue,
                  formatCtx
                );

                return (
                  <article
                    key={entry.id}
                    className="p-3.5 rounded-lg bg-[var(--bg-inset)]/75 border border-[var(--gold-border-soft)] space-y-2.5"
                  >
                    {/* Header Metadata Row */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-medium text-[var(--text-primary)]">
                            {entry.fieldLabel}
                          </span>
                          {!scopedTarget && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-[var(--text-muted)]"
                              >
                                ·
                              </span>
                              {entry.targetType === 'schema' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-[11px] font-medium text-[var(--gold-primary)]">
                                  Схема світу
                                </span>
                              ) : (
                                <span className="text-xs text-[var(--gold-primary)] truncate max-w-[260px]">
                                  {entry.targetType === 'entity'
                                    ? 'Сутність'
                                    : "Зв'язок"}
                                  : {entry.targetLabel}
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span>{formatRelativeDateTimeUk(entry.timestamp)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Дія:{' '}
                            <span className="text-[var(--text-secondary)]">
                              {CHANGELOG_ACTOR_LABELS[entry.actor]}
                            </span>
                          </span>
                          {(entry.oldProvenance || entry.newProvenance) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <ProvenanceBadge
                                  status={entry.oldProvenance ?? 'USER'}
                                  variant="inline"
                                />
                                <ArrowRight className="w-3 h-3 opacity-60" />
                                <ProvenanceBadge
                                  status={entry.newProvenance ?? 'USER'}
                                  variant="inline"
                                />
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {entry.targetType === 'schema' ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-[var(--gold-divider)]/80 bg-[var(--bg-surface)]/70 text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                          Структурна зміна
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmEntry(entry)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                          <span>Відкотити поле</span>
                        </button>
                      )}
                    </div>

                    {/* Було -> Стало Diff Preview */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-md bg-[var(--bg-surface)]/80 border border-[var(--gold-divider)]/80 space-y-1">
                        <div className="text-[10px] font-medium text-[var(--text-muted)]">
                          Було
                        </div>
                        <div className="text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-32 overflow-y-auto leading-relaxed">
                          {oldText}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] space-y-1">
                        <div className="text-[10px] font-medium text-[var(--gold-primary)]">
                          Стало
                        </div>
                        <div className="text-[var(--text-primary)] whitespace-pre-wrap break-words max-h-32 overflow-y-auto leading-relaxed">
                          {newText}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </ModalShell>

      <ConfirmModal
        open={Boolean(confirmEntry)}
        title="Відкотити значення поля?"
        description={
          confirmEntry
            ? `Повернути поле «${confirmEntry.fieldLabel}» (${confirmEntry.targetLabel}) до попереднього значення? У журналі змін буде створено новий запис із позначкою «Відкат».`
            : ''
        }
        confirmLabel="Відкотити поле"
        danger={false}
        onCancel={() => setConfirmEntry(null)}
        onConfirm={() => {
          if (confirmEntry) {
            void onRollback(confirmEntry.id);
          }
          setConfirmEntry(null);
        }}
      />
    </>
  );
}
