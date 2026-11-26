import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  FileBarChart2,
  HelpCircle,
  Quote,
} from 'lucide-react';
import {
  AI_FACT_TYPE_LABELS,
  AI_OPERATION_TYPE_LABELS,
  AI_PROPOSAL_STATUS_LABELS,
  type AiContradictionReport,
  type AiFactType,
  type AiImportSession,
  type AiProposal,
  type ChapterMeta,
  type WorldEntity,
  type WorldSchema,
} from '../types/models';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { OrnateCard } from './OrnateCard';
import { formatChangelogValue } from '../utils/provenanceUtils';
import { getCategoryLabel, getRelationTypeDef } from '../utils/worldUtils';
import {
  formatDateShortUk,
  formatNumberUk,
  formatTimeShortUk,
} from '../utils/textMetrics';

interface AiReportsPanelProps {
  aiImports: AiImportSession[];
  aiProposals: AiProposal[];
  chaptersMeta: ChapterMeta[];
  worldEntities: WorldEntity[];
  worldSchema: WorldSchema;
  onOpenChapter: (chapterId: string) => void;
  onOpenEntity: (entityId: string) => void;
}

type ReportsSubTab =
  | 'contradictions'
  | 'questions'
  | 'facts'
  | 'comparison';

type SeverityFilter = 'ALL' | 'high' | 'medium' | 'low';
type FactsStatusFilter =
  | 'ALL'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'POSTPONED'
  | 'PENDING';
type FactsTypeFilter = 'ALL' | AiFactType;

const SEVERITY_LABELS: Record<
  NonNullable<AiContradictionReport['severity']>,
  string
> = {
  high: 'Висока',
  medium: 'Середня',
  low: 'Низька',
};

const SEVERITY_BADGE_CLASSES: Record<
  NonNullable<AiContradictionReport['severity']>,
  string
> = {
  high: 'border-[#C46D5E]/55 bg-[#C46D5E]/15 text-[#D17F71]',
  medium: 'border-[#D49B4B]/55 bg-[#D49B4B]/15 text-[#DDA95F]',
  low: 'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]',
};

const FACT_TYPE_BADGE_CLASSES: Record<AiFactType, string> = {
  DIRECT_FACT:
    'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]',
  INFERENCE: 'border-[#6B93A6]/45 bg-[#6B93A6]/12 text-[#82A8BA]',
  SUPPLEMENT: 'border-[#D49B4B]/45 bg-[#D49B4B]/12 text-[#DDA95F]',
};

const SESSION_STATUS_LABELS: Record<AiImportSession['status'], string> = {
  VALIDATED: 'Активний',
  ROLLED_BACK: 'Відкочено',
  REJECTED_PACKAGE: 'Відхилений пакет',
};

export function AiReportsPanel({
  aiImports,
  aiProposals,
  chaptersMeta,
  worldEntities,
  worldSchema,
  onOpenChapter,
  onOpenEntity,
}: AiReportsPanelProps) {
  const [subTab, setSubTab] = useState<ReportsSubTab>('contradictions');

  // Sub-tab 1: Contradictions filters
  const [contraSessionFilter, setContraSessionFilter] = useState<string>('ALL');
  const [contraSeverityFilter, setContraSeverityFilter] =
    useState<SeverityFilter>('ALL');

  // Sub-tab 2: Author Questions filter
  const [questionSessionFilter, setQuestionSessionFilter] =
    useState<string>('ALL');

  // Sub-tab 3: Facts & Rejected filters
  const [factsStatusFilter, setFactsStatusFilter] =
    useState<FactsStatusFilter>('ALL');
  const [factsTypeFilter, setFactsTypeFilter] =
    useState<FactsTypeFilter>('ALL');
  const [factsSessionFilter, setFactsSessionFilter] = useState<string>('ALL');

  // Sub-tab 4: Session comparison
  const comparableSessions = useMemo(
    () => aiImports.filter((s) => s.status !== 'REJECTED_PACKAGE'),
    [aiImports]
  );

  const [sessionAId, setSessionAId] = useState<string>(
    () => comparableSessions[0]?.import_id ?? ''
  );
  const [sessionBId, setSessionBId] = useState<string>(
    () =>
      comparableSessions[1]?.import_id ??
      comparableSessions[0]?.import_id ??
      ''
  );

  useEffect(() => {
    if (comparableSessions.length >= 1) {
      if (!comparableSessions.some((s) => s.import_id === sessionAId)) {
        setSessionAId(comparableSessions[0].import_id);
      }
      if (!comparableSessions.some((s) => s.import_id === sessionBId)) {
        setSessionBId(
          (comparableSessions[1] ?? comparableSessions[0]).import_id
        );
      }
    }
  }, [comparableSessions, sessionAId, sessionBId]);

  const chapterById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const entityById = useMemo(
    () => new Map(worldEntities.map((e) => [e.id, e])),
    [worldEntities]
  );

  const sessionOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'ALL', label: 'Усі сеанси' },
      ...comparableSessions.map((s) => ({
        value: s.import_id,
        label: `${s.import_id} (${formatDateShortUk(s.imported_at)}, ${formatTimeShortUk(s.imported_at)})`,
      })),
    ],
    [comparableSessions]
  );

  const severityOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'ALL', label: 'Усі рівні' },
      { value: 'high', label: 'Висока' },
      { value: 'medium', label: 'Середня' },
      { value: 'low', label: 'Низька' },
    ],
    []
  );

  // Aggregate contradictions across sessions
  const allContradictions = useMemo(() => {
    const list: {
      session: AiImportSession;
      item: AiContradictionReport;
    }[] = [];
    for (const sess of aiImports) {
      for (const c of sess.contradictions ?? []) {
        list.push({ session: sess, item: c });
      }
    }
    return list;
  }, [aiImports]);

  const filteredContradictions = useMemo(() => {
    return allContradictions.filter(({ session, item }) => {
      if (
        contraSessionFilter !== 'ALL' &&
        session.import_id !== contraSessionFilter
      ) {
        return false;
      }
      const sev = item.severity ?? 'medium';
      if (contraSeverityFilter !== 'ALL' && sev !== contraSeverityFilter) {
        return false;
      }
      return true;
    });
  }, [allContradictions, contraSessionFilter, contraSeverityFilter]);

  // Aggregate questions across sessions
  const allQuestions = useMemo(() => {
    const list: {
      session: AiImportSession;
      item: AiImportSession['questions_for_author'][number];
    }[] = [];
    for (const sess of aiImports) {
      for (const q of sess.questions_for_author ?? []) {
        list.push({ session: sess, item: q });
      }
    }
    return list;
  }, [aiImports]);

  const filteredQuestions = useMemo(() => {
    return allQuestions.filter(({ session }) => {
      if (
        questionSessionFilter !== 'ALL' &&
        session.import_id !== questionSessionFilter
      ) {
        return false;
      }
      return true;
    });
  }, [allQuestions, questionSessionFilter]);

  // Facts & Rejected summary and filtering
  const proposalCounts = useMemo(() => {
    let accepted = 0;
    let rejected = 0;
    let postponed = 0;
    let pending = 0;
    for (const p of aiProposals) {
      if (p.status === 'ACCEPTED' || p.status === 'EDITED_ACCEPTED') {
        accepted += 1;
      } else if (p.status === 'REJECTED') {
        rejected += 1;
      } else if (p.status === 'POSTPONED') {
        postponed += 1;
      } else if (p.status === 'PENDING') {
        pending += 1;
      }
    }
    return { accepted, rejected, postponed, pending, total: aiProposals.length };
  }, [aiProposals]);

  const factsStatusOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'ALL', label: `Усі рішення (${proposalCounts.total})` },
      { value: 'ACCEPTED', label: `Прийняті (${proposalCounts.accepted})` },
      { value: 'REJECTED', label: `Відхилені (${proposalCounts.rejected})` },
      { value: 'POSTPONED', label: `Відкладені (${proposalCounts.postponed})` },
      { value: 'PENDING', label: `На розгляді (${proposalCounts.pending})` },
    ],
    [proposalCounts]
  );

  const factsTypeOptions = useMemo<CustomSelectOption[]>(
    () => [
      { value: 'ALL', label: 'Усі типи фактів' },
      { value: 'DIRECT_FACT', label: AI_FACT_TYPE_LABELS.DIRECT_FACT },
      { value: 'INFERENCE', label: AI_FACT_TYPE_LABELS.INFERENCE },
      { value: 'SUPPLEMENT', label: AI_FACT_TYPE_LABELS.SUPPLEMENT },
    ],
    []
  );

  const filteredFacts = useMemo(() => {
    return aiProposals.filter((prop) => {
      if (
        factsSessionFilter !== 'ALL' &&
        prop.importId !== factsSessionFilter
      ) {
        return false;
      }
      if (factsTypeFilter !== 'ALL' && prop.factType !== factsTypeFilter) {
        return false;
      }
      if (factsStatusFilter === 'ACCEPTED') {
        return (
          prop.status === 'ACCEPTED' || prop.status === 'EDITED_ACCEPTED'
        );
      }
      if (factsStatusFilter === 'REJECTED') {
        return prop.status === 'REJECTED';
      }
      if (factsStatusFilter === 'POSTPONED') {
        return prop.status === 'POSTPONED';
      }
      if (factsStatusFilter === 'PENDING') {
        return prop.status === 'PENDING';
      }
      return true;
    });
  }, [aiProposals, factsSessionFilter, factsTypeFilter, factsStatusFilter]);

  const compareSelectOptions = useMemo<CustomSelectOption[]>(
    () =>
      comparableSessions.map((s) => ({
        value: s.import_id,
        label: `${s.import_id} (${formatDateShortUk(s.imported_at)}, ${formatTimeShortUk(s.imported_at)})`,
      })),
    [comparableSessions]
  );

  const sessionA = useMemo(
    () =>
      comparableSessions.find((s) => s.import_id === sessionAId) ??
      comparableSessions[0] ??
      null,
    [comparableSessions, sessionAId]
  );

  const sessionB = useMemo(
    () =>
      comparableSessions.find((s) => s.import_id === sessionBId) ??
      comparableSessions[1] ??
      comparableSessions[0] ??
      null,
    [comparableSessions, sessionBId]
  );

  const renderProposalValueSummary = (prop: AiProposal): string => {
    if (prop.type === 'CREATE_ENTITY') {
      const catCode = String(prop.payload.categoryCode ?? '');
      const catLabel = getCategoryLabel(catCode, worldSchema);
      const summary = String(prop.payload.summary ?? '').trim();
      return summary
        ? `${catLabel}: ${summary}`
        : `Створення сутності в категорії «${catLabel}»`;
    }
    if (prop.type === 'CREATE_RELATION') {
      const relCode = String(prop.payload.relationTypeCode ?? '');
      const relLabel =
        String(prop.payload.labelOverride || '').trim() ||
        getRelationTypeDef(relCode, worldSchema)?.label ||
        relCode;
      const desc = String(prop.payload.description ?? '').trim();
      return desc ? `${relLabel} — ${desc}` : `Зв’язок типу «${relLabel}»`;
    }
    const val =
      prop.status === 'EDITED_ACCEPTED' && prop.appliedValue !== undefined
        ? prop.appliedValue
        : prop.proposedValue;
    return formatChangelogValue(prop.fieldKey ?? 'summary', val, {
      schema: worldSchema,
      entities: worldEntities,
      chaptersMeta,
    });
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Bar */}
      <OrnateCard contentClassName="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Центр звітів AI-аналізу
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Зведений огляд помічених суперечностей, уточнювальних питань, журналу рішень щодо фактів та порівняння сеансів.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Підрозділи Центру звітів"
          className="inline-flex flex-wrap sm:flex-nowrap min-h-10 p-1 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] gap-1 self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'contradictions'}
            onClick={() => setSubTab('contradictions')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'contradictions'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span>Суперечності</span>
            <span className="text-[11px] text-[var(--gold-primary)] tabular-nums">
              ({allContradictions.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'questions'}
            onClick={() => setSubTab('questions')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'questions'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span>Питання до автора</span>
            <span className="text-[11px] text-[var(--gold-primary)] tabular-nums">
              ({allQuestions.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'facts'}
            onClick={() => setSubTab('facts')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'facts'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span>Факти та відхилені</span>
            <span className="text-[11px] text-[var(--gold-primary)] tabular-nums">
              ({aiProposals.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'comparison'}
            onClick={() => setSubTab('comparison')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'comparison'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span>Порівняння сеансів</span>
          </button>
        </div>
      </OrnateCard>

      {/* ================================================================ */}
      {/* SUB-TAB 1: CONTRADICTIONS (СУПЕРЕЧНОСТІ)                         */}
      {/* ================================================================ */}
      {subTab === 'contradictions' && (
        <div className="space-y-4">
          <OrnateCard contentClassName="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-secondary)]">
              Потенційні розбіжності між розділами рукопису та енциклопедією світу, зафіксовані у відповідях ШІ.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto sm:min-w-[420px]">
              <CustomSelect
                options={sessionOptions}
                value={contraSessionFilter}
                onChange={setContraSessionFilter}
                ariaLabel="Фільтр суперечностей за сеансом"
              />
              <CustomSelect
                options={severityOptions}
                value={contraSeverityFilter}
                onChange={(val) =>
                  setContraSeverityFilter(val as SeverityFilter)
                }
                ariaLabel="Фільтр суперечностей за рівнем важливості"
              />
            </div>
          </OrnateCard>

          {filteredContradictions.length === 0 ? (
            <OrnateCard contentClassName="p-8 text-center">
              <AlertTriangle className="w-8 h-8 text-[var(--gold-primary)]/75 mx-auto mb-2.5" />
              <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Суперечностей не знайдено
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                {allContradictions.length === 0
                  ? 'У завантажених сеансах імпорту ШІ ще немає зафіксованих суперечностей.'
                  : 'Жодна суперечність не відповідає вибраним фільтрам сеансу або важливості.'}
              </p>
            </OrnateCard>
          ) : (
            <div className="space-y-3">
              {filteredContradictions.map(({ session, item }, idx) => {
                const sev = item.severity ?? 'medium';
                const chapter = item.source_chapter_id
                  ? chapterById.get(item.source_chapter_id) ?? null
                  : null;
                const relatedEntities = (item.related_entity_ids ?? [])
                  .map((id) => entityById.get(id))
                  .filter((e): e is WorldEntity => Boolean(e));

                return (
                  <OrnateCard
                    key={`${session.import_id}-${item.id}-${idx}`}
                    contentClassName="p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[var(--gold-divider)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-medium px-2.5 py-0.5 rounded border ${SEVERITY_BADGE_CLASSES[sev]}`}
                        >
                          Важливість: {SEVERITY_LABELS[sev]}
                        </span>
                        <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </h3>
                      </div>

                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        Сеанс{' '}
                        <code className="font-code text-[var(--text-secondary)]">
                          {session.import_id}
                        </code>{' '}
                        · {formatDateShortUk(session.imported_at)},{' '}
                        {formatTimeShortUk(session.imported_at)}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                      {item.description}
                    </p>

                    {(chapter || relatedEntities.length > 0) && (
                      <div className="pt-2 border-t border-[var(--gold-divider)]/60 flex flex-wrap items-center gap-2 text-xs">
                        {chapter && (
                          <button
                            type="button"
                            onClick={() => onOpenChapter(chapter.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-[var(--gold-primary)] font-medium transition-colors"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Розділ: {chapter.title}</span>
                          </button>
                        )}

                        {relatedEntities.map((ent) => (
                          <button
                            key={ent.id}
                            type="button"
                            onClick={() => onOpenEntity(ent.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-border)] text-[var(--text-primary)] transition-colors"
                            title="Відкрити сутність у Світі"
                          >
                            <span>{ent.name}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              ({getCategoryLabel(ent.categoryCode, worldSchema)})
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </OrnateCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* SUB-TAB 2: AUTHOR QUESTIONS (ПИТАННЯ ДО АВТОРА)                  */}
      {/* ================================================================ */}
      {subTab === 'questions' && (
        <div className="space-y-4">
          <OrnateCard contentClassName="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-secondary)]">
              Уточнювальні запитання від ШІ щодо неоднозначних деталей сюжету, хронології або зв’язків.
            </div>
            <div className="w-full sm:w-72">
              <CustomSelect
                options={sessionOptions}
                value={questionSessionFilter}
                onChange={setQuestionSessionFilter}
                ariaLabel="Фільтр питань за сеансом"
              />
            </div>
          </OrnateCard>

          {filteredQuestions.length === 0 ? (
            <OrnateCard contentClassName="p-8 text-center">
              <HelpCircle className="w-8 h-8 text-[var(--gold-primary)]/75 mx-auto mb-2.5" />
              <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Питань до автора немає
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                {allQuestions.length === 0
                  ? 'У жодному сеансі імпорту ШІ ще не надходило уточнювальних запитань.'
                  : 'У вибраному сеансі імпорту запитань немає.'}
              </p>
            </OrnateCard>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map(({ session, item }, idx) => {
                const chapter = item.source_chapter_id
                  ? chapterById.get(item.source_chapter_id) ?? null
                  : null;
                return (
                  <OrnateCard
                    key={`${session.import_id}-${item.id}-${idx}`}
                    contentClassName="p-5 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gold-primary)]">
                        <HelpCircle className="w-4 h-4 shrink-0" />
                        <span>Запитання #{idx + 1}</span>
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        Сеанс{' '}
                        <code className="font-code text-[var(--text-secondary)]">
                          {session.import_id}
                        </code>{' '}
                        · {formatDateShortUk(session.imported_at)},{' '}
                        {formatTimeShortUk(session.imported_at)}
                      </span>
                    </div>

                    <div className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)] leading-snug">
                      {item.question}
                    </div>

                    {item.context && (
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {item.context}
                      </p>
                    )}

                    {chapter && (
                      <div className="pt-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenChapter(chapter.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--gold-primary)] font-medium transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Розділ: {chapter.title}</span>
                        </button>
                      </div>
                    )}
                  </OrnateCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* SUB-TAB 3: FACTS & REJECTED (ФАКТИ ТА ВІДХИЛЕНІ)                 */}
      {/* ================================================================ */}
      {subTab === 'facts' && (
        <div className="space-y-4">
          {/* Summary Counters + Uniform h-10 Filter Bar */}
          <OrnateCard contentClassName="p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                <div className="text-[var(--text-muted)]">Прийнято</div>
                <div className="text-lg font-semibold text-emerald-400 tabular-nums mt-0.5">
                  {formatNumberUk(proposalCounts.accepted)}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                <div className="text-[var(--text-muted)]">Відхилено</div>
                <div className="text-lg font-semibold text-[var(--danger-text)] tabular-nums mt-0.5">
                  {formatNumberUk(proposalCounts.rejected)}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                <div className="text-[var(--text-muted)]">Відкладено</div>
                <div className="text-lg font-semibold text-[var(--text-secondary)] tabular-nums mt-0.5">
                  {formatNumberUk(proposalCounts.postponed)}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[var(--gold-border)] bg-[var(--bg-active)]">
                <div className="text-[var(--gold-primary)]">На розгляді</div>
                <div className="text-lg font-semibold text-[var(--gold-primary)] tabular-nums mt-0.5">
                  {formatNumberUk(proposalCounts.pending)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <CustomSelect
                options={factsStatusOptions}
                value={factsStatusFilter}
                onChange={(val) =>
                  setFactsStatusFilter(val as FactsStatusFilter)
                }
                ariaLabel="Фільтр за рішенням автора"
              />
              <CustomSelect
                options={factsTypeOptions}
                value={factsTypeFilter}
                onChange={(val) => setFactsTypeFilter(val as FactsTypeFilter)}
                ariaLabel="Фільтр за типом факту"
              />
              <CustomSelect
                options={sessionOptions}
                value={factsSessionFilter}
                onChange={setFactsSessionFilter}
                ariaLabel="Фільтр за сеансом імпорту"
              />
            </div>
          </OrnateCard>

          {filteredFacts.length === 0 ? (
            <OrnateCard contentClassName="p-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-[var(--gold-primary)]/75 mx-auto mb-2.5" />
              <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Записів за вибраними фільтрами немає
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                {aiProposals.length === 0
                  ? 'Журнал фактів і рішень порожній. Імпортуйте пакет відповіді ШІ у вкладці «Імпорт».'
                  : 'Змініть параметри фільтрації, щоб переглянути інші операції.'}
              </p>
            </OrnateCard>
          ) : (
            <div className="space-y-3">
              {filteredFacts.map((prop) => {
                const chapter = prop.sourceChapterId
                  ? chapterById.get(prop.sourceChapterId) ?? null
                  : null;
                const statusBadgeClass =
                  prop.status === 'ACCEPTED' ||
                  prop.status === 'EDITED_ACCEPTED'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : prop.status === 'REJECTED'
                    ? 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]'
                    : prop.status === 'POSTPONED'
                    ? 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-muted)]'
                    : 'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]';

                const targetEntityId =
                  prop.resolvedEntityId ||
                  (typeof prop.payload.targetEntityId === 'string'
                    ? prop.payload.targetEntityId
                    : '');
                const linkedEntity = targetEntityId
                  ? entityById.get(targetEntityId) ?? null
                  : null;

                return (
                  <OrnateCard
                    key={prop.id}
                    contentClassName="p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-2.5 border-b border-[var(--gold-divider)]">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-primary)]">
                            {AI_OPERATION_TYPE_LABELS[prop.type]}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2.5 py-0.5 rounded border ${
                              FACT_TYPE_BADGE_CLASSES[prop.factType]
                            }`}
                          >
                            {AI_FACT_TYPE_LABELS[prop.factType]}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2.5 py-0.5 rounded border ${statusBadgeClass}`}
                          >
                            {AI_PROPOSAL_STATUS_LABELS[prop.status]}
                          </span>
                        </div>

                        <h4 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                          {prop.targetLabel}
                          {prop.fieldLabel ? (
                            <span className="text-base font-normal text-[var(--gold-primary)]">
                              {' '}
                              · {prop.fieldLabel}
                            </span>
                          ) : null}
                        </h4>
                      </div>

                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        Сеанс <code className="font-code">{prop.importId}</code>
                        {prop.decidedAt
                          ? ` · ${formatDateShortUk(prop.decidedAt)}, ${formatTimeShortUk(prop.decidedAt)}`
                          : ''}
                      </div>
                    </div>

                    <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-xs space-y-1.5">
                      <div className="text-[var(--text-muted)]">
                        {prop.status === 'EDITED_ACCEPTED'
                          ? 'Застосоване значення (відредаговано автором):'
                          : prop.status === 'ACCEPTED'
                          ? 'Застосоване значення:'
                          : 'Запропоноване значення:'}
                      </div>
                      <div className="text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                        {renderProposalValueSummary(prop)}
                      </div>
                    </div>

                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      <span className="text-[var(--text-muted)]">
                        Обґрунтування ШІ:{' '}
                      </span>
                      {prop.reason}
                    </div>

                    {prop.sourceQuote && (
                      <div className="text-xs text-[var(--text-muted)] italic flex items-start gap-2">
                        <Quote className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0 mt-0.5" />
                        <span>«{prop.sourceQuote}»</span>
                      </div>
                    )}

                    {prop.status === 'REJECTED' && prop.rejectionNote && (
                      <div className="p-2.5 rounded border border-[var(--danger-border)]/70 bg-[var(--danger-bg)]/40 text-xs text-[var(--danger-text)]">
                        Причина відхилення автором: {prop.rejectionNote}
                      </div>
                    )}

                    {(chapter || linkedEntity) && (
                      <div className="pt-2 border-t border-[var(--gold-divider)]/60 flex flex-wrap items-center gap-2 text-xs">
                        {chapter && (
                          <button
                            type="button"
                            onClick={() => onOpenChapter(chapter.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-[var(--gold-primary)] font-medium transition-colors"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Розділ: {chapter.title}</span>
                          </button>
                        )}
                        {linkedEntity && (
                          <button
                            type="button"
                            onClick={() => onOpenEntity(linkedEntity.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-border)] text-[var(--text-primary)] transition-colors"
                          >
                            <span>Сутність: {linkedEntity.name}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </OrnateCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* SUB-TAB 4: SESSION COMPARISON (ПОРІВНЯННЯ СЕАНСІВ)               */}
      {/* ================================================================ */}
      {subTab === 'comparison' && (
        <div className="space-y-4">
          {comparableSessions.length < 2 ? (
            <OrnateCard contentClassName="p-9 text-center space-y-2.5">
              <FileBarChart2 className="w-9 h-9 text-[var(--gold-primary)]/80 mx-auto" />
              <div className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Недостатньо сеансів для порівняння
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                Для порівняння результатів AI-аналізу потрібно щонайменше 2 перевірені сеанси імпорту (наразі доступно:{' '}
                <strong className="text-[var(--gold-primary)]">
                  {comparableSessions.length}
                </strong>
                ).
              </p>
            </OrnateCard>
          ) : (
            <>
              <OrnateCard contentClassName="p-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                      Сеанс A (базовий)
                    </label>
                    <CustomSelect
                      options={compareSelectOptions}
                      value={sessionA?.import_id ?? ''}
                      onChange={setSessionAId}
                      ariaLabel="Вибір Сеансу A"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                      Сеанс B (порівнюваний)
                    </label>
                    <CustomSelect
                      options={compareSelectOptions}
                      value={sessionB?.import_id ?? ''}
                      onChange={setSessionBId}
                      ariaLabel="Вибір Сеансу B"
                    />
                  </div>
                </div>
              </OrnateCard>

              {sessionA && sessionB && (
                <OrnateCard contentClassName="p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--gold-divider)]">
                    <div className="flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-[var(--gold-primary)]" />
                      <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                        Зіставлення показників сеансів
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">
                      Різниця (Сеанс B відносно Сеансу A)
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--gold-divider)] text-[var(--text-muted)] text-xs">
                          <th className="py-2.5 pr-4 font-medium">Показник</th>
                          <th className="py-2.5 px-4 font-medium">
                            Сеанс A ({sessionA.import_id})
                          </th>
                          <th className="py-2.5 px-4 font-medium">
                            Сеанс B ({sessionB.import_id})
                          </th>
                          <th className="py-2.5 pl-4 font-medium text-right">
                            Різниця (Δ)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--gold-divider)]/60">
                        <tr>
                          <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                            Дата та час імпорту
                          </td>
                          <td className="py-2.5 px-4 tabular-nums text-[var(--text-primary)]">
                            {formatDateShortUk(sessionA.imported_at)},{' '}
                            {formatTimeShortUk(sessionA.imported_at)}
                          </td>
                          <td className="py-2.5 px-4 tabular-nums text-[var(--text-primary)]">
                            {formatDateShortUk(sessionB.imported_at)},{' '}
                            {formatTimeShortUk(sessionB.imported_at)}
                          </td>
                          <td className="py-2.5 pl-4 text-right text-[var(--text-muted)]">
                            —
                          </td>
                        </tr>

                        <tr>
                          <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                            Пов’язаний export_id
                          </td>
                          <td className="py-2.5 px-4 font-code text-xs text-[var(--gold-primary)]">
                            {sessionA.export_id}
                          </td>
                          <td className="py-2.5 px-4 font-code text-xs text-[var(--gold-primary)]">
                            {sessionB.export_id}
                          </td>
                          <td className="py-2.5 pl-4 text-right text-xs text-[var(--text-muted)]">
                            {sessionA.export_id === sessionB.export_id
                              ? 'Той самий експорт'
                              : 'Різні експорти'}
                          </td>
                        </tr>

                        <tr>
                          <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                            Статус сеансу
                          </td>
                          <td className="py-2.5 px-4 text-[var(--text-primary)]">
                            {SESSION_STATUS_LABELS[sessionA.status]}
                          </td>
                          <td className="py-2.5 px-4 text-[var(--text-primary)]">
                            {SESSION_STATUS_LABELS[sessionB.status]}
                          </td>
                          <td className="py-2.5 pl-4 text-right text-[var(--text-muted)]">
                            —
                          </td>
                        </tr>

                        {(
                          [
                            {
                              label: 'Усього операцій у пакеті',
                              valA: sessionA.summary.total,
                              valB: sessionB.summary.total,
                            },
                            {
                              label: 'Прийнято пропозицій',
                              valA: sessionA.summary.accepted,
                              valB: sessionB.summary.accepted,
                            },
                            {
                              label: 'Відхилено пропозицій',
                              valA: sessionA.summary.rejected,
                              valB: sessionB.summary.rejected,
                            },
                            {
                              label: 'Відкладено пропозицій',
                              valA: sessionA.summary.postponed,
                              valB: sessionB.summary.postponed,
                            },
                            {
                              label: 'На розгляді (PENDING)',
                              valA: sessionA.summary.pending,
                              valB: sessionB.summary.pending,
                            },
                            {
                              label: 'Дублікатів пропущено',
                              valA: sessionA.summary.duplicatesSkipped,
                              valB: sessionB.summary.duplicatesSkipped,
                            },
                            {
                              label: 'Помилок валідації',
                              valA: sessionA.summary.invalid,
                              valB: sessionB.summary.invalid,
                            },
                            {
                              label: 'Помічених суперечностей',
                              valA: sessionA.contradictions.length,
                              valB: sessionB.contradictions.length,
                            },
                            {
                              label: 'Питань до автора',
                              valA: sessionA.questions_for_author.length,
                              valB: sessionB.questions_for_author.length,
                            },
                          ] as const
                        ).map((row) => {
                          const delta = row.valB - row.valA;
                          const deltaText =
                            delta > 0
                              ? `+${formatNumberUk(delta)}`
                              : delta < 0
                              ? formatNumberUk(delta)
                              : '0';
                          const deltaClass =
                            delta > 0
                              ? 'text-[var(--gold-primary)] font-medium'
                              : delta < 0
                              ? 'text-[#82A8BA] font-medium'
                              : 'text-[var(--text-muted)]';

                          return (
                            <tr key={row.label}>
                              <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                                {row.label}
                              </td>
                              <td className="py-2.5 px-4 tabular-nums text-[var(--text-primary)] font-medium">
                                {formatNumberUk(row.valA)}
                              </td>
                              <td className="py-2.5 px-4 tabular-nums text-[var(--text-primary)] font-medium">
                                {formatNumberUk(row.valB)}
                              </td>
                              <td
                                className={`py-2.5 pl-4 text-right tabular-nums ${deltaClass}`}
                              >
                                {deltaText}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </OrnateCard>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
