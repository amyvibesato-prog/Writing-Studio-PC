import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus, Upload, Check } from 'lucide-react';
import type { BookProject } from '../types/models';
import { useI18n } from '../i18n/I18nContext';

interface ProjectSwitcherProps {
  projects: BookProject[];
  activeProject: BookProject | null;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRestoreJson: () => void;
  variant?: 'sidebar' | 'topbar';
}

export function ProjectSwitcher({
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRestoreJson,
  variant = 'sidebar',
}: ProjectSwitcherProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors mt-1 whitespace-nowrap"
          aria-expanded={open}
          aria-haspopup="listbox"
        >
          <span>{t('switcher.projects')}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 font-display text-xl font-semibold text-[var(--text-primary)] hover:text-[var(--gold-primary)] transition-colors max-w-[280px]"
          aria-expanded={open}
          aria-haspopup="listbox"
          title={activeProject?.title ?? t('switcher.selectProject')}
        >
          <span className="truncate">
            {activeProject?.title ?? t('switcher.untitled')}
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-[var(--gold-primary)] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-full mt-2 z-50 w-72 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--gold-border)] shadow-2xl py-1.5"
        >
          <div className="px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)] border-b border-[var(--gold-divider)]">
            {t('switcher.yourBooks', { count: projects.length })}
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {projects.map((proj) => {
              const isActive = proj.id === activeProject?.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(proj.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                    isActive
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="truncate">{proj.title}</span>
                  {isActive && (
                    <Check className="w-3.5 h-3.5 shrink-0 text-[var(--gold-primary)]" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="border-t border-[var(--gold-divider)] pt-1 mt-1 px-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCreateProject();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('switcher.createNewBook')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onRestoreJson();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t('switcher.restoreFromJson')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
