import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Clock,
  Edit3,
  List,
  Moon,
  Network,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  type ActiveScreen,
  type ChapterMeta,
  type EditorTheme,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  GearIcon,
  InterlockingRingsIcon,
  OrnamentalDivider,
  WorldCategoryIcon,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import { CustomSelect, type CustomSelectOption } from '../components/CustomSelect';
import { ConfirmModal } from '../components/Modals';
import {
  RelationModal,
  type RelationFormPayload,
} from '../components/RelationModal';
import { RelationTypesModal } from '../components/RelationTypesModal';
import { RelationsGraph } from '../components/RelationsGraph';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import {
  getCategoryLabel,
  getOrderedRelationTypes,
  getRelationDisplayLabel,
  getRelationTypeDef,
} from '../utils/worldUtils';
import { pluralizeUk } from '../utils/textMetrics';
import {
  getKnowledgePerspectiveLabel,
  getLocalizedRelationTypeDefLabel,
  useI18n,
} from '../i18n/I18nContext';

type RelationsViewMode = 'list' | 'map';

interface RelationsViewProps {
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  chaptersMeta: ChapterMeta[];
  theme: EditorTheme;
  onToggleTheme: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onOpenEntityInWorld: (entityId: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onUpdateSchema: (
    updater: (prev: WorldSchema) => WorldSchema,
    activityMessage?: string
  ) => void;
  onCreateRelation: (payload: RelationFormPayload) => void;
  onUpdateRelation: (relationId: string, payload: RelationFormPayload) => void;
  onDeleteRelation: (relationId: string) => void;
  initialSearchQuery?: string | null;
  onConsumeInitialSearchQuery?: () => void;
}

export function RelationsView({
  worldSchema,
  worldEntities,
  worldRelations,
  chaptersMeta,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenEntityInWorld,
  onOpenChapter,
  onUpdateSchema,
  onCreateRelation,
  onUpdateRelation,
  onDeleteRelation,
  initialSearchQuery,
  onConsumeInitialSearchQuery,
}: RelationsViewProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [viewMode, setViewMode] = useState<RelationsViewMode>('list');
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery ?? '');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');

  React.useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
      onConsumeInitialSearchQuery?.();
    }
  }, [initialSearchQuery, onConsumeInitialSearchQuery]);

  const [typesModalOpen, setTypesModalOpen] = useState(false);
  const [relationModalOpen, setRelationModalOpen] = useState(false);
  const [editingRelation, setEditingRelation] = useState<WorldRelation | null>(
    null
  );
  const [prefillSourceEntityId, setPrefillSourceEntityId] = useState<
    string | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<WorldRelation | null>(null);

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

  const typeFilterOptions = useMemo<CustomSelectOption[]>(() => {
    const types = getOrderedRelationTypes(worldSchema, true);
    return [
      {
        value: 'ALL',
        label: isEn ? 'All relationship types' : "Усі типи зв'язків",
      },
      ...types.map((rt) => {
        const localizedLabel = getLocalizedRelationTypeDefLabel(rt, lang);
        return {
          value: rt.code,
          label: rt.archived
            ? `${localizedLabel} (${isEn ? 'archived' : 'архів'})`
            : localizedLabel,
        };
      }),
    ];
  }, [worldSchema, isEn, lang]);

  const entityFilterOptions = useMemo<CustomSelectOption[]>(() => {
    const sorted = [...worldEntities].sort((a, b) =>
      a.name.localeCompare(b.name, isEn ? 'en' : 'uk')
    );
    return [
      { value: 'ALL', label: isEn ? 'All entities' : 'Усі сутності' },
      ...sorted.map((e) => ({
        value: e.id,
        label: `${e.name} (${getCategoryLabel(e.categoryCode, worldSchema, lang)})`,
      })),
    ];
  }, [worldEntities, worldSchema, isEn, lang]);

  const filteredRelations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return worldRelations.filter((rel) => {
      if (typeFilter !== 'ALL' && rel.relationTypeCode !== typeFilter) {
        return false;
      }
      if (
        entityFilter !== 'ALL' &&
        rel.sourceEntityId !== entityFilter &&
        rel.targetEntityId !== entityFilter
      ) {
        return false;
      }
      if (q) {
        const src = entitiesById.get(rel.sourceEntityId);
        const tgt = entitiesById.get(rel.targetEntityId);
        const typeDef = getRelationTypeDef(rel.relationTypeCode, worldSchema);
        const haystack = [
          src?.name ?? '',
          tgt?.name ?? '',
          typeDef ? getLocalizedRelationTypeDefLabel(typeDef, lang) : '',
          typeDef?.label ?? '',
          typeDef?.reverseLabel ?? '',
          rel.labelOverride ?? '',
          rel.description,
          rel.sourceQuote ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    worldRelations,
    typeFilter,
    entityFilter,
    searchQuery,
    entitiesById,
    worldSchema,
    lang,
  ]);

  const hasActiveFilters =
    typeFilter !== 'ALL' ||
    entityFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('ALL');
    setEntityFilter('ALL');
  };

  const openCreateModal = (sourceId?: string | null) => {
    setEditingRelation(null);
    setPrefillSourceEntityId(sourceId ?? null);
    setRelationModalOpen(true);
  };

  const openEditModal = (rel: WorldRelation) => {
    setEditingRelation(rel);
    setPrefillSourceEntityId(null);
    setRelationModalOpen(true);
  };

  const handleSaveRelation = (
    payload: RelationFormPayload,
    editingId?: string
  ) => {
    if (editingId) {
      onUpdateRelation(editingId, payload);
    } else {
      onCreateRelation(payload);
    }
    setRelationModalOpen(false);
    setEditingRelation(null);
    setPrefillSourceEntityId(null);
  };

  const canCreateRelation = worldEntities.length >= 2;

  return (
    <div className="flex-1 h-full flex flex-col min-w-0 overflow-hidden bg-[var(--bg-canvas)]">
      {/* Top Header */}
      <header className="px-6 py-3.5 border-b border-[var(--gold-divider)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
            <InterlockingRingsIcon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-[26px] font-semibold text-[var(--text-primary)] leading-tight truncate">
              {isEn ? 'World Relationships' : "Зв'язки світу"}
            </h1>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {filteredRelations.length}{' '}
              {isEn
                ? filteredRelations.length === 1
                  ? 'relationship'
                  : 'relationships'
                : pluralizeUk(
                    filteredRelations.length,
                    "зв'язок",
                    "зв'язки",
                    "зв'язків"
                  )}
              {hasActiveFilters &&
              filteredRelations.length !== worldRelations.length
                ? isEn
                  ? ` of ${worldRelations.length}`
                  : ` із ${worldRelations.length}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTypesModalOpen(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--gold-primary)]" />
            <span>{isEn ? 'Relationship Types' : "Типи зв'язків"}</span>
          </button>

          <button
            type="button"
            disabled={!canCreateRelation}
            onClick={() => openCreateModal(entityFilter !== 'ALL' ? entityFilter : null)}
            title={
              canCreateRelation
                ? isEn
                  ? 'Create a new relationship'
                  : "Створити новий зв'язок"
                : isEn
                ? 'At least 2 entities in the World section are required to create a relationship'
                : 'Для створення зв’язку потрібно щонайменше 2 сутності в розділі «Світ»'
            }
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Relationship' : "Новий зв'язок"}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={
              theme === 'dark'
                ? isEn
                  ? 'Switch to light theme'
                  : 'Перемкнути на світлу тему'
                : isEn
                ? 'Switch to dark theme'
                : 'Перемкнути на темну тему'
            }
            aria-label={isEn ? 'Toggle theme' : 'Перемкнути тему'}
            className="p-2 rounded-md text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            {theme === 'dark' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            title={isEn ? 'Settings' : 'Налаштування'}
            aria-label={isEn ? 'Open settings' : 'Відкрити налаштування'}
            className="p-2 rounded-md text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <GearIcon className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Uniform h-10 Filter & View Mode Toolbar */}
      <div className="px-6 py-3 border-b border-[var(--gold-divider)]/70 bg-[var(--bg-surface)]/40 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search input — exact h-10 rounded-lg */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search by entity, type, description, or quote…'
                  : 'Пошук за сутністю, типом, описом або цитатою…'
              }
              aria-label={isEn ? 'Search world relationships' : "Пошук зв'язків світу"}
              className="h-10 box-border w-full pl-9 pr-9 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] focus:border-[var(--gold-primary)] focus:ring-1 focus:ring-[var(--gold-primary)]/45 focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/75 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={isEn ? 'Clear search' : 'Очистити пошук'}
                className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Relation type filter — exact h-10 rounded-lg */}
          <CustomSelect
            value={typeFilter}
            options={typeFilterOptions}
            onChange={setTypeFilter}
            ariaLabel={isEn ? 'Filter by relationship type' : "Фільтр за типом зв'язку"}
            className="w-[205px] shrink-0"
          />

          {/* Entity filter — exact h-10 rounded-lg */}
          <CustomSelect
            value={entityFilter}
            options={entityFilterOptions}
            onChange={setEntityFilter}
            ariaLabel={isEn ? 'Filter by entity' : 'Фільтр за сутністю'}
            className="w-[215px] shrink-0"
          />

          {/* View mode segmented toggle — exact h-10 rounded-lg */}
          <div
            role="group"
            aria-label={isEn ? 'Relationships display mode' : "Режим відображення зв'язків"}
            className="h-10 box-border inline-flex items-center rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] p-1 shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`h-full inline-flex items-center gap-1.5 px-3 rounded-md text-xs transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{isEn ? 'List' : 'Список'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              aria-pressed={viewMode === 'map'}
              className={`h-full inline-flex items-center gap-1.5 px-3 rounded-md text-xs transition-colors whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>{isEn ? 'Interactive Map' : 'Інтерактивна карта'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div
        className={`flex-1 min-h-0 px-6 py-5 ${
          viewMode === 'map' && filteredRelations.length > 0
            ? 'flex flex-col overflow-hidden'
            : 'overflow-y-auto'
        }`}
      >
        {!canCreateRelation ? (
          /* Empty State 1: < 2 entities */
          <div className="max-w-xl mx-auto py-10">
            <OrnateCard contentClassName="px-8 py-10 text-center">
              <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
                <InterlockingRingsIcon className="w-7 h-7 text-[var(--gold-primary)]" />
              </div>
              <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                {isEn
                  ? 'At least 2 entities required'
                  : 'Потрібно щонайменше 2 сутності'}
              </h2>
              <OrnamentalDivider className="w-40 mx-auto my-4" />
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-md mx-auto mb-6">
                {isEn
                  ? 'Relationships connect characters, locations, organizations, artifacts, and events in your world. First create at least two entities in the World encyclopedia.'
                  : "Зв'язки поєднують персонажів, локації, організації, предмети та події вашого світу. Спочатку створіть принаймні дві сутності в енциклопедії «Світ»."}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('world')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shadow-sm"
              >
                <span>{isEn ? 'Go to World' : 'Перейти до Світу'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </OrnateCard>
          </div>
        ) : worldRelations.length === 0 ? (
          /* Empty State 2: >= 2 entities, 0 relations */
          <div className="max-w-xl mx-auto py-10">
            <OrnateCard contentClassName="px-8 py-10 text-center">
              <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
                <InterlockingRingsIcon className="w-7 h-7 text-[var(--gold-primary)]" />
              </div>
              <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                {isEn
                  ? 'No relationships created yet'
                  : "Зв'язків ще не створено"}
              </h2>
              <OrnamentalDivider className="w-40 mx-auto my-4" />
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-md mx-auto mb-6">
                {isEn
                  ? 'Record alliances, rivalries, family ties, event participation, or artifact ownership. Each relationship can have its own change history and manuscript chapter link.'
                  : "Зафіксуйте союзи, ворожнечу, родинні зв'язки, участь у подіях чи володіння артефактами. Кожен зв'язок може мати власну історію змін і посилання на розділ рукопису."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setTypesModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[var(--gold-primary)]" />
                  <span>{isEn ? 'Relationship Types' : "Типи зв'язків"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal(null)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isEn
                      ? 'Create First Relationship'
                      : "Створити перший зв'язок"}
                  </span>
                </button>
              </div>
            </OrnateCard>
          </div>
        ) : filteredRelations.length === 0 ? (
          /* Empty State 3: No filtered matches */
          <div className="max-w-lg mx-auto py-10">
            <OrnateCard contentClassName="px-7 py-8 text-center">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                {isEn ? 'No relationships found' : "Зв'язків не знайдено"}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-2 mb-5">
                {isEn
                  ? 'No relationships match the current filters or search query.'
                  : 'За поточними фільтрами або пошуковим запитом збігів немає.'}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors"
              >
                {isEn ? 'Reset filters' : 'Скинути фільтри'}
              </button>
            </OrnateCard>
          </div>
        ) : viewMode === 'map' ? (
          /* Interactive SVG Relations Map */
          <div className="flex-1 min-h-0">
            <RelationsGraph
              relations={filteredRelations}
              entities={worldEntities}
              schema={worldSchema}
              chaptersById={chaptersById}
              theme={theme}
              onOpenEntityInWorld={onOpenEntityInWorld}
              onOpenChapter={onOpenChapter}
              onCreateRelationForEntity={(entityId) => openCreateModal(entityId)}
              onEditRelation={openEditModal}
              onDeleteRelation={(rel) => setDeleteTarget(rel)}
            />
          </div>
        ) : (
          /* List Mode */
          <div className="max-w-5xl mx-auto space-y-3.5 pb-6">
            {filteredRelations.map((rel) => {
              const sourceEntity = entitiesById.get(rel.sourceEntityId);
              const targetEntity = entitiesById.get(rel.targetEntityId);
              if (!sourceEntity || !targetEntity) return null;

              const sourceCat = getCategoryLabel(
                sourceEntity.categoryCode,
                worldSchema,
                lang
              );
              const targetCat = getCategoryLabel(
                targetEntity.categoryCode,
                worldSchema,
                lang
              );
              const displayLabel = getRelationDisplayLabel(
                rel,
                worldSchema,
                lang
              );
              const baseTypeDef = getRelationTypeDef(
                rel.relationTypeCode,
                worldSchema
              );
              const chapter = rel.sourceChapterId
                ? chaptersById.get(rel.sourceChapterId) ?? null
                : null;

              return (
                <OrnateCard
                  key={rel.id}
                  contentClassName="px-5 py-4 space-y-2.5"
                >
                  {/* Top Row: Source — [Direction & Label] — Target + Actions */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
                      {/* Source Entity Link */}
                      <button
                        type="button"
                        onClick={() => onOpenEntityInWorld(sourceEntity.id)}
                        className="group inline-flex items-center gap-2 text-left min-w-0"
                        title={
                          isEn
                            ? `Open "${sourceEntity.name}" in World`
                            : `Відкрити «${sourceEntity.name}» у Світі`
                        }
                      >
                        <span className="w-7 h-7 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
                          <WorldCategoryIcon
                            code={sourceEntity.categoryCode}
                            className="w-3.5 h-3.5"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="font-display text-lg font-semibold text-[var(--text-primary)] group-hover:text-[var(--gold-primary)] transition-colors">
                            {sourceEntity.name}
                          </span>
                          <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                            {sourceCat}
                          </span>
                        </span>
                      </button>

                      {/* Direction & Relation Label */}
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-xs text-[var(--gold-primary)] font-medium">
                        {rel.direction === 'bidirectional' ? (
                          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{displayLabel}</span>
                        {rel.labelOverride && baseTypeDef && (
                          <span className="text-[11px] font-normal text-[var(--text-muted)]">
                            ({getLocalizedRelationTypeDefLabel(baseTypeDef, lang)})
                          </span>
                        )}
                      </span>

                      {/* Target Entity Link */}
                      <button
                        type="button"
                        onClick={() => onOpenEntityInWorld(targetEntity.id)}
                        className="group inline-flex items-center gap-2 text-left min-w-0"
                        title={
                          isEn
                            ? `Open "${targetEntity.name}" in World`
                            : `Відкрити «${targetEntity.name}» у Світі`
                        }
                      >
                        <span className="w-7 h-7 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
                          <WorldCategoryIcon
                            code={targetEntity.categoryCode}
                            className="w-3.5 h-3.5"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="font-display text-lg font-semibold text-[var(--text-primary)] group-hover:text-[var(--gold-primary)] transition-colors">
                            {targetEntity.name}
                          </span>
                          <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                            {targetCat}
                          </span>
                        </span>
                      </button>
                    </div>

                    {/* Edit / Delete Actions */}
                    <div className="flex items-center gap-1 shrink-0 self-end md:self-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(rel)}
                        title={isEn ? 'Edit relationship' : "Редагувати зв'язок"}
                        aria-label={isEn ? 'Edit relationship' : "Редагувати зв'язок"}
                        className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rel)}
                        title={isEn ? 'Delete relationship' : "Видалити зв'язок"}
                        aria-label={isEn ? 'Delete relationship' : "Видалити зв'язок"}
                        className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Description & Quote */}
                  {rel.description && (
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {rel.description}
                    </p>
                  )}

                  {rel.sourceQuote && (
                    <p className="text-xs italic text-[var(--text-muted)] font-editorial">
                      «{rel.sourceQuote}»
                    </p>
                  )}

                  {/* Footer Metadata Strip */}
                  <div className="pt-2 border-t border-[var(--gold-divider)]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <ProvenanceBadge
                        status={rel.provenance}
                        variant="inline"
                      />

                      {rel.knowledgePerspectives.length > 0 && (
                        <span>
                          {isEn ? 'Perspective:' : 'Перспектива:'}{' '}
                          <span className="text-[var(--text-secondary)]">
                            {rel.knowledgePerspectives
                              .map((p) => getKnowledgePerspectiveLabel(p, lang))
                              .join(' · ')}
                          </span>
                        </span>
                      )}

                      {chapter && (
                        <button
                          type="button"
                          onClick={() => onOpenChapter(chapter.id)}
                          className="inline-flex items-center gap-1 text-[var(--gold-primary)] hover:underline"
                          title={
                            isEn
                              ? `Go to chapter "${chapter.title}" in manuscript`
                              : `Перейти до розділу «${chapter.title}» у рукописі`
                          }
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[240px]">
                            {chapter.title}
                          </span>
                        </button>
                      )}
                    </div>

                    {rel.history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openEditModal(rel)}
                        className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors tabular-nums"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {rel.history.length}{' '}
                          {isEn
                            ? rel.history.length === 1
                              ? 'history stage'
                              : 'history stages'
                            : pluralizeUk(
                                rel.history.length,
                                'етап історії',
                                'етапи історії',
                                'етапів історії'
                              )}
                        </span>
                      </button>
                    )}
                  </div>
                </OrnateCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Relation Modal */}
      <RelationModal
        open={relationModalOpen}
        schema={worldSchema}
        entities={worldEntities}
        chaptersMeta={chaptersMeta}
        initialRelation={editingRelation}
        prefillSourceEntityId={prefillSourceEntityId}
        onClose={() => {
          setRelationModalOpen(false);
          setEditingRelation(null);
          setPrefillSourceEntityId(null);
        }}
        onSave={handleSaveRelation}
        onOpenRelationTypes={() => setTypesModalOpen(true)}
      />

      {/* Relation Types Manager Modal */}
      <RelationTypesModal
        open={typesModalOpen}
        schema={worldSchema}
        relations={worldRelations}
        onClose={() => setTypesModalOpen(false)}
        onUpdateSchema={onUpdateSchema}
      />

      {/* Delete Relation Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={isEn ? 'Delete relationship?' : "Видалити зв'язок?"}
        description={
          deleteTarget
            ? isEn
              ? `Are you sure you want to delete the relationship "${
                  entitiesById.get(deleteTarget.sourceEntityId)?.name ?? 'Entity'
                } — ${
                  entitiesById.get(deleteTarget.targetEntityId)?.name ?? 'Entity'
                }" (${getRelationDisplayLabel(
                  deleteTarget,
                  worldSchema,
                  lang
                )})? This action cannot be undone.`
              : `Ви впевнені, що хочете видалити зв'язок «${
                  entitiesById.get(deleteTarget.sourceEntityId)?.name ?? 'Сутність'
                } — ${
                  entitiesById.get(deleteTarget.targetEntityId)?.name ?? 'Сутність'
                }» (${getRelationDisplayLabel(
                  deleteTarget,
                  worldSchema,
                  lang
                )})? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel={isEn ? 'Delete relationship' : "Видалити зв'язок"}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteRelation(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
