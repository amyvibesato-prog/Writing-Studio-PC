import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderTree,
  History,
  ImagePlus,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_PERSPECTIVE_LABELS,
  KNOWLEDGE_PERSPECTIVE_ORDER,
  type ChangelogEntry,
  type ChapterMeta,
  type KnowledgePerspective,
  type SaveStatus,
  type WorldEntity,
  type WorldFieldDef,
  type WorldFieldValue,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import { InterlockingRingsIcon, WorldCategoryIcon } from './Icons';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { ConfirmModal } from './Modals';
import { RelationModal, type RelationFormPayload } from './RelationModal';
import { ProvenanceBadge } from './ProvenanceBadge';
import { ChangelogModal } from './ChangelogModal';
import type { RegistrySubTab, SchemaManagerTab } from './WorldSchemaManager';
import {
  getEntityCustomFieldProvenance,
  getEntityFieldProvenance,
  toggleAuthorVerificationStatus,
} from '../utils/provenanceUtils';
import {
  formatDateShortUk,
  formatRelativeDateTimeUk,
  pluralizeUk,
} from '../utils/textMetrics';
import {
  flattenSubtypeTree,
  formatCommaSeparatedList,
  formatFieldValueForDisplay,
  formatIndentedSubtypeLabel,
  getAncestorChain,
  getApplicableFieldsForEntity,
  getArchivedOrOrphanedFieldEntries,
  getCategoryLabel,
  getDirectChildren,
  getOrderedCategories,
  getRelationDisplayLabel,
  getRelationsForEntity,
  getSubtypeLabel,
  getValidParentCandidates,
  parseCommaSeparatedList,
  readLocalEntityImage,
} from '../utils/worldUtils';
import {
  useI18n,
  getLocalizedCategoryDefLabel,
  getLocalizedSubtypeDefLabel,
  getKnowledgePerspectiveLabel,
} from '../i18n/I18nContext';

interface WorldEntityEditorProps {
  entity: WorldEntity;
  allEntities: WorldEntity[];
  entitiesById: Map<string, WorldEntity>;
  schema: WorldSchema;
  relations: WorldRelation[];
  chaptersMeta: ChapterMeta[];
  changelog: ChangelogEntry[];
  saveStatus: SaveStatus;
  onUpdate: (
    entityId: string,
    patch: Partial<
      Omit<WorldEntity, 'id' | 'projectId' | 'createdAt' | 'version'>
    >,
    immediate?: boolean
  ) => void;
  onFlush: () => void;
  onSelectEntity: (entityId: string) => void;
  onDelete: (entityId: string) => void;
  onClose: () => void;
  onImageError: (message: string) => void;
  onOpenSchemaManager?: (
    tab: SchemaManagerTab,
    registryTab?: RegistrySubTab
  ) => void;
  onCreateRelation: (payload: RelationFormPayload) => void;
  onUpdateRelation: (relationId: string, payload: RelationFormPayload) => void;
  onDeleteRelation: (relationId: string) => void;
  onRollbackChangelog: (entryId: string) => Promise<boolean> | void;
  onOpenChapter?: (chapterId: string) => void;
  showTechnicalDetails?: boolean;
}

export function WorldEntityEditor({
  entity,
  allEntities,
  entitiesById,
  schema,
  relations,
  chaptersMeta,
  changelog,
  saveStatus,
  onUpdate,
  onFlush,
  onSelectEntity,
  onDelete,
  onClose,
  onImageError,
  onOpenSchemaManager,
  onCreateRelation,
  onUpdateRelation,
  onDeleteRelation,
  onRollbackChangelog,
  onOpenChapter,
  showTechnicalDetails = false,
}: WorldEntityEditorProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [aliasesDraft, setAliasesDraft] = useState(() =>
    formatCommaSeparatedList(entity.aliases)
  );
  const [tagsDraft, setTagsDraft] = useState(() =>
    formatCommaSeparatedList(entity.tags)
  );
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [changelogModalOpen, setChangelogModalOpen] = useState(false);
  const [archivedFieldsExpanded, setArchivedFieldsExpanded] = useState(false);
  const [relationModalOpen, setRelationModalOpen] = useState(false);
  const [editingRelation, setEditingRelation] = useState<WorldRelation | null>(
    null
  );
  const [deleteRelationTarget, setDeleteRelationTarget] =
    useState<WorldRelation | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const prevEntityIdRef = useRef<string>(entity.id);

  // Resync comma-separated draft inputs when switching entities or after external rollback
  useEffect(() => {
    if (prevEntityIdRef.current !== entity.id) {
      prevEntityIdRef.current = entity.id;
      setAliasesDraft(formatCommaSeparatedList(entity.aliases));
      setTagsDraft(formatCommaSeparatedList(entity.tags));
      setDeleteConfirmOpen(false);
      setChangelogModalOpen(false);
      setArchivedFieldsExpanded(false);
      setRelationModalOpen(false);
      setEditingRelation(null);
      setDeleteRelationTarget(null);
      return;
    }

    const activeId = document.activeElement?.id;
    if (activeId !== 'entity-aliases-input') {
      setAliasesDraft(formatCommaSeparatedList(entity.aliases));
    }
    if (activeId !== 'entity-tags-input') {
      setTagsDraft(formatCommaSeparatedList(entity.tags));
    }
  }, [entity.id, entity.aliases, entity.tags]);

  const orderedCategories = useMemo(
    () => getOrderedCategories(schema, true),
    [schema]
  );

  const categoryOptions = useMemo<CustomSelectOption[]>(
    () =>
      orderedCategories
        .filter((cat) => !cat.archived || cat.code === entity.categoryCode)
        .map((cat) => {
          const locLabel = getLocalizedCategoryDefLabel(cat, lang);
          return {
            value: cat.code,
            label: cat.archived
              ? `${locLabel} (${isEn ? 'archived' : 'архів'})`
              : locLabel,
          };
        }),
    [orderedCategories, entity.categoryCode, lang, isEn]
  );

  const flattenedSubtypes = useMemo(
    () => flattenSubtypeTree(entity.categoryCode, schema.subtypes, true),
    [entity.categoryCode, schema.subtypes]
  );

  const visibleSubtypes = useMemo(
    () =>
      flattenedSubtypes.filter(
        ({ subtype }) =>
          !subtype.archived || subtype.code === entity.subtypeCode
      ),
    [flattenedSubtypes, entity.subtypeCode]
  );

  const subtypeOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: '', label: isEn ? 'No subtype' : 'Без підтипу' },
      ...visibleSubtypes.map(({ subtype, depth }) => ({
        value: subtype.code,
        label:
          formatIndentedSubtypeLabel(
            getLocalizedSubtypeDefLabel(subtype, lang),
            depth
          ) + (subtype.archived ? (isEn ? ' (archived)' : ' (архів)') : ''),
      })),
    ],
    [visibleSubtypes, lang, isEn]
  );

  const validParentCandidates = useMemo(
    () => getValidParentCandidates(entity, allEntities),
    [entity, allEntities]
  );

  const parentOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: '',
        label: isEn ? 'No parent entity' : 'Без батьківської сутності',
      },
      ...validParentCandidates.map((cand) => {
        const candSub = getSubtypeLabel(
          cand.subtypeCode,
          schema,
          cand.categoryCode,
          lang
        );
        return {
          value: cand.id,
          label: candSub ? `${cand.name} (${candSub})` : cand.name,
        };
      }),
    ],
    [validParentCandidates, schema, lang, isEn]
  );

  const raceOptions = useMemo<CustomSelectOption[]>(() => {
    const items = schema.races.filter(
      (r) => !r.archived || r.id === entity.raceId
    );
    return [
      { value: '', label: isEn ? 'Not specified' : 'Не вказано' },
      ...items.map((r) => ({
        value: r.id,
        label: r.archived
          ? `${r.name} (${isEn ? 'archived' : 'архів'})`
          : r.name,
      })),
    ];
  }, [schema.races, entity.raceId, isEn]);

  const speciesOptions = useMemo<CustomSelectOption[]>(() => {
    const items = schema.species.filter(
      (s) => !s.archived || s.id === entity.speciesId
    );
    return [
      { value: '', label: isEn ? 'Not specified' : 'Не вказано' },
      ...items.map((s) => ({
        value: s.id,
        label: s.archived
          ? `${s.name} (${isEn ? 'archived' : 'архів'})`
          : s.name,
      })),
    ];
  }, [schema.species, entity.speciesId, isEn]);

  const ancestorChain = useMemo(
    () => getAncestorChain(entity, entitiesById),
    [entity, entitiesById]
  );

  const directChildren = useMemo(
    () => getDirectChildren(entity.id, allEntities),
    [entity.id, allEntities]
  );

  const applicableFields = useMemo(
    () => getApplicableFieldsForEntity(entity, schema),
    [entity, schema]
  );

  const archivedFieldEntries = useMemo(
    () => getArchivedOrOrphanedFieldEntries(entity, schema),
    [entity, schema]
  );

  const entityRelations = useMemo(
    () => getRelationsForEntity(entity.id, relations),
    [entity.id, relations]
  );

  const chaptersById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const chapterSourceOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: '', label: isEn ? 'Not specified' : 'Не вказано' },
      ...chaptersMeta.map((ch) => ({
        value: ch.id,
        label: ch.title,
      })),
    ],
    [chaptersMeta, isEn]
  );

  const selectedSourceChapter = entity.sourceChapterId
    ? chaptersById.get(entity.sourceChapterId) ?? null
    : null;

  const entityChangelogCount = useMemo(
    () =>
      changelog.filter(
        (entry) =>
          entry.targetType === 'entity' && entry.targetId === entity.id
      ).length,
    [changelog, entity.id]
  );

  const handleToggleCoreProvenance = (fieldKey: string) => {
    const current = getEntityFieldProvenance(entity, fieldKey);
    const next = toggleAuthorVerificationStatus(current);
    onUpdate(
      entity.id,
      {
        fieldProvenance: {
          ...(entity.fieldProvenance ?? {}),
          [fieldKey]: next,
        },
      },
      true
    );
  };

  const handleToggleCustomProvenance = (fieldCode: string) => {
    const currentStatus = getEntityCustomFieldProvenance(entity, fieldCode);
    const nextStatus = toggleAuthorVerificationStatus(currentStatus);
    const existingValue = entity.customFields?.[fieldCode]?.value ?? null;
    onUpdate(
      entity.id,
      {
        customFields: {
          ...(entity.customFields ?? {}),
          [fieldCode]: {
            value: existingValue,
            provenance: nextStatus,
          },
        },
      },
      true
    );
  };

  const categoryLabel = getCategoryLabel(entity.categoryCode, schema, lang);
  const subtypeLabel = getSubtypeLabel(
    entity.subtypeCode,
    schema,
    entity.categoryCode,
    lang
  );

  const handleAliasesChange = (value: string) => {
    setAliasesDraft(value);
    onUpdate(entity.id, { aliases: parseCommaSeparatedList(value) });
  };

  const handleAliasesBlur = () => {
    const parsed = parseCommaSeparatedList(aliasesDraft);
    setAliasesDraft(formatCommaSeparatedList(parsed));
    onUpdate(entity.id, { aliases: parsed });
    onFlush();
  };

  const handleTagsChange = (value: string) => {
    setTagsDraft(value);
    onUpdate(entity.id, { tags: parseCommaSeparatedList(value) });
  };

  const handleTagsBlur = () => {
    const parsed = parseCommaSeparatedList(tagsDraft);
    setTagsDraft(formatCommaSeparatedList(parsed));
    onUpdate(entity.id, { tags: parsed });
    onFlush();
  };

  const handleTogglePerspective = (perspective: KnowledgePerspective) => {
    const exists = entity.knowledgePerspectives.includes(perspective);
    const next = exists
      ? entity.knowledgePerspectives.filter((p) => p !== perspective)
      : [...entity.knowledgePerspectives, perspective];
    onUpdate(entity.id, { knowledgePerspectives: next }, true);
  };

  const handleCustomFieldChange = (
    fieldCode: string,
    value: WorldFieldValue,
    immediate = false
  ) => {
    const nextCustomFields = {
      ...(entity.customFields ?? {}),
      [fieldCode]: {
        value,
        provenance: 'USER' as const,
      },
    };
    onUpdate(entity.id, { customFields: nextCustomFields }, immediate);
  };

  const handleClearArchivedField = (fieldCode: string) => {
    const nextCustomFields = { ...(entity.customFields ?? {}) };
    delete nextCustomFields[fieldCode];
    onUpdate(
      entity.id,
      {
        customFields:
          Object.keys(nextCustomFields).length > 0
            ? nextCustomFields
            : undefined,
      },
      true
    );
  };

  const handlePickImage = () => {
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
      imageInputRef.current.click();
    }
  };

  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await readLocalEntityImage(file, lang);
    if (!result.ok) {
      onImageError(result.error);
      return;
    }
    onUpdate(entity.id, { imageDataUrl: result.dataUrl }, true);
  };

  const renderCustomFieldControl = (field: WorldFieldDef) => {
    const currentValue = entity.customFields?.[field.code]?.value ?? null;

    if (field.type === 'text' || field.type === 'date_text') {
      const strVal = typeof currentValue === 'string' ? currentValue : '';
      return (
        <input
          type="text"
          value={strVal}
          onChange={(e) => handleCustomFieldChange(field.code, e.target.value)}
          onBlur={onFlush}
          placeholder={
            field.placeholder ||
            (field.type === 'date_text'
              ? isEn
                ? 'e.g.: Age of Ash, Year 412'
                : 'Напр.: Епоха Попелу, 412 р.'
              : isEn
                ? 'Enter value…'
                : 'Введіть значення…')
          }
          className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
        />
      );
    }

    if (field.type === 'textarea') {
      const strVal = typeof currentValue === 'string' ? currentValue : '';
      return (
        <textarea
          rows={3}
          value={strVal}
          onChange={(e) => handleCustomFieldChange(field.code, e.target.value)}
          onBlur={onFlush}
          placeholder={
            field.placeholder ||
            (isEn ? 'Enter description…' : 'Введіть опис…')
          }
          className="w-full px-3 py-2 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 resize-y leading-relaxed"
        />
      );
    }

    if (field.type === 'number') {
      const numStr =
        typeof currentValue === 'number' && Number.isFinite(currentValue)
          ? String(currentValue)
          : '';
      return (
        <input
          type="number"
          value={numStr}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw.trim() === '') {
              handleCustomFieldChange(field.code, null);
            } else {
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) {
                handleCustomFieldChange(field.code, parsed);
              }
            }
          }}
          onBlur={onFlush}
          placeholder={field.placeholder || '0'}
          className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] tabular-nums placeholder:text-[var(--text-muted)]/60"
        />
      );
    }

    if (field.type === 'boolean') {
      const checked = currentValue === true;
      return (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => handleCustomFieldChange(field.code, !checked, true)}
          className={`h-10 w-full px-3 rounded-lg border flex items-center justify-between gap-2 text-sm transition-colors ${
            checked
              ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--text-primary)]'
              : 'bg-[var(--bg-inset)] dark:bg-[#1A1510] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:border-[var(--gold-border)]'
          }`}
        >
          <span>{checked ? (isEn ? 'Yes' : 'Так') : isEn ? 'No' : 'Ні'}</span>
          <span
            className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
              checked
                ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)] text-[var(--cta-text)]'
                : 'border-[var(--gold-border)] bg-transparent'
            }`}
          >
            {checked && <Check className="w-3.5 h-3.5" />}
          </span>
        </button>
      );
    }

    if (field.type === 'select') {
      const selectedStr = typeof currentValue === 'string' ? currentValue : '';
      const baseOpts = field.options ?? [];
      const hasMissingSelected =
        selectedStr !== '' && !baseOpts.includes(selectedStr);
      const selectOptions: CustomSelectOption[] = [
        {
          value: '',
          label: field.placeholder || (isEn ? 'Not selected' : 'Не вибрано'),
        },
        ...baseOpts.map((opt) => ({ value: opt, label: opt })),
        ...(hasMissingSelected
          ? [
              {
                value: selectedStr,
                label: `${selectedStr} (${isEn ? 'legacy' : 'застаріле'})`,
              },
            ]
          : []),
      ];
      return (
        <CustomSelect
          value={selectedStr}
          options={selectOptions}
          ariaLabel={field.label}
          onChange={(val) =>
            handleCustomFieldChange(field.code, val || null, true)
          }
        />
      );
    }

    if (field.type === 'multiselect') {
      const selectedArr = Array.isArray(currentValue) ? currentValue : [];
      const baseOpts = field.options ?? [];
      const allOpts = Array.from(new Set([...baseOpts, ...selectedArr]));

      if (allOpts.length === 0) {
        return (
          <div className="px-3 py-2 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-xs text-[var(--text-muted)]">
            {isEn
              ? 'Options are not configured in the world schema yet.'
              : 'Варіанти ще не налаштовані в схемі світу.'}
          </div>
        );
      }

      const toggleOption = (opt: string) => {
        const exists = selectedArr.includes(opt);
        const next = exists
          ? selectedArr.filter((v) => v !== opt)
          : [...selectedArr, opt];
        handleCustomFieldChange(field.code, next, true);
      };

      return (
        <div className="flex flex-wrap gap-1.5">
          {allOpts.map((opt) => {
            const active = selectedArr.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => toggleOption(opt)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs border transition-colors ${
                  active
                    ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] font-medium'
                    : 'bg-[var(--bg-inset)] dark:bg-[#1A1510] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--gold-border)]'
                }`}
              >
                {active && <Check className="w-3 h-3 text-[var(--gold-primary)]" />}
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      );
    }

    return null;
  };

  const deleteWarningParts: string[] = [];
  if (directChildren.length > 0) {
    deleteWarningParts.push(
      isEn
        ? `${directChildren.length} ${
            directChildren.length === 1 ? 'child entity' : 'child entities'
          } (parent references will be cleared)`
        : `${directChildren.length} ${pluralizeUk(
            directChildren.length,
            'дочірня сутність',
            'дочірні сутності',
            'дочірніх сутностей'
          )} (посилання на батьківську сутність буде очищено)`
    );
  }
  if (entityRelations.length > 0) {
    deleteWarningParts.push(
      isEn
        ? `${entityRelations.length} ${
            entityRelations.length === 1
              ? 'linked relationship'
              : 'linked relationships'
          } (will be deleted with the entity)`
        : `${entityRelations.length} ${pluralizeUk(
            entityRelations.length,
            "пов'язаний зв'язок",
            "пов'язані зв'язки",
            "пов'язаних зв'язків"
          )} (будуть видалені разом із сутністю)`
    );
  }
  const deleteWarningText =
    deleteWarningParts.length > 0
      ? isEn
        ? `Are you sure you want to delete entity "${entity.name}"? Linked items: ${deleteWarningParts.join(
            ' and '
          )}. This action cannot be undone.`
        : `Ви впевнені, що хочете видалити сутність «${entity.name}»? Із нею пов'язано: ${deleteWarningParts.join(
            ' та '
          )}. Цю дію неможливо скасувати.`
      : isEn
        ? `Are you sure you want to delete entity "${entity.name}"? This action cannot be undone.`
        : `Ви впевнені, що хочете видалити сутність «${entity.name}»? Цю дію неможливо скасувати.`;

  const hasSubtypes = visibleSubtypes.length > 0;
  const canAddRelation = allEntities.length >= 2;

  return (
    <aside
      aria-label={isEn ? 'Entity card editor' : 'Редактор картки сутності'}
      className="w-full lg:w-[460px] xl:w-[540px] shrink-0 h-full flex flex-col bg-[var(--bg-surface)] border-l border-[var(--gold-divider)] overflow-hidden"
    >
      {/* Hidden local image file picker */}
      <input
        ref={imageInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        onChange={handleImageFileChange}
        className="hidden"
      />

      {/* Sticky Panel Header */}
      <div className="px-5 py-3.5 border-b border-[var(--gold-divider)] flex items-center justify-between gap-3 bg-[var(--bg-sidebar)]/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
            <WorldCategoryIcon code={entity.categoryCode} className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--gold-primary)] truncate">
              {categoryLabel}
              {subtypeLabel ? (
                <span className="text-[var(--text-muted)]">
                  {' '}
                  · {subtypeLabel}
                </span>
              ) : null}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums flex items-center gap-1.5">
              <span>
                {saveStatus === 'saving'
                  ? isEn
                    ? 'Saving…'
                    : 'Збереження…'
                  : saveStatus === 'error'
                  ? isEn
                    ? 'Save error'
                    : 'Помилка збереження'
                  : isEn
                  ? 'Saved'
                  : 'Збережено'}
              </span>
              <span aria-hidden="true">·</span>
              <span>v{entity.version}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onFlush();
              setChangelogModalOpen(true);
            }}
            title={
              isEn
                ? 'Entity field change history'
                : 'Історія змін полів сутності'
            }
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0" />
            <span>{isEn ? 'History' : 'Історія змін'}</span>
            {entityChangelogCount > 0 && (
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                ({entityChangelogCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            title={isEn ? 'Delete entity' : 'Видалити сутність'}
            aria-label={isEn ? 'Delete entity' : 'Видалити сутність'}
            className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onFlush();
              onClose();
            }}
            title={isEn ? 'Close card (Esc)' : 'Закрити картку (Esc)'}
            aria-label={isEn ? 'Close card' : 'Закрити картку'}
            className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Editor Body */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {/* Identity & Local Image Block */}
        <div className="flex flex-col sm:flex-row items-start gap-4">
          {/* Local Image Preview & Upload Controls */}
          <div className="shrink-0 w-full sm:w-[132px]">
            <div className="relative w-full h-[132px] rounded-lg overflow-hidden bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center group">
              {entity.imageDataUrl ? (
                <>
                  <img
                    src={entity.imageDataUrl}
                    alt={entity.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(entity.id, { imageDataUrl: null }, true)
                    }
                    title={isEn ? 'Remove image' : 'Видалити зображення'}
                    aria-label={isEn ? 'Remove image' : 'Видалити зображення'}
                    className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 text-[#F3EAD8] hover:text-[var(--danger-text)] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center text-[var(--gold-primary)]/60 gap-1.5 px-2 text-center">
                  <WorldCategoryIcon
                    code={entity.categoryCode}
                    className="w-8 h-8"
                  />
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {isEn ? 'No image' : 'Без зображення'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handlePickImage}
              className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-border)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
              <span>
                {entity.imageDataUrl
                  ? isEn
                    ? 'Change'
                    : 'Змінити'
                  : isEn
                    ? 'Upload'
                    : 'Завантажити'}
              </span>
            </button>
            <p className="mt-1.5 text-[10px] leading-snug text-[var(--text-muted)] text-center">
              {isEn ? (
                <>
                  Local image (never sent to AI)
                  <br />
                  PNG, JPG, WebP · up to 2 MB
                </>
              ) : (
                <>
                  Локальне зображення (не передається ШІ)
                  <br />
                  PNG, JPG, WebP · до 2 МБ
                </>
              )}
            </p>
          </div>

          {/* Name & Summary */}
          <div className="flex-1 min-w-0 w-full space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-name-input"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn ? 'Entity Name' : 'Назва сутності'}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'name')}
                  onToggle={() => handleToggleCoreProvenance('name')}
                />
              </div>
              <input
                ref={nameInputRef}
                id="entity-name-input"
                type="text"
                value={entity.name}
                onChange={(e) => onUpdate(entity.id, { name: e.target.value })}
                onBlur={onFlush}
                placeholder={isEn ? 'Enter name…' : 'Введіть назву…'}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none font-display text-xl font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-summary-input"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn ? 'Short Summary' : 'Короткий опис'}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'summary')}
                  onToggle={() => handleToggleCoreProvenance('summary')}
                />
              </div>
              <textarea
                id="entity-summary-input"
                rows={3}
                value={entity.summary}
                onChange={(e) =>
                  onUpdate(entity.id, { summary: e.target.value })
                }
                onBlur={onFlush}
                placeholder={
                  isEn
                    ? 'Brief essence of the entity for quick list preview…'
                    : 'Стисла суть сутності для швидкого перегляду в списку…'
                }
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 resize-none leading-relaxed"
              />
            </div>
          </div>
        </div>

        {/* Category, Subtype, Dedicated Registry & Parent Hierarchy */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="entity-category-select"
                className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                {isEn ? 'Category' : 'Категорія'}
              </label>
              <CustomSelect
                id="entity-category-select"
                value={entity.categoryCode}
                options={categoryOptions}
                ariaLabel={isEn ? 'Entity category' : 'Категорія сутності'}
                onChange={(val) =>
                  onUpdate(
                    entity.id,
                    {
                      categoryCode: val,
                      subtypeCode: null,
                      parentId: null,
                    },
                    true
                  )
                }
              />
            </div>

            {hasSubtypes ? (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="entity-subtype-select"
                    className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    {entity.categoryCode === 'LOCATION'
                      ? isEn
                        ? 'Location Subtype'
                        : 'Підтип локації'
                      : isEn
                        ? 'Subtype'
                        : 'Підтип'}
                  </label>
                  <ProvenanceBadge
                    status={getEntityFieldProvenance(entity, 'subtypeCode')}
                    onToggle={() => handleToggleCoreProvenance('subtypeCode')}
                  />
                </div>
                <CustomSelect
                  id="entity-subtype-select"
                  value={entity.subtypeCode ?? ''}
                  options={subtypeOptions}
                  ariaLabel={isEn ? 'Entity subtype' : 'Підтип сутності'}
                  onChange={(val) =>
                    onUpdate(entity.id, { subtypeCode: val || null }, true)
                  }
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="entity-parent-select-inline"
                    className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    {isEn ? 'Parent Entity' : 'Батьківська сутність'}
                  </label>
                  <ProvenanceBadge
                    status={getEntityFieldProvenance(entity, 'parentId')}
                    onToggle={() => handleToggleCoreProvenance('parentId')}
                  />
                </div>
                <CustomSelect
                  id="entity-parent-select-inline"
                  value={entity.parentId ?? ''}
                  options={parentOptions}
                  ariaLabel={isEn ? 'Parent entity' : 'Батьківська сутність'}
                  onChange={(val) =>
                    onUpdate(entity.id, { parentId: val || null }, true)
                  }
                />
              </div>
            )}
          </div>

          {/* Parent select on full row when Subtype select is also visible */}
          {hasSubtypes && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-parent-select"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn
                    ? `Parent Entity (within "${categoryLabel}")`
                    : `Батьківська сутність (у межах категорії «${categoryLabel}»)`}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'parentId')}
                  onToggle={() => handleToggleCoreProvenance('parentId')}
                />
              </div>
              <CustomSelect
                id="entity-parent-select"
                value={entity.parentId ?? ''}
                options={parentOptions}
                ariaLabel={isEn ? 'Parent entity' : 'Батьківська сутність'}
                onChange={(val) =>
                  onUpdate(entity.id, { parentId: val || null }, true)
                }
              />
            </div>
          )}

          {/* Dedicated Registry Select: CHARACTER -> Раса / народ */}
          {entity.categoryCode === 'CHARACTER' && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor="entity-race-select"
                    className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    {isEn ? 'Race / People' : 'Раса / народ'}
                  </label>
                  <ProvenanceBadge
                    status={getEntityFieldProvenance(entity, 'raceId')}
                    onToggle={() => handleToggleCoreProvenance('raceId')}
                  />
                </div>
                {onOpenSchemaManager && (
                  <button
                    type="button"
                    onClick={() => onOpenSchemaManager('registries', 'races')}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] hover:underline shrink-0"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>
                      {isEn ? 'Manage registry' : 'Керувати довідником'}
                    </span>
                  </button>
                )}
              </div>
              <CustomSelect
                id="entity-race-select"
                value={entity.raceId ?? ''}
                options={raceOptions}
                ariaLabel={
                  isEn ? 'Character race or people' : 'Раса або народ персонажа'
                }
                onChange={(val) =>
                  onUpdate(entity.id, { raceId: val || null }, true)
                }
              />
              {schema.races.filter((r) => !r.archived).length === 0 && (
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  {isEn
                    ? 'No entries in the "Races / Peoples" registry yet.'
                    : 'У довіднику «Раси / народи» ще немає записів.'}
                </p>
              )}
            </div>
          )}

          {/* Dedicated Registry Select: CREATURE -> Вид / порода */}
          {entity.categoryCode === 'CREATURE' && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor="entity-species-select"
                    className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    {isEn ? 'Species / Breed' : 'Вид / порода'}
                  </label>
                  <ProvenanceBadge
                    status={getEntityFieldProvenance(entity, 'speciesId')}
                    onToggle={() => handleToggleCoreProvenance('speciesId')}
                  />
                </div>
                {onOpenSchemaManager && (
                  <button
                    type="button"
                    onClick={() => onOpenSchemaManager('registries', 'species')}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] hover:underline shrink-0"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>
                      {isEn ? 'Manage registry' : 'Керувати довідником'}
                    </span>
                  </button>
                )}
              </div>
              <CustomSelect
                id="entity-species-select"
                value={entity.speciesId ?? ''}
                options={speciesOptions}
                ariaLabel={
                  isEn ? 'Creature species or breed' : 'Вид або порода створіння'
                }
                onChange={(val) =>
                  onUpdate(entity.id, { speciesId: val || null }, true)
                }
              />
              {schema.species.filter((s) => !s.archived).length === 0 && (
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  {isEn
                    ? 'No entries in the "Species / Breeds" registry yet.'
                    : 'У довіднику «Види / породи» ще немає записів.'}
                </p>
              )}
            </div>
          )}

          {/* Clickable Hierarchy Breadcrumb & Direct Children Links */}
          {(ancestorChain.length > 0 || directChildren.length > 0) && (
            <div className="p-3 rounded-lg bg-[var(--bg-inset)]/80 border border-[var(--gold-border-soft)] space-y-2.5 text-xs">
              {ancestorChain.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 text-[var(--text-muted)]">
                  <FolderTree className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0 mr-1" />
                  <span>{isEn ? 'Hierarchy:' : 'Ієрархія:'}</span>
                  {ancestorChain.map((anc) => (
                    <React.Fragment key={anc.id}>
                      <button
                        type="button"
                        onClick={() => onSelectEntity(anc.id)}
                        className="text-[var(--gold-primary)] hover:underline font-medium"
                      >
                        {anc.name}
                      </button>
                      <ChevronRight className="w-3 h-3 opacity-60 shrink-0" />
                    </React.Fragment>
                  ))}
                  <span className="text-[var(--text-primary)] font-medium">
                    {entity.name}
                  </span>
                </div>
              )}

              {directChildren.length > 0 && (
                <div>
                  <div className="text-[var(--text-muted)] mb-1.5">
                    {isEn
                      ? `Child entities (${directChildren.length}):`
                      : `Дочірні сутності (${directChildren.length}):`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {directChildren.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => onSelectEntity(child.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        <span>{child.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dynamic Custom Fields Section (Stage 2B) */}
        {applicableFields.length > 0 && (
          <div className="pt-4 border-t border-[var(--gold-divider)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--gold-primary)]">
                {isEn ? 'Custom Fields' : 'Додаткові поля'}
              </span>
              {onOpenSchemaManager && (
                <button
                  type="button"
                  onClick={() => onOpenSchemaManager('fields')}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors"
                >
                  {isEn ? 'Configure fields' : 'Налаштувати поля'}
                </button>
              )}
            </div>

            <div className="space-y-3">
              {applicableFields.map((field) => (
                <div key={field.code}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      {field.label}
                    </label>
                    <ProvenanceBadge
                      status={getEntityCustomFieldProvenance(entity, field.code)}
                      onToggle={() => handleToggleCustomProvenance(field.code)}
                    />
                  </div>
                  {renderCustomFieldControl(field)}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Zero Data Loss: Archived or Out-of-Scope Saved Field Values */}
        {archivedFieldEntries.length > 0 && (
          <div className="pt-3 border-t border-[var(--gold-divider)]/70">
            <button
              type="button"
              onClick={() => setArchivedFieldsExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-inset)]/70 border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] text-xs text-[var(--text-secondary)] transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Archive className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                <span>
                  {isEn
                    ? `Archived / Out-of-Scope Fields (${archivedFieldEntries.length})`
                    : `Архівні / перенесені поля (${archivedFieldEntries.length})`}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[var(--gold-primary)] transition-transform ${
                  archivedFieldsExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {archivedFieldsExpanded && (
              <div className="mt-2 space-y-2">
                {archivedFieldEntries.map((item) => (
                  <div
                    key={item.code}
                    className="px-3 py-2.5 rounded-lg bg-[var(--bg-inset)]/50 border border-[var(--gold-border-soft)] flex items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[var(--text-primary)]">
                          {item.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-[var(--text-muted)]">
                          {item.reason === 'archived'
                            ? isEn
                              ? 'Archived field'
                              : 'Архівне поле'
                            : isEn
                              ? 'Other category / subtype'
                              : 'Інша категорія / підтип'}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)] mt-1 break-words whitespace-pre-wrap">
                        {formatFieldValueForDisplay(item.entry.value, lang)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleClearArchivedField(item.code)}
                      className="px-2 py-1 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors shrink-0"
                    >
                      {isEn ? 'Clear' : 'Очистити'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Knowledge Perspectives (Informational Only) */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {isEn ? 'Knowledge Perspective' : 'Перспектива знань'}
              </span>
              <ProvenanceBadge
                status={getEntityFieldProvenance(entity, 'knowledgePerspectives')}
                onToggle={() =>
                  handleToggleCoreProvenance('knowledgePerspectives')
                }
              />
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {isEn ? 'Informational tag only' : 'Лише інформаційна мітка'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {KNOWLEDGE_PERSPECTIVE_ORDER.map((persp) => {
              const active = entity.knowledgePerspectives.includes(persp);
              return (
                <button
                  key={persp}
                  type="button"
                  onClick={() => handleTogglePerspective(persp)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)]'
                      : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--gold-border)]'
                  }`}
                >
                  {getKnowledgePerspectiveLabel(persp, lang)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Aliases & Tags */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="entity-aliases-input"
                className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                {isEn ? 'Aliases / Alternative Names' : 'Альтернативні назви'}
              </label>
              <ProvenanceBadge
                status={getEntityFieldProvenance(entity, 'aliases')}
                onToggle={() => handleToggleCoreProvenance('aliases')}
              />
            </div>
            <input
              id="entity-aliases-input"
              type="text"
              value={aliasesDraft}
              onChange={(e) => handleAliasesChange(e.target.value)}
              onBlur={handleAliasesBlur}
              placeholder={
                isEn
                  ? 'Comma-separated: Blight, Crimson Cloak…'
                  : 'Через кому: Скверна, Багряниця…'
              }
              className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="entity-tags-input"
                className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                {isEn ? 'Tags' : 'Теги'}
              </label>
              <ProvenanceBadge
                status={getEntityFieldProvenance(entity, 'tags')}
                onToggle={() => handleToggleCoreProvenance('tags')}
              />
            </div>
            <input
              id="entity-tags-input"
              type="text"
              value={tagsDraft}
              onChange={(e) => handleTagsChange(e.target.value)}
              onBlur={handleTagsBlur}
              placeholder={
                isEn
                  ? 'Comma-separated: north, curse…'
                  : 'Через кому: північ, прокляття…'
              }
              className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
            />
          </div>
        </div>

        {/* Full Editorial Description */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="entity-description-textarea"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
            >
              {isEn ? 'Detailed Description' : 'Детальний опис'}
            </label>
            <ProvenanceBadge
              status={getEntityFieldProvenance(entity, 'description')}
              onToggle={() => handleToggleCoreProvenance('description')}
            />
          </div>
          <textarea
            id="entity-description-textarea"
            rows={10}
            value={entity.description}
            onChange={(e) =>
              onUpdate(entity.id, { description: e.target.value })
            }
            onBlur={onFlush}
            placeholder={
              isEn
                ? 'Backstory, traits, geography, rules of magic, or plot notes…'
                : 'Історія, деталі, риси характеру, географія, закони магії або примітки для сюжету…'
            }
            className="w-full px-3.5 py-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none font-editorial text-[16px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 resize-y min-h-[210px]"
          />
        </div>

        {/* Manuscript Source Reference (Stage 4 Fix 2) */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70">
          <div className="p-3.5 rounded-lg bg-[var(--bg-inset)]/65 border border-[var(--gold-border-soft)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gold-primary)]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isEn ? 'Manuscript Source' : 'Джерело в рукописі'}
                </span>
              </div>
              {selectedSourceChapter && onOpenChapter && (
                <button
                  type="button"
                  onClick={() => {
                    onFlush();
                    onOpenChapter(selectedSourceChapter.id);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--gold-primary)] transition-colors whitespace-nowrap"
                >
                  <span>
                    {isEn ? 'Go to chapter →' : 'Перейти до розділу →'}
                  </span>
                </button>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-source-chapter-select"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn ? 'Source Chapter' : 'Розділ-джерело'}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'sourceChapterId')}
                  onToggle={() => handleToggleCoreProvenance('sourceChapterId')}
                />
              </div>
              <CustomSelect
                id="entity-source-chapter-select"
                value={selectedSourceChapter ? selectedSourceChapter.id : ''}
                options={chapterSourceOptions}
                ariaLabel={
                  isEn ? 'Entity source chapter' : 'Розділ-джерело сутності'
                }
                onChange={(val) =>
                  onUpdate(entity.id, { sourceChapterId: val || null }, true)
                }
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-source-quote-input"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn ? 'Quote / Excerpt' : 'Цитата / фрагмент'}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'sourceQuote')}
                  onToggle={() => handleToggleCoreProvenance('sourceQuote')}
                />
              </div>
              <textarea
                id="entity-source-quote-input"
                rows={2}
                value={entity.sourceQuote ?? ''}
                onChange={(e) =>
                  onUpdate(entity.id, { sourceQuote: e.target.value })
                }
                onBlur={onFlush}
                placeholder={
                  isEn
                    ? 'Exact quote or mention from the chapter text…'
                    : 'Точна цитата або згадка з тексту розділу…'
                }
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none font-editorial italic text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 leading-relaxed resize-y"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="entity-source-note-input"
                  className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {isEn ? 'Source Note' : 'Коментар джерела'}
                </label>
                <ProvenanceBadge
                  status={getEntityFieldProvenance(entity, 'sourceNote')}
                  onToggle={() => handleToggleCoreProvenance('sourceNote')}
                />
              </div>
              <input
                id="entity-source-note-input"
                type="text"
                value={entity.sourceNote ?? ''}
                onChange={(e) =>
                  onUpdate(entity.id, { sourceNote: e.target.value })
                }
                onBlur={onFlush}
                placeholder={
                  isEn
                    ? 'Brief explanation of why this excerpt supports the fact…'
                    : 'Коротке пояснення, чому фрагмент підтверджує факт…'
                }
                className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
              />
            </div>
          </div>
        </div>

        {/* Contextual Relations Section (Stage 3) */}
        <div className="pt-4 border-t border-[var(--gold-divider)]/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--gold-primary)]">
              <InterlockingRingsIcon className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? `Entity Relationships (${entityRelations.length})`
                  : `Зв'язки сутності (${entityRelations.length})`}
              </span>
            </div>
            <button
              type="button"
              disabled={!canAddRelation}
              onClick={() => {
                setEditingRelation(null);
                setRelationModalOpen(true);
              }}
              title={
                canAddRelation
                  ? isEn
                    ? 'Add relationship for this entity'
                    : "Додати зв'язок для цієї сутності"
                  : isEn
                    ? 'Create at least one more entity to add a relationship'
                    : 'Створіть ще хоча б одну сутність, щоб додати зв’язок'
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] text-xs text-[var(--gold-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Add Relationship' : "Додати зв'язок"}</span>
            </button>
          </div>

          {entityRelations.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {canAddRelation
                ? isEn
                  ? 'This entity has no relationships with other world elements yet.'
                  : 'Ця сутність ще не має зв’язків з іншими елементами світу.'
                : isEn
                  ? 'Create another entity in World to link them with a relationship.'
                  : 'Створіть ще одну сутність у «Світі», щоб поєднати їх зв’язком.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {entityRelations.map((rel) => {
                const isSource = rel.sourceEntityId === entity.id;
                const otherId = isSource
                  ? rel.targetEntityId
                  : rel.sourceEntityId;
                const otherEntity = entitiesById.get(otherId);
                if (!otherEntity) return null;

                const relLabel = getRelationDisplayLabel(
                  rel,
                  schema,
                  entity.id,
                  lang
                );
                const otherCat = getCategoryLabel(
                  otherEntity.categoryCode,
                  schema,
                  lang
                );
                const sourceChapter = rel.sourceChapterId
                  ? chaptersById.get(rel.sourceChapterId) ?? null
                  : null;

                return (
                  <li
                    key={rel.id}
                    className="px-3 py-2.5 rounded-lg bg-[var(--bg-inset)]/80 border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="inline-flex items-center gap-1 text-[var(--gold-primary)] font-medium">
                            {rel.direction === 'bidirectional' ? (
                              <ArrowLeftRight className="w-3 h-3 shrink-0" />
                            ) : (
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            )}
                            <span>{relLabel}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectEntity(otherEntity.id)}
                            className="font-display text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--gold-primary)] hover:underline truncate"
                          >
                            {otherEntity.name}
                          </button>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            · {otherCat}
                          </span>
                        </div>

                        {rel.description && (
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                            {rel.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                          <ProvenanceBadge
                            status={rel.provenance}
                            variant="inline"
                          />
                          {sourceChapter && onOpenChapter && (
                            <button
                              type="button"
                              onClick={() => onOpenChapter(sourceChapter.id)}
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] hover:underline"
                            >
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[220px]">
                                {sourceChapter.title}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRelation(rel);
                            setRelationModalOpen(true);
                          }}
                          title={
                            isEn ? 'Edit relationship' : "Редагувати зв'язок"
                          }
                          aria-label={
                            isEn ? 'Edit relationship' : "Редагувати зв'язок"
                          }
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteRelationTarget(rel)}
                          title={
                            isEn ? 'Delete relationship' : "Видалити зв'язок"
                          }
                          aria-label={
                            isEn ? 'Delete relationship' : "Видалити зв'язок"
                          }
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Metadata Footer */}
        <div className="pt-3 border-t border-[var(--gold-divider)]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
          <span>
            {isEn ? 'Created:' : 'Створено:'}{' '}
            {formatDateShortUk(entity.createdAt, lang)}
          </span>
          <span>
            {isEn ? 'Updated:' : 'Змінено:'}{' '}
            {formatRelativeDateTimeUk(entity.updatedAt, lang)}
          </span>
        </div>
      </div>

      {/* Delete Entity Confirmation Modal */}
      <ConfirmModal
        open={deleteConfirmOpen}
        title={isEn ? 'Delete world entity?' : 'Видалити сутність світу?'}
        description={deleteWarningText}
        confirmLabel={isEn ? 'Delete Entity' : 'Видалити сутність'}
        danger
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          onDelete(entity.id);
        }}
      />

      {/* Contextual Relation Modal */}
      <RelationModal
        open={relationModalOpen}
        schema={schema}
        entities={allEntities}
        chaptersMeta={chaptersMeta}
        initialRelation={editingRelation}
        prefillSourceEntityId={editingRelation ? null : entity.id}
        onClose={() => {
          setRelationModalOpen(false);
          setEditingRelation(null);
        }}
        onSave={(payload, editingId) => {
          if (editingId) {
            onUpdateRelation(editingId, payload);
          } else {
            onCreateRelation(payload);
          }
          setRelationModalOpen(false);
          setEditingRelation(null);
        }}
      />

      {/* Delete Relation Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteRelationTarget)}
        title={isEn ? 'Delete relationship?' : "Видалити зв'язок?"}
        description={
          deleteRelationTarget
            ? isEn
              ? `Are you sure you want to delete the relationship "${getRelationDisplayLabel(
                  deleteRelationTarget,
                  schema,
                  entity.id,
                  lang
                )}"? This action cannot be undone.`
              : `Ви впевнені, що хочете видалити зв'язок «${getRelationDisplayLabel(
                  deleteRelationTarget,
                  schema,
                  entity.id,
                  lang
                )}»? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel={isEn ? 'Delete Relationship' : "Видалити зв'язок"}
        danger
        onCancel={() => setDeleteRelationTarget(null)}
        onConfirm={() => {
          if (deleteRelationTarget) {
            onDeleteRelation(deleteRelationTarget.id);
          }
          setDeleteRelationTarget(null);
        }}
      />

      {/* Entity-Scoped Field Changelog Modal (Stage 4) */}
      <ChangelogModal
        open={changelogModalOpen}
        title={
          isEn ? `Changelog: ${entity.name}` : `Історія змін: ${entity.name}`
        }
        entries={changelog}
        schema={schema}
        entities={allEntities}
        chaptersMeta={chaptersMeta}
        scopedTarget={{
          targetType: 'entity',
          targetId: entity.id,
          targetLabel: entity.name,
        }}
        onRollback={onRollbackChangelog}
        onClose={() => setChangelogModalOpen(false)}
        showTechnicalDetails={showTechnicalDetails}
      />
    </aside>
  );
}
