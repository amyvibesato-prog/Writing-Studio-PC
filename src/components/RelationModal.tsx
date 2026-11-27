import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_PERSPECTIVE_ORDER,
  type ChapterMeta,
  type KnowledgePerspective,
  type RelationDirection,
  type RelationHistoryEntry,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import {
  getKnowledgePerspectiveLabel,
  getLocalizedRelationTypeDefLabel,
  useI18n,
} from '../i18n/I18nContext';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { InterlockingRingsIcon } from './Icons';
import { OrnateCard } from './OrnateCard';
import {
  createId,
  formatDateShortUk,
  formatRelativeDateTimeUk,
} from '../utils/textMetrics';
import {
  getCategoryLabel,
  getOrderedRelationTypes,
  getRelationTypeDef,
  getValidSourceEntitiesForRelationType,
  getValidTargetEntitiesForRelationType,
} from '../utils/worldUtils';

export interface RelationFormPayload {
  sourceEntityId: string;
  targetEntityId: string;
  relationTypeCode: string;
  direction: RelationDirection;
  labelOverride?: string;
  description: string;
  sourceChapterId?: string | null;
  sourceQuote?: string;
  knowledgePerspectives: KnowledgePerspective[];
  history: RelationHistoryEntry[];
}

interface RelationModalProps {
  open: boolean;
  schema: WorldSchema;
  entities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  initialRelation?: WorldRelation | null;
  prefillSourceEntityId?: string | null;
  prefillChapterId?: string | null;
  onClose: () => void;
  onSave: (payload: RelationFormPayload, editingRelationId?: string) => void;
  onOpenRelationTypes?: () => void;
}

export function RelationModal({
  open,
  schema,
  entities,
  chaptersMeta,
  initialRelation,
  prefillSourceEntityId,
  prefillChapterId,
  onClose,
  onSave,
  onOpenRelationTypes,
}: RelationModalProps) {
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
  const availableTypes = useMemo(() => {
    const active = getOrderedRelationTypes(schema, false);
    if (
      initialRelation &&
      !active.some((rt) => rt.code === initialRelation.relationTypeCode)
    ) {
      const archived = getRelationTypeDef(
        initialRelation.relationTypeCode,
        schema
      );
      return archived ? [...active, archived] : active;
    }
    return active;
  }, [schema, initialRelation]);

  const [relationTypeCode, setRelationTypeCode] = useState<string>('ALLY');
  const [direction, setDirection] = useState<RelationDirection>('bidirectional');
  const [sourceEntityId, setSourceEntityId] = useState<string>('');
  const [targetEntityId, setTargetEntityId] = useState<string>('');
  const [labelOverride, setLabelOverride] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [sourceChapterId, setSourceChapterId] = useState<string>('');
  const [sourceQuote, setSourceQuote] = useState<string>('');
  const [knowledgePerspectives, setKnowledgePerspectives] = useState<
    KnowledgePerspective[]
  >(['author']);
  const [history, setHistory] = useState<RelationHistoryEntry[]>([]);
  const [newHistoryNote, setNewHistoryNote] = useState('');
  const [newHistoryChapterId, setNewHistoryChapterId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Initialize form whenever opened or target changes
  useEffect(() => {
    if (!open) return;

    if (initialRelation) {
      setRelationTypeCode(initialRelation.relationTypeCode);
      setDirection(initialRelation.direction);
      setSourceEntityId(initialRelation.sourceEntityId);
      setTargetEntityId(initialRelation.targetEntityId);
      setLabelOverride(initialRelation.labelOverride ?? '');
      setDescription(initialRelation.description);
      setSourceChapterId(initialRelation.sourceChapterId ?? '');
      setSourceQuote(initialRelation.sourceQuote ?? '');
      setKnowledgePerspectives(
        initialRelation.knowledgePerspectives.length > 0
          ? [...initialRelation.knowledgePerspectives]
          : ['author']
      );
      setHistory([...initialRelation.history]);
    } else {
      // Pick first relation type compatible with prefillSourceEntityId (if provided), else first available
      let chosenType = availableTypes[0] ?? null;
      if (prefillSourceEntityId) {
        const prefillEntity = entities.find(
          (e) => e.id === prefillSourceEntityId
        );
        if (prefillEntity) {
          const compatible = availableTypes.find(
            (rt) =>
              rt.allowedSourceCategories.length === 0 ||
              rt.allowedSourceCategories.includes(prefillEntity.categoryCode)
          );
          if (compatible) chosenType = compatible;
        }
      }

      const typeCode = chosenType?.code ?? 'ALLY';
      const validSources = getValidSourceEntitiesForRelationType(
        chosenType,
        entities
      );
      const initialSrc =
        prefillSourceEntityId &&
        validSources.some((e) => e.id === prefillSourceEntityId)
          ? prefillSourceEntityId
          : validSources[0]?.id ?? '';
      const validTargets = getValidTargetEntitiesForRelationType(
        chosenType,
        entities,
        initialSrc
      );
      const initialTgt = validTargets[0]?.id ?? '';

      setRelationTypeCode(typeCode);
      setDirection(chosenType?.direction ?? 'bidirectional');
      setSourceEntityId(initialSrc);
      setTargetEntityId(initialTgt);
      setLabelOverride('');
      setDescription('');
      setSourceChapterId(prefillChapterId ?? '');
      setSourceQuote('');
      setKnowledgePerspectives(['author']);
      setHistory([]);
    }

    setNewHistoryNote('');
    setNewHistoryChapterId(prefillChapterId ?? '');
    setErrorMsg('');
  }, [
    open,
    initialRelation,
    prefillSourceEntityId,
    prefillChapterId,
    availableTypes,
    entities,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const selectedTypeDef = useMemo(
    () => getRelationTypeDef(relationTypeCode, schema),
    [relationTypeCode, schema]
  );

  const validSourceEntities = useMemo(
    () =>
      getValidSourceEntitiesForRelationType(
        selectedTypeDef,
        entities,
        initialRelation?.sourceEntityId
      ),
    [selectedTypeDef, entities, initialRelation?.sourceEntityId]
  );

  const validTargetEntities = useMemo(
    () =>
      getValidTargetEntitiesForRelationType(
        selectedTypeDef,
        entities,
        sourceEntityId,
        initialRelation?.targetEntityId
      ),
    [
      selectedTypeDef,
      entities,
      sourceEntityId,
      initialRelation?.targetEntityId,
    ]
  );

  const chaptersById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const relationTypeOptions = useMemo<CustomSelectOption[]>(
    () =>
      availableTypes.map((rt) => {
        const localizedLabel = getLocalizedRelationTypeDefLabel(rt, lang);
        return {
          value: rt.code,
          label: rt.archived
            ? `${localizedLabel} (${isEn ? 'archived' : 'архів'})`
            : localizedLabel,
        };
      }),
    [availableTypes, lang, isEn]
  );

  const sourceEntityOptions = useMemo<CustomSelectOption[]>(
    () =>
      validSourceEntities.map((e) => ({
        value: e.id,
        label: `${e.name} (${getCategoryLabel(e.categoryCode, schema, lang)})`,
      })),
    [validSourceEntities, schema, lang]
  );

  const targetEntityOptions = useMemo<CustomSelectOption[]>(
    () =>
      validTargetEntities.map((e) => ({
        value: e.id,
        label: `${e.name} (${getCategoryLabel(e.categoryCode, schema, lang)})`,
      })),
    [validTargetEntities, schema, lang]
  );

  const chapterOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: '',
        label: isEn ? 'Not linked to a chapter' : 'Без прив’язки до розділу',
      },
      ...chaptersMeta.map((ch) => ({
        value: ch.id,
        label: ch.title,
      })),
    ],
    [chaptersMeta, isEn]
  );

  if (!open) return null;

  const handleRelationTypeChange = (nextCode: string) => {
    setRelationTypeCode(nextCode);
    setErrorMsg('');
    const nextType = getRelationTypeDef(nextCode, schema);
    if (nextType) {
      setDirection(nextType.direction);
      const nextSources = getValidSourceEntitiesForRelationType(
        nextType,
        entities,
        initialRelation?.sourceEntityId
      );
      const nextSrcId = nextSources.some((e) => e.id === sourceEntityId)
        ? sourceEntityId
        : nextSources[0]?.id ?? '';
      setSourceEntityId(nextSrcId);

      const nextTargets = getValidTargetEntitiesForRelationType(
        nextType,
        entities,
        nextSrcId,
        initialRelation?.targetEntityId
      );
      const nextTgtId =
        nextTargets.some((e) => e.id === targetEntityId) &&
        targetEntityId !== nextSrcId
          ? targetEntityId
          : nextTargets[0]?.id ?? '';
      setTargetEntityId(nextTgtId);
    }
  };

  const handleSourceChange = (nextSrcId: string) => {
    setSourceEntityId(nextSrcId);
    setErrorMsg('');
    if (targetEntityId === nextSrcId) {
      const nextTargets = getValidTargetEntitiesForRelationType(
        selectedTypeDef,
        entities,
        nextSrcId
      );
      setTargetEntityId(nextTargets[0]?.id ?? '');
    }
  };

  const togglePerspective = (persp: KnowledgePerspective) => {
    setKnowledgePerspectives((prev) =>
      prev.includes(persp) ? prev.filter((p) => p !== persp) : [...prev, persp]
    );
  };

  const handleAddHistoryEntry = () => {
    const trimmed = newHistoryNote.trim();
    if (!trimmed) return;
    const entry: RelationHistoryEntry = {
      id: createId('rhist'),
      timestamp: new Date().toISOString(),
      note: trimmed,
      chapterId: newHistoryChapterId || null,
    };
    setHistory((prev) => [...prev, entry]);
    setNewHistoryNote('');
  };

  const handleDeleteHistoryEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceEntityId) {
      setErrorMsg(
        isEn
          ? 'Select a source entity or change the relationship type (no compatible source entities for the current type).'
          : 'Оберіть вихідну сутність або змініть тип зв’язку (для поточного типу немає сумісних вихідних сутностей).'
      );
      return;
    }
    if (!targetEntityId) {
      setErrorMsg(
        isEn
          ? 'Select a target entity or change the relationship type (no compatible target entities for the current type).'
          : 'Оберіть цільову сутність або змініть тип зв’язку (для поточного типу немає сумісних цільових сутностей).'
      );
      return;
    }
    if (sourceEntityId === targetEntityId) {
      setErrorMsg(
        isEn
          ? 'Cannot link an entity to itself.'
          : 'Неможливо пов’язати сутність саму із собою.'
      );
      return;
    }

    onSave(
      {
        sourceEntityId,
        targetEntityId,
        relationTypeCode,
        direction,
        labelOverride: labelOverride.trim() || undefined,
        description: description.trim(),
        sourceChapterId: sourceChapterId || null,
        sourceQuote: sourceQuote.trim() || undefined,
        knowledgePerspectives:
          knowledgePerspectives.length > 0 ? knowledgePerspectives : ['author'],
        history,
      },
      initialRelation?.id
    );
  };

  const sourceRestrictionHint =
    selectedTypeDef && selectedTypeDef.allowedSourceCategories.length > 0
      ? selectedTypeDef.allowedSourceCategories
          .map((c) => getCategoryLabel(c, schema, lang))
          .join(', ')
      : null;

  const targetRestrictionHint =
    selectedTypeDef && selectedTypeDef.allowedTargetCategories.length > 0
      ? selectedTypeDef.allowedTargetCategories
          .map((c) => getCategoryLabel(c, schema, lang))
          .join(', ')
      : null;

  const noValidPairing =
    validSourceEntities.length === 0 || validTargetEntities.length === 0;

  const selectedTypeDisplayLabel = selectedTypeDef
    ? getLocalizedRelationTypeDefLabel(selectedTypeDef, lang)
    : relationTypeCode;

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
          initialRelation
            ? isEn
              ? 'Edit Relationship'
              : "Редагувати зв'язок"
            : isEn
              ? 'New Relationship'
              : "Новий зв'язок"
        }
        className="w-full max-w-2xl max-h-[90vh] flex flex-col"
      >
        <OrnateCard
          className="flex flex-col max-h-[90vh]"
          contentClassName="flex flex-col max-h-[90vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-[var(--gold-divider)] flex items-center justify-between gap-3 shrink-0 bg-[var(--bg-sidebar)]/60">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-center text-[var(--gold-primary)] shrink-0">
                <InterlockingRingsIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight truncate">
                  {initialRelation
                    ? isEn
                      ? 'Edit Relationship'
                      : "Редагувати зв'язок"
                    : isEn
                      ? 'New Relationship'
                      : "Новий зв'язок"}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {isEn
                    ? 'Link world entities, specify the manuscript source, and record how the relationship evolves'
                    : "Пов'яжіть сутності світу, вкажіть джерело в рукописі та зафіксуйте еволюцію зв'язку"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'Закрити'}
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Form */}
          <form
            onSubmit={handleSubmit}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Relation Type & Direction */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="rel-modal-type"
                      className="block text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      {isEn ? 'Relationship Type' : "Тип зв'язку"}
                    </label>
                    {onOpenRelationTypes && (
                      <button
                        type="button"
                        onClick={onOpenRelationTypes}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-primary)] hover:underline"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>{isEn ? 'Types' : 'Типи'}</span>
                      </button>
                    )}
                  </div>
                  <CustomSelect
                    id="rel-modal-type"
                    value={relationTypeCode}
                    options={relationTypeOptions}
                    ariaLabel={isEn ? 'Relationship type' : "Тип зв'язку"}
                    onChange={handleRelationTypeChange}
                  />
                </div>

                <div>
                  <label
                    htmlFor="rel-modal-direction"
                    className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                  >
                    {isEn ? 'Relationship Direction' : "Напрямок зв'язку"}
                  </label>
                  <CustomSelect
                    id="rel-modal-direction"
                    value={direction}
                    options={directionOptions}
                    ariaLabel={
                      isEn ? 'Relationship direction' : "Напрямок зв'язку"
                    }
                    onChange={(val) => setDirection(val as RelationDirection)}
                  />
                </div>
              </div>

              {/* Source & Target Entity Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="rel-modal-source"
                    className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                  >
                    {isEn ? 'Source Entity' : 'Вихідна сутність'}
                  </label>
                  <CustomSelect
                    id="rel-modal-source"
                    value={sourceEntityId}
                    options={sourceEntityOptions}
                    placeholder={
                      isEn
                        ? 'No compatible entities'
                        : 'Немає сумісних сутностей'
                    }
                    disabled={sourceEntityOptions.length === 0}
                    ariaLabel={isEn ? 'Source entity' : 'Вихідна сутність'}
                    onChange={handleSourceChange}
                  />
                  {sourceRestrictionHint && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {isEn ? 'Allowed:' : 'Дозволено:'}{' '}
                      {sourceRestrictionHint}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="rel-modal-target"
                    className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                  >
                    {isEn ? 'Target Entity' : 'Цільова сутність'}
                  </label>
                  <CustomSelect
                    id="rel-modal-target"
                    value={targetEntityId}
                    options={targetEntityOptions}
                    placeholder={
                      isEn
                        ? 'No compatible entities'
                        : 'Немає сумісних сутностей'
                    }
                    disabled={targetEntityOptions.length === 0}
                    ariaLabel={isEn ? 'Target entity' : 'Цільова сутність'}
                    onChange={(val) => {
                      setTargetEntityId(val);
                      setErrorMsg('');
                    }}
                  />
                  {targetRestrictionHint && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {isEn ? 'Allowed:' : 'Дозволено:'}{' '}
                      {targetRestrictionHint}
                    </p>
                  )}
                </div>
              </div>

              {/* Compatibility Warning */}
              {noValidPairing && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs text-[var(--danger-text)] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {isEn
                      ? `Not enough compatible entities in the world for type "${selectedTypeDisplayLabel}". Create matching entities in World or choose another relationship type.`
                      : `Для типу «${selectedTypeDisplayLabel}» у світі бракує сумісних сутностей. Створіть відповідні сутності в розділі «Світ» або оберіть інший тип зв'язку.`}
                  </span>
                </div>
              )}

              {/* Label Override & Description */}
              <div className="space-y-3.5 pt-3 border-t border-[var(--gold-divider)]/70">
                <div>
                  <label
                    htmlFor="rel-modal-override"
                    className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                  >
                    {isEn
                      ? 'Custom Label Override (optional)'
                      : "Уточнення назви (необов'язково)"}
                  </label>
                  <input
                    id="rel-modal-override"
                    type="text"
                    value={labelOverride}
                    onChange={(e) => setLabelOverride(e.target.value)}
                    placeholder={
                      selectedTypeDef
                        ? isEn
                          ? `Default: "${selectedTypeDisplayLabel}"`
                          : `За замовчуванням: «${selectedTypeDisplayLabel}»`
                        : isEn
                          ? 'e.g. Secret Ally'
                          : 'Напр.: Таємний союзник'
                    }
                    className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rel-modal-description"
                    className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                  >
                    {isEn ? 'Relationship Description' : "Опис зв'язку"}
                  </label>
                  <textarea
                    id="rel-modal-description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Explain the nature of the relationship, conditions, hidden motives, or plot significance…'
                        : 'Поясніть природу зв’язку, умови, приховані мотиви або сюжетне значення…'
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 resize-y leading-relaxed"
                  />
                </div>
              </div>

              {/* Knowledge Perspectives */}
              <div className="pt-3 border-t border-[var(--gold-divider)]/70">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {isEn ? 'Knowledge Perspectives' : 'Перспективи знання'}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {isEn
                      ? 'Who knows about this relationship'
                      : "Хто знає про цей зв'язок"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {KNOWLEDGE_PERSPECTIVE_ORDER.map((persp) => {
                    const active = knowledgePerspectives.includes(persp);
                    return (
                      <button
                        key={persp}
                        type="button"
                        onClick={() => togglePerspective(persp)}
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

              {/* Manuscript Source Chapter & Quote */}
              <div className="pt-3 border-t border-[var(--gold-divider)]/70 space-y-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--gold-primary)]">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? 'Manuscript Source (optional)'
                      : "Джерело в рукописі (необов'язково)"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="rel-modal-chapter"
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {isEn ? 'Source Chapter' : 'Розділ-джерело'}
                    </label>
                    <CustomSelect
                      id="rel-modal-chapter"
                      value={sourceChapterId}
                      options={chapterOptions}
                      ariaLabel={isEn ? 'Source chapter' : 'Розділ-джерело'}
                      onChange={setSourceChapterId}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="rel-modal-quote"
                      className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                    >
                      {isEn ? 'Quote / Mention' : 'Цитата / згадка'}
                    </label>
                    <input
                      id="rel-modal-quote"
                      type="text"
                      value={sourceQuote}
                      onChange={(e) => setSourceQuote(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Brief phrase or reference from the scene…'
                          : 'Коротка фраза або орієнтир зі сцени…'
                      }
                      className="h-10 box-border w-full px-3 rounded-lg bg-[var(--bg-inset)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                    />
                  </div>
                </div>
              </div>

              {/* Relation Change History */}
              <div className="pt-3 border-t border-[var(--gold-divider)]/70 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--gold-primary)]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {isEn
                        ? `Relationship Evolution History (${history.length})`
                        : `Історія зміни зв'язку (${history.length})`}
                    </span>
                  </div>
                </div>

                {history.length > 0 && (
                  <ul className="space-y-2">
                    {history.map((entry) => {
                      const ch = entry.chapterId
                        ? chaptersById.get(entry.chapterId) ?? null
                        : null;
                      return (
                        <li
                          key={entry.id}
                          className="px-3 py-2.5 rounded-lg bg-[var(--bg-inset)]/80 border border-[var(--gold-border-soft)] flex items-start justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-[var(--text-primary)] leading-relaxed break-words">
                              {entry.note}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                              <span>
                                {formatDateShortUk(entry.timestamp, lang)}
                              </span>
                              {ch && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[var(--gold-primary)]">
                                    {ch.title}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryEntry(entry.id)}
                            title={
                              isEn
                                ? 'Delete history entry'
                                : 'Видалити запис історії'
                            }
                            aria-label={
                              isEn
                                ? 'Delete history entry'
                                : 'Видалити запис історії'
                            }
                            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Quick Add Milestone Form */}
                <div className="p-3 rounded-lg bg-[var(--bg-inset)]/60 border border-[var(--gold-border-soft)] space-y-2.5">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">
                    {isEn ? 'Add Evolution Milestone' : 'Додати етап змін'}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newHistoryNote}
                      onChange={(e) => setNewHistoryNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddHistoryEntry();
                        }
                      }}
                      placeholder={
                        isEn
                          ? 'e.g. Quarreled after the siege of the fortress…'
                          : 'Напр.: Посварилися після облоги фортеці…'
                      }
                      className="h-10 box-border flex-1 px-3 rounded-lg bg-[var(--bg-surface)] dark:bg-[#1A1510] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                    />
                    <CustomSelect
                      value={newHistoryChapterId}
                      options={chapterOptions}
                      ariaLabel={
                        isEn
                          ? 'Chapter for history entry'
                          : 'Розділ для запису історії'
                      }
                      onChange={setNewHistoryChapterId}
                      className="sm:w-[200px] shrink-0"
                    />
                    <button
                      type="button"
                      onClick={handleAddHistoryEntry}
                      disabled={!newHistoryNote.trim()}
                      className="h-10 px-3 rounded-lg border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--gold-primary)] disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Add' : 'Додати'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {initialRelation && (
                <div className="pt-2 border-t border-[var(--gold-divider)]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                  <span>
                    {isEn ? 'Version' : 'Версія'} {initialRelation.version} ·{' '}
                    {isEn ? 'Created:' : 'Створено:'}{' '}
                    {formatDateShortUk(initialRelation.createdAt, lang)}
                  </span>
                  <span>
                    {isEn ? 'Updated:' : 'Змінено:'}{' '}
                    {formatRelativeDateTimeUk(initialRelation.updatedAt, lang)}
                  </span>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-[var(--danger-text)]">{errorMsg}</p>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-[var(--gold-divider)] bg-[var(--bg-sidebar)]/50 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[var(--gold-border-soft)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                {isEn ? 'Cancel' : 'Скасувати'}
              </button>
              <button
                type="submit"
                disabled={noValidPairing}
                className="px-5 py-2 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-45 transition-all shadow-sm"
              >
                {initialRelation
                  ? isEn
                    ? 'Save Changes'
                    : 'Зберегти зміни'
                  : isEn
                    ? 'Create Relationship'
                    : "Створити зв'язок"}
              </button>
            </div>
          </form>
        </OrnateCard>
      </div>
    </div>
  );
}
