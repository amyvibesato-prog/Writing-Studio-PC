import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Edit3,
  Link2,
  Quote,
  X,
} from 'lucide-react';
import {
  AI_FACT_TYPE_LABELS,
  AI_OPERATION_TYPE_LABELS,
  AI_PROPOSAL_STATUS_LABELS,
  PROVENANCE_LABELS,
  RELATION_DIRECTION_LABELS,
  type AiFactType,
  type AiImportSession,
  type AiProposal,
  type ChapterMeta,
  type EditorTheme,
  type RelationDirection,
  type WorldEntity,
  type WorldSchema,
} from '../types/models';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { OrnateCard } from './OrnateCard';
import { formatChangelogValue, PROVENANCE_STYLES } from '../utils/provenanceUtils';
import {
  getCategoryLabel,
  getRelationTypeDef,
  getSubtypeLabel,
  getSubtypesForCategory,
  parseCommaSeparatedList,
} from '../utils/worldUtils';
import { formatDateShortUk, formatTimeShortUk } from '../utils/textMetrics';
import {
  getLocalizedFieldLabel,
  getLocalizedProvenanceLabel,
  getLocalizedRelationTypeDefLabel,
  getLocalizedSubtypeDefLabel,
  useI18n,
} from '../i18n/I18nContext';

interface AiProposalCardProps {
  proposal: AiProposal;
  session?: AiImportSession;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  theme: EditorTheme;
  onAccept: (
    proposalId: string,
    editedOverride?: Record<string, unknown>
  ) => Promise<boolean>;
  onReject: (proposalId: string, rejectionNote?: string) => Promise<void>;
  onPostpone: (proposalId: string) => Promise<void>;
  onOpenChapter: (chapterId: string) => void;
}

const FACT_TYPE_BADGE_CLASSES: Record<AiFactType, string> = {
  DIRECT_FACT:
    'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]',
  INFERENCE:
    'border-[#6B93A6]/45 bg-[#6B93A6]/12 text-[#82A8BA]',
  SUPPLEMENT:
    'border-[#D49B4B]/45 bg-[#D49B4B]/12 text-[#DDA95F]',
};

const AI_FACT_TYPE_LABELS_EN: Record<AiFactType, string> = {
  DIRECT_FACT: 'Direct fact',
  INFERENCE: 'Inference',
  SUPPLEMENT: 'Supplement',
};

const AI_OPERATION_TYPE_LABELS_EN: Record<AiProposal['type'], string> = {
  CREATE_ENTITY: 'New entity',
  UPDATE_ENTITY_FIELD: 'Field update',
  CREATE_RELATION: 'New relationship',
  UPDATE_RELATION: 'Relationship update',
};

const AI_PROPOSAL_STATUS_LABELS_EN: Record<AiProposal['status'], string> = {
  PENDING: 'Pending review',
  ACCEPTED: 'Accepted',
  EDITED_ACCEPTED: 'Edited & accepted',
  REJECTED: 'Rejected',
  POSTPONED: 'Postponed',
};

const RELATION_DIRECTION_LABELS_EN: Record<RelationDirection, string> = {
  directed: 'Directed (A → B)',
  bidirectional: 'Bidirectional (A ↔ B)',
};

export function AiProposalCard({
  proposal,
  session,
  worldSchema,
  worldEntities,
  chaptersMeta,
  theme,
  onAccept,
  onReject,
  onPostpone,
  onOpenChapter,
}: AiProposalCardProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [isEditing, setIsEditing] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionNote, setRejectionNote] = useState(
    proposal.rejectionNote ?? ''
  );
  const [isBusy, setIsBusy] = useState(false);

  // Edit state for CREATE_ENTITY
  const [editName, setEditName] = useState(() =>
    String(proposal.payload.name ?? '')
  );
  const [editSubtypeCode, setEditSubtypeCode] = useState<string>(() =>
    String(proposal.payload.subtypeCode ?? '')
  );
  const [editSummary, setEditSummary] = useState(() =>
    String(proposal.payload.summary ?? '')
  );
  const [editDescription, setEditDescription] = useState(() =>
    String(proposal.payload.description ?? '')
  );
  const [editAliasesText, setEditAliasesText] = useState(() =>
    Array.isArray(proposal.payload.aliases)
      ? (proposal.payload.aliases as string[]).join(', ')
      : ''
  );
  const [editTagsText, setEditTagsText] = useState(() =>
    Array.isArray(proposal.payload.tags)
      ? (proposal.payload.tags as string[]).join(', ')
      : ''
  );

  // Edit state for UPDATE_ENTITY_FIELD / UPDATE_RELATION
  const [editFieldValueText, setEditFieldValueText] = useState(() => {
    const val = proposal.proposedValue;
    if (Array.isArray(val)) return val.join(', ');
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (val === null || val === undefined) return '';
    return String(val);
  });

  // Edit state for CREATE_RELATION
  const [editRelationTypeCode, setEditRelationTypeCode] = useState(() =>
    String(proposal.payload.relationTypeCode ?? '')
  );
  const [editDirection, setEditDirection] = useState<RelationDirection>(() =>
    proposal.payload.direction === 'bidirectional'
      ? 'bidirectional'
      : 'directed'
  );
  const [editLabelOverride, setEditLabelOverride] = useState(() =>
    String(proposal.payload.labelOverride ?? '')
  );
  const [editRelDescription, setEditRelDescription] = useState(() =>
    String(proposal.payload.description ?? '')
  );

  const chapterById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const entityById = useMemo(
    () => new Map(worldEntities.map((e) => [e.id, e])),
    [worldEntities]
  );

  const unresolvedTempIds = useMemo(() => {
    if (!proposal.dependsOnTempIds || proposal.dependsOnTempIds.length === 0) {
      return [];
    }
    const map = session?.tempIdMap ?? {};
    return proposal.dependsOnTempIds.filter((tid) => {
      const resolvedId = map[tid];
      return !resolvedId || !entityById.has(resolvedId);
    });
  }, [proposal.dependsOnTempIds, session?.tempIdMap, entityById]);

  const isDependencyBlocked = unresolvedTempIds.length > 0;
  const isActionable =
    (proposal.status === 'PENDING' || proposal.status === 'POSTPONED') &&
    session?.status !== 'ROLLED_BACK';

  const sourceChapter = proposal.sourceChapterId
    ? chapterById.get(proposal.sourceChapterId) ?? null
    : null;

  const categoryCode = String(proposal.payload.categoryCode ?? '');
  const subtypeOptions = useMemo<CustomSelectOption[]>(() => {
    if (proposal.type !== 'CREATE_ENTITY' || !categoryCode) return [];
    const subs = getSubtypesForCategory(categoryCode, worldSchema, true);
    return [
      { value: '', label: isEn ? 'No subtype' : 'Без підтипу' },
      ...subs.map((s) => ({
        value: s.code,
        label: getLocalizedSubtypeDefLabel(s, lang),
      })),
    ];
  }, [proposal.type, categoryCode, worldSchema, isEn, lang]);

  const relationTypeOptions = useMemo<CustomSelectOption[]>(() => {
    return worldSchema.relationTypes
      .filter((rt) => !rt.archived)
      .map((rt) => ({
        value: rt.code,
        label: getLocalizedRelationTypeDefLabel(rt, lang),
      }));
  }, [worldSchema.relationTypes, lang]);

  const directionOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: 'directed',
        label: isEn
          ? RELATION_DIRECTION_LABELS_EN.directed
          : RELATION_DIRECTION_LABELS.directed,
      },
      {
        value: 'bidirectional',
        label: isEn
          ? RELATION_DIRECTION_LABELS_EN.bidirectional
          : RELATION_DIRECTION_LABELS.bidirectional,
      },
    ],
    [isEn]
  );

  // Build dynamic CustomSelect options when editing select/boolean/reference fields
  const fieldEditSelectOptions = useMemo<CustomSelectOption[] | null>(() => {
    const fk = proposal.fieldKey ?? '';
    if (proposal.type === 'UPDATE_ENTITY_FIELD') {
      const targetEntityId = String(proposal.payload.targetEntityId ?? '');
      const targetEntity = entityById.get(targetEntityId);
      if (fk === 'subtypeCode' && targetEntity) {
        const subs = getSubtypesForCategory(
          targetEntity.categoryCode,
          worldSchema,
          true
        );
        return [
          { value: '', label: isEn ? 'No subtype' : 'Без підтипу' },
          ...subs.map((s) => ({
            value: s.code,
            label: getLocalizedSubtypeDefLabel(s, lang),
          })),
        ];
      }
      if (fk === 'raceId') {
        return [
          { value: '', label: isEn ? 'Not specified' : 'Не вказано' },
          ...worldSchema.races
            .filter((r) => !r.archived)
            .map((r) => ({ value: r.id, label: r.name })),
        ];
      }
      if (fk === 'speciesId') {
        return [
          { value: '', label: isEn ? 'Not specified' : 'Не вказано' },
          ...worldSchema.species
            .filter((s) => !s.archived)
            .map((s) => ({ value: s.id, label: s.name })),
        ];
      }
      if (fk.startsWith('custom:')) {
        const code = fk.slice('custom:'.length);
        const fDef = worldSchema.fields.find((f) => f.code === code);
        if (fDef?.type === 'boolean') {
          return [
            { value: 'true', label: isEn ? 'Yes' : 'Так' },
            { value: 'false', label: isEn ? 'No' : 'Ні' },
          ];
        }
        if (fDef?.type === 'select' && fDef.options) {
          return fDef.options.map((opt) => ({ value: opt, label: opt }));
        }
      }
    }
    if (proposal.type === 'UPDATE_RELATION') {
      if (fk === 'relation:direction') {
        return directionOptions;
      }
      if (fk === 'relation:relationTypeCode') {
        return relationTypeOptions;
      }
    }
    return null;
  }, [
    proposal.fieldKey,
    proposal.type,
    proposal.payload.targetEntityId,
    entityById,
    worldSchema,
    directionOptions,
    relationTypeOptions,
    isEn,
    lang,
  ]);

  const handleDirectAccept = async () => {
    if (isBusy || isDependencyBlocked) return;
    setIsBusy(true);
    try {
      await onAccept(proposal.id);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEditedAndAccept = async () => {
    if (isBusy || isDependencyBlocked) return;
    setIsBusy(true);
    try {
      let override: Record<string, unknown> = {};
      if (proposal.type === 'CREATE_ENTITY') {
        override = {
          name: editName.trim() || String(proposal.payload.name ?? ''),
          subtypeCode: editSubtypeCode || null,
          summary: editSummary.trim(),
          description: editDescription.trim(),
          aliases: parseCommaSeparatedList(editAliasesText),
          tags: parseCommaSeparatedList(editTagsText),
        };
      } else if (proposal.type === 'CREATE_RELATION') {
        override = {
          relationTypeCode:
            editRelationTypeCode || String(proposal.payload.relationTypeCode),
          direction: editDirection,
          labelOverride: editLabelOverride.trim(),
          description: editRelDescription.trim(),
        };
      } else {
        const fk = proposal.fieldKey ?? '';
        let parsedVal: unknown = editFieldValueText;
        if (fk === 'aliases' || fk === 'tags') {
          parsedVal = parseCommaSeparatedList(editFieldValueText);
        } else if (
          fk === 'subtypeCode' ||
          fk === 'parentId' ||
          fk === 'raceId' ||
          fk === 'speciesId' ||
          fk === 'sourceChapterId' ||
          fk === 'relation:sourceChapterId'
        ) {
          parsedVal = editFieldValueText.trim() || null;
        } else if (fk.startsWith('custom:')) {
          const code = fk.slice('custom:'.length);
          const fDef = worldSchema.fields.find((f) => f.code === code);
          if (fDef?.type === 'number') {
            const num = Number(editFieldValueText);
            parsedVal = Number.isFinite(num) ? num : 0;
          } else if (fDef?.type === 'boolean') {
            parsedVal = editFieldValueText === 'true';
          } else if (fDef?.type === 'multiselect') {
            parsedVal = parseCommaSeparatedList(editFieldValueText);
          }
        }
        override = { proposedValue: parsedVal };
      }

      const ok = await onAccept(proposal.id, override);
      if (ok) {
        setIsEditing(false);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmReject = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onReject(proposal.id, rejectionNote);
      setIsRejecting(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePostpone = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onPostpone(proposal.id);
    } finally {
      setIsBusy(false);
    }
  };

  const statusBadgeClass =
    proposal.status === 'ACCEPTED' || proposal.status === 'EDITED_ACCEPTED'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
      : proposal.status === 'REJECTED'
      ? 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]'
      : proposal.status === 'POSTPONED'
      ? 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-muted)]'
      : 'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]';

  const prevProvStyle = proposal.previousProvenance
    ? PROVENANCE_STYLES[proposal.previousProvenance]
    : null;

  const formattedBefore = useMemo(() => {
    if (
      proposal.type !== 'UPDATE_ENTITY_FIELD' &&
      proposal.type !== 'UPDATE_RELATION'
    ) {
      return '';
    }
    return formatChangelogValue(
      proposal.fieldKey ?? 'summary',
      proposal.previousValue,
      {
        schema: worldSchema,
        entities: worldEntities,
        chaptersMeta,
      },
      lang
    );
  }, [
    proposal.type,
    proposal.previousValue,
    proposal.fieldKey,
    worldSchema,
    worldEntities,
    chaptersMeta,
    lang,
  ]);

  const formattedAfter = useMemo(() => {
    if (
      proposal.type !== 'UPDATE_ENTITY_FIELD' &&
      proposal.type !== 'UPDATE_RELATION'
    ) {
      return '';
    }
    const displayVal =
      proposal.status === 'EDITED_ACCEPTED' &&
      proposal.appliedValue !== undefined
        ? proposal.appliedValue
        : proposal.proposedValue;
    return formatChangelogValue(
      proposal.fieldKey ?? 'summary',
      displayVal,
      {
        schema: worldSchema,
        entities: worldEntities,
        chaptersMeta,
      },
      lang
    );
  }, [
    proposal.type,
    proposal.status,
    proposal.appliedValue,
    proposal.proposedValue,
    proposal.fieldKey,
    worldSchema,
    worldEntities,
    chaptersMeta,
    lang,
  ]);

  // Resolve relation source/target display labels (including temp_id mapping)
  const relationEndsDisplay = useMemo(() => {
    if (proposal.type !== 'CREATE_RELATION') return null;
    const rawSrc = String(proposal.payload.sourceEntityId ?? '');
    const rawTgt = String(proposal.payload.targetEntityId ?? '');
    const resolvedSrc = session?.tempIdMap[rawSrc] ?? rawSrc;
    const resolvedTgt = session?.tempIdMap[rawTgt] ?? rawTgt;

    const srcEnt = entityById.get(resolvedSrc);
    const tgtEnt = entityById.get(resolvedTgt);
    const relType = getRelationTypeDef(
      String(proposal.payload.relationTypeCode ?? ''),
      worldSchema
    );
    const dir =
      proposal.payload.direction === 'bidirectional' ? '↔' : '→';
    return {
      sourceLabel: srcEnt
        ? srcEnt.name
        : `${rawSrc} (${isEn ? 'pending creation' : 'очікує створення'})`,
      targetLabel: tgtEnt
        ? tgtEnt.name
        : `${rawTgt} (${isEn ? 'pending creation' : 'очікує створення'})`,
      typeLabel:
        String(proposal.payload.labelOverride || '').trim() ||
        (relType ? getLocalizedRelationTypeDefLabel(relType, lang) : '') ||
        String(proposal.payload.relationTypeCode ?? ''),
      arrow: dir,
    };
  }, [
    proposal.type,
    proposal.payload,
    session?.tempIdMap,
    entityById,
    worldSchema,
    isEn,
    lang,
  ]);

  const localizedFieldTitle =
    proposal.fieldLabel || proposal.fieldKey
      ? getLocalizedFieldLabel(
          proposal.fieldKey ?? '',
          proposal.fieldLabel ?? proposal.fieldKey ?? '',
          lang
        )
      : '';

  return (
    <OrnateCard contentClassName="p-5 space-y-4">
      {/* Header Row: Badges + Target Label */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[var(--gold-divider)]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-primary)]">
              {isEn
                ? AI_OPERATION_TYPE_LABELS_EN[proposal.type]
                : AI_OPERATION_TYPE_LABELS[proposal.type]}
            </span>

            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded border ${
                FACT_TYPE_BADGE_CLASSES[proposal.factType]
              }`}
            >
              {isEn
                ? AI_FACT_TYPE_LABELS_EN[proposal.factType]
                : AI_FACT_TYPE_LABELS[proposal.factType]}
            </span>

            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded border ${statusBadgeClass}`}
            >
              {isEn
                ? AI_PROPOSAL_STATUS_LABELS_EN[proposal.status]
                : AI_PROPOSAL_STATUS_LABELS[proposal.status]}
            </span>

            {proposal.tempId && (
              <span className="text-[11px] font-code px-2 py-0.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-muted)]">
                temp_id: {proposal.tempId}
              </span>
            )}
          </div>

          <h4 className="font-display text-xl font-semibold text-[var(--text-primary)] leading-snug break-words">
            {proposal.targetLabel}
            {localizedFieldTitle ? (
              <span className="text-base font-normal text-[var(--gold-primary)]">
                {' '}
                · {localizedFieldTitle}
              </span>
            ) : null}
          </h4>
        </div>

        <div className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0 flex flex-col sm:items-end gap-0.5">
          <span>
            {isEn ? 'Session:' : 'Сеанс:'}{' '}
            <code className="font-code">{proposal.importId}</code>
          </span>
          {proposal.decidedAt && (
            <span>
              {isEn ? 'Decision:' : 'Рішення:'}{' '}
              {formatDateShortUk(proposal.decidedAt, lang)},{' '}
              {formatTimeShortUk(proposal.decidedAt, lang)}
            </span>
          )}
        </div>
      </div>

      {/* Conflict Alert Banner */}
      {proposal.hasConflict && proposal.conflictReasons.length > 0 && (
        <div className="p-3 rounded-md border border-[#D49B4B]/50 bg-[#D49B4B]/10 text-xs space-y-1">
          <div className="font-medium text-[#DDA95F] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isEn
                ? 'Conflict or protected field detected:'
                : 'Виявлено конфлікт або захищене поле:'}
            </span>
          </div>
          <ul className="list-disc list-inside text-[var(--text-secondary)] space-y-0.5 pl-1">
            {proposal.conflictReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Unresolved temp_id Dependency Warning */}
      {isDependencyBlocked && isActionable && (
        <div className="p-3 rounded-md border border-[var(--gold-border)] bg-[var(--bg-active)] text-xs text-[var(--gold-primary)] flex items-center gap-2">
          <Link2 className="w-4 h-4 shrink-0" />
          <span>
            {isEn ? (
              <>
                This relationship references a new entity (
                <code className="font-code">{unresolvedTempIds.join(', ')}</code>
                ). Accept the creation card for that entity above first.
              </>
            ) : (
              <>
                Цей зв’язок посилається на нову сутність (
                <code className="font-code">{unresolvedTempIds.join(', ')}</code>
                ). Спочатку прийміть картку створення цієї сутності вище.
              </>
            )}
          </span>
        </div>
      )}

      {/* Content Preview: Diff or Structured New Entity/Relation */}
      {!isEditing && (
        <div className="space-y-3">
          {(proposal.type === 'UPDATE_ENTITY_FIELD' ||
            proposal.type === 'UPDATE_RELATION') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>{isEn ? 'Before' : 'Було'}</span>
                  {prevProvStyle && proposal.previousProvenance && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor:
                            theme === 'dark'
                              ? prevProvStyle.dotDark
                              : prevProvStyle.dotLight,
                        }}
                      />
                      <span
                        style={{
                          color:
                            theme === 'dark'
                              ? prevProvStyle.textDark
                              : prevProvStyle.textLight,
                        }}
                      >
                        {getLocalizedProvenanceLabel(
                          proposal.previousProvenance,
                          lang
                        )}
                      </span>
                    </span>
                  )}
                </div>
                <div className="text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
                  {formattedBefore}
                </div>
              </div>

              <div className="p-3 rounded-md border border-[var(--gold-border)] bg-[var(--bg-surface)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--gold-primary)] font-medium">
                  <span className="inline-flex items-center gap-1">
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>
                      {isEn ? 'After (AI proposal)' : 'Стало (пропозиція ШІ)'}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#82A8BA]">
                    {proposal.status === 'EDITED_ACCEPTED'
                      ? getLocalizedProvenanceLabel('USER', lang)
                      : getLocalizedProvenanceLabel('AI_IMPORTED', lang)}
                  </span>
                </div>
                <div className="text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                  {formattedAfter}
                </div>
              </div>
            </div>
          )}

          {proposal.type === 'CREATE_ENTITY' && (
            <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--text-secondary)]">
                <span>
                  {isEn ? 'Category:' : 'Категорія:'}{' '}
                  <strong className="text-[var(--text-primary)]">
                    {getCategoryLabel(categoryCode, worldSchema, lang)}
                  </strong>
                </span>
                {proposal.payload.subtypeCode ? (
                  <span>
                    {isEn ? 'Subtype:' : 'Підтип:'}{' '}
                    <strong className="text-[var(--text-primary)]">
                      {getSubtypeLabel(
                        String(proposal.payload.subtypeCode),
                        worldSchema,
                        categoryCode,
                        lang
                      ) ?? String(proposal.payload.subtypeCode)}
                    </strong>
                  </span>
                ) : null}
                {Array.isArray(proposal.payload.aliases) &&
                  proposal.payload.aliases.length > 0 && (
                    <span>
                      {isEn ? 'Aliases:' : 'Аліаси:'}{' '}
                      <strong className="text-[var(--text-primary)]">
                        {(proposal.payload.aliases as string[]).join(', ')}
                      </strong>
                    </span>
                  )}
              </div>

              {Boolean(proposal.payload.summary) && (
                <div>
                  <span className="text-[var(--text-muted)]">
                    {isEn ? 'Short summary: ' : 'Короткий опис: '}
                  </span>
                  <span className="text-[var(--text-primary)]">
                    {String(proposal.payload.summary)}
                  </span>
                </div>
              )}

              {Boolean(proposal.payload.description) && (
                <div className="pt-1 border-t border-[var(--gold-divider)]/60 text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                  {String(proposal.payload.description)}
                </div>
              )}
            </div>
          )}

          {proposal.type === 'CREATE_RELATION' && relationEndsDisplay && (
            <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <span>{relationEndsDisplay.sourceLabel}</span>
                <span className="text-[var(--gold-primary)] px-1">
                  {relationEndsDisplay.arrow}
                </span>
                <span>{relationEndsDisplay.targetLabel}</span>
                <span className="text-xs px-2 py-0.5 rounded border border-[var(--gold-border)] text-[var(--gold-primary)]">
                  {relationEndsDisplay.typeLabel}
                </span>
              </div>
              {Boolean(proposal.payload.description) && (
                <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {String(proposal.payload.description)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Inline Editor Before Accepting */}
      {isEditing && (
        <div className="p-4 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] space-y-3">
          <div className="text-xs font-medium text-[var(--gold-primary)]">
            {isEn
              ? 'Edit before accepting (will be saved with "Author" provenance status)'
              : 'Редагування перед прийняттям (збережеться зі статусом походження «Автор»)'}
          </div>

          {proposal.type === 'CREATE_ENTITY' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn ? 'Entity name' : 'Назва сутності'}
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-10 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn ? 'Subtype' : 'Підтип'}
                  </label>
                  <CustomSelect
                    options={subtypeOptions}
                    value={editSubtypeCode}
                    onChange={setEditSubtypeCode}
                    ariaLabel={isEn ? 'Entity subtype' : 'Підтип сутності'}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn
                      ? 'Aliases (comma-separated)'
                      : 'Альтернативні назви (через кому)'}
                  </label>
                  <input
                    type="text"
                    value={editAliasesText}
                    onChange={(e) => setEditAliasesText(e.target.value)}
                    className="w-full h-10 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn ? 'Tags (comma-separated)' : 'Теги (через кому)'}
                  </label>
                  <input
                    type="text"
                    value={editTagsText}
                    onChange={(e) => setEditTagsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {isEn ? 'Short summary' : 'Короткий опис'}
                </label>
                <input
                  type="text"
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {isEn ? 'Detailed description' : 'Детальний опис'}
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              </div>
            </div>
          )}

          {proposal.type === 'CREATE_RELATION' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn ? 'Relationship type' : 'Тип зв’язку'}
                  </label>
                  <CustomSelect
                    options={relationTypeOptions}
                    value={editRelationTypeCode}
                    onChange={setEditRelationTypeCode}
                    ariaLabel={isEn ? 'Relationship type' : 'Тип зв’язку'}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {isEn ? 'Direction' : 'Напрямок'}
                  </label>
                  <CustomSelect
                    options={directionOptions}
                    value={editDirection}
                    onChange={(val) =>
                      setEditDirection(
                        val === 'bidirectional' ? 'bidirectional' : 'directed'
                      )
                    }
                    ariaLabel={isEn ? 'Relationship direction' : 'Напрямок зв’язку'}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {isEn
                    ? 'Custom role label (optional)'
                    : 'Уточнена назва ролі (необов’язково)'}
                </label>
                <input
                  type="text"
                  value={editLabelOverride}
                  onChange={(e) => setEditLabelOverride(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {isEn ? 'Relationship description' : 'Опис зв’язку'}
                </label>
                <textarea
                  rows={3}
                  value={editRelDescription}
                  onChange={(e) => setEditRelDescription(e.target.value)}
                  className="w-full p-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              </div>
            </div>
          )}

          {(proposal.type === 'UPDATE_ENTITY_FIELD' ||
            proposal.type === 'UPDATE_RELATION') && (
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                {isEn
                  ? `New value for field "${localizedFieldTitle}"`
                  : `Нове значення поля «${localizedFieldTitle}»`}
              </label>
              {fieldEditSelectOptions ? (
                <CustomSelect
                  options={fieldEditSelectOptions}
                  value={editFieldValueText}
                  onChange={setEditFieldValueText}
                  ariaLabel={isEn ? 'New field value' : 'Нове значення поля'}
                />
              ) : (
                <textarea
                  rows={3}
                  value={editFieldValueText}
                  onChange={(e) => setEditFieldValueText(e.target.value)}
                  className="w-full p-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="h-9 px-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)]"
            >
              {isEn ? 'Cancel' : 'Скасувати'}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveEditedAndAccept()}
              disabled={isBusy || isDependencyBlocked}
              className="h-9 px-4 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isEn ? 'Save & Accept' : 'Зберегти і прийняти'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Source Chapter & Quote + AI Reasoning */}
      <div className="space-y-2 text-xs">
        <div className="p-3 rounded-md border border-[var(--gold-border-soft)]/70 bg-[var(--bg-inset)]/60 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--text-muted)] font-medium">
              {isEn ? 'AI reasoning:' : 'Обґрунтування ШІ:'}
            </span>
            {sourceChapter && (
              <button
                type="button"
                onClick={() => onOpenChapter(sourceChapter.id)}
                className="inline-flex items-center gap-1.5 text-[var(--gold-primary)] hover:underline font-medium"
                title={
                  isEn
                    ? 'Open chapter in manuscript'
                    : 'Відкрити розділ у рукописі'
                }
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  {isEn ? 'Source' : 'Джерело'}: {sourceChapter.title}
                </span>
              </button>
            )}
          </div>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            {proposal.reason}
          </p>

          {proposal.sourceQuote && (
            <div className="mt-2 pt-2 border-t border-[var(--gold-divider)]/50 flex items-start gap-2 text-[var(--text-muted)] italic">
              <Quote className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0 mt-0.5" />
              <span>«{proposal.sourceQuote}»</span>
            </div>
          )}
        </div>

        {proposal.status === 'REJECTED' && proposal.rejectionNote && (
          <div className="p-2.5 rounded border border-[var(--danger-border)]/60 bg-[var(--danger-bg)]/40 text-xs text-[var(--danger-text)]">
            {isEn
              ? `Rejection reason: ${proposal.rejectionNote}`
              : `Причина відхилення: ${proposal.rejectionNote}`}
          </div>
        )}
      </div>

      {/* Inline Rejection Note Form */}
      {isRejecting && isActionable && (
        <div className="p-3.5 rounded-md border border-[var(--danger-border)] bg-[var(--bg-inset)] space-y-2.5">
          <label className="block text-xs text-[var(--text-secondary)]">
            {isEn
              ? 'Rejection comment (optional — will be passed to AI in future exports so it is not proposed again):'
              : 'Коментар до відхилення (необов’язково — буде передано ШІ в наступних експортах, щоб не пропонувати повторно):'}
          </label>
          <input
            type="text"
            value={rejectionNote}
            onChange={(e) => setRejectionNote(e.target.value)}
            placeholder={
              isEn
                ? 'e.g. This is a metaphor in dialogue, not a real character'
                : 'Наприклад: Це метафора в діалозі, а не реальний персонаж'
            }
            className="w-full h-9 px-3 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRejecting(false)}
              className="h-8 px-3 rounded border border-[var(--gold-border-soft)] text-xs text-[var(--text-secondary)]"
            >
              {isEn ? 'Cancel' : 'Скасувати'}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmReject()}
              disabled={isBusy}
              className="h-8 px-3.5 rounded border border-[var(--danger-border)] bg-[var(--danger-bg)] text-xs font-medium text-[var(--danger-text)] hover:brightness-110"
            >
              {isEn ? 'Confirm Rejection' : 'Підтвердити відхилення'}
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons Row */}
      {isActionable && !isEditing && !isRejecting && (
        <div className="pt-2 border-t border-[var(--gold-divider)] flex flex-wrap items-center justify-end gap-2">
          {proposal.status === 'PENDING' && (
            <button
              type="button"
              onClick={() => void handlePostpone()}
              disabled={isBusy}
              className="h-9 px-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>{isEn ? 'Postpone' : 'Відкласти'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsRejecting(true)}
            disabled={isBusy}
            className="h-9 px-3.5 rounded-md border border-[var(--danger-border)]/70 bg-[var(--bg-inset)] hover:bg-[var(--danger-bg)] text-xs text-[var(--danger-text)] inline-flex items-center gap-1.5 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>{isEn ? 'Reject' : 'Відхилити'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEditing(true)}
            disabled={isBusy || isDependencyBlocked}
            className="h-9 px-3.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
            <span>{isEn ? 'Edit' : 'Редагувати'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDirectAccept()}
            disabled={isBusy || isDependencyBlocked}
            className="h-9 px-4 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 disabled:opacity-50 inline-flex items-center gap-1.5 transition-all shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isEn ? 'Accept' : 'Прийняти'}</span>
          </button>
        </div>
      )}
    </OrnateCard>
  );
}
