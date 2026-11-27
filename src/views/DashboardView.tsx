import React, { useMemo, useState } from 'react';
import { ArrowRight, Moon, Sun, Plus, FileUp } from 'lucide-react';
import type {
  ActiveScreen,
  ActivityEvent,
  BookProject,
  ChapterMeta,
  EditorTheme,
  ManuscriptStructure,
} from '../types/models';
import {
  AlertTriangleIcon,
  ArmillaryGlobeIcon,
  AtmosphericBannerBg,
  BrainIcon,
  GearIcon,
  InterlockingRingsIcon,
  OpenBookIcon,
  QuillIcon,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import {
  formatDateShortUk,
  formatNumberUk,
  formatTimeShortUk,
  pluralizeUk,
} from '../utils/textMetrics';
import { useI18n } from '../i18n/I18nContext';

interface DashboardViewProps {
  project: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  activityEvents: ActivityEvent[];
  worldEntitiesCount: number;
  worldCategoriesCount: number;
  worldRelationsCount: number;
  aiExportsCount?: number;
  pendingProposalsCount?: number;
  theme: EditorTheme;
  onToggleTheme: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onContinueChapter: (chapterId: string) => void;
  onCreateFirstChapter: () => void;
  onOpenMdImport: () => void;
}

export function DashboardView({
  project,
  structure,
  chaptersMeta,
  activityEvents,
  worldEntitiesCount,
  worldCategoriesCount,
  worldRelationsCount,
  aiExportsCount = 0,
  pendingProposalsCount = 0,
  theme,
  onToggleTheme,
  onNavigate,
  onContinueChapter,
  onCreateFirstChapter,
  onOpenMdImport,
}: DashboardViewProps) {
  const { t } = useI18n();
  const [showAllEvents, setShowAllEvents] = useState(false);

  const formatRelativeTime = (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';

    const now = new Date();
    const timeStr = formatTimeShortUk(iso);

    const isSameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (isSameDay) {
      return t('time.todayAt', { time: timeStr });
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate();
    if (isYesterday) {
      return t('time.yesterdayAt', { time: timeStr });
    }

    return `${formatDateShortUk(iso)}, ${timeStr}`;
  };

  const stats = useMemo(() => {
    const partsCount = structure.parts.length;
    const chaptersCount = chaptersMeta.length;
    const totalWords = chaptersMeta.reduce(
      (sum, ch) => sum + (ch.wordCount || 0),
      0
    );
    return { partsCount, chaptersCount, totalWords };
  }, [structure.parts.length, chaptersMeta]);

  const lastEditedChapter = useMemo(() => {
    if (chaptersMeta.length === 0) return null;
    return [...chaptersMeta].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )[0];
  }, [chaptersMeta]);

  const visibleEvents = showAllEvents
    ? activityEvents
    : activityEvents.slice(0, 5);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--bg-canvas)]">
      {/* Hero Banner matching PC-Dashboard.jpg */}
      <header className="relative overflow-hidden border-b border-[var(--gold-divider)]/60">
        <AtmosphericBannerBg />
        <div className="relative z-10 max-w-6xl mx-auto px-8 pt-8 pb-7 flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-wide text-[var(--text-primary)] leading-tight [text-wrap:balance]">
              {project.title}
            </h1>
            <p className="text-base text-[var(--text-muted)] mt-1.5">
              {t('app.subtitle')}
              {project.author ? (
                <span>
                  <span className="mx-2 opacity-60">·</span>
                  {project.author}
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 pt-1">
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === 'dark'
                  ? t('dashboard.switchToLight')
                  : t('dashboard.switchToDark')
              }
              aria-label={t('dashboard.switchThemeAria')}
              className="p-2.5 rounded-full bg-[var(--bg-surface)]/80 border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[var(--gold-primary)] transition-colors"
            >
              {theme === 'dark' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title={t('dashboard.settingsTitle')}
              aria-label={t('dashboard.openSettingsAria')}
              className="p-2.5 rounded-full bg-[var(--bg-surface)]/80 border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[var(--gold-primary)] transition-colors"
            >
              <GearIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-8 py-7 space-y-6">
        {/* Featured Card: Останній розділ / Last Chapter */}
        <OrnateCard contentClassName="px-7 py-6">
          {lastEditedChapter ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-5 min-w-0">
                <div className="shrink-0 text-[var(--gold-primary)]">
                  <OpenBookIcon className="w-11 h-11" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-1">
                    {t('dashboard.lastChapter')}
                  </div>
                  <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-wider text-[var(--text-primary)] uppercase truncate">
                    {lastEditedChapter.title}
                  </h2>
                  <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                    {t('dashboard.editedTime', {
                      time: formatRelativeTime(lastEditedChapter.updatedAt),
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onContinueChapter(lastEditedChapter.id)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shrink-0 whitespace-nowrap shadow-sm"
              >
                <span>{t('dashboard.continue')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-5 min-w-0">
                <div className="shrink-0 text-[var(--gold-primary)]">
                  <OpenBookIcon className="w-11 h-11" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-1">
                    {t('dashboard.lastChapter')}
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    {t('dashboard.noChaptersTitle')}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {t('dashboard.noChaptersDesc')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenMdImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  <FileUp className="w-4 h-4 text-[var(--gold-primary)]" />
                  <span>{t('dashboard.importMdBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={onCreateFirstChapter}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('dashboard.createChapterBtn')}</span>
                </button>
              </div>
            </div>
          )}
        </OrnateCard>

        {/* 4-Column Summary Cards Grid matching PC-Dashboard.jpg */}
        <section
          aria-label={t('dashboard.summaryAria')}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <OrnateCard
            onClick={() => onNavigate('manuscript')}
            contentClassName="px-5 py-5 flex items-start gap-4"
          >
            <QuillIcon className="w-9 h-9 text-[var(--gold-primary)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                {t('nav.manuscript')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums leading-relaxed">
                {stats.partsCount}{' '}
                {pluralizeUk(
                  stats.partsCount,
                  t('unit.part.one'),
                  t('unit.part.few'),
                  t('unit.part.many')
                )}{' '}
                · {stats.chaptersCount}{' '}
                {pluralizeUk(
                  stats.chaptersCount,
                  t('unit.chapter.one'),
                  t('unit.chapter.few'),
                  t('unit.chapter.many')
                )}
                <br />
                {stats.totalWords > 0
                  ? `~${formatNumberUk(stats.totalWords)} ${pluralizeUk(
                      stats.totalWords,
                      t('unit.word.one'),
                      t('unit.word.few'),
                      t('unit.word.many')
                    )}`
                  : t('dashboard.zeroWords')}
              </p>
            </div>
          </OrnateCard>

          <OrnateCard
            onClick={() => onNavigate('world')}
            contentClassName="px-5 py-5 flex items-start gap-4"
          >
            <ArmillaryGlobeIcon className="w-9 h-9 text-[var(--gold-primary)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                {t('nav.world')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums leading-relaxed">
                {formatNumberUk(worldEntitiesCount)}{' '}
                {pluralizeUk(
                  worldEntitiesCount,
                  t('unit.entity.one'),
                  t('unit.entity.few'),
                  t('unit.entity.many')
                )}{' '}
                ·
                <br />
                {worldCategoriesCount}{' '}
                {pluralizeUk(
                  worldCategoriesCount,
                  t('unit.category.one'),
                  t('unit.category.few'),
                  t('unit.category.many')
                )}
              </p>
            </div>
          </OrnateCard>

          <OrnateCard
            onClick={() => onNavigate('relations')}
            contentClassName="px-5 py-5 flex items-start gap-4"
          >
            <InterlockingRingsIcon className="w-9 h-9 text-[var(--gold-primary)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                {t('nav.relations')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums leading-relaxed">
                {formatNumberUk(worldRelationsCount)}{' '}
                {pluralizeUk(
                  worldRelationsCount,
                  t('unit.relation.one'),
                  t('unit.relation.few'),
                  t('unit.relation.many')
                )}
              </p>
            </div>
          </OrnateCard>

          <OrnateCard
            onClick={() => onNavigate('analysis')}
            contentClassName="px-5 py-5 flex items-start gap-4"
          >
            <BrainIcon className="w-9 h-9 text-[var(--gold-primary)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                {t('nav.analysis')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1.5 tabular-nums leading-relaxed">
                {formatNumberUk(aiExportsCount)}{' '}
                {pluralizeUk(
                  aiExportsCount,
                  t('unit.export.one'),
                  t('unit.export.few'),
                  t('unit.export.many')
                )}{' '}
                ·
                <br />
                {formatNumberUk(pendingProposalsCount)}{' '}
                {pluralizeUk(
                  pendingProposalsCount,
                  t('unit.proposal.one'),
                  t('unit.proposal.few'),
                  t('unit.proposal.many')
                )}
              </p>
            </div>
          </OrnateCard>
        </section>

        {/* Bottom Wide Ornate Card: Важливі події / Recent Activity */}
        <OrnateCard as="section" contentClassName="px-7 py-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="flex items-start gap-3.5">
              <AlertTriangleIcon className="w-6 h-6 text-[var(--gold-primary)] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                  {t('dashboard.recentActivity')}
                </h2>
                <div className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {activityEvents.length}{' '}
                  {pluralizeUk(
                    activityEvents.length,
                    t('unit.event.one'),
                    t('unit.event.few'),
                    t('unit.event.many')
                  )}
                </div>
              </div>
            </div>

            {activityEvents.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllEvents((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--gold-primary)] transition-colors whitespace-nowrap pt-1"
              >
                <span>
                  {showAllEvents
                    ? t('dashboard.showRecent')
                    : t('dashboard.showAllEvents')}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {visibleEvents.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-2">
              {t('dashboard.noEvents')}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--gold-divider)]/60">
              {visibleEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="py-2.5 flex items-baseline justify-between gap-4 text-sm"
                >
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="text-[var(--gold-primary)] text-xs shrink-0"
                    >
                      ◆
                    </span>
                    <span className="text-[var(--text-secondary)] break-words">
                      {ev.message}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] shrink-0 tabular-nums whitespace-nowrap">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </OrnateCard>
      </main>
    </div>
  );
}
