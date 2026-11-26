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

interface BookExportCardProps {
  project: BookProject | null;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  onExportBook: (
    format: BookExportFormat,
    options: BookExportOptions
  ) => Promise<void>;
}

const CHAPTER_FILTER_OPTIONS: {
  value: BookExportChapterFilter;
  label: string;
}[] = [
  { value: 'all', label: 'Усі розділи' },
  { value: 'ready_only', label: 'Лише зі статусом «Готово»' },
];

export function BookExportCard({
  project,
  structure,
  chaptersMeta,
  onExportBook,
}: BookExportCardProps) {
  const [options, setOptions] = useState<BookExportOptions>(
    DEFAULT_BOOK_EXPORT_OPTIONS
  );
  const [busyFormat, setBusyFormat] = useState<BookExportFormat | null>(null);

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
              Експорт готової книги
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
            Збирання рукопису в єдиний чистовий документ (
            <code className="font-code text-[var(--gold-primary)]">.md</code>,{' '}
            <code className="font-code text-[var(--gold-primary)]">.txt</code>{' '}
            або готовий до друку{' '}
            <code className="font-code text-[var(--gold-primary)]">
              HTML / PDF
            </code>
            ) у канонічному порядку частин та розділів.
          </p>
        </div>

        {/* Live Stats Chip */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-xs text-[var(--text-secondary)] tabular-nums shrink-0 self-start">
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.partsCount)}
          </span>{' '}
          {pluralizeUk(
            previewStats.partsCount,
            'частина',
            'частини',
            'частин'
          )}
          <span className="text-[var(--text-muted)]">•</span>
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.chaptersCount)}
          </span>{' '}
          {pluralizeUk(
            previewStats.chaptersCount,
            'розділ',
            'розділи',
            'розділів'
          )}
          <span className="text-[var(--text-muted)]">•</span>
          <span className="font-medium text-[var(--gold-primary)]">
            {formatNumberUk(previewStats.totalWords)}
          </span>{' '}
          {pluralizeUk(previewStats.totalWords, 'слово', 'слова', 'слів')}
        </div>
      </div>

      {/* Filter & Structure Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start p-4 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-divider)]">
        {/* Chapter Status Filter */}
        <div className="lg:col-span-4 space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-muted)]">
            Відбір розділів
          </label>
          <CustomSelect
            value={options.chapterFilter}
            onChange={(val) =>
              setOptions((prev) => ({
                ...prev,
                chapterFilter: val as BookExportChapterFilter,
              }))
            }
            options={CHAPTER_FILTER_OPTIONS}
            ariaLabel="Фільтр розділів для експорту книги"
          />
        </div>

        {/* 4 Checkboxes */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
          {(
            [
              {
                key: 'includeTitlePage',
                label: 'Титульна сторінка',
                hint: 'Назва книги, автор та анотація',
              },
              {
                key: 'includeTableOfContents',
                label: 'Зміст книги',
                hint: 'Перелік частин і розділів на початку',
              },
              {
                key: 'includePartHeadings',
                label: 'Заголовки частин',
                hint: 'Відображати назви частин перед розділами',
              },
              {
                key: 'chapterPageBreaks',
                label: 'Розділи з нової сторінки (HTML / PDF)',
                hint: 'Розрив сторінки перед кожним розділом під час друку',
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
            ? 'У книзі ще немає розділів зі статусом «Готово». Перемкніть фільтр на «Усі розділи» або позначте готові розділи в рукописі.'
            : 'У книзі ще немає жодного розділу для експорту.'}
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
            {busyFormat === 'md' ? 'Формування .md…' : 'Завантажити .md'}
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
            {busyFormat === 'txt' ? 'Формування .txt…' : 'Завантажити .txt'}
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
            {busyFormat === 'html' ? 'Формування .html…' : 'Завантажити .html'}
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
            {busyFormat === 'print_pdf' ? 'Підготовка друку…' : 'Друк / PDF'}
          </span>
        </button>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-center gap-2 pt-1 border-t border-[var(--gold-divider)] text-xs text-[var(--text-muted)]">
        <ShieldCheck className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
        <span>
          Локальні нотатки до розділів і фрагментні нотатки ніколи не
          потрапляють в експорт книги.
        </span>
      </div>
    </OrnateCard>
  );
}
