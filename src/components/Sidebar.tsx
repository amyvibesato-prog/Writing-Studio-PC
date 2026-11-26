import React from 'react';
import { Heart, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { openMonobankSupportJar } from '../constants/support';
import type {
  ActiveScreen,
  BookProject,
  SaveStatus,
} from '../types/models';
import {
  ArmillaryGlobeIcon,
  BrainIcon,
  GearIcon,
  GlobalSearchIcon,
  InterlockingRingsIcon,
  OverviewIcon,
  QuillIcon,
} from './Icons';
import { ProjectSwitcher } from './ProjectSwitcher';

interface SidebarProps {
  activeScreen: ActiveScreen;
  onNavigate: (screen: ActiveScreen) => void;
  projects: BookProject[];
  activeProject: BookProject | null;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRestoreJson: () => void;
  storageLabel: string;
  saveStatus: SaveStatus;
  compactRail: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  worldEntitiesCount?: number;
  worldRelationsCount?: number;
  aiExportsCount?: number;
  pendingProposalsCount?: number;
  onOpenGlobalSearch?: () => void;
  globalSearchHotkeyLabel?: string;
}

interface NavItem {
  id: ActiveScreen;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Огляд', shortLabel: 'Огляд', icon: OverviewIcon },
  { id: 'manuscript', label: 'Рукопис', shortLabel: 'Рукопис', icon: QuillIcon },
  { id: 'world', label: 'Світ', shortLabel: 'Світ', icon: ArmillaryGlobeIcon, count: 0 },
  {
    id: 'relations',
    label: "Зв'язки",
    shortLabel: "Зв'язки",
    icon: InterlockingRingsIcon,
    count: 0,
  },
  {
    id: 'analysis',
    label: 'Аналіз AI',
    shortLabel: 'Аналіз',
    icon: BrainIcon,
    count: 0,
  },
];

function formatSaveStatusText(status: SaveStatus): string {
  if (status === 'saving') return 'Збереження…';
  if (status === 'error') return 'Помилка збереження';
  return 'Збережено';
}

export function Sidebar({
  activeScreen,
  onNavigate,
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRestoreJson,
  storageLabel,
  saveStatus,
  compactRail,
  collapsed,
  onToggleCollapse,
  worldEntitiesCount = 0,
  worldRelationsCount = 0,
  aiExportsCount = 0,
  pendingProposalsCount = 0,
  onOpenGlobalSearch,
  globalSearchHotkeyLabel = 'Ctrl + K',
}: SidebarProps) {
  const isRail = compactRail || collapsed;

  if (isRail) {
    return (
      <aside
        aria-label="Навігація"
        className="w-[74px] shrink-0 h-full flex flex-col justify-between bg-[var(--bg-sidebar)] border-r border-[var(--gold-divider)] select-none"
      >
        <div className="flex flex-col items-center pt-3 gap-1">
          {!compactRail && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Розгорнути бічну панель"
              aria-label="Розгорнути бічну панель"
              className="mb-1 p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          {onOpenGlobalSearch && (
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              title={`Глобальний пошук по книзі (${globalSearchHotkeyLabel})`}
              aria-label="Глобальний пошук по книзі"
              className="w-full flex flex-col items-center justify-center gap-1 py-2 px-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <GlobalSearchIcon className="w-5 h-5 text-[var(--gold-primary)]/85" />
              <span className="truncate max-w-[66px] leading-tight">Пошук</span>
            </button>
          )}
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] transition-colors ${
                  active
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--gold-primary)]"
                  />
                )}
                <Icon
                  className={`w-5 h-5 ${
                    active ? 'text-[var(--gold-primary)]' : 'text-[var(--gold-primary)]/80'
                  }`}
                />
                <span className="truncate max-w-[66px] leading-tight">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pb-3 flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={openMonobankSupportJar}
            title="Підтримати автора"
            aria-label="Підтримати автора"
            className="w-full flex flex-col items-center justify-center gap-1 py-2 px-0.5 text-[10px] tracking-[-0.02em] text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <Heart className="w-4 h-4 text-[var(--gold-primary)]/80" />
            <span className="max-w-[70px] whitespace-nowrap truncate leading-tight">
              Підтримати
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            title="Налаштування"
            aria-current={activeScreen === 'settings' ? 'page' : undefined}
            className={`relative w-full flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] transition-colors ${
              activeScreen === 'settings'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {activeScreen === 'settings' && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--gold-primary)]"
              />
            )}
            <GearIcon className="w-5 h-5 text-[var(--gold-primary)]/85" />
            <span className="truncate max-w-[68px] leading-tight">Налашт.</span>
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Головна навігація"
      className="w-[260px] shrink-0 h-full flex flex-col justify-between bg-[var(--bg-sidebar)] border-r border-[var(--gold-divider)] select-none"
    >
      <div>
        {/* Brand / Active Book Header */}
        <div className="px-4 pt-4 pb-3 border-b border-[var(--gold-divider)]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <QuillIcon className="w-4 h-4 text-[var(--gold-primary)]" />
              <span className="font-medium tracking-wide text-[var(--text-secondary)]">
                Writing Studio PC
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Згорнути бічну панель"
              aria-label="Згорнути бічну панель"
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-start gap-2.5">
            <QuillIcon className="w-6 h-6 text-[var(--gold-primary)] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div
                className="font-display text-xl font-semibold leading-snug text-[var(--text-primary)] line-clamp-2"
                title={activeProject?.title}
              >
                {activeProject?.title ?? 'Без проєкту'}
              </div>
              <ProjectSwitcher
                projects={projects}
                activeProject={activeProject}
                onSelectProject={onSelectProject}
                onCreateProject={onCreateProject}
                onRestoreJson={onRestoreJson}
                variant="sidebar"
              />
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="px-2.5 py-3 space-y-1">
          {onOpenGlobalSearch && (
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              title={`Глобальний пошук по книзі (${globalSearchHotkeyLabel})`}
              className="w-full mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <GlobalSearchIcon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                <span className="truncate">Глобальний пошук…</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] font-code text-[10px] text-[var(--text-muted)] shrink-0">
                {globalSearchHotkeyLabel.replace(/\s+/g, '')}
              </kbd>
            </button>
          )}
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            const displayCount =
              item.id === 'world'
                ? worldEntitiesCount
                : item.id === 'relations'
                ? worldRelationsCount
                : item.id === 'analysis'
                ? pendingProposalsCount > 0
                  ? pendingProposalsCount
                  : aiExportsCount
                : item.count;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-[var(--bg-active)] to-transparent text-[var(--text-primary)] border border-[var(--gold-border-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--gold-primary)]"
                  />
                )}
                <Icon className="w-[19px] h-[19px] shrink-0 text-[var(--gold-primary)]" />
                <span className="font-display text-[17px] font-medium tracking-wide truncate">
                  {item.label}
                </span>
                {typeof displayCount === 'number' && (
                  <span className="text-xs text-[var(--text-muted)] tabular-nums ml-auto">
                    ({displayCount})
                  </span>
                )}
              </button>
            );
          })}

          <div className="my-2 border-t border-[var(--gold-divider)]" />

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-current={activeScreen === 'settings' ? 'page' : undefined}
            className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left transition-colors ${
              activeScreen === 'settings'
                ? 'bg-gradient-to-r from-[var(--bg-active)] to-transparent text-[var(--text-primary)] border border-[var(--gold-border-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
            }`}
          >
            {activeScreen === 'settings' && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--gold-primary)]"
              />
            )}
            <GearIcon className="w-[19px] h-[19px] shrink-0 text-[var(--gold-primary)]" />
            <span className="font-display text-[17px] font-medium tracking-wide truncate">
              Налаштування
            </span>
          </button>
        </nav>
      </div>

      {/* Bottom compact storage status badge & subtle Author Support link */}
      <div className="p-3.5 border-t border-[var(--gold-divider)] space-y-2">
        <button
          type="button"
          onClick={openMonobankSupportJar}
          title="Підтримати розвиток проєкту (Моно-банка)"
          className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--gold-primary)] transition-colors"
        >
          <Heart className="w-3.5 h-3.5 text-[var(--gold-primary)] shrink-0" />
          <span>Підтримати автора</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title="Налаштування локального сховища"
          className="w-full px-3 py-2 rounded-full bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] text-center text-xs text-[var(--text-secondary)] transition-colors truncate"
        >
          <span>{storageLabel}</span>
          <span className="mx-1.5 text-[var(--gold-primary)]" aria-hidden="true">
            •
          </span>
          <span
            className={
              saveStatus === 'error'
                ? 'text-[var(--danger-text)] font-medium'
                : 'text-[var(--text-primary)]'
            }
          >
            {formatSaveStatusText(saveStatus)}
          </span>
        </button>
      </div>
    </aside>
  );
}
