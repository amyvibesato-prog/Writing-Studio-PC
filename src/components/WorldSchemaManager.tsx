import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  FolderTree,
  Layers,
  ListChecks,
  BookMarked,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  WORLD_FIELD_TYPE_ORDER,
  type WorldCategoryDef,
  type WorldEntity,
  type WorldFieldDef,
  type WorldFieldScope,
  type WorldFieldType,
  type WorldRegistryItem,
  type WorldSchema,
  type WorldSubtypeDef,
} from '../types/models';
import {
  getLocalizedCategoryDefLabel,
  getLocalizedSubtypeDefLabel,
  getWorldFieldScopeLabel,
  getWorldFieldTypeLabel,
  useI18n,
} from '../i18n/I18nContext';
import { createId, pluralizeUk } from '../utils/textMetrics';
import {
  flattenSubtypeTree,
  formatIndentedSubtypeLabel,
  generateStableSchemaCode,
  getCategoryLabel,
  getOrderedCategories,
  getSubtypeLabel,
  getValidParentSubtypeCandidates,
  parseSelectOptionsInput,
} from '../utils/worldUtils';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { WorldCategoryIcon } from './Icons';
import { ConfirmModal } from './Modals';
import { OrnateCard } from './OrnateCard';

export type SchemaManagerTab = 'types' | 'fields' | 'registries';
export type RegistrySubTab = 'races' | 'species';

interface WorldSchemaManagerProps {
  open: boolean;
  initialTab?: SchemaManagerTab;
  initialRegistryTab?: RegistrySubTab;
  schema: WorldSchema;
  entities: WorldEntity[];
  onClose: () => void;
  onUpdateSchema: (
    updater: (prev: WorldSchema) => WorldSchema,
    activityMessage?: string
  ) => void;
  onDeleteRegistryItem: (kind: RegistrySubTab, itemId: string) => void;
  showTechnicalDetails?: boolean;
}

export function WorldSchemaManager({
  open,
  initialTab = 'types',
  initialRegistryTab = 'races',
  schema,
  entities,
  onClose,
  onUpdateSchema,
  onDeleteRegistryItem,
  showTechnicalDetails = false,
}: WorldSchemaManagerProps) {
  const { lang, isEn } = useI18n();

  const fieldTypeOptions = useMemo<CustomSelectOption[]>(
    () =>
      WORLD_FIELD_TYPE_ORDER.map((t) => ({
        value: t,
        label: getWorldFieldTypeLabel(t, lang),
      })),
    [lang]
  );

  const fieldScopeOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'shared', label: getWorldFieldScopeLabel('shared', lang) },
      { value: 'category', label: getWorldFieldScopeLabel('category', lang) },
      { value: 'subtype', label: getWorldFieldScopeLabel('subtype', lang) },
    ],
    [lang]
  );

  const [activeTab, setActiveTab] = useState<SchemaManagerTab>(initialTab);
  const [registryTab, setRegistryTab] =
    useState<RegistrySubTab>(initialRegistryTab);

  // Sync requested initial tab when opened
  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setRegistryTab(initialRegistryTab);
    }
  }, [open, initialTab, initialRegistryTab]);

  // Escape key closes modal unless a nested ConfirmModal is open
  const [deleteRegistryTarget, setDeleteRegistryTarget] = useState<{
    kind: RegistrySubTab;
    item: WorldRegistryItem;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteRegistryTarget) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, deleteRegistryTarget]);

  // ============================================================================
  // Tab 1 State: Categories & Multi-Level Subtypes
  // ============================================================================
  const orderedCategories = useMemo(
    () => getOrderedCategories(schema, true),
    [schema]
  );

  const [selectedCategoryCode, setSelectedCategoryCode] = useState<string>(
    () => orderedCategories[2]?.code ?? orderedCategories[0]?.code ?? 'LOCATION'
  );

  useEffect(() => {
    if (!orderedCategories.some((c) => c.code === selectedCategoryCode)) {
      setSelectedCategoryCode(orderedCategories[0]?.code ?? 'LORE');
    }
  }, [orderedCategories, selectedCategoryCode]);

  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [editingCatCode, setEditingCatCode] = useState<string | null>(null);
  const [editingCatLabel, setEditingCatLabel] = useState('');

  const [newSubtypeLabel, setNewSubtypeLabel] = useState('');
  const [newSubtypeParent, setNewSubtypeParent] = useState('');
  const [editingSubtypeCode, setEditingSubtypeCode] = useState<string | null>(
    null
  );
  const [editingSubtypeLabel, setEditingSubtypeLabel] = useState('');
  const [editingSubtypeParent, setEditingSubtypeParent] = useState('');

  // Reset subtype parent draft when switching category
  useEffect(() => {
    setNewSubtypeParent('');
    setEditingSubtypeCode(null);
  }, [selectedCategoryCode]);

  const entityCountByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entities) {
      map[e.categoryCode] = (map[e.categoryCode] ?? 0) + 1;
    }
    return map;
  }, [entities]);

  const entityCountBySubtype = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entities) {
      if (e.subtypeCode) {
        const key = `${e.categoryCode}::${e.subtypeCode}`;
        map[key] = (map[key] ?? 0) + 1;
      }
    }
    return map;
  }, [entities]);

  const selectedCategory =
    orderedCategories.find((c) => c.code === selectedCategoryCode) ??
    orderedCategories[0];

  const flattenedSubtypes = useMemo(
    () => flattenSubtypeTree(selectedCategoryCode, schema.subtypes, true),
    [selectedCategoryCode, schema.subtypes]
  );

  const activeParentOptionsForNewSubtype = useMemo<CustomSelectOption[]>(() => {
    const activeNodes = flattenSubtypeTree(
      selectedCategoryCode,
      schema.subtypes,
      false
    );
    return [
      {
        value: '',
        label: isEn
          ? 'Root subtype (no parent)'
          : 'Кореневий підтип (без батьківського)',
      },
      ...activeNodes.map(({ subtype, depth }) => ({
        value: subtype.code,
        label: formatIndentedSubtypeLabel(
          getLocalizedSubtypeDefLabel(subtype, lang),
          depth
        ),
      })),
    ];
  }, [selectedCategoryCode, schema.subtypes, isEn, lang]);

  const parentOptionsForEditingSubtype = useMemo<CustomSelectOption[]>(() => {
    if (!editingSubtypeCode) return [];
    const candidates = getValidParentSubtypeCandidates(
      selectedCategoryCode,
      editingSubtypeCode,
      schema.subtypes
    );
    const depthByCode = new Map(
      flattenSubtypeTree(selectedCategoryCode, schema.subtypes, true).map(
        (n) => [n.subtype.code, n.depth]
      )
    );
    return [
      {
        value: '',
        label: isEn
          ? 'Root subtype (no parent)'
          : 'Кореневий підтип (без батьківського)',
      },
      ...candidates.map((sub) => ({
        value: sub.code,
        label: formatIndentedSubtypeLabel(
          getLocalizedSubtypeDefLabel(sub, lang),
          depthByCode.get(sub.code) ?? 0
        ),
      })),
    ];
  }, [editingSubtypeCode, selectedCategoryCode, schema.subtypes, isEn, lang]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCategoryLabel.trim();
    if (!label) return;
    const existingCodes = new Set(schema.categories.map((c) => c.code));
    const code = generateStableSchemaCode('CUSTOM', label, existingCodes);
    const maxOrder = schema.categories.reduce(
      (max, c) => Math.max(max, c.order),
      -1
    );
    const created: WorldCategoryDef = {
      code,
      label,
      isSystem: false,
      order: maxOrder + 1,
      archived: false,
    };
    onUpdateSchema(
      (prev) => ({
        ...prev,
        categories: [...prev.categories, created],
      }),
      isEn
        ? `Added custom world category "${label}"`
        : `Додано власну категорію світу «${label}»`
    );
    setNewCategoryLabel('');
    setSelectedCategoryCode(code);
  };

  const handleSaveCategoryRename = (code: string) => {
    const label = editingCatLabel.trim();
    if (!label) return;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.code === code ? { ...c, label } : c
        ),
      }),
      isEn
        ? `Renamed world category to "${label}"`
        : `Перейменовано категорію світу на «${label}»`
    );
    setEditingCatCode(null);
  };

  const handleMoveCategory = (code: string, dir: 'up' | 'down') => {
    const sorted = [...orderedCategories];
    const idx = sorted.findIndex((c) => c.code === code);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const [moved] = sorted.splice(idx, 1);
    sorted.splice(targetIdx, 0, moved);
    const reordered = sorted.map((c, i) => ({ ...c, order: i }));
    onUpdateSchema((prev) => ({ ...prev, categories: reordered }));
  };

  const handleToggleArchiveCategory = (cat: WorldCategoryDef) => {
    if (cat.isSystem) return;
    const nextArchived = !cat.archived;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.code === cat.code ? { ...c, archived: nextArchived } : c
        ),
      }),
      nextArchived
        ? isEn
          ? `Archived world category "${cat.label}"`
          : `Архівовано категорію світу «${cat.label}»`
        : isEn
          ? `Restored world category "${cat.label}"`
          : `Відновлено категорію світу «${cat.label}»`
    );
  };

  const handleAddSubtype = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newSubtypeLabel.trim();
    if (!label) return;
    const catSubtypes = schema.subtypes.filter(
      (s) => s.categoryCode === selectedCategoryCode
    );
    const existingCodes = new Set(catSubtypes.map((s) => s.code));
    const code = generateStableSchemaCode('SUB', label, existingCodes);
    const maxOrder = catSubtypes.reduce((max, s) => Math.max(max, s.order), -1);
    const created: WorldSubtypeDef = {
      code,
      categoryCode: selectedCategoryCode,
      label,
      isSystem: false,
      order: maxOrder + 1,
      parentSubtypeCode: newSubtypeParent || null,
      archived: false,
    };
    const catTitle = getCategoryLabel(selectedCategoryCode, schema, lang);
    onUpdateSchema(
      (prev) => ({
        ...prev,
        subtypes: [...prev.subtypes, created],
      }),
      isEn
        ? `Added subtype "${label}" in category "${catTitle}"`
        : `Додано підтип «${label}» у категорії «${catTitle}»`
    );
    setNewSubtypeLabel('');
    setNewSubtypeParent('');
  };

  const handleSaveSubtypeEdit = (subCode: string) => {
    const label = editingSubtypeLabel.trim();
    if (!label) return;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        subtypes: prev.subtypes.map((s) =>
          s.categoryCode === selectedCategoryCode && s.code === subCode
            ? {
                ...s,
                label,
                parentSubtypeCode: editingSubtypeParent || null,
              }
            : s
        ),
      }),
      isEn ? `Updated subtype "${label}"` : `Оновлено підтип «${label}»`
    );
    setEditingSubtypeCode(null);
  };

  const handleMoveSubtype = (subCode: string, dir: 'up' | 'down') => {
    const catSubs = schema.subtypes
      .filter((s) => s.categoryCode === selectedCategoryCode)
      .sort((a, b) => a.order - b.order);
    const idx = catSubs.findIndex((s) => s.code === subCode);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= catSubs.length) return;
    const [moved] = catSubs.splice(idx, 1);
    catSubs.splice(targetIdx, 0, moved);
    const orderMap = new Map(catSubs.map((s, i) => [s.code, i]));
    onUpdateSchema((prev) => ({
      ...prev,
      subtypes: prev.subtypes.map((s) =>
        s.categoryCode === selectedCategoryCode && orderMap.has(s.code)
          ? { ...s, order: orderMap.get(s.code)! }
          : s
      ),
    }));
  };

  const handleToggleArchiveSubtype = (sub: WorldSubtypeDef) => {
    if (sub.isSystem) return;
    const nextArchived = !sub.archived;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        subtypes: prev.subtypes.map((s) =>
          s.categoryCode === sub.categoryCode && s.code === sub.code
            ? { ...s, archived: nextArchived }
            : s
        ),
      }),
      nextArchived
        ? isEn
          ? `Archived subtype "${sub.label}"`
          : `Архівовано підтип «${sub.label}»`
        : isEn
          ? `Restored subtype "${sub.label}"`
          : `Відновлено підтип «${sub.label}»`
    );
  };

  // ============================================================================
  // Tab 2 State: Custom Fields Builder
  // ============================================================================
  const [fieldScopeFilter, setFieldScopeFilter] = useState<string>('ALL');
  const [fieldFormOpen, setFieldFormOpen] = useState(false);
  const [editingFieldCode, setEditingFieldCode] = useState<string | null>(null);
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<WorldFieldType>('text');
  const [fieldScope, setFieldScope] = useState<WorldFieldScope>('shared');
  const [fieldCategoryCode, setFieldCategoryCode] = useState<string>(
    orderedCategories[0]?.code ?? 'LORE'
  );
  const [fieldSubtypeCode, setFieldSubtypeCode] = useState<string>('');
  const [fieldPlaceholder, setFieldPlaceholder] = useState('');
  const [fieldOptionsDraft, setFieldOptionsDraft] = useState('');

  const fieldFilterOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'ALL', label: isEn ? 'All fields' : 'Усі поля' },
      {
        value: 'SHARED',
        label: isEn ? 'Shared across all entities' : 'Лише спільні для всіх',
      },
      ...orderedCategories.map((c) => ({
        value: `CAT::${c.code}`,
        label: `${isEn ? 'Category' : 'Категорія'}: ${getLocalizedCategoryDefLabel(c, lang)}`,
      })),
    ],
    [orderedCategories, isEn, lang]
  );

  const activeCategorySelectOptions = useMemo<CustomSelectOption[]>(
    () =>
      orderedCategories
        .filter((c) => !c.archived || c.code === fieldCategoryCode)
        .map((c) => {
          const catTitle = getLocalizedCategoryDefLabel(c, lang);
          return {
            value: c.code,
            label: c.archived
              ? `${catTitle} (${isEn ? 'archived' : 'архів'})`
              : catTitle,
          };
        }),
    [orderedCategories, fieldCategoryCode, isEn, lang]
  );

  const fieldSubtypeSelectOptions = useMemo<CustomSelectOption[]>(() => {
    const nodes = flattenSubtypeTree(fieldCategoryCode, schema.subtypes, false);
    return nodes.map(({ subtype, depth }) => ({
      value: subtype.code,
      label: formatIndentedSubtypeLabel(
        getLocalizedSubtypeDefLabel(subtype, lang),
        depth
      ),
    }));
  }, [fieldCategoryCode, schema.subtypes, lang]);

  useEffect(() => {
    if (
      fieldScope === 'subtype' &&
      !fieldSubtypeSelectOptions.some((o) => o.value === fieldSubtypeCode)
    ) {
      setFieldSubtypeCode(fieldSubtypeSelectOptions[0]?.value ?? '');
    }
  }, [fieldScope, fieldSubtypeSelectOptions, fieldSubtypeCode]);

  const filteredFields = useMemo(() => {
    const sorted = [...schema.fields].sort((a, b) => a.order - b.order);
    if (fieldScopeFilter === 'ALL') return sorted;
    if (fieldScopeFilter === 'SHARED') {
      return sorted.filter((f) => f.scope === 'shared');
    }
    if (fieldScopeFilter.startsWith('CAT::')) {
      const catCode = fieldScopeFilter.slice(5);
      return sorted.filter((f) => f.categoryCode === catCode);
    }
    return sorted;
  }, [schema.fields, fieldScopeFilter]);

  const openNewFieldForm = () => {
    setEditingFieldCode(null);
    setFieldLabel('');
    setFieldType('text');
    if (fieldScopeFilter.startsWith('CAT::')) {
      setFieldScope('category');
      setFieldCategoryCode(fieldScopeFilter.slice(5));
    } else {
      setFieldScope('shared');
      setFieldCategoryCode(orderedCategories[0]?.code ?? 'LORE');
    }
    setFieldSubtypeCode('');
    setFieldPlaceholder('');
    setFieldOptionsDraft('');
    setFieldFormOpen(true);
  };

  const openEditFieldForm = (field: WorldFieldDef) => {
    setEditingFieldCode(field.code);
    setFieldLabel(field.label);
    setFieldType(field.type);
    setFieldScope(field.scope);
    setFieldCategoryCode(
      field.categoryCode ?? orderedCategories[0]?.code ?? 'LORE'
    );
    setFieldSubtypeCode(field.subtypeCode ?? '');
    setFieldPlaceholder(field.placeholder ?? '');
    setFieldOptionsDraft((field.options ?? []).join(', '));
    setFieldFormOpen(true);
  };

  const handleSaveField = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = fieldLabel.trim();
    if (!trimmedLabel) return;
    if (fieldScope === 'subtype' && !fieldSubtypeCode) return;

    const options =
      fieldType === 'select' || fieldType === 'multiselect'
        ? parseSelectOptionsInput(fieldOptionsDraft)
        : undefined;

    if (editingFieldCode) {
      onUpdateSchema(
        (prev) => ({
          ...prev,
          fields: prev.fields.map((f) =>
            f.code === editingFieldCode
              ? {
                  ...f,
                  label: trimmedLabel,
                  scope: fieldScope,
                  categoryCode:
                    fieldScope === 'shared' ? null : fieldCategoryCode,
                  subtypeCode:
                    fieldScope === 'subtype' ? fieldSubtypeCode : null,
                  placeholder: fieldPlaceholder.trim() || undefined,
                  options,
                }
              : f
          ),
        }),
        isEn
          ? `Updated entity field "${trimmedLabel}"`
          : `Оновлено поле сутностей «${trimmedLabel}»`
      );
    } else {
      const existingCodes = new Set(schema.fields.map((f) => f.code));
      const code = generateStableSchemaCode('FLD', trimmedLabel, existingCodes);
      const maxOrder = schema.fields.reduce(
        (max, f) => Math.max(max, f.order),
        -1
      );
      const created: WorldFieldDef = {
        code,
        label: trimmedLabel,
        type: fieldType,
        scope: fieldScope,
        categoryCode: fieldScope === 'shared' ? null : fieldCategoryCode,
        subtypeCode: fieldScope === 'subtype' ? fieldSubtypeCode : null,
        options,
        placeholder: fieldPlaceholder.trim() || undefined,
        order: maxOrder + 1,
        archived: false,
      };
      onUpdateSchema(
        (prev) => ({
          ...prev,
          fields: [...prev.fields, created],
        }),
        isEn
          ? `Added entity field "${trimmedLabel}"`
          : `Додано поле сутностей «${trimmedLabel}»`
      );
    }

    setFieldFormOpen(false);
    setEditingFieldCode(null);
  };

  const handleMoveField = (fieldCode: string, dir: 'up' | 'down') => {
    const sorted = [...schema.fields].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((f) => f.code === fieldCode);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const [moved] = sorted.splice(idx, 1);
    sorted.splice(targetIdx, 0, moved);
    const reordered = sorted.map((f, i) => ({ ...f, order: i }));
    onUpdateSchema((prev) => ({ ...prev, fields: reordered }));
  };

  const handleToggleArchiveField = (field: WorldFieldDef) => {
    const nextArchived = !field.archived;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        fields: prev.fields.map((f) =>
          f.code === field.code ? { ...f, archived: nextArchived } : f
        ),
      }),
      nextArchived
        ? isEn
          ? `Archived field "${field.label}"`
          : `Архівовано поле «${field.label}»`
        : isEn
          ? `Restored field "${field.label}"`
          : `Відновлено поле «${field.label}»`
    );
  };

  // ============================================================================
  // Tab 3 State: Registries (Races & Species)
  // ============================================================================
  const [newRegName, setNewRegName] = useState('');
  const [newRegDesc, setNewRegDesc] = useState('');
  const [editingRegId, setEditingRegId] = useState<string | null>(null);
  const [editingRegName, setEditingRegName] = useState('');
  const [editingRegDesc, setEditingRegDesc] = useState('');

  useEffect(() => {
    setEditingRegId(null);
    setNewRegName('');
    setNewRegDesc('');
  }, [registryTab]);

  const activeRegistryItems = schema[registryTab];

  const registryUsageCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of entities) {
      if (e.raceId) {
        counts[`races::${e.raceId}`] = (counts[`races::${e.raceId}`] ?? 0) + 1;
      }
      if (e.speciesId) {
        counts[`species::${e.speciesId}`] =
          (counts[`species::${e.speciesId}`] ?? 0) + 1;
      }
    }
    return counts;
  }, [entities]);

  const handleAddRegistryItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newRegName.trim();
    if (!name) return;
    const existingCodes = new Set(schema[registryTab].map((r) => r.code));
    const prefix = registryTab === 'races' ? 'RACE' : 'SPEC';
    const created: WorldRegistryItem = {
      id: createId(registryTab === 'races' ? 'race' : 'spec'),
      code: generateStableSchemaCode(prefix, name, existingCodes),
      name,
      description: newRegDesc.trim(),
      archived: false,
    };
    const kindLabel = isEn
      ? registryTab === 'races'
        ? 'race / people'
        : 'species / breed'
      : registryTab === 'races'
        ? 'расу / народ'
        : 'вид / породу';
    onUpdateSchema(
      (prev) => ({
        ...prev,
        [registryTab]: [...prev[registryTab], created],
      }),
      isEn
        ? `Added ${kindLabel} "${name}" to registry`
        : `Додано ${kindLabel} «${name}» до довідника`
    );
    setNewRegName('');
    setNewRegDesc('');
  };

  const handleSaveRegistryEdit = (itemId: string) => {
    const name = editingRegName.trim();
    if (!name) return;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        [registryTab]: prev[registryTab].map((item) =>
          item.id === itemId
            ? { ...item, name, description: editingRegDesc.trim() }
            : item
        ),
      }),
      isEn
        ? `Updated registry entry "${name}"`
        : `Оновлено запис довідника «${name}»`
    );
    setEditingRegId(null);
  };

  const handleToggleArchiveRegistry = (item: WorldRegistryItem) => {
    const nextArchived = !item.archived;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        [registryTab]: prev[registryTab].map((r) =>
          r.id === item.id ? { ...r, archived: nextArchived } : r
        ),
      }),
      nextArchived
        ? isEn
          ? `Archived registry entry "${item.name}"`
          : `Архівовано запис довідника «${item.name}»`
        : isEn
          ? `Restored registry entry "${item.name}"`
          : `Відновлено запис довідника «${item.name}»`
    );
  };

  if (!open) return null;

  const deleteTargetUsage = deleteRegistryTarget
    ? registryUsageCount[
        `${deleteRegistryTarget.kind}::${deleteRegistryTarget.item.id}`
      ] ?? 0
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !deleteRegistryTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={
        isEn ? 'World Schema & Registries' : 'Схема світу та довідники'
      }
    >
      <div className="w-full max-w-5xl h-[min(88vh,800px)] flex flex-col">
        <OrnateCard
          className="h-full flex flex-col"
          contentClassName="h-full flex flex-col overflow-hidden"
        >
          {/* Modal Top Header */}
          <div className="px-6 py-4 border-b border-[var(--gold-divider)] flex items-center justify-between gap-4 shrink-0 bg-[var(--bg-sidebar)]/65">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-wide leading-tight">
                {isEn
                  ? 'World Schema & Registries'
                  : 'Схема світу та довідники'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {isEn
                  ? 'Non-destructive management of categories, multi-level subtypes, custom fields, and registries'
                  : 'Недеструктивне керування категоріями, багаторівневими підтипами, полями та довідниками'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={
                isEn ? 'Close schema manager' : 'Закрити менеджер схеми'
              }
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3-Tab Navigation Bar */}
          <div
            role="tablist"
            aria-label={
              isEn ? 'World schema sections' : 'Розділи схеми світу'
            }
            className="px-6 pt-3 pb-0 border-b border-[var(--gold-divider)] flex items-center gap-1 bg-[var(--bg-surface)]/50 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'types'}
              onClick={() => setActiveTab('types')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'types'
                  ? 'border-[var(--gold-primary)] text-[var(--gold-bright)] bg-[var(--bg-active)]/40 rounded-t-md'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>{isEn ? 'Types & Subtypes' : 'Типи і підтипи'}</span>
              <span className="text-xs opacity-75 tabular-nums">
                ({schema.categories.filter((c) => !c.archived).length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fields'}
              onClick={() => setActiveTab('fields')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'fields'
                  ? 'border-[var(--gold-primary)] text-[var(--gold-bright)] bg-[var(--bg-active)]/40 rounded-t-md'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListChecks className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>{isEn ? 'Entity Fields' : 'Поля сутностей'}</span>
              <span className="text-xs opacity-75 tabular-nums">
                ({schema.fields.filter((f) => !f.archived).length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'registries'}
              onClick={() => setActiveTab('registries')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'registries'
                  ? 'border-[var(--gold-primary)] text-[var(--gold-bright)] bg-[var(--bg-active)]/40 rounded-t-md'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookMarked className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>{isEn ? 'Registries' : 'Довідники'}</span>
              <span className="text-xs opacity-75 tabular-nums">
                ({schema.races.length + schema.species.length})
              </span>
            </button>
          </div>

          {/* Active Tab Content */}
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {/* ==================== TAB 1: TYPES & SUBTYPES ==================== */}
            {activeTab === 'types' && (
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--gold-divider)] overflow-hidden">
                {/* Left Column: Root Categories */}
                <div className="flex flex-col min-h-0 overflow-hidden p-5">
                  <div className="mb-3 shrink-0">
                    <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                      {isEn ? 'Root Categories' : 'Кореневі категорії'}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {isEn
                        ? '11 system categories are protected from deletion. Custom categories can be archived without losing data.'
                        : '11 системних категорій захищені від видалення. Власні категорії можна архівувати без втрати даних.'}
                    </p>
                  </div>

                  {/* Add Custom Category Form */}
                  <form
                    onSubmit={handleAddCategory}
                    className="flex items-center gap-2 mb-3.5 shrink-0"
                  >
                    <input
                      type="text"
                      value={newCategoryLabel}
                      onChange={(e) => setNewCategoryLabel(e.target.value)}
                      placeholder={
                        isEn
                          ? 'New category name…'
                          : 'Назва нової категорії…'
                      }
                      className="h-10 box-border flex-1 px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                    />
                    <button
                      type="submit"
                      disabled={!newCategoryLabel.trim()}
                      className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium disabled:opacity-45 hover:brightness-105 transition-all whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? 'Custom Category' : 'Власна категорія'}
                      </span>
                    </button>
                  </form>

                  {/* Category List */}
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                    {orderedCategories.map((cat, idx) => {
                      const isSelected = cat.code === selectedCategoryCode;
                      const isEditing = editingCatCode === cat.code;
                      const count = entityCountByCat[cat.code] ?? 0;
                      const displayCatLabel = getLocalizedCategoryDefLabel(
                        cat,
                        lang
                      );

                      return (
                        <div
                          key={cat.code}
                          onClick={() => {
                            if (!isEditing) setSelectedCategoryCode(cat.code);
                          }}
                          className={`group rounded-lg px-3 py-2.5 border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--bg-active)] border-[var(--gold-primary)]'
                              : 'bg-[var(--bg-inset)]/65 border-[var(--gold-border-soft)] hover:border-[var(--gold-border)]'
                          } ${cat.archived ? 'opacity-65' : ''}`}
                        >
                          {isEditing ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingCatLabel}
                                onChange={(e) =>
                                  setEditingCatLabel(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveCategoryRename(cat.code);
                                  } else if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setEditingCatCode(null);
                                  }
                                }}
                                autoFocus
                                className="flex-1 px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--gold-primary)] text-sm text-[var(--text-primary)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveCategoryRename(cat.code)
                                }
                                title={isEn ? 'Save' : 'Зберегти'}
                                className="p-1.5 rounded text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatCode(null)}
                                title={isEn ? 'Cancel' : 'Скасувати'}
                                className="p-1.5 rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <WorldCategoryIcon
                                  code={cat.code}
                                  className="w-4 h-4 text-[var(--gold-primary)] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                                      {displayCatLabel}
                                    </span>
                                    {cat.isSystem ? (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-[var(--text-muted)]">
                                        {isEn ? 'System' : 'Системна'}
                                      </span>
                                    ) : cat.archived ? (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger-text)]">
                                        {isEn ? 'Archived' : 'Архів'}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5">
                                    {showTechnicalDetails && (
                                      <>
                                        <span className="font-code opacity-80">
                                          {cat.code}
                                        </span>
                                        <span>·</span>
                                      </>
                                    )}
                                    <span className="tabular-nums">
                                      {count}{' '}
                                      {isEn
                                        ? count === 1
                                          ? 'entity'
                                          : 'entities'
                                        : pluralizeUk(
                                            count,
                                            'сутність',
                                            'сутності',
                                            'сутностей'
                                          )}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-0.5 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveCategory(cat.code, 'up')
                                  }
                                  disabled={idx === 0}
                                  title={isEn ? 'Move up' : 'Перемістити вище'}
                                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMoveCategory(cat.code, 'down')
                                  }
                                  disabled={idx === orderedCategories.length - 1}
                                  title={
                                    isEn ? 'Move down' : 'Перемістити нижче'
                                  }
                                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatCode(cat.code);
                                    setEditingCatLabel(displayCatLabel);
                                  }}
                                  title={
                                    isEn
                                      ? 'Rename display name'
                                      : 'Перейменувати відображувану назву'
                                  }
                                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {!cat.isSystem && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleArchiveCategory(cat)
                                    }
                                    title={
                                      cat.archived
                                        ? isEn
                                          ? 'Restore category'
                                          : 'Відновити категорію'
                                        : isEn
                                          ? 'Archive category'
                                          : 'Архівувати категорію'
                                    }
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    {cat.archived ? (
                                      <ArchiveRestore className="w-3.5 h-3.5" />
                                    ) : (
                                      <Archive className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Multi-Level Subtypes for Selected Category */}
                <div className="flex flex-col min-h-0 overflow-hidden p-5">
                  <div className="mb-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <FolderTree className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                      <h3 className="font-display text-xl font-semibold text-[var(--text-primary)] truncate">
                        {isEn ? 'Subtypes' : 'Підтипи'}:{' '}
                        {selectedCategory
                          ? getLocalizedCategoryDefLabel(selectedCategory, lang)
                          : ''}
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {isEn
                        ? 'Multi-level subtypes with cycle protection are supported. Built-in location subtypes are protected from deletion.'
                        : 'Підтримуються багаторівневі підтипи із захистом від циклів. Вбудовані підтипи локацій захищені від видалення.'}
                    </p>
                  </div>

                  {/* Add Subtype Form */}
                  <form
                    onSubmit={handleAddSubtype}
                    className="space-y-2 mb-3.5 p-3 rounded-lg bg-[var(--bg-inset)]/60 border border-[var(--gold-border-soft)] shrink-0"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newSubtypeLabel}
                        onChange={(e) => setNewSubtypeLabel(e.target.value)}
                        placeholder={
                          isEn
                            ? 'New subtype name…'
                            : 'Назва нового підтипу…'
                        }
                        className="h-10 box-border flex-1 px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                      />
                      <button
                        type="submit"
                        disabled={!newSubtypeLabel.trim()}
                        className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium disabled:opacity-45 hover:brightness-105 transition-all whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Add Subtype' : 'Додати підтип'}</span>
                      </button>
                    </div>
                    {activeParentOptionsForNewSubtype.length > 1 && (
                      <CustomSelect
                        value={newSubtypeParent}
                        options={activeParentOptionsForNewSubtype}
                        onChange={setNewSubtypeParent}
                        ariaLabel={
                          isEn ? 'Parent subtype' : 'Батьківський підтип'
                        }
                      />
                    )}
                  </form>

                  {/* Subtype Tree List */}
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                    {flattenedSubtypes.length === 0 ? (
                      <div className="py-10 px-4 text-center rounded-lg border border-dashed border-[var(--gold-border-soft)] text-xs text-[var(--text-muted)]">
                        {isEn
                          ? `Category "${selectedCategory ? getLocalizedCategoryDefLabel(selectedCategory, lang) : ''}" has no subtypes yet. Add the first subtype above.`
                          : `У категорії «${selectedCategory ? getLocalizedCategoryDefLabel(selectedCategory, lang) : ''}» поки немає підтипів. Додайте перший підтип вище.`}
                      </div>
                    ) : (
                      flattenedSubtypes.map(({ subtype, depth }) => {
                        const isEditing = editingSubtypeCode === subtype.code;
                        const usageCount =
                          entityCountBySubtype[
                            `${subtype.categoryCode}::${subtype.code}`
                          ] ?? 0;
                        const displaySubLabel = getLocalizedSubtypeDefLabel(
                          subtype,
                          lang
                        );

                        return (
                          <div
                            key={subtype.code}
                            style={{
                              marginLeft: `${Math.min(depth, 4) * 18}px`,
                            }}
                            className={`rounded-lg px-3 py-2.5 border transition-colors ${
                              subtype.archived
                                ? 'bg-[var(--bg-inset)]/40 border-[var(--gold-border-soft)] opacity-65'
                                : 'bg-[var(--bg-inset)]/80 border-[var(--gold-border-soft)] hover:border-[var(--gold-border)]'
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={editingSubtypeLabel}
                                  onChange={(e) =>
                                    setEditingSubtypeLabel(e.target.value)
                                  }
                                  autoFocus
                                  className="h-9 w-full px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--gold-primary)] text-sm text-[var(--text-primary)] focus:outline-none"
                                />
                                <CustomSelect
                                  value={editingSubtypeParent}
                                  options={parentOptionsForEditingSubtype}
                                  onChange={setEditingSubtypeParent}
                                  ariaLabel={
                                    isEn
                                      ? 'Parent subtype'
                                      : 'Батьківський підтип'
                                  }
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingSubtypeCode(null)}
                                    className="px-3 py-1 rounded text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    {isEn ? 'Cancel' : 'Скасувати'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveSubtypeEdit(subtype.code)
                                    }
                                    className="px-3 py-1 rounded text-xs font-medium bg-[var(--bg-active)] border border-[var(--gold-primary)] text-[var(--gold-bright)]"
                                  >
                                    {isEn ? 'Save' : 'Зберегти'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {depth > 0 && (
                                      <span
                                        aria-hidden="true"
                                        className="text-[var(--gold-primary)]/70 text-xs"
                                      >
                                        ↳
                                      </span>
                                    )}
                                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                                      {displaySubLabel}
                                    </span>
                                    {subtype.isSystem ? (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-[var(--text-muted)]">
                                        {isEn ? 'System' : 'Системний'}
                                      </span>
                                    ) : subtype.archived ? (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger-text)]">
                                        {isEn ? 'Archived' : 'Архів'}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5">
                                    {showTechnicalDetails && (
                                      <>
                                        <span className="font-code opacity-80">
                                          {subtype.code}
                                        </span>
                                        <span>·</span>
                                      </>
                                    )}
                                    <span className="tabular-nums">
                                      {usageCount}{' '}
                                      {isEn
                                        ? usageCount === 1
                                          ? 'entity'
                                          : 'entities'
                                        : pluralizeUk(
                                            usageCount,
                                            'сутність',
                                            'сутності',
                                            'сутностей'
                                          )}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMoveSubtype(subtype.code, 'up')
                                    }
                                    title={isEn ? 'Move up' : 'Вище'}
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMoveSubtype(subtype.code, 'down')
                                    }
                                    title={isEn ? 'Move down' : 'Нижче'}
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSubtypeCode(subtype.code);
                                      setEditingSubtypeLabel(displaySubLabel);
                                      setEditingSubtypeParent(
                                        subtype.parentSubtypeCode ?? ''
                                      );
                                    }}
                                    title={
                                      isEn ? 'Edit subtype' : 'Редагувати підтип'
                                    }
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {!subtype.isSystem && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleArchiveSubtype(subtype)
                                      }
                                      title={
                                        subtype.archived
                                          ? isEn
                                            ? 'Restore subtype'
                                            : 'Відновити підтип'
                                          : isEn
                                            ? 'Archive subtype'
                                            : 'Архівувати підтип'
                                      }
                                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                    >
                                      {subtype.archived ? (
                                        <ArchiveRestore className="w-3.5 h-3.5" />
                                      ) : (
                                        <Archive className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: CUSTOM FIELDS ==================== */}
            {activeTab === 'fields' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-5">
                {/* Top Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
                  <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                    <CustomSelect
                      value={fieldScopeFilter}
                      options={fieldFilterOptions}
                      onChange={setFieldScopeFilter}
                      ariaLabel={
                        isEn
                          ? 'Filter fields by scope'
                          : 'Фільтр полів за областю дії'
                      }
                      className="w-[260px]"
                    />
                    <span className="text-xs text-[var(--text-muted)] hidden sm:inline">
                      {isEn
                        ? 'Archiving a field does not delete values already saved in entities.'
                        : 'Архівування поля не видаляє вже збережені значення у сутностях.'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={openNewFieldForm}
                    className="h-10 inline-flex items-center gap-1.5 px-4 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 transition-all whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isEn ? 'Add Field' : 'Додати поле'}</span>
                  </button>
                </div>

                {/* Create / Edit Field Form */}
                {fieldFormOpen && (
                  <form
                    onSubmit={handleSaveField}
                    className="mb-4 p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border)] space-y-3 shrink-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        {editingFieldCode
                          ? isEn
                            ? 'Edit Field'
                            : 'Редагування поля'
                          : isEn
                            ? 'New Entity Field'
                            : 'Нове поле сутностей'}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setFieldFormOpen(false);
                          setEditingFieldCode(null);
                        }}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                          {isEn ? 'Field Name' : 'Назва поля'}
                        </label>
                        <input
                          type="text"
                          value={fieldLabel}
                          onChange={(e) => setFieldLabel(e.target.value)}
                          placeholder={
                            isEn
                              ? 'e.g. Age, Title, Population…'
                              : 'Напр.: Вік, Титул, Населення…'
                          }
                          required
                          className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                          {isEn ? 'Field Type' : 'Тип поля'}
                        </label>
                        <CustomSelect
                          value={fieldType}
                          options={fieldTypeOptions}
                          disabled={Boolean(editingFieldCode)}
                          onChange={(v) => setFieldType(v as WorldFieldType)}
                          ariaLabel={isEn ? 'Field type' : 'Тип поля'}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                          {isEn ? 'Scope' : 'Область дії'}
                        </label>
                        <CustomSelect
                          value={fieldScope}
                          options={fieldScopeOptions}
                          onChange={(v) => setFieldScope(v as WorldFieldScope)}
                          ariaLabel={isEn ? 'Field scope' : 'Область дії поля'}
                        />
                      </div>
                    </div>

                    {fieldScope !== 'shared' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                            {isEn ? 'Target Category' : 'Цільова категорія'}
                          </label>
                          <CustomSelect
                            value={fieldCategoryCode}
                            options={activeCategorySelectOptions}
                            onChange={setFieldCategoryCode}
                            ariaLabel={
                              isEn
                                ? 'Field target category'
                                : 'Цільова категорія поля'
                            }
                          />
                        </div>

                        {fieldScope === 'subtype' && (
                          <div>
                            <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                              {isEn ? 'Target Subtype' : 'Цільовий підтип'}
                            </label>
                            <CustomSelect
                              value={fieldSubtypeCode}
                              options={fieldSubtypeSelectOptions}
                              placeholder={
                                isEn
                                  ? 'No subtypes in this category'
                                  : 'У цій категорії немає підтипів'
                              }
                              disabled={fieldSubtypeSelectOptions.length === 0}
                              onChange={setFieldSubtypeCode}
                              ariaLabel={
                                isEn
                                  ? 'Field target subtype'
                                  : 'Цільовий підтип поля'
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                          {isEn
                            ? 'Placeholder (optional)'
                            : 'Підказка (необов’язково)'}
                        </label>
                        <input
                          type="text"
                          value={fieldPlaceholder}
                          onChange={(e) => setFieldPlaceholder(e.target.value)}
                          placeholder={
                            isEn
                              ? 'e.g. Enter value…'
                              : 'Напр.: Введіть значення…'
                          }
                          className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)]"
                        />
                      </div>

                      {(fieldType === 'select' ||
                        fieldType === 'multiselect') && (
                        <div>
                          <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1">
                            {isEn
                              ? 'List options (comma-separated)'
                              : 'Варіанти списку (через кому)'}
                          </label>
                          <input
                            type="text"
                            value={fieldOptionsDraft}
                            onChange={(e) =>
                              setFieldOptionsDraft(e.target.value)
                            }
                            placeholder={
                              isEn
                                ? 'e.g. Low, Medium, High'
                                : 'Напр.: Низький, Середній, Високий'
                            }
                            className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setFieldFormOpen(false);
                          setEditingFieldCode(null);
                        }}
                        className="px-3.5 py-2 rounded-lg border border-[var(--gold-border-soft)] text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                      >
                        {isEn ? 'Cancel' : 'Скасувати'}
                      </button>
                      <button
                        type="submit"
                        disabled={
                          !fieldLabel.trim() ||
                          (fieldScope === 'subtype' && !fieldSubtypeCode)
                        }
                        className="px-4 py-2 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium disabled:opacity-45"
                      >
                        {editingFieldCode
                          ? isEn
                            ? 'Save Field'
                            : 'Зберегти поле'
                          : isEn
                            ? 'Create Field'
                            : 'Створити поле'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Fields List */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {filteredFields.length === 0 ? (
                    <div className="py-12 px-6 text-center rounded-lg border border-dashed border-[var(--gold-border-soft)]">
                      <p className="font-display text-xl text-[var(--text-primary)]">
                        {isEn
                          ? 'No custom fields yet'
                          : 'Додаткових полів ще немає'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                        {isEn
                          ? 'Create typed fields (text, number, checkbox, select, multi-select, date/era) for all entities, a specific category, or a subtype.'
                          : 'Створіть типізовані поля (текст, число, прапорець, список, мультивибір, дата/епоха) для всіх сутностей, окремої категорії чи підтипу.'}
                      </p>
                    </div>
                  ) : (
                    filteredFields.map((field, idx) => {
                      const scopeDesc =
                        field.scope === 'shared'
                          ? isEn
                            ? 'Shared across all'
                            : 'Спільне для всіх'
                          : field.scope === 'category'
                            ? `${isEn ? 'Category' : 'Категорія'}: ${getCategoryLabel(
                                field.categoryCode ?? '',
                                schema,
                                lang
                              )}`
                            : `${isEn ? 'Subtype' : 'Підтип'}: ${getCategoryLabel(
                                field.categoryCode ?? '',
                                schema,
                                lang
                              )} › ${
                                getSubtypeLabel(
                                  field.subtypeCode,
                                  schema,
                                  field.categoryCode ?? undefined,
                                  lang
                                ) ?? field.subtypeCode
                              }`;

                      return (
                        <div
                          key={field.code}
                          className={`rounded-lg px-4 py-3 border flex items-center justify-between gap-3 ${
                            field.archived
                              ? 'bg-[var(--bg-inset)]/45 border-[var(--gold-border-soft)] opacity-65'
                              : 'bg-[var(--bg-inset)]/80 border-[var(--gold-border-soft)] hover:border-[var(--gold-border)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-[var(--text-primary)]">
                                {field.label}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--bg-active)] border border-[var(--gold-border-soft)] text-[var(--gold-bright)]">
                                {getWorldFieldTypeLabel(field.type, lang)}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-[var(--text-secondary)]">
                                {scopeDesc}
                              </span>
                              {field.archived && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger-text)]">
                                  {isEn ? 'Archived' : 'Архів'}
                                </span>
                              )}
                            </div>
                            {(showTechnicalDetails ||
                              (field.options && field.options.length > 0)) && (
                              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-1 flex-wrap">
                                {showTechnicalDetails && (
                                  <span className="font-code opacity-80">
                                    {field.code}
                                  </span>
                                )}
                                {field.options && field.options.length > 0 && (
                                  <>
                                    {showTechnicalDetails && <span>·</span>}
                                    <span className="truncate max-w-md">
                                      {isEn ? 'Options:' : 'Варіанти:'}{' '}
                                      {field.options.join(', ')}
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveField(field.code, 'up')}
                              disabled={idx === 0}
                              title={isEn ? 'Move up' : 'Вище'}
                              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleMoveField(field.code, 'down')
                              }
                              disabled={idx === filteredFields.length - 1}
                              title={isEn ? 'Move down' : 'Нижче'}
                              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditFieldForm(field)}
                              title={
                                isEn ? 'Edit field' : 'Редагувати поле'
                              }
                              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleArchiveField(field)}
                              title={
                                field.archived
                                  ? isEn
                                    ? 'Restore field'
                                    : 'Відновити поле'
                                  : isEn
                                    ? 'Archive field'
                                    : 'Архівувати поле'
                              }
                              className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              {field.archived ? (
                                <ArchiveRestore className="w-3.5 h-3.5" />
                              ) : (
                                <Archive className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 3: REGISTRIES ==================== */}
            {activeTab === 'registries' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-5">
                {/* Sub-tabs: Races vs Species */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
                  <div
                    role="group"
                    aria-label={isEn ? 'Select registry' : 'Вибір довідника'}
                    className="h-10 box-border inline-flex items-center p-1 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)]"
                  >
                    <button
                      type="button"
                      onClick={() => setRegistryTab('races')}
                      className={`h-full inline-flex items-center gap-1.5 px-3.5 rounded-md text-xs transition-colors ${
                        registryTab === 'races'
                          ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{isEn ? 'Races / Peoples' : 'Раси / народи'}</span>
                      <span className="opacity-75 tabular-nums">
                        ({schema.races.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegistryTab('species')}
                      className={`h-full inline-flex items-center gap-1.5 px-3.5 rounded-md text-xs transition-colors ${
                        registryTab === 'species'
                          ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{isEn ? 'Species / Breeds' : 'Види / породи'}</span>
                      <span className="opacity-75 tabular-nums">
                        ({schema.species.length})
                      </span>
                    </button>
                  </div>

                  <span className="text-xs text-[var(--text-muted)]">
                    {registryTab === 'races'
                      ? isEn
                        ? 'Used in "Characters" category cards'
                        : 'Використовується у картках категорії «Персонажі»'
                      : isEn
                        ? 'Used in "Creatures" category cards'
                        : 'Використовується у картках категорії «Створіння»'}
                  </span>
                </div>

                {/* Add Registry Item Form */}
                <form
                  onSubmit={handleAddRegistryItem}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2.5 mb-4 p-3 rounded-lg bg-[var(--bg-inset)]/65 border border-[var(--gold-border-soft)] shrink-0"
                >
                  <input
                    type="text"
                    value={newRegName}
                    onChange={(e) => setNewRegName(e.target.value)}
                    placeholder={
                      registryTab === 'races'
                        ? isEn
                          ? 'Race or people name…'
                          : 'Назва раси або народу…'
                        : isEn
                          ? 'Species or breed name…'
                          : 'Назва виду або породи…'
                    }
                    className="h-10 box-border px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                  />
                  <input
                    type="text"
                    value={newRegDesc}
                    onChange={(e) => setNewRegDesc(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Brief description (optional)…'
                        : 'Короткий опис (необов’язково)…'
                    }
                    className="h-10 box-border px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70"
                  />
                  <button
                    type="submit"
                    disabled={!newRegName.trim()}
                    className="h-10 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium disabled:opacity-45 hover:brightness-105 transition-all whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add' : 'Додати'}</span>
                  </button>
                </form>

                {/* Registry List */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {activeRegistryItems.length === 0 ? (
                    <div className="py-12 px-6 text-center rounded-lg border border-dashed border-[var(--gold-border-soft)]">
                      <p className="font-display text-xl text-[var(--text-primary)]">
                        {registryTab === 'races'
                          ? isEn
                            ? 'Races & Peoples registry is empty'
                            : 'Довідник рас і народів порожній'
                          : isEn
                            ? 'Species & Breeds registry is empty'
                            : 'Довідник видів і порід порожній'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                        {registryTab === 'races'
                          ? isEn
                            ? 'Add peoples, races, or origins of your world — they will become selectable in character cards.'
                            : 'Додайте народи, раси чи походження вашого світу — вони стануть доступними для вибору в картках персонажів.'
                          : isEn
                            ? 'Add species, classes, or breeds of creatures — they will become selectable in creature cards.'
                            : 'Додайте види, класи або породи істот — вони стануть доступними для вибору в картках створінь.'}
                      </p>
                    </div>
                  ) : (
                    activeRegistryItems.map((item) => {
                      const isEditing = editingRegId === item.id;
                      const usage =
                        registryUsageCount[`${registryTab}::${item.id}`] ?? 0;

                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg px-4 py-3 border ${
                            item.archived
                              ? 'bg-[var(--bg-inset)]/45 border-[var(--gold-border-soft)] opacity-65'
                              : 'bg-[var(--bg-inset)]/80 border-[var(--gold-border-soft)] hover:border-[var(--gold-border)]'
                          }`}
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={editingRegName}
                                  onChange={(e) =>
                                    setEditingRegName(e.target.value)
                                  }
                                  autoFocus
                                  className="h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--gold-primary)] text-sm text-[var(--text-primary)] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={editingRegDesc}
                                  onChange={(e) =>
                                    setEditingRegDesc(e.target.value)
                                  }
                                  placeholder={
                                    isEn
                                      ? 'Brief description…'
                                      : 'Короткий опис…'
                                  }
                                  className="h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] text-sm text-[var(--text-primary)] focus:outline-none"
                                />
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingRegId(null)}
                                  className="px-3 py-1 rounded text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                                >
                                  {isEn ? 'Cancel' : 'Скасувати'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveRegistryEdit(item.id)
                                  }
                                  className="px-3 py-1 rounded text-xs font-medium bg-[var(--bg-active)] border border-[var(--gold-primary)] text-[var(--gold-bright)]"
                                >
                                  {isEn ? 'Save' : 'Зберегти'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium text-[var(--text-primary)]">
                                    {item.name}
                                  </span>
                                  {item.archived && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger-text)]">
                                      {isEn ? 'Archived' : 'Архів'}
                                    </span>
                                  )}
                                  {showTechnicalDetails && (
                                    <span className="text-[11px] font-code text-[var(--text-muted)] opacity-80">
                                      {item.code}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                    {showTechnicalDetails ? '· ' : ''}
                                    {usage}{' '}
                                    {isEn
                                      ? usage === 1
                                        ? 'entity'
                                        : 'entities'
                                      : pluralizeUk(
                                          usage,
                                          'сутність',
                                          'сутності',
                                          'сутностей'
                                        )}
                                  </span>
                                </div>
                                {item.description && (
                                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                                    {item.description}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRegId(item.id);
                                    setEditingRegName(item.name);
                                    setEditingRegDesc(item.description);
                                  }}
                                  title={isEn ? 'Edit' : 'Редагувати'}
                                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleArchiveRegistry(item)
                                  }
                                  title={
                                    item.archived
                                      ? isEn
                                        ? 'Restore'
                                        : 'Відновити'
                                      : isEn
                                        ? 'Archive (hide for new entities)'
                                        : 'Архівувати (сховати для нових сутностей)'
                                  }
                                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]"
                                >
                                  {item.archived ? (
                                    <ArchiveRestore className="w-3.5 h-3.5" />
                                  ) : (
                                    <Archive className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteRegistryTarget({
                                      kind: registryTab,
                                      item,
                                    })
                                  }
                                  title={
                                    isEn
                                      ? 'Delete from registry'
                                      : 'Видалити з довідника'
                                  }
                                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </OrnateCard>
      </div>

      {/* Confirm Registry Item Deletion */}
      <ConfirmModal
        open={Boolean(deleteRegistryTarget)}
        title={
          isEn
            ? 'Delete entry from registry?'
            : 'Видалити запис із довідника?'
        }
        description={
          deleteRegistryTarget
            ? deleteTargetUsage > 0
              ? isEn
                ? `Entry "${deleteRegistryTarget.item.name}" is used in ${deleteTargetUsage} ${
                    deleteTargetUsage === 1 ? 'entity' : 'entities'
                  }. Deleting it will clear the reference in those entities (or you can archive it instead). Proceed with deletion?`
                : `Запис «${deleteRegistryTarget.item.name}» використовується у ${deleteTargetUsage} ${pluralizeUk(
                    deleteTargetUsage,
                    'сутності',
                    'сутностях',
                    'сутностях'
                  )}. Після видалення посилання в цих сутностях буде очищено (або ви можете скористатися архівуванням). Продовжити видалення?`
              : isEn
                ? `Are you sure you want to permanently delete "${deleteRegistryTarget.item.name}" from the registry?`
                : `Ви впевнені, що хочете остаточно видалити «${deleteRegistryTarget.item.name}» із довідника?`
            : ''
        }
        confirmLabel={isEn ? 'Delete' : 'Видалити'}
        danger
        onCancel={() => setDeleteRegistryTarget(null)}
        onConfirm={() => {
          if (deleteRegistryTarget) {
            onDeleteRegistryItem(
              deleteRegistryTarget.kind,
              deleteRegistryTarget.item.id
            );
          }
          setDeleteRegistryTarget(null);
        }}
      />
    </div>
  );
}
