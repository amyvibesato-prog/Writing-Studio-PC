import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  FolderTree,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_PERSPECTIVE_LABELS,
  KNOWLEDGE_PERSPECTIVE_ORDER,
  type ActiveScreen,
  type ChangelogEntry,
  type ChapterMeta,
  type EditorTheme,
  type KnowledgePerspective,
  type SaveStatus,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  ArmillaryGlobeIcon,
  GearIcon,
  OrnamentalDivider,
  WorldCategoryIcon,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import { CustomSelect, type CustomSelectOption } from '../components/CustomSelect';
import { WorldEntityEditor } from '../components/WorldEntityEditor';
import type { RelationFormPayload } from '../components/RelationModal';
import {
  WorldSchemaManager,
  type RegistrySubTab,
  type SchemaManagerTab,
} from '../components/WorldSchemaManager';
import { pluralizeUk } from '../utils/textMetrics';
import {
  extractSearchableCustomText,
  flattenSubtypeTree,
  formatIndentedSubtypeLabel,
  getCategoryLabel,
  getOrderedCategories,
  getSubtypeDescendantCodes,
  getSubtypeLabel,
} from '../utils/worldUtils';
import {
  useI18n,
  getLocalizedCategoryDefLabel,
  getLocalizedSubtypeDefLabel,
  getKnowledgePerspectiveLabel,
} from '../i18n/I18nContext';

type SortOption = 'name_asc' | 'updated_desc' | 'created_desc';

interface WorldViewProps {
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  chaptersMeta: ChapterMeta[];
  changelog: ChangelogEntry[];
  activeEntityId: string | null;
  saveStatus: SaveStatus;
  theme: EditorTheme;
  showTechnicalDetails?: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onSelectEntity: (entityId: string | null) => void;
  onCreateEntity: (options?: {
    categoryCode?: string;
    subtypeCode?: string | null;
    name?: string;
  }) => void;
  onUpdateEntity: (
    entityId: string,
    patch: Partial<
      Omit<WorldEntity, 'id' | 'projectId' | 'createdAt' | 'version'>
    >,
    immediate?: boolean
  ) => void;
  onFlushEntity: () => void;
  onDeleteEntity: (entityId: string) => void;
  onUpdateSchema: (
    updater: (prev: WorldSchema) => WorldSchema,
    activityMessage?: string
  ) => void;
  onDeleteRegistryItem: (kind: RegistrySubTab, itemId: string) => void;
  onCreateRelation: (payload: RelationFormPayload) => void;
  onUpdateRelation: (relationId: string, payload: RelationFormPayload) => void;
  onDeleteRelation: (relationId: string) => void;
  onRollbackChangelog: (entryId: string) => Promise<boolean> | void;
  onOpenChapter: (chapterId: string) => void;
  onImageError: (message: string) => void;
}

export function WorldView({
  worldSchema,
  worldEntities,
  worldRelations,
  chaptersMeta,
  changelog,
  activeEntityId,
  saveStatus,
  theme,
  showTechnicalDetails = false,
  onToggleTheme,
  onNavigate,
  onSelectEntity,
  onCreateEntity,
  onUpdateEntity,
  onFlushEntity,
  onDeleteEntity,
  onUpdateSchema,
  onDeleteRegistryItem,
  onCreateRelation,
  onUpdateRelation,
  onDeleteRelation,
  onRollbackChangelog,
  onOpenChapter,
  onImageError,
}: WorldViewProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [categoryRailOpen, setCategoryRailOpen] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedSubtype, setSelectedSubtype] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [perspectiveFilter, setPerspectiveFilter] = useState<
    'all' | KnowledgePerspective
  >('all');
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');

  const sortOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: 'name_asc',
        label: isEn ? 'By name (A–Z)' : 'За назвою (А–Я)',
      },
      {
        value: 'updated_desc',
        label: isEn ? 'Recently updated' : 'Останні змінені',
      },
      { value: 'created_desc', label: isEn ? 'Newest first' : 'Найновіші' },
    ],
    [isEn]
  );

  // Schema & Registries Manager modal state
  const [schemaManagerOpen, setSchemaManagerOpen] = useState(false);
  const [schemaInitialTab, setSchemaInitialTab] =
    useState<SchemaManagerTab>('types');
  const [schemaInitialRegistryTab, setSchemaInitialRegistryTab] =
    useState<RegistrySubTab>('races');

  const openSchemaManager = (
    tab: SchemaManagerTab = 'types',
    registryTab: RegistrySubTab = 'races'
  ) => {
    setSchemaInitialTab(tab);
    setSchemaInitialRegistryTab(registryTab);
    setSchemaManagerOpen(true);
  };

  const activeCategories = useMemo(
    () => getOrderedCategories(worldSchema, false),
    [worldSchema]
  );

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entity of worldEntities) {
      counts[entity.categoryCode] = (counts[entity.categoryCode] ?? 0) + 1;
    }
    return counts;
  }, [worldEntities]);

  const archivedCategoriesWithEntities = useMemo(
    () =>
      getOrderedCategories(worldSchema, true).filter(
        (cat) => cat.archived && (countsByCategory[cat.code] ?? 0) > 0
      ),
    [worldSchema, countsByCategory]
  );

  const activeCategorySubtypes = useMemo(
    () =>
      selectedCategory === 'ALL'
        ? []
        : flattenSubtypeTree(selectedCategory, worldSchema.subtypes, false),
    [selectedCategory, worldSchema.subtypes]
  );

  // Reset subtype filter whenever switching category
  useEffect(() => {
    setSelectedSubtype('ALL');
  }, [selectedCategory]);

  const entitiesById = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const entity of worldEntities) {
      map.set(entity.id, entity);
    }
    return map;
  }, [worldEntities]);

  const racesById = useMemo(
    () => new Map(worldSchema.races.map((r) => [r.id, r])),
    [worldSchema.races]
  );

  const speciesById = useMemo(
    () => new Map(worldSchema.species.map((s) => [s.id, s])),
    [worldSchema.species]
  );

  // Count entities per subtype (including descendants for hierarchical overview)
  const countsBySubtype = useMemo(() => {
    const counts: Record<string, number> = {};
    if (selectedCategory === 'ALL') return counts;
    for (const { subtype } of activeCategorySubtypes) {
      const allowed = getSubtypeDescendantCodes(
        selectedCategory,
        subtype.code,
        worldSchema.subtypes
      );
      allowed.add(subtype.code);
      counts[subtype.code] = worldEntities.filter(
        (e) =>
          e.categoryCode === selectedCategory &&
          e.subtypeCode &&
          allowed.has(e.subtypeCode)
      ).length;
    }
    return counts;
  }, [
    worldEntities,
    selectedCategory,
    activeCategorySubtypes,
    worldSchema.subtypes,
  ]);

  const childrenCountByParent = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entity of worldEntities) {
      if (entity.parentId) {
        counts[entity.parentId] = (counts[entity.parentId] ?? 0) + 1;
      }
    }
    return counts;
  }, [worldEntities]);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let allowedSubtypeCodes: Set<string> | null = null;
    if (selectedCategory !== 'ALL' && selectedSubtype !== 'ALL') {
      allowedSubtypeCodes = getSubtypeDescendantCodes(
        selectedCategory,
        selectedSubtype,
        worldSchema.subtypes
      );
      allowedSubtypeCodes.add(selectedSubtype);
    }

    const list = worldEntities.filter((entity) => {
      if (
        selectedCategory !== 'ALL' &&
        entity.categoryCode !== selectedCategory
      ) {
        return false;
      }
      if (allowedSubtypeCodes) {
        if (
          !entity.subtypeCode ||
          !allowedSubtypeCodes.has(entity.subtypeCode)
        ) {
          return false;
        }
      }
      if (
        perspectiveFilter !== 'all' &&
        !entity.knowledgePerspectives.includes(perspectiveFilter)
      ) {
        return false;
      }
      if (q) {
        const inName = entity.name.toLowerCase().includes(q);
        const inSummary = entity.summary.toLowerCase().includes(q);
        const inAliases = entity.aliases.some((a) =>
          a.toLowerCase().includes(q)
        );
        const inTags = entity.tags.some((t) => t.toLowerCase().includes(q));
        const inCustom = extractSearchableCustomText(
          entity,
          worldSchema
        ).includes(q);
        if (!inName && !inSummary && !inAliases && !inTags && !inCustom) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'updated_desc') {
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      }
      if (sortBy === 'created_desc') {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      return a.name.localeCompare(b.name, isEn ? 'en' : 'uk');
    });
  }, [
    worldEntities,
    worldSchema,
    selectedCategory,
    selectedSubtype,
    perspectiveFilter,
    searchQuery,
    sortBy,
    isEn,
  ]);

  const activeEntity = activeEntityId
    ? entitiesById.get(activeEntityId) ?? null
    : null;

  const hasActiveFilters =
    selectedCategory !== 'ALL' ||
    selectedSubtype !== 'ALL' ||
    perspectiveFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('ALL');
    setSelectedSubtype('ALL');
    setPerspectiveFilter('all');
    setSearchQuery('');
  };

  const handleCreateEntityClick = () => {
    const selectedCatDef = worldSchema.categories.find(
      (c) => c.code === selectedCategory
    );
    const categoryCode =
      selectedCategory !== 'ALL' && !selectedCatDef?.archived
        ? selectedCategory
        : 'LORE';
    const subtypeCode =
      categoryCode === selectedCategory && selectedSubtype !== 'ALL'
        ? selectedSubtype
        : null;
    onCreateEntity({ categoryCode, subtypeCode });
  };

  // Close active detail card on Escape when focus isn't inside an open modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeEntityId && !schemaManagerOpen) {
        const dialogOpen = document.querySelector('[role="dialog"]');
        if (!dialogOpen) {
          onFlushEntity();
          onSelectEntity(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEntityId, schemaManagerOpen, onFlushEntity, onSelectEntity]);

  const headerTitle =
    selectedCategory === 'ALL'
      ? isEn
        ? 'All World Entities'
        : 'Усі сутності світу'
      : getCategoryLabel(selectedCategory, worldSchema, lang);

  return (
    <div className="flex-1 h-full flex min-w-0 overflow-hidden bg-[var(--bg-canvas)]">
      {/* Left Collapsible Category Rail */}
      {categoryRailOpen && (
        <aside
          aria-label={
            isEn
              ? 'World encyclopedia categories'
              : 'Категорії енциклопедії світу'
          }
          className="w-[244px] shrink-0 h-full flex flex-col bg-[var(--bg-sidebar)]/75 border-r border-[var(--gold-divider)] select-none"
        >
          <div className="px-4 py-3.5 border-b border-[var(--gold-divider)] flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)] tracking-wide truncate">
              {isEn ? 'World Categories' : 'Категорії світу'}
            </h2>
            <button
              type="button"
              onClick={() => setCategoryRailOpen(false)}
              title={
                isEn ? 'Collapse categories panel' : 'Згорнути панель категорій'
              }
              aria-label={
                isEn ? 'Collapse categories panel' : 'Згорнути панель категорій'
              }
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              aria-current={selectedCategory === 'ALL' ? 'true' : undefined}
              className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left text-sm transition-colors ${
                selectedCategory === 'ALL'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium border border-[var(--gold-border-soft)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
              }`}
            >
              {selectedCategory === 'ALL' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--gold-primary)]"
                />
              )}
              <ArmillaryGlobeIcon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
              <span className="truncate">
                {isEn ? 'All entities' : 'Усі сутності'}
              </span>
              <span className="ml-auto text-xs text-[var(--text-muted)] tabular-nums">
                {worldEntities.length}
              </span>
            </button>

            <div className="my-2 border-t border-[var(--gold-divider)]/70" />

            {activeCategories.map((cat) => {
              const active = selectedCategory === cat.code;
              const count = countsByCategory[cat.code] ?? 0;
              return (
                <button
                  key={cat.code}
                  type="button"
                  onClick={() => setSelectedCategory(cat.code)}
                  aria-current={active ? 'true' : undefined}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left text-sm transition-colors ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium border border-[var(--gold-border-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--gold-primary)]"
                    />
                  )}
                  <WorldCategoryIcon
                    code={cat.code}
                    className="w-4 h-4 text-[var(--gold-primary)] shrink-0"
                  />
                  <span className="truncate">
                    {getLocalizedCategoryDefLabel(cat, lang)}
                  </span>
                  <span className="ml-auto text-xs text-[var(--text-muted)] tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}

            {/* Archived custom categories that still contain existing entities */}
            {archivedCategoriesWithEntities.length > 0 && (
              <>
                <div className="pt-3 pb-1 px-2 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Archive className="w-3 h-3 opacity-75" />
                  <span>
                    {isEn ? 'Archived categories' : 'Архівні категорії'}
                  </span>
                </div>
                {archivedCategoriesWithEntities.map((cat) => {
                  const active = selectedCategory === cat.code;
                  const count = countsByCategory[cat.code] ?? 0;
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      onClick={() => setSelectedCategory(cat.code)}
                      aria-current={active ? 'true' : undefined}
                      className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left text-sm transition-colors opacity-80 ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium border border-[var(--gold-border-soft)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--gold-primary)]"
                        />
                      )}
                      <WorldCategoryIcon
                        code={cat.code}
                        className="w-4 h-4 text-[var(--gold-primary)]/75 shrink-0"
                      />
                      <span className="truncate">
                        {getLocalizedCategoryDefLabel(cat, lang)}
                      </span>
                      <span className="ml-auto text-xs text-[var(--text-muted)] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </nav>

          <div className="px-4 py-3 border-t border-[var(--gold-divider)]/70 text-[11px] text-[var(--text-muted)] tabular-nums">
            {activeCategories.length}{' '}
            {isEn
              ? activeCategories.length === 1
                ? 'active category'
                : 'active categories'
              : pluralizeUk(
                  activeCategories.length,
                  'активна категорія',
                  'активні категорії',
                  'активних категорій'
                )}
          </div>
        </aside>
      )}

      {/* Main Column: Header + Filters + Cards */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="px-6 py-3.5 border-b border-[var(--gold-divider)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!categoryRailOpen && (
              <button
                type="button"
                onClick={() => setCategoryRailOpen(true)}
                title={
                  isEn
                    ? 'Expand categories panel'
                    : 'Розгорнути панель категорій'
                }
                aria-label={
                  isEn
                    ? 'Expand categories panel'
                    : 'Розгорнути панель категорій'
                }
                className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            <span className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
              {selectedCategory === 'ALL' ? (
                <ArmillaryGlobeIcon className="w-5 h-5" />
              ) : (
                <WorldCategoryIcon
                  code={selectedCategory}
                  className="w-5 h-5"
                />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-[26px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                {headerTitle}
              </h1>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {filteredEntities.length}{' '}
                {isEn
                  ? filteredEntities.length === 1
                    ? 'entity'
                    : 'entities'
                  : pluralizeUk(
                      filteredEntities.length,
                      'сутність',
                      'сутності',
                      'сутностей'
                    )}
                {hasActiveFilters &&
                filteredEntities.length !== worldEntities.length
                  ? isEn
                    ? ` of ${worldEntities.length}`
                    : ` із ${worldEntities.length}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openSchemaManager('types')}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>{isEn ? 'Schema & Registries' : 'Схема та довідники'}</span>
            </button>

            <button
              type="button"
              onClick={handleCreateEntityClick}
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all whitespace-nowrap shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Entity' : 'Нова сутність'}</span>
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

        {/* Search, Perspective & Sort Toolbar */}
        <div className="px-6 py-3 border-b border-[var(--gold-divider)]/70 bg-[var(--bg-surface)]/40 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input — fixed h-10 rounded-lg */}
            <div className="relative flex-1 min-w-[260px]">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search by name, aliases, summary, fields, tags…'
                    : 'Пошук за назвою, псевдонімами, описом, полями, тегами…'
                }
                aria-label={
                  isEn ? 'Search world entities' : 'Пошук сутностей світу'
                }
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

            {/* Perspective Filter Segmented Group — exact h-10 rounded-lg matching input & select */}
            <div
              role="group"
              aria-label={
                isEn
                  ? 'Filter by knowledge perspective'
                  : 'Фільтр за перспективою знань'
              }
              className="h-10 box-border inline-flex items-center rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => setPerspectiveFilter('all')}
                className={`h-full inline-flex items-center justify-center px-3 rounded-md text-xs transition-colors whitespace-nowrap ${
                  perspectiveFilter === 'all'
                    ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isEn ? 'All' : 'Усі'}
              </button>
              {KNOWLEDGE_PERSPECTIVE_ORDER.map((persp) => (
                <button
                  key={persp}
                  type="button"
                  onClick={() => setPerspectiveFilter(persp)}
                  className={`h-full inline-flex items-center justify-center px-3 rounded-md text-xs transition-colors whitespace-nowrap ${
                    perspectiveFilter === persp
                      ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {getKnowledgePerspectiveLabel(persp, lang)}
                </button>
              ))}
            </div>

            {/* Sort CustomSelect — exact h-10 rounded-lg */}
            <CustomSelect
              value={sortBy}
              options={sortOptions}
              onChange={(val) => setSortBy(val as SortOption)}
              ariaLabel={isEn ? 'Sort entities' : 'Сортування сутностей'}
              className="w-[196px] shrink-0"
            />
          </div>

          {/* Multi-Level Subtype Filter Bar (works for LOCATION and any category with subtypes) */}
          {activeCategorySubtypes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--text-muted)] mr-1">
                {isEn ? 'Subtype:' : 'Підтип:'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedSubtype('ALL')}
                className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                  selectedSubtype === 'ALL'
                    ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] font-medium'
                    : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isEn ? 'All' : 'Усі'} ({countsByCategory[selectedCategory] ?? 0})
              </button>
              {activeCategorySubtypes.map(({ subtype, depth }) => {
                const active = selectedSubtype === subtype.code;
                const count = countsBySubtype[subtype.code] ?? 0;
                const localizedSubLabel = getLocalizedSubtypeDefLabel(
                  subtype,
                  lang
                );
                return (
                  <button
                    key={subtype.code}
                    type="button"
                    onClick={() => setSelectedSubtype(subtype.code)}
                    className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                      active
                        ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] font-medium'
                        : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {formatIndentedSubtypeLabel(localizedSubLabel, depth)}{' '}
                    <span className="opacity-70 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Entity Cards List / Grid or Empty States */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {worldEntities.length === 0 ? (
            <div className="max-w-xl mx-auto py-10">
              <OrnateCard contentClassName="px-8 py-10 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
                  <ArmillaryGlobeIcon className="w-7 h-7 text-[var(--gold-primary)]" />
                </div>
                <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                  {isEn
                    ? 'World Encyclopedia is Empty'
                    : 'Енциклопедія світу ще порожня'}
                </h2>
                <OrnamentalDivider className="w-40 mx-auto my-4" />
                <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-md mx-auto mb-6">
                  {isEn
                    ? 'Store characters, hierarchical locations, artifacts, organizations, and events locally on your PC. Expand the schema anytime with custom categories, subtypes, fields, and race/species registries.'
                    : 'Зберігайте персонажів, локації з ієрархією, артефакти, організації та події локально на вашому ПК. За потреби розширюйте схему власними категоріями, підтипами, полями й довідниками рас та видів.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => openSchemaManager('types')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-[var(--gold-primary)]" />
                    <span>
                      {isEn ? 'Schema & Registries' : 'Схема та довідники'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateEntityClick}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {isEn ? 'Create First Entity' : 'Створити першу сутність'}
                    </span>
                  </button>
                </div>
              </OrnateCard>
            </div>
          ) : filteredEntities.length === 0 ? (
            <div className="max-w-lg mx-auto py-10">
              <OrnateCard contentClassName="px-7 py-8 text-center">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  {isEn ? 'No Entities Found' : 'Сутностей не знайдено'}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] mt-2 mb-5">
                  {isEn
                    ? 'No matches for the current filters or search query. Try adjusting your search criteria or create a new entity in this category.'
                    : 'За поточними фільтрами або запитом збігів немає. Спробуйте змінити умови пошуку або створіть нову сутність у цій категорії.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 rounded-lg border border-[var(--gold-border-soft)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    {isEn ? 'Reset filters' : 'Скинути фільтри'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateEntityClick}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isEn ? 'Create entity' : 'Створити сутність'}</span>
                  </button>
                </div>
              </OrnateCard>
            </div>
          ) : (
            <div
              className={`grid gap-3.5 ${
                activeEntity
                  ? 'grid-cols-1'
                  : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {filteredEntities.map((entity) => {
                const isSelected = entity.id === activeEntityId;
                const catLabel = getCategoryLabel(
                  entity.categoryCode,
                  worldSchema,
                  lang
                );
                const subLabel = getSubtypeLabel(
                  entity.subtypeCode,
                  worldSchema,
                  entity.categoryCode,
                  lang
                );
                const parentEntity = entity.parentId
                  ? entitiesById.get(entity.parentId) ?? null
                  : null;
                const childCount = childrenCountByParent[entity.id] ?? 0;
                const raceName =
                  entity.categoryCode === 'CHARACTER' && entity.raceId
                    ? racesById.get(entity.raceId)?.name ?? null
                    : null;
                const speciesName =
                  entity.categoryCode === 'CREATURE' && entity.speciesId
                    ? speciesById.get(entity.speciesId)?.name ?? null
                    : null;

                return (
                  <button
                    key={entity.id}
                    type="button"
                    onClick={() => onSelectEntity(entity.id)}
                    aria-pressed={isSelected}
                    className={`w-full text-left rounded-lg p-4 border transition-all flex items-start gap-3.5 ${
                      isSelected
                        ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] shadow-[0_0_0_1px_var(--gold-border)]'
                        : 'bg-[var(--bg-surface)] border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] hover:bg-[var(--bg-surface-elevated)]'
                    }`}
                  >
                    {/* Thumbnail or Engraved Category Icon */}
                    <div className="w-12 h-12 rounded-md overflow-hidden bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0 text-[var(--gold-primary)]">
                      {entity.imageDataUrl ? (
                        <img
                          src={entity.imageDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <WorldCategoryIcon
                          code={entity.categoryCode}
                          className="w-5 h-5"
                        />
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] leading-snug truncate">
                          {entity.name}
                        </h3>
                        {childCount > 0 && (
                          <span
                            title={
                              isEn
                                ? `Child entities: ${childCount}`
                                : `Дочірніх сутностей: ${childCount}`
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] shrink-0 pt-0.5 tabular-nums"
                          >
                            <FolderTree className="w-3 h-3 text-[var(--gold-primary)]" />
                            {childCount}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[var(--gold-primary)]/90 mt-0.5 truncate">
                        {catLabel}
                        {subLabel ? (
                          <span className="text-[var(--text-muted)]">
                            {' '}
                            · {subLabel}
                          </span>
                        ) : null}
                        {raceName ? (
                          <span className="text-[var(--text-muted)]">
                            {' '}
                            · {raceName}
                          </span>
                        ) : null}
                        {speciesName ? (
                          <span className="text-[var(--text-muted)]">
                            {' '}
                            · {speciesName}
                          </span>
                        ) : null}
                      </div>

                      {parentEntity && (
                        <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] mt-1 truncate">
                          <span className="opacity-75">
                            {isEn ? 'Part of:' : 'У складі:'}
                          </span>
                          <span className="text-[var(--text-secondary)] truncate">
                            {parentEntity.name}
                          </span>
                          <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
                        </div>
                      )}

                      <p className="text-xs text-[var(--text-secondary)] mt-2 line-clamp-2 leading-relaxed">
                        {entity.summary.trim() || (
                          <span className="italic text-[var(--text-muted)]">
                            {isEn ? 'No summary added yet' : 'Короткий опис ще не додано'}
                          </span>
                        )}
                      </p>

                      {entity.knowledgePerspectives.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                          {entity.knowledgePerspectives.map((persp) => (
                            <span
                              key={persp}
                              className="px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[10px] text-[var(--text-muted)]"
                            >
                              {getKnowledgePerspectiveLabel(persp, lang)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Master-Detail Entity Editor Panel */}
      {activeEntity && (
        <WorldEntityEditor
          entity={activeEntity}
          allEntities={worldEntities}
          entitiesById={entitiesById}
          schema={worldSchema}
          relations={worldRelations}
          chaptersMeta={chaptersMeta}
          changelog={changelog}
          saveStatus={saveStatus}
          onUpdate={onUpdateEntity}
          onFlush={onFlushEntity}
          onSelectEntity={(id) => onSelectEntity(id)}
          onDelete={onDeleteEntity}
          onClose={() => onSelectEntity(null)}
          onImageError={onImageError}
          onOpenSchemaManager={openSchemaManager}
          onCreateRelation={onCreateRelation}
          onUpdateRelation={onUpdateRelation}
          onDeleteRelation={onDeleteRelation}
          onRollbackChangelog={onRollbackChangelog}
          onOpenChapter={onOpenChapter}
          showTechnicalDetails={showTechnicalDetails}
        />
      )}

      {/* World Schema & Registries Manager Modal (Stage 2B) */}
      <WorldSchemaManager
        open={schemaManagerOpen}
        initialTab={schemaInitialTab}
        initialRegistryTab={schemaInitialRegistryTab}
        schema={worldSchema}
        entities={worldEntities}
        showTechnicalDetails={showTechnicalDetails}
        onClose={() => setSchemaManagerOpen(false)}
        onUpdateSchema={onUpdateSchema}
        onDeleteRegistryItem={onDeleteRegistryItem}
      />
    </div>
  );
}
