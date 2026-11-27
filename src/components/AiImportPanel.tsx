import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileJson,
  HelpCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AiImportSession,
  AiProposal,
  ChapterMeta,
  EditorTheme,
  ToastNotice,
  WorldEntity,
  WorldSchema,
} from '../types/models';
import { AiProposalCard } from './AiProposalCard';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { OrnateCard } from './OrnateCard';
import { ConfirmModal } from './Modals';
import {
  formatDateShortUk,
  formatNumberUk,
  formatTimeShortUk,
  pluralizeUk,
} from '../utils/textMetrics';
import { useI18n } from '../i18n/I18nContext';

interface AiImportPanelProps {
  aiImports: AiImportSession[];
  aiProposals: AiProposal[];
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  theme: EditorTheme;
  onImportAiResponse: (
    rawText: string
  ) => Promise<{ ok: boolean; error?: string; session?: AiImportSession }>;
  onAcceptProposal: (
    proposalId: string,
    editedOverride?: Record<string, unknown>
  ) => Promise<boolean>;
  onRejectProposal: (
    proposalId: string,
    rejectionNote?: string
  ) => Promise<void>;
  onPostponeProposal: (proposalId: string) => Promise<void>;
  onRollbackSession: (importId: string) => Promise<void>;
  onOpenChapter: (chapterId: string) => void;
  onNotify: (kind: ToastNotice['kind'], message: string) => void;
  showTechnicalDetails?: boolean;
}

type QueueStatusFilter =
  | 'PENDING'
  | 'POSTPONED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'ALL';

export function AiImportPanel({
  aiImports,
  aiProposals,
  worldSchema,
  worldEntities,
  chaptersMeta,
  theme,
  onImportAiResponse,
  onAcceptProposal,
  onRejectProposal,
  onPostponeProposal,
  onRollbackSession,
  onOpenChapter,
  onNotify,
  showTechnicalDetails = false,
}: AiImportPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [rawJsonText, setRawJsonText] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [lastValidationError, setLastValidationError] = useState<string | null>(
    null
  );
  const [focusedSessionId, setFocusedSessionId] = useState<string | null>(null);
  const [showIssuesList, setShowIssuesList] = useState(true);
  const [showQuestionsAndContradictions, setShowQuestionsAndContradictions] =
    useState(false);

  const [statusFilter, setStatusFilter] =
    useState<QueueStatusFilter>('PENDING');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [rollbackTargetSession, setRollbackTargetSession] =
    useState<AiImportSession | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const sessionById = useMemo(
    () => new Map(aiImports.map((s) => [s.import_id, s])),
    [aiImports]
  );

  const chapterById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const activeReportSession = useMemo(() => {
    if (focusedSessionId && sessionById.has(focusedSessionId)) {
      return sessionById.get(focusedSessionId)!;
    }
    return aiImports[0] ?? null;
  }, [focusedSessionId, sessionById, aiImports]);

  const queueCounts = useMemo(() => {
    let pending = 0;
    let postponed = 0;
    let accepted = 0;
    let rejected = 0;
    for (const p of aiProposals) {
      if (p.status === 'PENDING') pending += 1;
      else if (p.status === 'POSTPONED') postponed += 1;
      else if (p.status === 'ACCEPTED' || p.status === 'EDITED_ACCEPTED') {
        accepted += 1;
      } else if (p.status === 'REJECTED') rejected += 1;
    }
    return {
      pending,
      postponed,
      accepted,
      rejected,
      all: aiProposals.length,
    };
  }, [aiProposals]);

  const statusFilterOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: 'PENDING',
        label: isEn
          ? `Pending review (${queueCounts.pending})`
          : `На розгляді (${queueCounts.pending})`,
      },
      {
        value: 'POSTPONED',
        label: isEn
          ? `Postponed (${queueCounts.postponed})`
          : `Відкладені (${queueCounts.postponed})`,
      },
      {
        value: 'ACCEPTED',
        label: isEn
          ? `Accepted (${queueCounts.accepted})`
          : `Прийняті (${queueCounts.accepted})`,
      },
      {
        value: 'REJECTED',
        label: isEn
          ? `Rejected (${queueCounts.rejected})`
          : `Відхилені (${queueCounts.rejected})`,
      },
      {
        value: 'ALL',
        label: isEn
          ? `All proposals (${queueCounts.all})`
          : `Усі пропозиції (${queueCounts.all})`,
      },
    ],
    [queueCounts, isEn]
  );

  const sessionFilterOptions = useMemo<CustomSelectOption[]>(
    () => [
      {
        value: 'ALL',
        label: isEn ? 'All import sessions' : 'Усі сеанси імпорту',
      },
      ...aiImports
        .filter((s) => s.status !== 'REJECTED_PACKAGE')
        .map((s) => ({
          value: s.import_id,
          label: showTechnicalDetails
            ? `${s.import_id} (${formatDateShortUk(s.imported_at, lang)}, ${formatTimeShortUk(s.imported_at, lang)})`
            : isEn
            ? `Session from ${formatDateShortUk(s.imported_at, lang)}, ${formatTimeShortUk(s.imported_at, lang)}`
            : `Сеанс від ${formatDateShortUk(s.imported_at, lang)}, ${formatTimeShortUk(s.imported_at, lang)}`,
        })),
    ],
    [aiImports, showTechnicalDetails, isEn, lang]
  );

  const filteredProposals = useMemo(() => {
    return aiProposals.filter((prop) => {
      if (sessionFilter !== 'ALL' && prop.importId !== sessionFilter) {
        return false;
      }
      if (statusFilter === 'PENDING') return prop.status === 'PENDING';
      if (statusFilter === 'POSTPONED') return prop.status === 'POSTPONED';
      if (statusFilter === 'ACCEPTED') {
        return (
          prop.status === 'ACCEPTED' || prop.status === 'EDITED_ACCEPTED'
        );
      }
      if (statusFilter === 'REJECTED') return prop.status === 'REJECTED';
      return true;
    });
  }, [aiProposals, sessionFilter, statusFilter]);

  const handleLoadJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawJsonText(text);
      setLastValidationError(null);
      onNotify(
        'info',
        isEn
          ? `Loaded file "${file.name}". Click "Validate & Create Cards".`
          : `Завантажено файл «${file.name}». Натисніть «Перевірити та створити картки».`
      );
    } catch {
      onNotify(
        'error',
        isEn
          ? 'Failed to read the selected JSON file.'
          : 'Не вдалося прочитати вибраний JSON-файл.'
      );
    }
  };

  const handleValidateAndImport = async () => {
    if (isValidating) return;
    setIsValidating(true);
    setLastValidationError(null);
    try {
      const res = await onImportAiResponse(rawJsonText);
      if (res.session) {
        setFocusedSessionId(res.session.import_id);
      }
      if (!res.ok) {
        setLastValidationError(
          res.error ??
            (isEn
              ? 'Package failed Protocol v2.0 validation.'
              : 'Пакет не пройшов перевірку протоколу v2.0.')
        );
      } else {
        setRawJsonText('');
        if (res.session && res.session.summary.pending > 0) {
          setStatusFilter('PENDING');
          setSessionFilter(res.session.import_id);
        }
      }
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden JSON File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleLoadJsonFile(e)}
        className="hidden"
      />

      {/* 1. AI JSON v2.0 Input & Validation Trigger Card */}
      <OrnateCard as="section" contentClassName="p-6 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--gold-divider)]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gold-primary)] mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {showTechnicalDetails
                  ? isEn
                    ? 'Strict Offline Protocol v2.0 Validator'
                    : 'Суворий офлайн-валідатор протоколу v2.0'
                  : isEn
                  ? 'Safe Offline AI Response Verification'
                  : 'Безпечна офлайн-перевірка відповіді ШІ'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
              {showTechnicalDetails
                ? isEn
                  ? 'Import AI Response (JSON v2.0)'
                  : 'Імпорт відповіді ШІ (JSON v2.0)'
                : isEn
                ? 'Import AI Response'
                : 'Імпорт відповіді ШІ'}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
              {isEn ? (
                <>
                  Paste a JSON response from an external AI or upload a{' '}
                  <code className="font-code text-[var(--gold-primary)]">
                    .json
                  </code>{' '}
                  file. No operation is applied automatically — all valid
                  proposals enter the manual review queue.
                </>
              ) : (
                <>
                  Вставте JSON-відповідь від зовнішнього ШІ або завантажте файл{' '}
                  <code className="font-code text-[var(--gold-primary)]">
                    .json
                  </code>
                  . Жодна операція не застосовується автоматично — усі дійсні пропозиції стають у чергу ручного розгляду.
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.value = '';
                  fileInputRef.current.click();
                }
              }}
              className="h-10 px-4 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileJson className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>{isEn ? 'Upload .json' : 'Завантажити .json'}</span>
            </button>

            {rawJsonText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRawJsonText('');
                  setLastValidationError(null);
                }}
                title={isEn ? 'Clear field' : 'Очистити поле'}
                className="h-10 px-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear' : 'Очистити'}</span>
              </button>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="ai-import-json-textarea"
            className="block text-xs text-[var(--text-muted)] mb-1.5"
          >
            {showTechnicalDetails
              ? isEn
                ? 'AI response package content (required keys: protocol_version, export_id, ai_session_id, project_id, schema_fingerprint, operations)'
                : 'Вміст пакета відповіді ШІ (обов’язкові ключі: protocol_version, export_id, ai_session_id, project_id, schema_fingerprint, operations)'
              : isEn
              ? 'Paste the AI response text in JSON format or upload a file above'
              : 'Вставте текст відповіді ШІ у форматі JSON або завантажте файл вище'}
          </label>
          <textarea
            id="ai-import-json-textarea"
            rows={7}
            value={rawJsonText}
            onChange={(e) => setRawJsonText(e.target.value)}
            placeholder={
              showTechnicalDetails
                ? '{"protocol_version": "2.0", "export_id": "exp_...", "ai_session_id": "ais_...", "project_id": "...", "schema_fingerprint": "...", "operations": [...]}'
                : isEn
                ? 'Paste the JSON response generated by external AI here…'
                : 'Вставте сюди JSON-відповідь, яку згенерував зовнішній ШІ…'
            }
            className="w-full p-3.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none font-code text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
          />
        </div>

        {lastValidationError && (
          <div className="p-3.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] text-xs text-[var(--danger-text)] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                {showTechnicalDetails
                  ? isEn
                    ? 'Package rejected by validator:'
                    : 'Пакет відхилено валідатором:'
                  : isEn
                  ? 'Could not accept response:'
                  : 'Не вдалося прийняти відповідь:'}
              </div>
              <div>{lastValidationError}</div>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[var(--text-muted)]">
            {showTechnicalDetails
              ? isEn
                ? 'Verifies match against local export registry, SHA-256 schema fingerprint, author field protection, and deduplication.'
                : 'Перевіряється збіг із локальним реєстром експортів, відбитком схеми SHA-256, захистом авторських полів та дедуплікацією.'
              : isEn
              ? 'All proposals are checked against your book, protect your manual edits, and prevent duplicates.'
              : 'Усі пропозиції перевіряються на відповідність книзі, захищають ваші власні правки та не створюють дублікатів.'}
          </div>

          <button
            type="button"
            onClick={() => void handleValidateAndImport()}
            disabled={isValidating || rawJsonText.trim().length === 0}
            className="h-10 px-5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-50 inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-all shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isValidating
                ? isEn
                  ? 'Validating package…'
                  : 'Перевірка пакета…'
                : isEn
                ? 'Validate & Create Cards'
                : 'Перевірити та створити картки'}
            </span>
          </button>
        </div>
      </OrnateCard>

      {/* 2. Validation Summary Report for Active / Latest Import Session */}
      {activeReportSession && (
        <OrnateCard as="section" contentClassName="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--gold-divider)]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {showTechnicalDetails && (
                  <span className="text-xs font-code font-medium text-[var(--gold-primary)]">
                    {activeReportSession.import_id}
                  </span>
                )}
                <span
                  className={`text-[11px] px-2 py-0.5 rounded border ${
                    activeReportSession.status === 'REJECTED_PACKAGE'
                      ? 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]'
                      : activeReportSession.status === 'ROLLED_BACK'
                      ? 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-muted)]'
                      : 'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]'
                  }`}
                >
                  {activeReportSession.status === 'REJECTED_PACKAGE'
                    ? isEn
                      ? 'Rejected package'
                      : 'Відхилений пакет'
                    : activeReportSession.status === 'ROLLED_BACK'
                    ? isEn
                      ? 'Session rolled back'
                      : 'Сеанс відкочено'
                    : isEn
                    ? 'Package validated'
                    : 'Пакет перевірено'}
                </span>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatDateShortUk(activeReportSession.imported_at, lang)},{' '}
                  {formatTimeShortUk(activeReportSession.imported_at, lang)}
                </span>
              </div>
              <h3 className="font-display text-xl font-semibold text-[var(--text-primary)] mt-1">
                {showTechnicalDetails ? (
                  isEn ? (
                    <>
                      Import Validation Report (export{' '}
                      <code className="font-code text-base text-[var(--gold-primary)]">
                        {activeReportSession.export_id}
                      </code>
                      )
                    </>
                  ) : (
                    <>
                      Звіт перевірки імпорту (експорт{' '}
                      <code className="font-code text-base text-[var(--gold-primary)]">
                        {activeReportSession.export_id}
                      </code>
                      )
                    </>
                  )
                ) : isEn ? (
                  'Import Validation Summary'
                ) : (
                  'Підсумок перевірки імпорту'
                )}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeReportSession.issues.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowIssuesList((v) => !v)}
                  className="h-8 px-3 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5"
                >
                  <span>
                    {isEn ? 'Issues' : 'Зауваження'} (
                    {activeReportSession.issues.length})
                  </span>
                  {showIssuesList ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}

              {(activeReportSession.questions_for_author.length > 0 ||
                activeReportSession.contradictions.length > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    setShowQuestionsAndContradictions((v) => !v)
                  }
                  className="h-8 px-3 rounded border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--gold-primary)] inline-flex items-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Questions' : 'Запитання'} (
                    {activeReportSession.questions_for_author.length}) ·{' '}
                    {isEn ? 'Contradictions' : 'Суперечності'} (
                    {activeReportSession.contradictions.length})
                  </span>
                  {showQuestionsAndContradictions ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Summary Counters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="p-2.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
              <div className="text-[var(--text-muted)]">
                {isEn ? 'Total in package' : 'Усього в пакеті'}
              </div>
              <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                {formatNumberUk(activeReportSession.summary.total, lang)}
              </div>
            </div>
            <div className="p-2.5 rounded border border-[var(--gold-border)] bg-[var(--bg-active)]">
              <div className="text-[var(--gold-primary)]">
                {isEn ? 'Pending review' : 'На розгляді'}
              </div>
              <div className="text-base font-semibold text-[var(--gold-primary)] tabular-nums mt-0.5">
                {formatNumberUk(activeReportSession.summary.pending, lang)}
              </div>
            </div>
            <div className="p-2.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
              <div className="text-[var(--text-muted)]">
                {isEn ? 'Accepted' : 'Прийнято'}
              </div>
              <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                {formatNumberUk(activeReportSession.summary.accepted, lang)}
              </div>
            </div>
            <div className="p-2.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
              <div className="text-[var(--text-muted)]">
                {isEn ? 'Duplicates skipped' : 'Дублікатів пропущено'}
              </div>
              <div className="text-base font-semibold text-[var(--text-secondary)] tabular-nums mt-0.5">
                {formatNumberUk(
                  activeReportSession.summary.duplicatesSkipped,
                  lang
                )}
              </div>
            </div>
            <div className="p-2.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
              <div className="text-[var(--text-muted)]">
                {isEn ? 'Rejected by validation' : 'Відхилено валідацією'}
              </div>
              <div className="text-base font-semibold text-[var(--danger-text)] tabular-nums mt-0.5">
                {formatNumberUk(activeReportSession.summary.invalid, lang)}
              </div>
            </div>
          </div>

          {/* Issues / Duplicate Skips Breakdown */}
          {showIssuesList && activeReportSession.issues.length > 0 && (
            <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-2 max-h-56 overflow-y-auto text-xs">
              <div className="font-medium text-[var(--text-secondary)]">
                {isEn
                  ? 'Operation validation details:'
                  : 'Деталі перевірки операцій:'}
              </div>
              <ul className="space-y-1.5">
                {activeReportSession.issues.map((iss, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[var(--text-secondary)]"
                  >
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-code shrink-0 mt-0.5 ${
                        iss.kind === 'ERROR'
                          ? 'bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)]'
                          : iss.kind === 'CONFLICT'
                          ? 'bg-[#D49B4B]/15 text-[#DDA95F] border border-[#D49B4B]/40'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--gold-border-soft)]'
                      }`}
                    >
                      {iss.path}
                    </span>
                    <span>{iss.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Captured Author Questions & Contradictions */}
          {showQuestionsAndContradictions &&
            (activeReportSession.questions_for_author.length > 0 ||
              activeReportSession.contradictions.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-2">
                  <div className="font-medium text-[var(--gold-primary)]">
                    {isEn
                      ? `Clarifying questions for author (${activeReportSession.questions_for_author.length})`
                      : `Уточнювальні запитання до автора (${activeReportSession.questions_for_author.length})`}
                  </div>
                  {activeReportSession.questions_for_author.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      {isEn
                        ? 'No questions in this package.'
                        : 'Запитань у цьому пакеті немає.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeReportSession.questions_for_author.map((q) => {
                        const ch = q.source_chapter_id
                          ? chapterById.get(q.source_chapter_id)
                          : null;
                        return (
                          <li
                            key={q.id}
                            className="p-2.5 rounded border border-[var(--gold-border-soft)]/70 bg-[var(--bg-surface)] space-y-1"
                          >
                            <div className="text-[var(--text-primary)] font-medium">
                              {q.question}
                            </div>
                            {q.context && (
                              <div className="text-[var(--text-muted)]">
                                {q.context}
                              </div>
                            )}
                            {ch && (
                              <button
                                type="button"
                                onClick={() => onOpenChapter(ch.id)}
                                className="inline-flex items-center gap-1 text-[var(--gold-primary)] hover:underline"
                              >
                                <BookOpen className="w-3 h-3" />
                                <span>{ch.title}</span>
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] space-y-2">
                  <div className="font-medium text-[#DDA95F]">
                    {isEn
                      ? `Flagged contradictions (${activeReportSession.contradictions.length})`
                      : `Помічені суперечності (${activeReportSession.contradictions.length})`}
                  </div>
                  {activeReportSession.contradictions.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      {isEn
                        ? 'No contradictions recorded in this package.'
                        : 'Суперечностей у цьому пакеті не зафіксовано.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeReportSession.contradictions.map((c) => {
                        const ch = c.source_chapter_id
                          ? chapterById.get(c.source_chapter_id)
                          : null;
                        return (
                          <li
                            key={c.id}
                            className="p-2.5 rounded border border-[var(--gold-border-soft)]/70 bg-[var(--bg-surface)] space-y-1"
                          >
                            <div className="text-[var(--text-primary)] font-medium">
                              {c.title}
                            </div>
                            <div className="text-[var(--text-secondary)]">
                              {c.description}
                            </div>
                            {ch && (
                              <button
                                type="button"
                                onClick={() => onOpenChapter(ch.id)}
                                className="inline-flex items-center gap-1 text-[var(--gold-primary)] hover:underline"
                              >
                                <BookOpen className="w-3 h-3" />
                                <span>{ch.title}</span>
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
        </OrnateCard>
      )}

      {/* 3. Proposal Cards Queue (Черга пропозицій) */}
      <section className="space-y-4">
        <OrnateCard contentClassName="p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                {isEn ? 'AI Proposal Queue' : 'Черга пропозицій ШІ'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {isEn
                  ? 'Every card requires your explicit decision: accept, edit before accepting, postpone, or reject.'
                  : 'Кожна картка вимагає вашого явного рішення: прийняти, відредагувати перед прийняттям, відкласти або відхилити.'}
              </p>
            </div>

            {/* Uniform h-10 Filter Bar with CustomSelect */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:min-w-[460px]">
              <CustomSelect
                options={statusFilterOptions}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as QueueStatusFilter)}
                ariaLabel={
                  isEn
                    ? 'Filter by proposal status'
                    : 'Фільтр за статусом пропозицій'
                }
              />
              <CustomSelect
                options={sessionFilterOptions}
                value={sessionFilter}
                onChange={setSessionFilter}
                ariaLabel={
                  isEn
                    ? 'Filter by import session'
                    : 'Фільтр за сеансом імпорту'
                }
              />
            </div>
          </div>
        </OrnateCard>

        {filteredProposals.length === 0 ? (
          <OrnateCard contentClassName="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-[var(--gold-primary)]/75 mx-auto mb-2.5" />
            <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {isEn
                ? 'No proposals in the selected filter'
                : 'У вибраному фільтрі пропозицій немає'}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
              {aiProposals.length === 0
                ? isEn
                  ? 'Import a Protocol v2.0 JSON response above to create proposal cards for review.'
                  : 'Імпортуйте JSON-відповідь протоколу v2.0 вище, щоб створити картки пропозицій для розгляду.'
                : isEn
                ? 'Switch the status or import session filter to view other cards.'
                : 'Перемкніть фільтр статусу або сеансу імпорту, щоб переглянути інші картки.'}
            </p>
          </OrnateCard>
        ) : (
          <div className="space-y-3.5">
            {filteredProposals.map((proposal) => (
              <AiProposalCard
                key={proposal.id}
                proposal={proposal}
                session={sessionById.get(proposal.importId)}
                worldSchema={worldSchema}
                worldEntities={worldEntities}
                chaptersMeta={chaptersMeta}
                theme={theme}
                onAccept={onAcceptProposal}
                onReject={onRejectProposal}
                onPostpone={onPostponeProposal}
                onOpenChapter={onOpenChapter}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. Import Sessions History & Non-Destructive Rollback */}
      <OrnateCard as="section" contentClassName="p-6 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--gold-divider)]">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {isEn
                ? 'Import History & Session Rollback'
                : 'Історія імпортів та відкат сеансів'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {isEn
                ? 'Non-destructive rollback reverts only session changes that have not been manually edited by the author since import.'
                : 'Недеструктивний відкат скасовує лише ті зміни сеансу, які автор не редагував вручну після імпорту.'}
            </p>
          </div>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
            {formatNumberUk(aiImports.length, lang)}{' '}
            {isEn
              ? aiImports.length === 1
                ? 'session'
                : 'sessions'
              : pluralizeUk(aiImports.length, 'сеанс', 'сеанси', 'сеансів')}
          </span>
        </div>

        {aiImports.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-5 text-center">
            {isEn
              ? 'No import sessions have been recorded yet.'
              : 'Жодного сеансу імпорту ще не зареєстровано.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {aiImports.map((sess) => {
              const isFocused =
                activeReportSession?.import_id === sess.import_id;
              const canRollback =
                sess.status === 'VALIDATED' &&
                (sess.appliedSnapshots.length > 0 || sess.summary.pending > 0);

              return (
                <div
                  key={sess.import_id}
                  className={`p-3.5 rounded-md border transition-colors ${
                    isFocused
                      ? 'border-[var(--gold-border)] bg-[var(--bg-active)]'
                      : 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)]'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedSessionId(sess.import_id);
                            if (sess.status !== 'REJECTED_PACKAGE') {
                              setSessionFilter(sess.import_id);
                            }
                          }}
                          className={
                            showTechnicalDetails
                              ? 'font-code text-xs font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)]'
                              : 'text-xs font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)] tabular-nums'
                          }
                        >
                          {showTechnicalDetails
                            ? sess.import_id
                            : isEn
                            ? `Session from ${formatDateShortUk(sess.imported_at, lang)}, ${formatTimeShortUk(sess.imported_at, lang)}`
                            : `Сеанс від ${formatDateShortUk(sess.imported_at, lang)}, ${formatTimeShortUk(sess.imported_at, lang)}`}
                        </button>
                        {showTechnicalDetails && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            → {isEn ? 'export' : 'експорт'}{' '}
                            <code className="font-code text-[var(--text-secondary)]">
                              {sess.export_id}
                            </code>
                          </span>
                        )}
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded border ${
                            sess.status === 'REJECTED_PACKAGE'
                              ? 'border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]'
                              : sess.status === 'ROLLED_BACK'
                              ? 'border-[var(--gold-border-soft)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                              : 'border-[var(--gold-border)] text-[var(--gold-primary)]'
                          }`}
                        >
                          {sess.status === 'REJECTED_PACKAGE'
                            ? isEn
                              ? 'Rejected package'
                              : 'Відхилений пакет'
                            : sess.status === 'ROLLED_BACK'
                            ? isEn
                              ? 'Rolled back'
                              : 'Відкочено'
                            : isEn
                            ? 'Active'
                            : 'Активний'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span>
                          {isEn ? 'Date:' : 'Дата:'}{' '}
                          {formatDateShortUk(sess.imported_at, lang)},{' '}
                          {formatTimeShortUk(sess.imported_at, lang)}
                        </span>
                        <span>
                          {isEn ? 'Pending:' : 'На розгляді:'}{' '}
                          {sess.summary.pending}
                        </span>
                        <span>
                          {isEn ? 'Accepted:' : 'Прийнято:'}{' '}
                          {sess.summary.accepted}
                        </span>
                        <span>
                          {isEn ? 'Rejected:' : 'Відхилено:'}{' '}
                          {sess.summary.rejected}
                        </span>
                        <span>
                          {isEn ? 'Postponed:' : 'Відкладено:'}{' '}
                          {sess.summary.postponed}
                        </span>
                        <span>
                          {isEn ? 'Duplicates:' : 'Дублікатів:'}{' '}
                          {sess.summary.duplicatesSkipped}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canRollback && (
                        <button
                          type="button"
                          onClick={() => setRollbackTargetSession(sess)}
                          className="h-8 px-3 rounded-md border border-[var(--danger-border)]/80 bg-[var(--bg-surface)] hover:bg-[var(--danger-bg)] text-xs font-medium text-[var(--danger-text)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {isEn ? 'Rollback Session' : 'Відкотити сеанс'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      {/* Confirm Session Rollback Modal */}
      <ConfirmModal
        open={Boolean(rollbackTargetSession)}
        title={
          isEn
            ? 'Rollback AI Import Session?'
            : 'Відкотити сеанс імпорту ШІ?'
        }
        description={
          rollbackTargetSession
            ? showTechnicalDetails
              ? isEn
                ? `Accepted changes from session ${rollbackTargetSession.import_id} (applied operations: ${rollbackTargetSession.appliedSnapshots.length}) will be safely reverted. Any entities or fields you manually edited after import will remain untouched.`
                : `Буде безпечно скасовано прийняті зміни сеансу ${rollbackTargetSession.import_id} (застосованих операцій: ${rollbackTargetSession.appliedSnapshots.length}). Будь-які сутності чи поля, які ви редагували вручну після імпорту, залишаться недоторканими.`
              : isEn
              ? `Accepted changes from the session of ${formatDateShortUk(rollbackTargetSession.imported_at, lang)}, ${formatTimeShortUk(rollbackTargetSession.imported_at, lang)} (applied edits: ${rollbackTargetSession.appliedSnapshots.length}) will be safely reverted. Any entities or fields you manually edited after import will remain untouched.`
              : `Буде безпечно скасовано прийняті зміни сеансу від ${formatDateShortUk(rollbackTargetSession.imported_at, lang)}, ${formatTimeShortUk(rollbackTargetSession.imported_at, lang)} (застосованих правок: ${rollbackTargetSession.appliedSnapshots.length}). Будь-які сутності чи поля, які ви редагували вручну після імпорту, залишаться недоторканими.`
            : ''
        }
        confirmLabel={isEn ? 'Rollback Session' : 'Відкотити сеанс'}
        danger
        onCancel={() => setRollbackTargetSession(null)}
        onConfirm={() => {
          if (rollbackTargetSession) {
            const targetId = rollbackTargetSession.import_id;
            setRollbackTargetSession(null);
            void onRollbackSession(targetId);
          }
        }}
      />
    </div>
  );
}
