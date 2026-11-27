import React from 'react';
import { FolderOpen, Plus, Upload, FileUp, Moon, Sun } from 'lucide-react';
import { AtmosphericBannerBg, QuillIcon, OrnamentalDivider } from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import type { EditorTheme } from '../types/models';
import { useI18n } from '../i18n/I18nContext';

interface WelcomeViewProps {
  theme: EditorTheme;
  onToggleTheme: () => void;
  onCreateProject: () => void;
  onImportMd: () => void;
  onOpenLocalFolder: () => void;
  onRestoreJson: () => void;
  storageLabel: string;
}

export function WelcomeView({
  theme,
  onToggleTheme,
  onCreateProject,
  onImportMd,
  onOpenLocalFolder,
  onRestoreJson,
  storageLabel,
}: WelcomeViewProps) {
  const { t } = useI18n();

  const localizedStorageLabel =
    storageLabel === 'Локальна папка'
      ? t('storage.localFolder')
      : storageLabel === 'Сховище браузера'
      ? t('storage.browserStorage')
      : storageLabel;

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden px-6 py-10">
      <div className="absolute inset-x-0 top-0 h-72">
        <AtmosphericBannerBg />
      </div>

      {/* Top-right theme switcher */}
      <div className="absolute top-5 right-6 z-20 flex items-center gap-3">
        <span className="text-xs text-[var(--text-muted)]">
          {localizedStorageLabel}
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          title={
            theme === 'dark'
              ? t('welcome.switchThemeToLight')
              : t('welcome.switchThemeToDark')
          }
          aria-label={t('welcome.switchThemeAria')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          {theme === 'dark' ? (
            <Moon className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
          )}
          <span>
            {theme === 'dark'
              ? t('welcome.themeDark')
              : t('welcome.themeLight')}
          </span>
        </button>
      </div>

      <div className="relative z-10 w-full max-w-2xl">
        <OrnateCard contentClassName="p-8 sm:p-10">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-14 h-14 rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
              <QuillIcon className="w-7 h-7 text-[var(--gold-primary)]" />
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-wide text-[var(--text-primary)]">
              {t('app.title')}
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-muted)] mt-2 max-w-md">
              {t('welcome.subtitle')}
            </p>
            <OrnamentalDivider className="w-48 mt-5" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={onCreateProject}
              className="flex items-center gap-3.5 p-4 rounded-lg bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] hover:brightness-105 transition-all text-left shadow-md"
            >
              <div className="w-9 h-9 rounded-md bg-black/15 flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold">
                  {t('welcome.createBookTitle')}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {t('welcome.createBookDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onImportMd}
              className="flex items-center gap-3.5 p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0">
                <FileUp className="w-4 h-4 text-[var(--gold-primary)]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {t('welcome.importMdTitle')}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {t('welcome.importMdDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenLocalFolder}
              className="flex items-center gap-3.5 p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0">
                <FolderOpen className="w-4 h-4 text-[var(--gold-primary)]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {t('welcome.openFolderTitle')}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {t('welcome.openFolderDesc')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onRestoreJson}
              className="flex items-center gap-3.5 p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4 text-[var(--gold-primary)]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {t('welcome.restoreJsonTitle')}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {t('welcome.restoreJsonDesc')}
                </div>
              </div>
            </button>
          </div>
        </OrnateCard>
      </div>
    </div>
  );
}
