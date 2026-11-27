import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  FileCode2,
  FileText,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type {
  BookProject,
  ChapterMeta,
  ManuscriptStructure,
} from '../types/models';
import {
  computeBookExportPreviewStats,
  DEFAULT_BOOK_EXPORT_OPTIONS,
  type BookExportChapterFilter,
  type BookExportFormat,
  type BookExportOptions,
} from '../utils/bookExport';
import { formatNumberUk, pluralizeUk } from '../utils/textMetrics';
import { OrnateCard } from './OrnateCard';
import { CustomSelect } from './CustomSelect';
import { useI18n } from '../i18n/I18nContext';

interface BookExportCardProps {
  project: BookProject | null;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  onExportBook: (
    format: BookExportFormat,
    options: BookExportOptions
  ) => Promise<void>;
}

export function BookExportCard({
  project,
  structure,
  chaptersMeta,
  onExportBook,
}: BookExportCardProps) {
  const { t } = useI18n();
  const [options, setOptions] = useState<BookExportOptions>(
    DEFAULT_BOOK_EXPORT_OPTIONS
  );
  const [busyFormat, setBusyFormat] = useState<BookExportFormat | null>(null);

  const chapterFilterOptions = useMemo(
    () => [
      { value: 'all' as BookExportChapterFilter, label: t('exportCard.filterAll') },
      {
        value: 'ready_only' as BookExportChapterFilter,
        label: t('exportCard.filterReadyOnly'),
      },
    ],
    [t]
  );

  const previewStats = useMemo(
    () =>
      computeBookExportPreviewStats(
        structure,
        chaptersMeta,
        options.chapterFilter
      ),
    [structure, chaptersMeta, options.chapterFilter]
  );

  const toggleOption = (
    key:
      | 'includeTitlePage'
      | 'includeTableOfContents'
      | 'includePartHeadings'
      | 'chapterPageBreaks'
  ) => {
    setOptions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleExport = async (format: BookExportFormat) => {
    if (!project || previewStats.chaptersCount === 0 || busyFormat) return;
    setBusyFormat(format);
    try {
      await onExportBook(format, options);
    } finally {
      setBusyFormat(null);
    }
  };

  const canExport = Boolean(project) && previewStats.chaptersCount > 0;

  return (
    <OrnateCard as="section" contentClassName="p-6 space-y-5">
      {/* Header & Live Preview Stats */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {t('exportCard.title')}
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
            {t('exportCard.descPrefix')}
            <code className="font-code text-[var(--gold-primary)]">.md</code>,{' '}
            <code className="font-code text-[var(--gold-primary)]">.txt</code>{' '}
            {t('exportCard.descOrPrint')}{' '}
            <code className="font-code text-[var(--gold-primary)]">
              HTML / PDF
            </code>
            {t('exportCard.descSuffix')}
          </p>
        </div>

        {/* Live Stats Chip */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-xs text-[var(--text-secondary)] tabular-nums shrink-0 self-start">
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.partsCount)}
          </span>{' '}
          {pluralizeUk(
            previewStats.partsCount,
            t('unit.part.one'),
            t('unit.part.few'),
            t('unit.part.many')
          )}
          <span className="text-[var(--text-muted)]">•</span>
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.chaptersCount)}
          </span>{' '}
          {pluralizeUk(
            previewStats.chaptersCount,
            t('unit.chapter.one'),
            t('unit.chapter.few'),
            t('unit.chapter.many')
          )}
          <span className="text-[var(--text-muted)]">•</span>
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.totalWords)}
          </span>{' '}
          {pluralizeUk(
            previewStats.totalWords,
            t('unit.word.one'),
            t('unit.word.few'),
            t('unit.word.many')
          )}
        </div>
      </div>

      {/* Filter & Structure Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start p-4 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-divider)]">
        {/* Chapter Status Filter */}
        <div className="lg:col-span-4 space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-muted)]">
            {t('exportCard.chapterSelection')}
          </label>
          <CustomSelect
            value={options.chapterFilter}
            onChange={(val) =>
              setOptions((prev) => ({
                ...prev,
                chapterFilter: val as BookExportChapterFilter,
              }))
            }
            options={chapterFilterOptions}
            ariaLabel={t('exportCard.chapterSelectionAria')}
          />
        </div>

        {/* 4 Checkboxes */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
          {(
            [
              {
                key: 'includeTitlePage',
                label: t('exportCard.optTitlePage'),
                hint: t('exportCard.optTitlePageHint'),
              },
              {
                key: 'includeTableOfContents',
                label: t('exportCard.optToc'),
                hint: t('exportCard.optTocHint'),
              },
              {
                key: 'includePartHeadings',
                label: t('exportCard.optPartHeadings'),
                hint: t('exportCard.optPartHeadingsHint'),
              },
              {
                key: 'chapterPageBreaks',
                label: t('exportCard.optPageBreaks'),
                hint: t('exportCard.optPageBreaksHint'),
              },
            ] as const
          ).map((item) => {
            const checked = options[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleOption(item.key)}
                className={`flex items-start gap-2.5 p-2.5 rounded-md border text-left transition-colors ${
                  checked
                    ? 'border-[var(--gold-border)] bg-[var(--bg-surface)]'
                    : 'border-[var(--gold-border-soft)] bg-[var(--bg-canvas)]/50 hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                    checked
                      ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)] text-[var(--cta-text)]'
                      : 'border-[var(--gold-border)] bg-[var(--bg-inset)]'
                  }`}
                >
                  {checked && <Check className="w-3 h-3 stroke-[2.6]" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-[var(--text-primary)] leading-tight">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                    {item.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Warning if 0 matching chapters */}
      {project && previewStats.chaptersCount === 0 && (
        <div className="px-3.5 py-2.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-xs text-[var(--gold-primary)]">
          {options.chapterFilter === 'ready_only'
            ? t('exportCard.warnNoReady')
            : t('exportCard.warnNoChapters')}
        </div>
      )}

      {/* 4 Export Action Buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!canExport || busyFormat !== null}
          onClick={() => void handleExport('md')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] disabled:opacity-45 transition-colors whitespace-nowrap"
        >
          <FileText className="w-4 h-4 text-[var(--gold-primary)]" />
          <span>
            {busyFormat === 'md'
              ? t('exportCard.btnMdBusy')
              : t('exportCard.btnMd')}
          </span>
        </button>

        <button
          type="button"
          disabled={!canExport || busyFormat !== null}
          onClick={() => void handleExport('txt')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] disabled:opacity-45 transition-colors whitespace-nowrap"
        >
          <FileText className="w-4 h-4 text-[var(--gold-primary)]" />
          <span>
            {busyFormat === 'txt'
              ? t('exportCard.btnTxtBusy')
              : t('exportCard.btnTxt')}
          </span>
        </button>

        <button
          type="button"
          disabled={!canExport || busyFormat !== null}
          onClick={() => void handleExport('html')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] disabled:opacity-45 transition-colors whitespace-nowrap"
        >
          <FileCode2 className="w-4 h-4 text-[var(--gold-primary)]" />
          <span>
            {busyFormat === 'html'
              ? t('exportCard.btnHtmlBusy')
              : t('exportCard.btnHtml')}
          </span>
        </button>

        <button
          type="button"
          disabled={!canExport || busyFormat !== null}
          onClick={() => void handleExport('print_pdf')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-45 transition-all whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>
            {busyFormat === 'print_pdf'
              ? t('exportCard.btnPrintBusy')
              : t('exportCard.btnPrint')}
          </span>
        </button>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-center gap-2 pt-1 border-t border-[var(--gold-divider)] text-xs text-[var(--text-muted)]">
        <ShieldCheck className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
        <span>{t('exportCard.privacyNotice')}</span>
      </div>
    </OrnateCard>
  );
}
