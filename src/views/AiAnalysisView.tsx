import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileBarChart2,
  FileCode2,
  FileUp,
  Lock,
  Moon,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  type ActiveScreen,
  type AiExportRecord,
  type AiExportScope,
  type AiExportSelection,
  type AiImportSession,
  type AiProjectPermissions,
  type AiProposal,
  type BookProject,
  type ChapterMeta,
  type EditorTheme,
  type ManuscriptStructure,
  type ToastNotice,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import type { ActiveIssuedAiExport } from '../hooks/useStudioStore';
import { computeSchemaFingerprint } from '../utils/aiProtocolExport';
import {
  formatDateShortUk,
  formatNumberUk,
  formatTimeShortUk,
  pluralizeUk,
} from '../utils/textMetrics';
import { AiImportPanel } from '../components/AiImportPanel';
import { AiPermissionsPanel } from '../components/AiPermissionsPanel';
import { AiReportsPanel } from '../components/AiReportsPanel';
import { BrainIcon } from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import {
  getLocalizedCategoryDefLabel,
  useI18n,
} from '../i18n/I18nContext';

interface AiAnalysisViewProps {
  project: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  aiExports: AiExportRecord[];
  aiImports: AiImportSession[];
  aiProposals: AiProposal[];
  activeIssuedExport: ActiveIssuedAiExport | null;
  theme: EditorTheme;
  showTechnicalDetails?: boolean;
  onToggleTheme: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onCreateExport: (
    selection: AiExportSelection
  ) => Promise<ActiveIssuedAiExport | null>;
  onUpdatePermissions: (
    next: AiProjectPermissions,
    actionLabel?: string
  ) => Promise<void>;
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
  onOpenEntity: (entityId: string) => void;
  onOpenMdImport: () => void;
  onNotify: (kind: ToastNotice['kind'], message: string) => void;
}

type AiWorkspaceTab = 'export' | 'import' | 'reports' | 'permissions';

function truncateHash(hash: string): string {
  if (!hash || hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-8)}`;
}

export function AiAnalysisView({
  project,
  structure,
  chaptersMeta,
  worldSchema,
  worldEntities,
  worldRelations,
  aiExports,
  aiImports,
  aiProposals,
  activeIssuedExport,
  theme,
  showTechnicalDetails = false,
  onToggleTheme,
  onCreateExport,
  onUpdatePermissions,
  onImportAiResponse,
  onAcceptProposal,
  onRejectProposal,
  onPostponeProposal,
  onRollbackSession,
  onOpenChapter,
  onOpenEntity,
  onOpenMdImport,
  onNotify,
}: AiAnalysisViewProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [activeTab, setActiveTab] = useState<AiWorkspaceTab>('export');
  const pendingProposalsCount = useMemo(
    () => aiProposals.filter((p) => p.status === 'PENDING').length,
    [aiProposals]
  );
  const reportsBadgeCount = useMemo(
    () =>
      aiImports.reduce(
        (sum, sess) =>
          sum +
          (sess.contradictions?.length ?? 0) +
          (sess.questions_for_author?.length ?? 0),
        0
      ),
    [aiImports]
  );
  const [scope, setScope] = useState<AiExportScope>('full');
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(() =>
    chaptersMeta.map((c) => c.id)
  );
  const [selectedCategoryCodes, setSelectedCategoryCodes] = useState<string[]>(
    () => worldSchema.categories.map((c) => c.code)
  );
  const [includeRelations, setIncludeRelations] = useState(true);
  const [includeChapterText, setIncludeChapterText] = useState(false);
  const [isBuildingExport, setIsBuildingExport] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [liveFingerprint, setLiveFingerprint] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sync default selections smoothly when switching project or adding chapters/categories
  useEffect(() => {
    setSelectedChapterIds(chaptersMeta.map((c) => c.id));
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSelectedCategoryCodes(worldSchema.categories.map((c) => c.code));
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    void computeSchemaFingerprint(worldSchema).then((fp) => {
      if (!cancelled) setLiveFingerprint(fp);
    });
    return () => {
      cancelled = true;
    };
  }, [worldSchema]);

  const sortedParts = useMemo(
    () => [...structure.parts].sort((a, b) => a.order - b.order),
    [structure.parts]
  );

  const chapterMetaById = useMemo(
    () => new Map(chaptersMeta.map((c) => [c.id, c])),
    [chaptersMeta]
  );

  const entityCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ent of worldEntities) {
      counts.set(ent.categoryCode, (counts.get(ent.categoryCode) ?? 0) + 1);
    }
    return counts;
  }, [worldEntities]);

  const visibleCategories = useMemo(
    () =>
      [...worldSchema.categories]
        .filter((c) => !c.archived || (entityCountByCategory.get(c.code) ?? 0) > 0)
        .sort((a, b) => a.order - b.order),
    [worldSchema.categories, entityCountByCategory]
  );

  const selectionPreviewCounts = useMemo(() => {
    if (scope === 'full') {
      const entityIdSet = new Set(worldEntities.map((e) => e.id));
      const relCount = includeRelations
        ? worldRelations.filter(
            (r) =>
              entityIdSet.has(r.sourceEntityId) &&
              entityIdSet.has(r.targetEntityId)
          ).length
        : 0;
      return {
        chapters: chaptersMeta.length,
        entities: worldEntities.length,
        relations: relCount,
      };
    }

    const chSet = new Set(selectedChapterIds);
    const catSet = new Set(selectedCategoryCodes);
    const matchedChapters = chaptersMeta.filter((c) => chSet.has(c.id));
    const matchedEntities = worldEntities.filter((e) =>
      catSet.has(e.categoryCode)
    );
    const matchedEntityIds = new Set(matchedEntities.map((e) => e.id));
    const matchedRelations = includeRelations
      ? worldRelations.filter(
          (r) =>
            matchedEntityIds.has(r.sourceEntityId) &&
            matchedEntityIds.has(r.targetEntityId)
        )
      : [];

    return {
      chapters: matchedChapters.length,
      entities: matchedEntities.length,
      relations: matchedRelations.length,
    };
  }, [
    scope,
    chaptersMeta,
    worldEntities,
    worldRelations,
    selectedChapterIds,
    selectedCategoryCodes,
    includeRelations,
  ]);

  const handleCopyText = async (
    text: string,
    key: string,
    successMessage: string
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 2000);
      onNotify('success', successMessage);
    } catch {
      onNotify(
        'error',
        isEn
          ? 'Failed to copy to clipboard.'
          : 'Не вдалося скопіювати в буфер обміну.'
      );
    }
  };

  const handleDownloadActivePackage = () => {
    if (!activeIssuedExport) return;
    const blob = new Blob([activeIssuedExport.jsonString], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const safeBook =
      project.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, '-')
        .replace(/^-+|-+$/g, '') || 'book';

    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeBook}-ai-v2-${activeIssuedExport.record.export_id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(
      'success',
      isEn
        ? `File ${activeIssuedExport.record.export_id}.json downloaded.`
        : `Файл ${activeIssuedExport.record.export_id}.json завантажено.`
    );
  };

  const handleGenerateExport = async () => {
    if (isBuildingExport) return;
    if (
      scope === 'selective' &&
      selectedChapterIds.length === 0 &&
      selectedCategoryCodes.length === 0
    ) {
      onNotify(
        'warning',
        isEn
          ? 'Select at least one chapter or category for selective export.'
          : 'Оберіть хоча б один розділ або категорію для вибіркового експорту.'
      );
      return;
    }

    setIsBuildingExport(true);
    try {
      await onCreateExport({
        scope,
        chapterIds:
          scope === 'full'
            ? chaptersMeta.map((c) => c.id)
            : selectedChapterIds,
        categoryCodes:
          scope === 'full'
            ? worldSchema.categories.map((c) => c.code)
            : selectedCategoryCodes,
        includeRelations,
        includeChapterText,
      });
    } finally {
      setIsBuildingExport(false);
    }
  };

  const toggleChapter = (chapterId: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  const togglePartChapters = (partChapterIds: string[]) => {
    const validIds = partChapterIds.filter((id) => chapterMetaById.has(id));
    if (validIds.length === 0) return;
    const allSelected = validIds.every((id) => selectedChapterIds.includes(id));
    if (allSelected) {
      const removeSet = new Set(validIds);
      setSelectedChapterIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedChapterIds((prev) =>
        Array.from(new Set([...prev, ...validIds]))
      );
    }
  };

  const toggleCategory = (code: string) => {
    setSelectedCategoryCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="max-w-5xl mx-auto px-6 sm:px-8 py-7 space-y-6">
        {/* Top Header */}
        <header className="pb-5 border-b border-[var(--gold-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <BrainIcon className="w-7 h-7 text-[var(--gold-primary)] shrink-0" />
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)] tracking-wide">
                {isEn ? 'AI Analysis' : 'Аналіз AI'}
              </h1>
              {showTechnicalDetails && (
                <span className="px-2 py-0.5 rounded text-[11px] font-medium border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--gold-primary)] whitespace-nowrap">
                  {isEn ? 'Protocol v2.0' : 'Протокол v2.0'}
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--text-muted)] mt-1.5">
              {showTechnicalDetails
                ? isEn
                  ? 'Offline manuscript & encyclopedia package preparation, immutable export registry, and AI permission control'
                  : 'Офлайн-підготовка пакетів рукопису та енциклопедії, незмінний реєстр експортів і контроль дозволів ШІ'
                : isEn
                ? 'Offline file preparation to check your book, characters, and contradictions in external AI'
                : 'Офлайн-підготовка файлів для перевірки книги, персонажів і суперечностей у зовнішньому ШІ'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {showTechnicalDetails && liveFingerprint && (
              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    liveFingerprint,
                    'live-fp',
                    isEn
                      ? 'Schema fingerprint (SHA-256) copied.'
                      : 'Відбиток схеми (SHA-256) скопійовано.'
                  )
                }
                title={
                  isEn
                    ? `Current world schema SHA-256: ${liveFingerprint}`
                    : `Поточний SHA-256 схеми світу: ${liveFingerprint}`
                }
                className="h-9 px-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:border-[var(--gold-border)] inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] transition-colors"
              >
                <span className="text-[var(--text-muted)]">
                  {isEn ? 'Schema:' : 'Схема:'}
                </span>
                <code className="font-code text-[var(--gold-primary)]">
                  {truncateHash(liveFingerprint)}
                </code>
                {copiedId === 'live-fp' ? (
                  <Check className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === 'dark'
                  ? isEn
                    ? 'Light theme'
                    : 'Світла тема'
                  : isEn
                  ? 'Dark theme'
                  : 'Темна тема'
              }
              aria-label={
                theme === 'dark'
                  ? isEn
                    ? 'Light theme'
                    : 'Світла тема'
                  : isEn
                  ? 'Dark theme'
                  : 'Темна тема'
              }
              className="h-9 w-9 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:border-[var(--gold-border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--gold-primary)] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Sub-navigation Tabs */}
        <div
          role="tablist"
          aria-label={
            isEn ? 'AI Analysis module sections' : 'Розділи модуля Аналіз AI'
          }
          className="inline-flex h-10 p-1 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'export'}
            onClick={() => setActiveTab('export')}
            className={`px-4 rounded text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'export'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            {showTechnicalDetails
              ? isEn
                ? 'Export for AI (v2.0)'
                : 'Експорт для ШІ (v2.0)'
              : isEn
              ? 'Export for AI'
              : 'Експорт для ШІ'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'import'}
            onClick={() => setActiveTab('import')}
            className={`inline-flex items-center gap-2 px-4 rounded text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'import'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span>{isEn ? 'Import' : 'Імпорт'}</span>
            {pendingProposalsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] leading-none border border-[var(--gold-border)] bg-[var(--bg-surface)] text-[var(--gold-primary)] tabular-nums">
                {pendingProposalsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reports'}
            onClick={() => setActiveTab('reports')}
            className={`inline-flex items-center gap-1.5 px-4 rounded text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'reports'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
            <span>{isEn ? 'Reports' : 'Звіти'}</span>
            {reportsBadgeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] leading-none border border-[var(--gold-border)] bg-[var(--bg-surface)] text-[var(--gold-primary)] tabular-nums">
                {reportsBadgeCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'permissions'}
            onClick={() => setActiveTab('permissions')}
            className={`inline-flex items-center gap-1.5 px-4 rounded text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'permissions'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
            <span>{isEn ? 'AI Permissions' : 'Дозволи ШІ'}</span>
          </button>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: EXPORT FOR AI (PROTOCOL v2.0) + IMMUTABLE EXPORT REGISTRY */}
        {/* ================================================================ */}
        {activeTab === 'export' && (
          <div className="space-y-6">
            {/* Export Builder Card */}
            <OrnateCard as="section" contentClassName="p-6 sm:p-7 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--gold-divider)]">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    {showTechnicalDetails
                      ? isEn
                        ? 'Protocol v2.0 Package Builder'
                        : 'Формування пакета протоколу v2.0'
                      : isEn
                      ? 'AI Analysis Package'
                      : 'Пакет для аналізу ШІ'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {showTechnicalDetails ? (
                      isEn ? (
                        <>
                          Each generated export receives an immutable{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            export_id
                          </code>{' '}
                          and deterministic SHA-256{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            schema_fingerprint
                          </code>
                          .
                        </>
                      ) : (
                        <>
                          Кожен сформований експорт отримує незмінний{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            export_id
                          </code>{' '}
                          та детермінований SHA-256{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            schema_fingerprint
                          </code>
                          .
                        </>
                      )
                    ) : isEn ? (
                      'Generate a file to verify lore, characters, and contradictions in an external AI.'
                    ) : (
                      'Сформуйте файл для перевірки лору, персонажів та суперечностей у зовнішньому ШІ.'
                    )}
                  </p>
                </div>

                {/* Uniform h-10 Scope Segmented Control */}
                <div
                  role="group"
                  aria-label={isEn ? 'Export mode' : 'Режим експорту'}
                  className="inline-flex h-10 p-1 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] shrink-0 self-start md:self-auto"
                >
                  <button
                    type="button"
                    onClick={() => setScope('full')}
                    className={`px-3.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      scope === 'full'
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {isEn ? 'Full Export' : 'Повний експорт'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('selective')}
                    className={`px-3.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      scope === 'selective'
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border border-[var(--gold-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {isEn ? 'Selective Export' : 'Вибірковий експорт'}
                  </button>
                </div>
              </div>

              {/* Scope Details */}
              {scope === 'full' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                    <div className="text-xs text-[var(--text-muted)]">
                      {includeChapterText
                        ? isEn
                          ? 'Manuscript chapters (with .md text)'
                          : 'Розділи рукопису (з текстом .md)'
                        : isEn
                        ? 'Manuscript chapters (structure & IDs only)'
                        : 'Розділи рукопису (лише структура та ID)'}
                    </div>
                    <div className="font-display text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                      {formatNumberUk(chaptersMeta.length, lang)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                    <div className="text-xs text-[var(--text-muted)]">
                      {isEn ? 'World entities' : 'Сутності світу'}
                    </div>
                    <div className="font-display text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                      {formatNumberUk(worldEntities.length, lang)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                    <div className="text-xs text-[var(--text-muted)]">
                      {isEn
                        ? 'Entity relationships'
                        : 'Зв’язки між сутностями'}
                    </div>
                    <div className="font-display text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                      {formatNumberUk(selectionPreviewCounts.relations, lang)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Chapters & Parts Selector */}
                  <div className="rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] p-4 flex flex-col max-h-72">
                    <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--gold-divider)]">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {isEn
                          ? `Parts & chapters (${selectedChapterIds.length}/${chaptersMeta.length})`
                          : `Частини та розділи (${selectedChapterIds.length}/${chaptersMeta.length})`}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedChapterIds(chaptersMeta.map((c) => c.id))
                          }
                          className="text-[var(--gold-primary)] hover:underline"
                        >
                          {isEn ? 'All' : 'Усі'}
                        </button>
                        <span className="text-[var(--text-muted)]">/</span>
                        <button
                          type="button"
                          onClick={() => setSelectedChapterIds([])}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          {isEn ? 'None' : 'Жодного'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-y-auto space-y-3 pr-1">
                      {chaptersMeta.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {isEn
                            ? 'There are no manuscript chapters in this project yet.'
                            : 'У проєкті ще немає розділів рукопису.'}
                        </p>
                      ) : (
                        sortedParts.map((part) => {
                          const partChapters = part.chapterIds
                            .map((id) => chapterMetaById.get(id))
                            .filter((c): c is ChapterMeta => Boolean(c));
                          if (partChapters.length === 0) return null;
                          const allPartChecked = partChapters.every((c) =>
                            selectedChapterIds.includes(c.id)
                          );
                          return (
                            <div key={part.id} className="space-y-1">
                              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={allPartChecked}
                                  onChange={() =>
                                    togglePartChapters(part.chapterIds)
                                  }
                                  className="accent-[var(--gold-primary)] rounded"
                                />
                                <span className="truncate">{part.title}</span>
                              </label>
                              <div className="pl-5 space-y-1">
                                {partChapters.map((ch) => (
                                  <label
                                    key={ch.id}
                                    className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={selectedChapterIds.includes(
                                          ch.id
                                        )}
                                        onChange={() => toggleChapter(ch.id)}
                                        className="accent-[var(--gold-primary)] rounded"
                                      />
                                      <span className="truncate">
                                        {ch.title}
                                      </span>
                                    </span>
                                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                                      {formatNumberUk(ch.wordCount, lang)}{' '}
                                      {isEn ? 'w.' : 'сл.'}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Categories Selector */}
                  <div className="rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] p-4 flex flex-col max-h-72">
                    <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--gold-divider)]">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {isEn
                          ? `World categories (${selectedCategoryCodes.length}/${visibleCategories.length})`
                          : `Категорії світу (${selectedCategoryCodes.length}/${visibleCategories.length})`}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCategoryCodes(
                              visibleCategories.map((c) => c.code)
                            )
                          }
                          className="text-[var(--gold-primary)] hover:underline"
                        >
                          {isEn ? 'All' : 'Усі'}
                        </button>
                        <span className="text-[var(--text-muted)]">/</span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategoryCodes([])}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          {isEn ? 'None' : 'Жодної'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                      {visibleCategories.map((cat) => {
                        const count = entityCountByCategory.get(cat.code) ?? 0;
                        return (
                          <label
                            key={cat.code}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={selectedCategoryCodes.includes(
                                  cat.code
                                )}
                                onChange={() => toggleCategory(cat.code)}
                                className="accent-[var(--gold-primary)] rounded"
                              />
                              <span className="truncate">
                                {getLocalizedCategoryDefLabel(cat, lang)}
                              </span>
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                              {count}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Export Toggles (Relations + Optional Chapter Text) + Privacy Notice + Primary CTA */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeChapterText}
                        onChange={(e) => setIncludeChapterText(e.target.checked)}
                        className="accent-[var(--gold-primary)] rounded w-4 h-4 shrink-0"
                      />
                      <span>
                        {isEn
                          ? 'Include chapter text in JSON'
                          : 'Включити текст розділів у JSON'}{' '}
                        <span className="text-xs text-[var(--text-muted)]">
                          (
                          {includeChapterText
                            ? isEn
                              ? `enabled — embeds clean .md for ${selectionPreviewCounts.chapters} ch.`
                              : `увімкнено — вбудує чистий .md для ${selectionPreviewCounts.chapters} розд.`
                            : isEn
                            ? 'off by default — lightweight JSON with chapter structure & IDs only'
                            : 'вимкнено за замовчуванням — легкий JSON лише зі структурою та ID розділів'}
                          )
                        </span>
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeRelations}
                        onChange={(e) => setIncludeRelations(e.target.checked)}
                        className="accent-[var(--gold-primary)] rounded w-4 h-4 shrink-0"
                      />
                      <span>
                        {isEn
                          ? 'Include relationships between exported entities ('
                          : 'Включити зв’язки між експортованими сутностями ('}
                        <span className="tabular-nums text-[var(--gold-primary)] font-medium">
                          {selectionPreviewCounts.relations}
                        </span>
                        )
                      </span>
                    </label>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0" />
                    <span>
                      {isEn
                        ? 'Privacy isolation: chapter notes, fragment notes, entity images, and local paths are never included in the package.'
                        : 'Ізоляція приватності: нотатки до розділів, фрагментні нотатки, зображення сутностей і локальні шляхи не потрапляють до пакета.'}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerateExport()}
                  disabled={isBuildingExport}
                  className="h-10 px-5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isBuildingExport
                      ? isEn
                        ? 'Preparing package…'
                        : 'Підготовка пакета…'
                      : activeIssuedExport
                      ? showTechnicalDetails
                        ? isEn
                          ? 'Generate New v2.0 Package'
                          : 'Сформувати новий пакет v2.0'
                        : isEn
                        ? 'Generate New Package'
                        : 'Сформувати новий пакет'
                      : showTechnicalDetails
                      ? isEn
                        ? 'Generate v2.0 Package'
                        : 'Сформувати пакет v2.0'
                      : isEn
                      ? 'Generate AI Package'
                      : 'Сформувати пакет для ШІ'}
                  </span>
                </button>
              </div>
            </OrnateCard>

            {/* Active Issued Export Package Card */}
            {activeIssuedExport && (
              <OrnateCard as="section" contentClassName="p-6 sm:p-7 space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--gold-divider)]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium border border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]">
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {isEn ? 'Recorded in registry' : 'Зафіксовано у реєстрі'}
                        </span>
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {activeIssuedExport.record.scope === 'full'
                          ? isEn
                            ? 'Full export'
                            : 'Повний експорт'
                          : isEn
                          ? 'Selective export'
                          : 'Вибірковий експорт'}
                        {' · '}
                        {activeIssuedExport.record.include_chapter_text === false
                          ? isEn
                            ? 'chapter structure only'
                            : 'лише структура розділів'
                          : isEn
                          ? 'with chapter text'
                          : 'з текстом розділів'}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] mt-1.5">
                      {isEn
                        ? 'Active AI Analysis Package'
                        : 'Активний пакет для AI-аналізу'}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          activeIssuedExport.jsonString,
                          'active-json',
                          showTechnicalDetails
                            ? isEn
                              ? 'Protocol v2.0 JSON package copied.'
                              : 'JSON-пакет протоколу v2.0 скопійовано.'
                            : isEn
                            ? 'AI package copied.'
                            : 'Пакет для ШІ скопійовано.'
                        )
                      }
                      className="h-9 px-3.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      {copiedId === 'active-json' ? (
                        <Check className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                      )}
                      <span>{isEn ? 'Copy JSON' : 'Копіювати JSON'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadActivePackage}
                      className="h-9 px-3.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 inline-flex items-center gap-2 transition-all whitespace-nowrap shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Download .json' : 'Завантажити .json'}</span>
                    </button>

                    {showTechnicalDetails && (
                      <button
                        type="button"
                        onClick={() => setShowJsonPreview((v) => !v)}
                        className="h-9 px-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                        <span>{isEn ? 'JSON Preview' : 'Перегляд JSON'}</span>
                        {showJsonPreview ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Metadata Grid (full technical grid when enabled, clean summary bar by default) */}
                {showTechnicalDetails ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                      <div className="text-[var(--text-muted)]">export_id</div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="font-code text-[var(--text-primary)] truncate">
                          {activeIssuedExport.record.export_id}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              activeIssuedExport.record.export_id,
                              'exp-id',
                              isEn ? 'export_id copied.' : 'export_id скопійовано.'
                            )
                          }
                          title={isEn ? 'Copy export_id' : 'Копіювати export_id'}
                          className="text-[var(--text-muted)] hover:text-[var(--gold-primary)] shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                      <div className="text-[var(--text-muted)]">ai_session_id</div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="font-code text-[var(--text-primary)] truncate">
                          {activeIssuedExport.record.ai_session_id}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              activeIssuedExport.record.ai_session_id,
                              'sess-id',
                              isEn
                                ? 'ai_session_id copied.'
                                : 'ai_session_id скопійовано.'
                            )
                          }
                          title={
                            isEn ? 'Copy ai_session_id' : 'Копіювати ai_session_id'
                          }
                          className="text-[var(--text-muted)] hover:text-[var(--gold-primary)] shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                      <div className="text-[var(--text-muted)]">
                        schema_fingerprint (SHA-256)
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code
                          title={activeIssuedExport.record.schema_fingerprint}
                          className="font-code text-[var(--gold-primary)] truncate"
                        >
                          {truncateHash(
                            activeIssuedExport.record.schema_fingerprint
                          )}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              activeIssuedExport.record.schema_fingerprint,
                              'fp-active',
                              isEn
                                ? 'SHA-256 schema_fingerprint copied.'
                                : 'SHA-256 schema_fingerprint скопійовано.'
                            )
                          }
                          title={
                            isEn ? 'Copy full SHA-256' : 'Копіювати повний SHA-256'
                          }
                          className="text-[var(--text-muted)] hover:text-[var(--gold-primary)] shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]">
                      <div className="text-[var(--text-muted)]">
                        {isEn
                          ? 'Date & package contents'
                          : 'Дата та склад пакета'}
                      </div>
                      <div className="mt-1 text-[var(--text-primary)] font-medium tabular-nums">
                        {formatDateShortUk(
                          activeIssuedExport.record.created_at,
                          lang
                        )}
                        ,{' '}
                        {formatTimeShortUk(
                          activeIssuedExport.record.created_at,
                          lang
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                        {activeIssuedExport.record.counts.chapters}{' '}
                        {isEn ? 'ch.' : 'розд.'} ·{' '}
                        {activeIssuedExport.record.counts.entities}{' '}
                        {isEn ? 'ent.' : 'сутн.'} ·{' '}
                        {activeIssuedExport.record.counts.relations}{' '}
                        {isEn ? 'rel.' : 'зв.'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-[var(--text-secondary)]">
                      {isEn ? 'Generated:' : 'Сформовано:'}{' '}
                      <span className="font-medium text-[var(--text-primary)] tabular-nums">
                        {formatDateShortUk(
                          activeIssuedExport.record.created_at,
                          lang
                        )}
                        ,{' '}
                        {formatTimeShortUk(
                          activeIssuedExport.record.created_at,
                          lang
                        )}
                      </span>
                    </div>
                    <div className="text-[var(--text-secondary)] tabular-nums">
                      {activeIssuedExport.record.counts.chapters}{' '}
                      {isEn
                        ? activeIssuedExport.record.counts.chapters === 1
                          ? 'chapter'
                          : 'chapters'
                        : pluralizeUk(
                            activeIssuedExport.record.counts.chapters,
                            'розділ',
                            'розділи',
                            'розділів'
                          )}{' '}
                      · {activeIssuedExport.record.counts.entities}{' '}
                      {isEn
                        ? activeIssuedExport.record.counts.entities === 1
                          ? 'entity'
                          : 'entities'
                        : pluralizeUk(
                            activeIssuedExport.record.counts.entities,
                            'сутність',
                            'сутності',
                            'сутностей'
                          )}{' '}
                      · {activeIssuedExport.record.counts.relations}{' '}
                      {isEn
                        ? activeIssuedExport.record.counts.relations === 1
                          ? 'relationship'
                          : 'relationships'
                        : pluralizeUk(
                            activeIssuedExport.record.counts.relations,
                            "зв'язок",
                            "зв'язки",
                            "зв'язків"
                          )}
                    </div>
                  </div>
                )}

                {/* Collapsible Formatted JSON Preview (Technical Mode only) */}
                {showTechnicalDetails && showJsonPreview && (
                  <div className="rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-[var(--gold-divider)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        {isEn
                          ? 'AI JSON v2.0 Package Preview'
                          : 'Попередній перегляд пакета AI JSON v2.0'}
                      </span>
                      <span className="tabular-nums">
                        {formatNumberUk(
                          activeIssuedExport.jsonString.length,
                          lang
                        )}{' '}
                        {isEn ? 'chars' : 'симв.'}
                      </span>
                    </div>
                    <pre className="p-4 max-h-96 overflow-auto font-code text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre">
                      {activeIssuedExport.jsonString}
                    </pre>
                  </div>
                )}
              </OrnateCard>
            )}

            {/* Immutable Local Export Registry */}
            <OrnateCard as="section" contentClassName="p-6 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--gold-divider)]">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    {showTechnicalDetails
                      ? isEn
                        ? 'Issued Export Registry'
                        : 'Реєстр виданих експортів'
                      : isEn
                      ? 'Export History'
                      : 'Історія експортів'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {showTechnicalDetails
                      ? isEn
                        ? 'Immutable local log of recorded packages with version snapshots and schema fingerprints.'
                        : 'Незмінний локальний журнал зафіксованих пакетів із знімками версій та відбитками схеми.'
                      : isEn
                      ? 'List of all files you have generated for external book analysis.'
                      : 'Список усіх файлів, які ви формували для зовнішнього аналізу книги.'}
                  </p>
                </div>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                  {formatNumberUk(aiExports.length, lang)}{' '}
                  {isEn
                    ? aiExports.length === 1
                      ? 'record'
                      : 'records'
                    : pluralizeUk(
                        aiExports.length,
                        'запис',
                        'записи',
                        'записів'
                      )}
                </span>
              </div>

              {aiExports.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-6 text-center">
                  {showTechnicalDetails
                    ? isEn
                      ? 'Export registry is empty. Generate the first Protocol v2.0 package above to record an analysis snapshot.'
                      : 'Реєстр експортів ще порожній. Сформуйте перший пакет протоколу v2.0 вище, щоб зафіксувати знімок для аналізу.'
                    : isEn
                    ? 'Export history is empty. Generate the first package above to share book data for AI analysis.'
                    : 'Історія експортів ще порожня. Сформуйте перший пакет вище, щоб передати дані книги на перевірку ШІ.'}
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {aiExports.map((item) => {
                    const isActive =
                      activeIssuedExport?.record.export_id === item.export_id;
                    return (
                      <div
                        key={item.export_id}
                        className={`p-3.5 rounded-md border transition-colors ${
                          isActive
                            ? 'border-[var(--gold-border)] bg-[var(--bg-active)]'
                            : 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)]'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {showTechnicalDetails ? (
                              <code className="font-code text-xs font-medium text-[var(--text-primary)]">
                                {item.export_id}
                              </code>
                            ) : (
                              <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                                {formatDateShortUk(item.created_at, lang)},{' '}
                                {formatTimeShortUk(item.created_at, lang)}
                              </span>
                            )}
                            <span className="text-[11px] px-2 py-0.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                              {item.scope === 'full'
                                ? isEn
                                  ? 'Full'
                                  : 'Повний'
                                : isEn
                                ? 'Selective'
                                : 'Вибірковий'}
                            </span>
                            {typeof item.include_chapter_text === 'boolean' && (
                              <span className="text-[11px] px-2 py-0.5 rounded border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                                {item.include_chapter_text
                                  ? isEn
                                    ? 'With .md text'
                                    : 'З текстом .md'
                                  : isEn
                                  ? 'Structure only'
                                  : 'Лише структура'}
                              </span>
                            )}
                            {isActive && (
                              <span className="text-[11px] px-2 py-0.5 rounded border border-[var(--gold-border)] text-[var(--gold-primary)] font-medium">
                                {isEn ? 'Current in session' : 'Поточний у сесії'}
                              </span>
                            )}
                          </div>

                          {showTechnicalDetails ? (
                            <div className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                              {formatDateShortUk(item.created_at, lang)},{' '}
                              {formatTimeShortUk(item.created_at, lang)}
                            </div>
                          ) : (
                            <div className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                              {item.counts.chapters} {isEn ? 'ch.' : 'розд.'} ·{' '}
                              {item.counts.entities} {isEn ? 'ent.' : 'сутн.'} ·{' '}
                              {item.counts.relations} {isEn ? 'rel.' : 'зв.'}
                            </div>
                          )}
                        </div>

                        {showTechnicalDetails && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)]">
                            <span>
                              {isEn ? 'Session:' : 'Сесія:'}{' '}
                              <code className="font-code text-[var(--text-primary)]">
                                {item.ai_session_id}
                              </code>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span>{isEn ? 'Schema:' : 'Схема:'}</span>
                              <code
                                title={item.schema_fingerprint}
                                className="font-code text-[var(--gold-primary)]"
                              >
                                {truncateHash(item.schema_fingerprint)}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    item.schema_fingerprint,
                                    `reg-${item.export_id}`,
                                    isEn
                                      ? 'SHA-256 fingerprint copied.'
                                      : 'Відбиток SHA-256 скопійовано.'
                                  )
                                }
                                title={
                                  isEn
                                    ? 'Copy full SHA-256'
                                    : 'Копіювати повний SHA-256'
                                }
                                className="text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </span>
                            <span className="tabular-nums text-[var(--text-muted)]">
                              {item.counts.chapters} {isEn ? 'ch.' : 'розд.'} ·{' '}
                              {item.counts.entities} {isEn ? 'ent.' : 'сутн.'} ·{' '}
                              {item.counts.relations} {isEn ? 'rel.' : 'зв.'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </OrnateCard>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: IMPORT (AI PROTOCOL v2.0 + .md MANUSCRIPT IMPORT)         */}
        {/* ================================================================ */}
        {activeTab === 'import' && (
          <div className="space-y-6">
            <AiImportPanel
              aiImports={aiImports}
              aiProposals={aiProposals}
              worldSchema={worldSchema}
              worldEntities={worldEntities}
              chaptersMeta={chaptersMeta}
              theme={theme}
              onImportAiResponse={onImportAiResponse}
              onAcceptProposal={onAcceptProposal}
              onRejectProposal={onRejectProposal}
              onPostponeProposal={onPostponeProposal}
              onRollbackSession={onRollbackSession}
              onOpenChapter={onOpenChapter}
              onNotify={onNotify}
              showTechnicalDetails={showTechnicalDetails}
            />

            <OrnateCard as="section" contentClassName="p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center shrink-0 mt-0.5">
                    <FileUp className="w-5 h-5 text-[var(--gold-primary)]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                      {isEn
                        ? 'Import Manuscript (.md)'
                        : 'Імпорт рукопису (.md)'}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                      {isEn ? (
                        <>
                          Upload a local UTF-8 Markdown file. If the file contains{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            ##{' '}
                          </code>
                          headings, you can automatically split the text into
                          separate chapters or import it as a single chapter.
                        </>
                      ) : (
                        <>
                          Завантажте локальний файл Markdown у кодуванні UTF-8. Якщо у файлі є заголовки{' '}
                          <code className="font-code text-[var(--gold-primary)]">
                            ##{' '}
                          </code>
                          , ви зможете автоматично розділити текст на окремі розділи або імпортувати його як один розділ.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenMdImport}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shrink-0 whitespace-nowrap shadow-sm"
                >
                  <FileUp className="w-4 h-4" />
                  <span>{isEn ? 'Import .md' : 'Імпорт .md'}</span>
                </button>
              </div>
            </OrnateCard>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: REPORTS CENTER (СУПЕРЕЧНОСТІ / ПИТАННЯ / ФАКТИ / СЕАНСИ)   */}
        {/* ================================================================ */}
        {activeTab === 'reports' && (
          <AiReportsPanel
            aiImports={aiImports}
            aiProposals={aiProposals}
            chaptersMeta={chaptersMeta}
            worldEntities={worldEntities}
            worldSchema={worldSchema}
            onOpenChapter={onOpenChapter}
            onOpenEntity={onOpenEntity}
            showTechnicalDetails={showTechnicalDetails}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 4: PER-PROJECT AI PERMISSIONS                                */}
        {/* ================================================================ */}
        {activeTab === 'permissions' && (
          <AiPermissionsPanel
            permissions={project.aiPermissions}
            worldSchema={worldSchema}
            onUpdatePermissions={onUpdatePermissions}
          />
        )}
      </div>
    </div>
  );
}
