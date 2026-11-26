import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Columns2,
  Link2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  CHAPTER_STATUS_LABELS,
  type ChapterMeta,
  type EditorSettings,
  type ManuscriptStructure,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  formatFieldValueForDisplay,
  getApplicableFieldsForEntity,
  getArchivedOrOrphanedFieldEntries,
  getCategoryLabel,
  getRelationDisplayLabel,
  getRelationsForEntity,
  getSubtypeLabel,
  isNonEmptyFieldValue,
} from '../utils/worldUtils';
import { formatNumberUk, pluralizeUk } from '../utils/textMetrics';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { OrnamentalDivider, WorldCategoryIcon } from './Icons';
import { OrnateCard } from './OrnateCard';

export type SplitViewMode = 'entity' | 'chapter';

const FONT_FAMILY_CLASS: Record<EditorSettings['fontFamily'], string> = {
  serif: 'font-editorial',
  sans: 'font-ui',
  mono: 'font-code',
};

interface SplitViewPaneProps {
  mode: SplitViewMode;
  onModeChange: (mode: SplitViewMode) => void;
  selectedEntityId: string | null;
  onSelectEntityId: (entityId: string) => void;
  selectedChapterId: string | null;
  onSelectChapterId: (chapterId: string) => void;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  activeChapterId: string | null;
  activeChapterLiveContent: string;
  chaptersContentMap: Record<string, string>;
  loadingChapters: boolean;
  settings: EditorSettings;
  onOpenEntityInWorld: (entityId: string) => void;
  onSwitchEditorToChapter: (chapterId: string) => void;
  onClose: () => void;
}

export function SplitViewPane({
  mode,
  onModeChange,
  selectedEntityId,
  onSelectEntityId,
  selectedChapterId,
  onSelectChapterId,
  worldSchema,
  worldEntities,
  worldRelations,
  structure,
  chaptersMeta,
  activeChapterId,
  activeChapterLiveContent,
  chaptersContentMap,
  loadingChapters,
  settings,
  onOpenEntityInWorld,
  onSwitchEditorToChapter,
  onClose,
}: SplitViewPaneProps) {
  const scaleFactor = (settings.scale ?? 100) / 100;
  const effectiveFontSize = Math.round(settings.fontSize * scaleFactor * 10) / 10;

  const entitiesById = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const entity of worldEntities) {
      map.set(entity.id, entity);
    }
    return map;
  }, [worldEntities]);

  const chaptersById = useMemo(() => {
    const map = new Map<string, ChapterMeta>();
    for (const ch of chaptersMeta) {
      map.set(ch.id, ch);
    }
    return map;
  }, [chaptersMeta]);

  const entityOptions = useMemo<CustomSelectOption[]>(() => {
    return worldEntities.map((entity) => ({
      value: entity.id,
      label: `${getCategoryLabel(entity.categoryCode, worldSchema)} · ${entity.name}`,
    }));
  }, [worldEntities, worldSchema]);

  const orderedChapters = useMemo(() => {
    const list: Array<{ chapter: ChapterMeta; partTitle: string; indexInPart: number }> = [];
    const seen = new Set<string>();
    for (const part of structure.parts) {
      part.chapterIds.forEach((chapterId, idx) => {
        const ch = chaptersById.get(chapterId);
        if (ch && !seen.has(ch.id)) {
          seen.add(ch.id);
          list.push({
            chapter: ch,
            partTitle: part.title,
            indexInPart: idx + 1,
          });
        }
      });
    }
    for (const ch of chaptersMeta) {
      if (!seen.has(ch.id)) {
        seen.add(ch.id);
        list.push({
          chapter: ch,
          partTitle: '',
          indexInPart: list.length + 1,
        });
      }
    }
    return list;
  }, [structure.parts, chaptersById, chaptersMeta]);

  const chapterOptions = useMemo<CustomSelectOption[]>(() => {
    return orderedChapters.map(({ chapter, partTitle, indexInPart }) => {
      const prefix = partTitle ? `${partTitle} · ` : '';
      const activeSuffix = chapter.id === activeChapterId ? ' (поточний)' : '';
      return {
        value: chapter.id,
        label: `${prefix}${indexInPart}. ${chapter.title}${activeSuffix}`,
      };
    });
  }, [orderedChapters, activeChapterId]);

  const selectedEntity = useMemo(() => {
    if (!selectedEntityId) return null;
    return entitiesById.get(selectedEntityId) ?? null;
  }, [selectedEntityId, entitiesById]);

  const selectedChapter = useMemo(() => {
    if (!selectedChapterId) return null;
    return chaptersById.get(selectedChapterId) ?? null;
  }, [selectedChapterId, chaptersById]);

  const selectedChapterContent = useMemo(() => {
    if (!selectedChapter) return '';
    if (selectedChapter.id === activeChapterId) {
      return activeChapterLiveContent;
    }
    return chaptersContentMap[selectedChapter.id] ?? '';
  }, [
    selectedChapter,
    activeChapterId,
    activeChapterLiveContent,
    chaptersContentMap,
  ]);

  // Entity computed metadata
  const entityCategoryLabel = useMemo(() => {
    if (!selectedEntity) return '';
    return getCategoryLabel(selectedEntity.categoryCode, worldSchema);
  }, [selectedEntity, worldSchema]);

  const entitySubtypeLabel = useMemo(() => {
    if (!selectedEntity || !selectedEntity.subtypeCode) return '';
    return getSubtypeLabel(
      selectedEntity.subtypeCode,
      worldSchema,
      selectedEntity.categoryCode
    );
  }, [selectedEntity, worldSchema]);

  const entityRaceName = useMemo(() => {
    if (!selectedEntity?.raceId) return null;
    return (
      worldSchema.races.find((r) => r.id === selectedEntity.raceId)?.name ?? null
    );
  }, [selectedEntity, worldSchema.races]);

  const entitySpeciesName = useMemo(() => {
    if (!selectedEntity?.speciesId) return null;
    return (
      worldSchema.species.find((s) => s.id === selectedEntity.speciesId)?.name ??
      null
    );
  }, [selectedEntity, worldSchema.species]);

  const nonEmptyCustomFields = useMemo(() => {
    if (!selectedEntity) return [];
    const customFieldsMap = selectedEntity.customFields ?? {};
    const applicable = getApplicableFieldsForEntity(selectedEntity, worldSchema)
      .filter((def) => isNonEmptyFieldValue(customFieldsMap[def.code]?.value))
      .map((def) => ({
        key: def.code,
        label: def.label,
        displayValue: formatFieldValueForDisplay(
          customFieldsMap[def.code]?.value ?? null
        ),
        archived: Boolean(def.archived),
      }));

    const orphaned = getArchivedOrOrphanedFieldEntries(
      selectedEntity,
      worldSchema
    ).map((item) => ({
      key: item.code,
      label: item.label,
      displayValue: formatFieldValueForDisplay(item.entry.value),
      archived: true,
    }));

    return [...applicable, ...orphaned];
  }, [selectedEntity, worldSchema]);

  const entityRelations = useMemo(() => {
    if (!selectedEntity) return [];
    return getRelationsForEntity(selectedEntity.id, worldRelations);
  }, [selectedEntity, worldRelations]);

  const entitySourceChapter = useMemo(() => {
    if (!selectedEntity?.sourceChapterId) return null;
    return chaptersById.get(selectedEntity.sourceChapterId) ?? null;
  }, [selectedEntity, chaptersById]);

  const entitySourceQuote = (selectedEntity?.sourceQuote ?? '').trim();
  const entitySourceNote = (selectedEntity?.sourceNote ?? '').trim();

  return (
    <section
      aria-label="Довідкова панель Split-View"
      className="w-[44%] min-w-[340px] max-w-[620px] shrink-0 h-full flex flex-col bg-[var(--bg-surface)]/80 border-l border-[var(--gold-divider)]"
    >
      {/* Top Split-View Header Bar */}
      <div className="shrink-0 px-3.5 py-2.5 border-b border-[var(--gold-divider)] bg-[var(--bg-sidebar)]/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gold-primary)]">
            <Columns2 className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-sm font-semibold text-[var(--text-primary)] tracking-wide">
              Довідкове вікно (Split-View)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Segmented Mode Toggle: Сутність | Інший розділ */}
            <div
              role="tablist"
              aria-label="Режим Split-View"
              className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'entity'}
                onClick={() => onModeChange('entity')}
                className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'entity'
                    ? 'bg-[var(--bg-active)] text-[var(--gold-primary)] border border-[var(--gold-border-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Сутність
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'chapter'}
                onClick={() => onModeChange('chapter')}
                className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'chapter'
                    ? 'bg-[var(--bg-active)] text-[var(--gold-primary)] border border-[var(--gold-border-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Інший розділ
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              title="Закрити Split-View"
              aria-label="Закрити Split-View"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selector Row (<CustomSelect> strictly) */}
        <div className="flex items-center gap-2">
          {mode === 'entity' ? (
            <div className="flex-1 min-w-0">
              <CustomSelect
                value={selectedEntity?.id ?? ''}
                onChange={(val) => onSelectEntityId(val)}
                options={entityOptions}
                placeholder={
                  worldEntities.length === 0
                    ? 'Немає створених сутностей у «Світі»'
                    : 'Оберіть сутність для перегляду…'
                }
                disabled={worldEntities.length === 0}
                ariaLabel="Вибір сутності у Split-View"
              />
            </div>
          ) : (
            <div className="flex-1 min-w-0">
              <CustomSelect
                value={selectedChapter?.id ?? ''}
                onChange={(val) => onSelectChapterId(val)}
                options={chapterOptions}
                placeholder={
                  chaptersMeta.length === 0
                    ? 'У книзі ще немає розділів'
                    : 'Оберіть розділ для читання…'
                }
                disabled={chaptersMeta.length === 0}
                ariaLabel="Вибір розділу у Split-View"
              />
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {mode === 'entity' ? (
          !selectedEntity ? (
            <div className="h-full flex items-center justify-center py-12">
              <OrnateCard contentClassName="p-6 text-center max-w-sm">
                <Sparkles className="w-8 h-8 text-[var(--gold-primary)] mx-auto mb-2.5" />
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  {worldEntities.length === 0
                    ? 'Світ книги ще порожній'
                    : 'Сутність не вибрано'}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                  {worldEntities.length === 0
                    ? 'Створіть персонажів, локації чи артефакти у вкладці «Світ», щоб тримати їхні картки перед очима під час письма.'
                    : 'Оберіть сутність у списку вище або натисніть «У Split-View» у картці «Згадані сутності».'}
                </p>
              </OrnateCard>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Entity Identity Card */}
              <OrnateCard contentClassName="p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {selectedEntity.imageDataUrl ? (
                      <img
                        src={selectedEntity.imageDataUrl}
                        alt={selectedEntity.name}
                        className="w-16 h-16 rounded-md object-cover border border-[var(--gold-border)] shrink-0 bg-[var(--bg-inset)]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0">
                        <WorldCategoryIcon
                          code={selectedEntity.categoryCode}
                          className="w-6 h-6 text-[var(--gold-primary)]"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--gold-border-soft)] text-[11px] font-medium text-[var(--gold-primary)]">
                          <WorldCategoryIcon
                            code={selectedEntity.categoryCode}
                            className="w-3 h-3"
                          />
                          <span>{entityCategoryLabel}</span>
                        </span>
                        {entitySubtypeLabel && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[11px] text-[var(--text-secondary)]">
                            {entitySubtypeLabel}
                          </span>
                        )}
                        {entityRaceName && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[11px] text-[var(--text-secondary)]">
                            Раса: {entityRaceName}
                          </span>
                        )}
                        {entitySpeciesName && (
                          <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[11px] text-[var(--text-secondary)]">
                            Вид: {entitySpeciesName}
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-xl font-semibold text-[var(--text-primary)] leading-snug break-words">
                        {selectedEntity.name}
                      </h3>

                      {selectedEntity.aliases.length > 0 && (
                        <div className="text-xs text-[var(--text-muted)] leading-snug">
                          <span className="font-medium text-[var(--text-secondary)]">
                            Псевдоніми / назви:{' '}
                          </span>
                          <span>{selectedEntity.aliases.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenEntityInWorld(selectedEntity.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-xs font-medium text-[var(--gold-primary)] hover:text-[var(--gold-bright)] transition-colors shrink-0 whitespace-nowrap"
                  >
                    <span>Редагувати в Світі</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Tags */}
                {selectedEntity.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {selectedEntity.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80 text-[11px] text-[var(--text-secondary)]"
                      >
                        <Tag className="w-2.5 h-2.5 text-[var(--gold-primary)]" />
                        <span>{tag}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Summary */}
                {selectedEntity.summary.trim() && (
                  <div className="p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--gold-primary)] font-semibold mb-0.5">
                      Коротке резюме
                    </div>
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed break-words">
                      {selectedEntity.summary}
                    </p>
                  </div>
                )}

                {/* Full Description */}
                {selectedEntity.description.trim() ? (
                  <div className="space-y-1 pt-1">
                    <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                      Опис сутності
                    </div>
                    <div className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words font-editorial">
                      {selectedEntity.description}
                    </div>
                  </div>
                ) : (
                  !selectedEntity.summary.trim() && (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      Детальний опис сутності ще не заповнено.
                    </p>
                  )
                )}
              </OrnateCard>

              {/* Non-empty Custom Fields */}
              {nonEmptyCustomFields.length > 0 && (
                <OrnateCard contentClassName="p-4 space-y-2.5">
                  <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Характеристики та поля ({nonEmptyCustomFields.length})
                  </h4>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {nonEmptyCustomFields.map((field) => (
                      <div
                        key={field.key}
                        className="p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/70"
                      >
                        <dt className="text-[11px] text-[var(--text-muted)] truncate">
                          {field.label}
                        </dt>
                        <dd className="text-xs font-medium text-[var(--text-primary)] mt-0.5 break-words whitespace-pre-wrap">
                          {field.displayValue}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </OrnateCard>
              )}

              {/* Connected Relations (clicking a connected entity switches Split-View to that entity) */}
              {entityRelations.length > 0 && (
                <OrnateCard contentClassName="p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                    <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      Зв&apos;язки сутності ({entityRelations.length})
                    </h4>
                  </div>
                  <ul className="space-y-1.5">
                    {entityRelations.map((rel) => {
                      const isOutgoing =
                        rel.sourceEntityId === selectedEntity.id;
                      const otherId = isOutgoing
                        ? rel.targetEntityId
                        : rel.sourceEntityId;
                      const otherEntity = entitiesById.get(otherId);
                      const relationLabel = getRelationDisplayLabel(
                        rel,
                        worldSchema,
                        selectedEntity.id
                      );

                      return (
                        <li
                          key={rel.id}
                          className="p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] font-medium">
                              <ArrowLeftRight className="w-3 h-3 shrink-0" />
                              <span>{relationLabel}</span>
                            </span>
                            {otherEntity && (
                              <button
                                type="button"
                                onClick={() => onSelectEntityId(otherEntity.id)}
                                title="Відкрити цю сутність у Split-View"
                                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)] transition-colors truncate"
                              >
                                <WorldCategoryIcon
                                  code={otherEntity.categoryCode}
                                  className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0"
                                />
                                <span className="truncate underline decoration-[var(--gold-border)] underline-offset-2">
                                  {otherEntity.name}
                                </span>
                              </button>
                            )}
                          </div>
                          {rel.description.trim() && (
                            <p className="text-[11px] text-[var(--text-secondary)] leading-snug break-words">
                              {rel.description}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </OrnateCard>
              )}

              {/* Source / Provenance Citation */}
              {(entitySourceChapter || entitySourceQuote || entitySourceNote) && (
                <OrnateCard contentClassName="p-4 space-y-2">
                  <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    Джерело в рукописі
                  </h4>
                  {entitySourceChapter && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-secondary)] truncate">
                        Розділ: «{entitySourceChapter.title}»
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectChapterId(entitySourceChapter.id);
                          onModeChange('chapter');
                        }}
                        className="text-[11px] font-medium text-[var(--gold-primary)] hover:text-[var(--gold-bright)] whitespace-nowrap"
                      >
                        Читати тут →
                      </button>
                    </div>
                  )}
                  {entitySourceQuote && (
                    <blockquote className="pl-2.5 border-l-2 border-[var(--gold-primary)] text-xs italic text-[var(--text-secondary)] leading-relaxed break-words">
                      «{entitySourceQuote}»
                    </blockquote>
                  )}
                  {entitySourceNote && (
                    <p className="text-xs text-[var(--text-muted)] leading-snug break-words">
                      {entitySourceNote}
                    </p>
                  )}
                </OrnateCard>
              )}
            </div>
          )
        ) : (
          /* Mode B: Інший розділ (Read-Only Chapter Reference) */
          !selectedChapter ? (
            <div className="h-full flex items-center justify-center py-12">
              <OrnateCard contentClassName="p-6 text-center max-w-sm">
                <BookOpen className="w-8 h-8 text-[var(--gold-primary)] mx-auto mb-2.5" />
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Розділ не вибрано
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                  Оберіть будь-який розділ книги у списку вище, щоб звіряти сюжетні деталі та діалоги паралельно з письмом.
                </p>
              </OrnateCard>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Chapter Reference Metadata Bar */}
              <OrnateCard contentClassName="p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--gold-border-soft)] text-[11px] font-medium text-[var(--gold-primary)]">
                      {CHAPTER_STATUS_LABELS[selectedChapter.status]}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {formatNumberUk(selectedChapter.wordCount)}{' '}
                      {pluralizeUk(
                        selectedChapter.wordCount,
                        'слово',
                        'слова',
                        'слів'
                      )}
                    </span>
                    {selectedChapter.id === activeChapterId && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[10px] text-[var(--text-secondary)]">
                        Відкритий у редакторі
                      </span>
                    )}
                  </div>
                </div>

                {selectedChapter.id !== activeChapterId && (
                  <button
                    type="button"
                    onClick={() => onSwitchEditorToChapter(selectedChapter.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-xs font-medium text-[var(--gold-primary)] hover:text-[var(--gold-bright)] transition-colors shrink-0 whitespace-nowrap"
                  >
                    <span>Перейти до розділу</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </OrnateCard>

              {/* Read-Only Chapter Manuscript Prose */}
              <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--gold-border-soft)] p-5 sm:p-6">
                <OrnamentalDivider className="mb-5" />
                <h3 className="text-center font-display text-xl font-semibold tracking-[0.05em] uppercase text-[var(--text-primary)] mb-5">
                  {selectedChapter.title}
                </h3>

                {loadingChapters &&
                selectedChapter.id !== activeChapterId &&
                !(selectedChapter.id in chaptersContentMap) ? (
                  <p className="text-xs text-center text-[var(--text-muted)] py-8">
                    Завантаження тексту розділу…
                  </p>
                ) : selectedChapterContent.trim().length === 0 ? (
                  <p className="text-xs text-center italic text-[var(--text-muted)] py-8">
                    Цей розділ поки що порожній.
                  </p>
                ) : (
                  <div
                    className={`text-[var(--text-primary)] whitespace-pre-wrap break-words select-text ${FONT_FAMILY_CLASS[settings.fontFamily]}`}
                    style={{
                      fontSize: `${effectiveFontSize}px`,
                      lineHeight: settings.lineHeight,
                    }}
                  >
                    {selectedChapterContent}
                  </div>
                )}

                <OrnamentalDivider className="mt-7" />
              </div>
            </div>
          )
        )}
      </div>
    </section>
  );
}
