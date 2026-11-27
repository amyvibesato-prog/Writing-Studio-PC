import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Edit3,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  type RelationDirection,
  type RelationTypeDef,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  getLocalizedCategoryDefLabel,
  getLocalizedRelationTypeDefLabel,
  getLocalizedRelationTypeReverseLabel,
  useI18n,
} from '../i18n/I18nContext';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { InterlockingRingsIcon } from './Icons';
import { OrnateCard } from './OrnateCard';
import {
  generateStableSchemaCode,
  getCategoryLabel,
  getOrderedCategories,
} from '../utils/worldUtils';
import { pluralizeUk } from '../utils/textMetrics';

interface RelationTypesModalProps {
  open: boolean;
  schema: WorldSchema;
  relations: WorldRelation[];
  onClose: () => void;
  onUpdateSchema: (
    updater: (prev: WorldSchema) => WorldSchema,
    activityMessage?: string
  ) => void;
}

export function RelationTypesModal({
  open,
  schema,
  relations,
  onClose,
  onUpdateSchema,
}: RelationTypesModalProps) {
  const { lang, isEn } = useI18n();

  const directionOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: 'directed',
        label: isEn ? 'Directed (A → B)' : 'Спрямований (А → Б)',
      },
      {
        value: 'bidirectional',
        label: isEn ? 'Bidirectional (A ↔ B)' : 'Двосторонній (А ↔ Б)',
      },
    ],
    [isEn]
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [reverseLabelDraft, setReverseLabelDraft] = useState('');
  const [directionDraft, setDirectionDraft] =
    useState<RelationDirection>('directed');
  const [allowedSources, setAllowedSources] = useState<string[]>([]);
  const [allowedTargets, setAllowedTargets] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) {
      setFormOpen(false);
      setEditingCode(null);
      setFormError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (formOpen) {
          setFormOpen(false);
          setEditingCode(null);
          setFormError('');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, formOpen, onClose]);

  const activeCategories = useMemo(
    () => getOrderedCategories(schema, false),
    [schema]
  );

  const relationCountsByType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const rel of relations) {
      counts[rel.relationTypeCode] = (counts[rel.relationTypeCode] ?? 0) + 1;
    }
    return counts;
  }, [relations]);

  if (!open) return null;

  const systemTypes = schema.relationTypes.filter((rt) => rt.isSystem);
  const customTypes = schema.relationTypes.filter((rt) => !rt.isSystem);

  const openCreateForm = () => {
    setEditingCode(null);
    setLabelDraft('');
    setReverseLabelDraft('');
    setDirectionDraft('directed');
    setAllowedSources([]);
    setAllowedTargets([]);
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (rt: RelationTypeDef) => {
    if (rt.isSystem) return;
    setEditingCode(rt.code);
    setLabelDraft(rt.label);
    setReverseLabelDraft(rt.reverseLabel ?? '');
    setDirectionDraft(rt.direction);
    setAllowedSources([...rt.allowedSourceCategories]);
    setAllowedTargets([...rt.allowedTargetCategories]);
    setFormError('');
    setFormOpen(true);
  };

  const toggleCategoryChip = (
    code: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter(
      list.includes(code) ? list.filter((c) => c !== code) : [...list, code]
    );
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const label = labelDraft.trim();
    if (!label) {
      setFormError(
        isEn
          ? 'Enter a relationship type name.'
          : 'Введіть назву типу зв’язку.'
      );
      return;
    }

    const reverseLabel =
      directionDraft === 'directed' && reverseLabelDraft.trim()
        ? reverseLabelDraft.trim()
        : undefined;

    if (editingCode) {
      onUpdateSchema(
        (prev) => ({
          ...prev,
          relationTypes: prev.relationTypes.map((rt) =>
            rt.code === editingCode && !rt.isSystem
              ? {
                  ...rt,
                  label,
                  reverseLabel,
                  direction: directionDraft,
                  allowedSourceCategories: [...allowedSources],
                  allowedTargetCategories: [...allowedTargets],
                }
              : rt
          ),
        }),
        isEn
          ? `Updated relationship type "${label}"`
          : `Оновлено тип зв'язку «${label}»`
      );
    } else {
      const existingCodes = new Set(schema.relationTypes.map((rt) => rt.code));
      const newCode = generateStableSchemaCode('REL', label, existingCodes);
      const newType: RelationTypeDef = {
        code: newCode,
        label,
        reverseLabel,
        direction: directionDraft,
        allowedSourceCategories: [...allowedSources],
        allowedTargetCategories: [...allowedTargets],
        isSystem: false,
        archived: false,
      };
      onUpdateSchema(
        (prev) => ({
          ...prev,
          relationTypes: [...prev.relationTypes, newType],
        }),
        isEn
          ? `Added relationship type "${label}"`
          : `Додано тип зв'язку «${label}»`
      );
    }

    setFormOpen(false);
    setEditingCode(null);
    setFormError('');
  };

  const handleToggleArchive = (rt: RelationTypeDef) => {
    if (rt.isSystem) return;
    const nextArchived = !rt.archived;
    onUpdateSchema(
      (prev) => ({
        ...prev,
        relationTypes: prev.relationTypes.map((item) =>
          item.code === rt.code && !item.isSystem
            ? { ...item, archived: nextArchived }
            : item
        ),
      }),
      nextArchived
        ? isEn
          ? `Archived relationship type "${rt.label}"`
          : `Архівовано тип зв'язку «${rt.label}»`
        : isEn
          ? `Restored relationship type "${rt.label}"`
          : `Відновлено тип зв'язку «${rt.label}»`
    );
  };

  const formatCategoryRestriction = (codes: string[]) => {
    if (codes.length === 0) {
      return isEn ? 'Any category' : 'Будь-яка категорія';
    }
    return codes.map((c) => getCategoryLabel(c, schema, lang)).join(', ');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isEn ? 'World Relationship Types' : "Типи зв'язків світу"
        }
        className="w-full max-w-3xl max-h-[88vh] flex flex-col"
      >
        <OrnateCard
          className="flex flex-col max-h-[88vh]"
          contentClassName="flex flex-col max-h-[88vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-[var(--gold-divider)] flex items-center justify-between gap-4 shrink-0 bg-[var(--bg-sidebar)]/60">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
                <InterlockingRingsIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight truncate">
                  {isEn ? 'Relationship Types' : "Типи зв'язків"}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {isEn
                    ? 'System and custom relationship types with category constraints for source and target entities'
                    : 'Системні й власні типи з обмеженнями категорій для вихідної та цільової сутностей'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!formOpen && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 transition-all whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'New Relationship Type' : "Новий тип зв'язку"}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={isEn ? 'Close' : 'Закрити'}
                className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Inline Create / Edit Form */}
            {formOpen && (
              <form
                onSubmit={handleSaveForm}
                className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border)] space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                    {editingCode
                      ? isEn
                        ? 'Edit Custom Relationship Type'
                        : "Редагувати власний тип зв'язку"
                      : isEn
                        ? 'New Relationship Type'
                        : "Новий тип зв'язку"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingCode(null);
                      setFormError('');
                    }}
                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label={isEn ? 'Cancel form' : 'Скасувати форму'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="rel-type-label"
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {isEn ? 'Relationship Name *' : "Назва зв'язку *"}
                    </label>
                    <input
                      id="rel-type-label"
                      type="text"
                      value={labelDraft}
                      onChange={(e) => {
                        setLabelDraft(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder={
                        isEn
                          ? 'e.g. Sworn Debtor'
                          : 'Напр.: Заклятий боржник'
                      }
                      className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="rel-type-direction"
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {isEn ? 'Direction' : 'Напрямок'}
                    </label>
                    <CustomSelect
                      id="rel-type-direction"
                      value={directionDraft}
                      options={directionOptions}
                      ariaLabel={
                        isEn
                          ? 'Relationship type direction'
                          : "Напрямок типу зв'язку"
                      }
                      onChange={(val) =>
                        setDirectionDraft(val as RelationDirection)
                      }
                    />
                  </div>
                </div>

                {directionDraft === 'directed' && (
                  <div>
                    <label
                      htmlFor="rel-type-reverse-label"
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {isEn
                        ? 'Reverse Label (when viewed from target entity, optional)'
                        : "Зворотна назва (коли переглядається з цільової сутності, необов'язково)"}
                    </label>
                    <input
                      id="rel-type-reverse-label"
                      type="text"
                      value={reverseLabelDraft}
                      onChange={(e) => setReverseLabelDraft(e.target.value)}
                      placeholder={
                        isEn ? 'e.g. Creditor to' : 'Напр.: Кредитор для'
                      }
                      className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)]"
                    />
                  </div>
                )}

                {/* Allowed Source Categories */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {isEn
                        ? 'Allowed Source Categories (if none selected — any)'
                        : 'Дозволені вихідні категорії (якщо не обрано — будь-яка)'}
                    </span>
                    {allowedSources.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAllowedSources([])}
                        className="text-[11px] text-[var(--gold-primary)] hover:underline"
                      >
                        {isEn ? 'All categories' : 'Усі категорії'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCategories.map((cat) => {
                      const active = allowedSources.includes(cat.code);
                      return (
                        <button
                          key={cat.code}
                          type="button"
                          onClick={() =>
                            toggleCategoryChip(
                              cat.code,
                              allowedSources,
                              setAllowedSources
                            )
                          }
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                            active
                              ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] font-medium'
                              : 'bg-[var(--bg-surface)] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {active && (
                            <Check className="w-3 h-3 text-[var(--gold-primary)]" />
                          )}
                          <span>{getLocalizedCategoryDefLabel(cat, lang)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Allowed Target Categories */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {isEn
                        ? 'Allowed Target Categories (if none selected — any)'
                        : 'Дозволені цільові категорії (якщо не обрано — будь-яка)'}
                    </span>
                    {allowedTargets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAllowedTargets([])}
                        className="text-[11px] text-[var(--gold-primary)] hover:underline"
                      >
                        {isEn ? 'All categories' : 'Усі категорії'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCategories.map((cat) => {
                      const active = allowedTargets.includes(cat.code);
                      return (
                        <button
                          key={cat.code}
                          type="button"
                          onClick={() =>
                            toggleCategoryChip(
                              cat.code,
                              allowedTargets,
                              setAllowedTargets
                            )
                          }
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                            active
                              ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] font-medium'
                              : 'bg-[var(--bg-surface)] border-[var(--gold-border-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {active && (
                            <Check className="w-3 h-3 text-[var(--gold-primary)]" />
                          )}
                          <span>{getLocalizedCategoryDefLabel(cat, lang)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {formError && (
                  <p className="text-xs text-[var(--danger-text)]">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--gold-divider)]/70">
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingCode(null);
                      setFormError('');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[var(--gold-border-soft)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    {isEn ? 'Cancel' : 'Скасувати'}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 transition-all"
                  >
                    {editingCode
                      ? isEn
                        ? 'Save Changes'
                        : 'Зберегти зміни'
                      : isEn
                        ? 'Create Type'
                        : 'Створити тип'}
                  </button>
                </div>
              </form>
            )}

            {/* Custom Relation Types */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  {isEn
                    ? `Custom Relationship Types (${customTypes.length})`
                    : `Власні типи зв'язків (${customTypes.length})`}
                </h3>
              </div>

              {customTypes.length === 0 ? (
                <div className="px-4 py-4 rounded-lg bg-[var(--bg-inset)]/60 border border-[var(--gold-border-soft)] text-xs text-[var(--text-muted)]">
                  {isEn
                    ? 'No custom relationship types yet. Click "+ New Relationship Type" to create a custom type with arbitrary category constraints.'
                    : "Власних типів зв'язків ще немає. Натисніть «+ Новий тип зв'язку», щоб створити власний тип із довільними обмеженнями категорій."}
                </div>
              ) : (
                <div className="divide-y divide-[var(--gold-divider)]/70 rounded-lg border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] overflow-hidden">
                  {customTypes.map((rt) => {
                    const usageCount = relationCountsByType[rt.code] ?? 0;
                    return (
                      <div
                        key={rt.code}
                        className={`px-4 py-3 flex items-start justify-between gap-3 ${
                          rt.archived ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-sm text-[var(--text-primary)]">
                              {rt.label}
                            </span>
                            {rt.reverseLabel && (
                              <span className="text-xs text-[var(--text-muted)]">
                                / {rt.reverseLabel}
                              </span>
                            )}
                            <span className="text-xs text-[var(--gold-primary)] inline-flex items-center gap-1">
                              {rt.direction === 'bidirectional' ? (
                                <ArrowLeftRight className="w-3 h-3" />
                              ) : (
                                <ArrowRight className="w-3 h-3" />
                              )}
                              <span>
                                {rt.direction === 'bidirectional'
                                  ? isEn
                                    ? 'Bidirectional'
                                    : 'Двосторонній'
                                  : isEn
                                    ? 'Directed'
                                    : 'Спрямований'}
                              </span>
                            </span>
                            {rt.archived && (
                              <span className="text-[11px] text-[var(--text-muted)] italic">
                                · {isEn ? 'Archived' : 'Архівний'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
                            <span>
                              {formatCategoryRestriction(
                                rt.allowedSourceCategories
                              )}
                            </span>
                            <span aria-hidden="true">
                              {rt.direction === 'bidirectional' ? '↔' : '→'}
                            </span>
                            <span>
                              {formatCategoryRestriction(
                                rt.allowedTargetCategories
                              )}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {usageCount}{' '}
                              {isEn
                                ? usageCount === 1
                                  ? 'relationship'
                                  : 'relationships'
                                : pluralizeUk(
                                    usageCount,
                                    "зв'язок",
                                    "зв'язки",
                                    "зв'язків"
                                  )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(rt)}
                            title={
                              isEn
                                ? 'Edit relationship type'
                                : "Редагувати тип зв'язку"
                            }
                            aria-label={
                              isEn
                                ? 'Edit relationship type'
                                : "Редагувати тип зв'язку"
                            }
                            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(rt)}
                            title={
                              rt.archived
                                ? isEn
                                  ? 'Restore relationship type'
                                  : "Відновити тип зв'язку"
                                : isEn
                                  ? 'Archive relationship type (existing relationships will be preserved)'
                                  : "Архівувати тип зв'язку (існуючі зв'язки збережуться)"
                            }
                            aria-label={
                              rt.archived
                                ? isEn
                                  ? 'Restore relationship type'
                                  : "Відновити тип зв'язку"
                                : isEn
                                  ? 'Archive relationship type'
                                  : "Архівувати тип зв'язку"
                            }
                            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                          >
                            {rt.archived ? (
                              <ArchiveRestore className="w-4 h-4" />
                            ) : (
                              <Archive className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Built-in System Relation Types */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--gold-primary)]" />
                <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  {isEn
                    ? `System Relationship Types (${systemTypes.length})`
                    : `Системні типи зв'язків (${systemTypes.length})`}
                </h3>
              </div>

              <div className="divide-y divide-[var(--gold-divider)]/70 rounded-lg border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] overflow-hidden">
                {systemTypes.map((rt) => {
                  const usageCount = relationCountsByType[rt.code] ?? 0;
                  const localizedLabel = getLocalizedRelationTypeDefLabel(rt, lang);
                  const localizedReverse = getLocalizedRelationTypeReverseLabel(
                    rt,
                    lang
                  );
                  return (
                    <div
                      key={rt.code}
                      className="px-4 py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm text-[var(--text-primary)]">
                            {localizedLabel}
                          </span>
                          {localizedReverse && (
                            <span className="text-xs text-[var(--text-muted)]">
                              / {localizedReverse}
                            </span>
                          )}
                          <span className="text-xs text-[var(--gold-primary)] inline-flex items-center gap-1">
                            {rt.direction === 'bidirectional' ? (
                              <ArrowLeftRight className="w-3 h-3" />
                            ) : (
                              <ArrowRight className="w-3 h-3" />
                            )}
                            <span>
                              {rt.direction === 'bidirectional'
                                ? isEn
                                  ? 'Bidirectional'
                                  : 'Двосторонній'
                                : isEn
                                  ? 'Directed'
                                  : 'Спрямований'}
                            </span>
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
                          <span>
                            {formatCategoryRestriction(
                              rt.allowedSourceCategories
                            )}
                          </span>
                          <span aria-hidden="true">
                            {rt.direction === 'bidirectional' ? '↔' : '→'}
                          </span>
                          <span>
                            {formatCategoryRestriction(
                              rt.allowedTargetCategories
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {usageCount}{' '}
                            {isEn
                              ? usageCount === 1
                                ? 'relationship'
                                : 'relationships'
                              : pluralizeUk(
                                  usageCount,
                                  "зв'язок",
                                  "зв'язки",
                                  "зв'язків"
                                )}
                          </span>
                        </div>
                      </div>

                      <span className="text-[11px] text-[var(--text-muted)] shrink-0 pt-0.5">
                        {isEn ? 'System' : 'Системний'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </OrnateCard>
      </div>
    </div>
  );
}
