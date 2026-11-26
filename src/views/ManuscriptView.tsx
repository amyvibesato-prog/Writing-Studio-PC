import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Edit3,
  FolderInput,
  Minimize2,
  Moon,
  PanelLeft,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHAPTER_STATUS_LABELS,
  type ActiveScreen,
  type BookProject,
  type ChapterMeta,
  type ChapterStatus,
  type EditorSettings,
  type ManuscriptStructure,
  type Part,
  type SaveStatus,
} from '../types/models';
import {
  ArmillaryGlobeIcon,
  AtmosphericBannerBg,
  BrainIcon,
  GearIcon,
  InterlockingRingsIcon,
  OpenBookIcon,
  OrnamentalDivider,
  OverviewIcon,
  QuillIcon,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import { ProjectSwitcher } from '../components/ProjectSwitcher';
import {
  ConfirmModal,
  InputModal,
  MoveChapterModal,
} from '../components/Modals';
import {
  computeTextMetrics,
  extractSubheadings,
  findSearchMatches,
  formatDateShortUk,
  formatNumberUk,
  formatReadingTimeUk,
  formatRelativeDateTimeUk,
  formatTimeShortUk,
  pluralizeUk,
} from '../utils/textMetrics';

interface ManuscriptViewProps {
  projects: BookProject[];
  activeProject: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  activeChapterId: string | null;
  chapterContent: string;
  chapterNote: string;
  noteUpdatedAt: string | null;
  settings: EditorSettings;
  storageLabel: string;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  focusMode: boolean;
  onSetFocusMode: (enabled: boolean) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRestoreJson: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onToggleTheme: () => void;
  onSelectChapter: (chapterId: string) => void;
  onChapterContentChange: (content: string) => void;
  onFlushChapterContent: () => void;
  onChapterTitleChange: (chapterId: string, title: string) => void;
  onChapterStatusChange: (chapterId: string, status: ChapterStatus) => void;
  onChapterNoteChange: (noteContent: string) => void;
  onFlushChapterNote: () => void;
  onCreatePart: (title: string) => void;
  onRenamePart: (partId: string, title: string) => void;
  onMovePart: (partId: string, direction: 'up' | 'down') => void;
  onDeletePart: (partId: string) => void;
  onCreateChapter: (partId?: string, title?: string) => void;
  onRenameChapter: (chapterId: string, title: string) => void;
  onMoveChapterOrder: (
    partId: string,
    chapterId: string,
    direction: 'up' | 'down'
  ) => void;
  onMoveChapterToPart: (chapterId: string, targetPartId: string) => void;
  onDeleteChapter: (chapterId: string) => void;
}

const FONT_FAMILY_CLASS: Record<EditorSettings['fontFamily'], string> = {
  serif: 'font-editorial',
  sans: 'font-ui',
  mono: 'font-code',
};

const DRAWER_PRIMARY_NAV: {
  id: ActiveScreen;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Огляд', shortLabel: 'Огляд', icon: OverviewIcon },
  { id: 'manuscript', label: 'Рукопис', shortLabel: 'Рукопис', icon: QuillIcon },
  { id: 'world', label: 'Світ', shortLabel: 'Світ', icon: ArmillaryGlobeIcon },
  {
    id: 'relations',
    label: "Зв'язки",
    shortLabel: "Зв'язки",
    icon: InterlockingRingsIcon,
  },
  { id: 'analysis', label: 'Аналіз AI', shortLabel: 'Аналіз', icon: BrainIcon },
];

export function ManuscriptView({
  projects,
  activeProject,
  structure,
  chaptersMeta,
  activeChapterId,
  chapterContent,
  chapterNote,
  noteUpdatedAt,
  settings,
  storageLabel,
  saveStatus,
  lastSavedAt,
  focusMode,
  onSetFocusMode,
  onSelectProject,
  onCreateProject,
  onRestoreJson,
  onNavigate,
  onToggleTheme,
  onSelectChapter,
  onChapterContentChange,
  onFlushChapterContent,
  onChapterTitleChange,
  onChapterStatusChange,
  onChapterNoteChange,
  onFlushChapterNote,
  onCreatePart,
  onRenamePart,
  onMovePart,
  onDeletePart,
  onCreateChapter,
  onRenameChapter,
  onMoveChapterOrder,
  onMoveChapterToPart,
  onDeleteChapter,
}: ManuscriptViewProps) {
  const [collapsedParts, setCollapsedParts] = useState<Record<string, boolean>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rightPaneOpen, setRightPaneOpen] = useState(true);

  // In-chapter search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  // Modals state
  const [newPartModalOpen, setNewPartModalOpen] = useState(false);
  const [renamePartTarget, setRenamePartTarget] = useState<Part | null>(null);
  const [deletePartTarget, setDeletePartTarget] = useState<Part | null>(null);
  const [newChapterPartId, setNewChapterPartId] = useState<string | null>(null);
  const [newChapterModalOpen, setNewChapterModalOpen] = useState(false);
  const [renameChapterTarget, setRenameChapterTarget] =
    useState<ChapterMeta | null>(null);
  const [moveChapterTarget, setMoveChapterTarget] = useState<ChapterMeta | null>(
    null
  );
  const [deleteChapterTarget, setDeleteChapterTarget] =
    useState<ChapterMeta | null>(null);

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const chaptersById = useMemo(() => {
    const map = new Map<string, ChapterMeta>();
    for (const ch of chaptersMeta) {
      map.set(ch.id, ch);
    }
    return map;
  }, [chaptersMeta]);

  const activeChapter = activeChapterId
    ? chaptersById.get(activeChapterId) ?? null
    : null;

  // Local editable title synced with activeChapter
  const [titleDraft, setTitleDraft] = useState(activeChapter?.title ?? '');
  useEffect(() => {
    setTitleDraft(activeChapter?.title ?? '');
  }, [activeChapter?.id, activeChapter?.title]);

  // Auto-grow editor textarea height smoothly for comfortable reading/writing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(460, el.scrollHeight)}px`;
  }, [chapterContent, settings.fontSize, settings.lineHeight, settings.maxWidth, activeChapterId, focusMode]);

  const metrics = useMemo(
    () => computeTextMetrics(chapterContent),
    [chapterContent]
  );

  const subheadings = useMemo(
    () => extractSubheadings(chapterContent),
    [chapterContent]
  );

  const searchMatches = useMemo(
    () => (searchOpen ? findSearchMatches(chapterContent, searchQuery) : []),
    [searchOpen, chapterContent, searchQuery]
  );

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [searchQuery, activeChapterId]);

  const focusMatch = (index: number) => {
    const textarea = editorRef.current;
    if (!textarea || searchMatches.length === 0) return;
    const bounded =
      ((index % searchMatches.length) + searchMatches.length) %
      searchMatches.length;
    setActiveMatchIndex(bounded);
    const match = searchMatches[bounded];
    textarea.focus();
    textarea.setSelectionRange(match.start, match.end);

    // Estimate scroll offset based on line position
    const precedingText = chapterContent.slice(0, match.start);
    const lineNumber = precedingText.split('\n').length - 1;
    const approxLinePx = settings.fontSize * settings.lineHeight;
    const scrollContainer = textarea.closest('[data-editor-scroll="true"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: Math.max(0, lineNumber * approxLinePx - 140),
        behavior: 'smooth',
      });
    }
  };

  // Close slide-over drawer when entering Focus Mode
  useEffect(() => {
    if (focusMode) {
      setDrawerOpen(false);
    }
  }, [focusMode]);

  const anyModalOpen =
    newPartModalOpen ||
    Boolean(renamePartTarget) ||
    Boolean(deletePartTarget) ||
    newChapterModalOpen ||
    Boolean(renameChapterTarget) ||
    Boolean(moveChapterTarget) ||
    Boolean(deleteChapterTarget);

  // Global keyboard shortcuts: Ctrl+B (drawer), Ctrl+F (search), Ctrl+Shift+F (focus mode), Esc (drawer -> search -> focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b') {
        if (!focusMode) {
          e.preventDefault();
          setDrawerOpen((prev) => !prev);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onSetFocusMode(!focusMode);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        if (activeChapter) {
          e.preventDefault();
          setSearchOpen(true);
          setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 20);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (anyModalOpen) return;
        if (drawerOpen) {
          e.preventDefault();
          setDrawerOpen(false);
        } else if (searchOpen) {
          setSearchOpen(false);
          editorRef.current?.focus();
        } else if (focusMode) {
          onSetFocusMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapter, anyModalOpen, drawerOpen, focusMode, searchOpen, onSetFocusMode]);

  const jumpToSubheading = (charOffset: number, lineIndex: number) => {
    const textarea = editorRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(charOffset, charOffset);
    const approxLinePx = settings.fontSize * settings.lineHeight;
    const scrollContainer = textarea.closest('[data-editor-scroll="true"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: Math.max(0, lineIndex * approxLinePx - 80),
        behavior: 'smooth',
      });
    }
  };

  const commitTitleChange = () => {
    if (!activeChapter) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(activeChapter.title);
      return;
    }
    if (trimmed !== activeChapter.title) {
      onChapterTitleChange(activeChapter.id, trimmed);
    }
  };

  const saveStatusText =
    saveStatus === 'saving'
      ? 'Збереження…'
      : saveStatus === 'error'
        ? 'Помилка збереження'
        : 'Збережено';

  const footerAutosaveLabel =
    saveStatus === 'saving'
      ? 'Збереження…'
      : saveStatus === 'error'
        ? 'Помилка збереження'
        : lastSavedAt
          ? `Автозбережено ${formatTimeShortUk(lastSavedAt)}`
          : activeChapter
            ? `Автозбережено ${formatTimeShortUk(activeChapter.updatedAt)}`
            : 'Збережено';

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-[var(--bg-canvas)]">
      {/* Top Bar matching PC-Editor.jpg (hidden in Focus Mode) */}
      {!focusMode && (
        <header className="relative h-14 shrink-0 flex items-center justify-between gap-4 px-5 border-b border-[var(--gold-divider)] bg-[var(--bg-canvas)]">
          <AtmosphericBannerBg compact />

          {/* Left: Pop-out drawer toggle, book switcher & save status pill */}
          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              title="Навігація та структура (Ctrl+B)"
              aria-label="Навігація та структура"
              aria-expanded={drawerOpen}
              className={`p-2 rounded-md border transition-colors shrink-0 ${
                drawerOpen
                  ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-primary)]'
                  : 'bg-[var(--bg-surface)]/80 border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <QuillIcon className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
            <ProjectSwitcher
              projects={projects}
              activeProject={activeProject}
              onSelectProject={onSelectProject}
              onCreateProject={onCreateProject}
              onRestoreJson={onRestoreJson}
              variant="topbar"
            />
            <div className="hidden md:inline-flex items-center px-3 py-1 rounded-full bg-[var(--bg-surface)]/90 border border-[var(--gold-border-soft)] text-xs text-[var(--text-secondary)] whitespace-nowrap shrink-0">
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
                {saveStatusText}
              </span>
            </div>
          </div>

          {/* Right: Search, Focus Mode, Theme toggle, Inspector toggle, Settings */}
          <div className="relative z-10 flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!activeChapter) return;
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => {
                      searchInputRef.current?.focus();
                      searchInputRef.current?.select();
                    }, 20);
                  }
                  return next;
                });
              }}
              disabled={!activeChapter}
              title="Пошук у розділі (Ctrl+F)"
              aria-label="Пошук у розділі"
              className={`p-2 rounded-md transition-colors disabled:opacity-40 ${
                searchOpen
                  ? 'bg-[var(--bg-active)] text-[var(--gold-primary)]'
                  : 'text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onSetFocusMode(true)}
              title="Режим фокусу (Ctrl+Shift+F)"
              className="px-3.5 py-1.5 rounded-md bg-[var(--bg-surface)]/90 border border-[var(--gold-border)] hover:border-[var(--gold-primary)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Режим фокусу
            </button>

            {/* Dual Moon/Sun Theme Pill matching PC-Editor.jpg */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                settings.theme === 'dark'
                  ? 'Увімкнути світлу тему'
                  : 'Увімкнути темну тему'
              }
              aria-label="Перемкнути темну або світлу тему"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--bg-surface)]/90 border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] transition-colors shrink-0"
            >
              <Moon
                className={`w-3.5 h-3.5 ${
                  settings.theme === 'dark'
                    ? 'text-[var(--gold-primary)]'
                    : 'text-[var(--text-muted)] opacity-50'
                }`}
              />
              <Sun
                className={`w-3.5 h-3.5 ${
                  settings.theme === 'light'
                    ? 'text-[var(--gold-primary)]'
                    : 'text-[var(--text-muted)] opacity-50'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setRightPaneOpen((v) => !v)}
              title={
                rightPaneOpen
                  ? 'Сховати інспектор і нотатки'
                  : 'Показати інспектор і нотатки'
              }
              aria-label="Перемкнути праву панель"
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              {rightPaneOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              title="Налаштування"
              aria-label="Відкрити налаштування"
              className="p-2 rounded-md text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <GearIcon className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* 3-Pane Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Focus Mode floating exit button */}
        {focusMode && (
          <div className="fixed top-4 right-5 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSetFocusMode(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-surface)]/90 border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shadow-md"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
              <span>Вийти з фокусу (Esc)</span>
            </button>
          </div>
        )}

        {/* POP-OUT SLIDE-OVER DRAWER: Navigation Rail + Структура рукопису */}
        {!focusMode && (
          <div
            className={`fixed inset-0 z-40 transition-opacity duration-200 ${
              drawerOpen
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
            aria-hidden={!drawerOpen}
          >
            {/* Dimmed backdrop */}
            <div
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
            />

            {/* Slide-over left drawer surface */}
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Навігація та структура рукопису"
              className={`relative z-10 h-full w-[358px] max-w-[92vw] flex bg-[var(--bg-sidebar)] border-r border-[var(--gold-border)] shadow-2xl transition-transform duration-200 ease-out ${
                drawerOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              {/* Compact Navigation Rail inside Drawer */}
              <nav
                aria-label="Навігація"
                className="w-[74px] shrink-0 h-full flex flex-col justify-between bg-[var(--bg-canvas)] border-r border-[var(--gold-divider)] select-none"
              >
                <div className="flex flex-col items-center pt-3 gap-1">
                  {DRAWER_PRIMARY_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = item.id === 'manuscript';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          onNavigate(item.id);
                        }}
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
                            active
                              ? 'text-[var(--gold-primary)]'
                              : 'text-[var(--gold-primary)]/80'
                          }`}
                        />
                        <span className="truncate max-w-[66px] leading-tight">
                          {item.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pb-3 flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate('settings');
                    }}
                    title="Налаштування"
                    className="w-full flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <GearIcon className="w-5 h-5 text-[var(--gold-primary)]/85" />
                    <span className="truncate max-w-[68px] leading-tight">
                      Налашт.
                    </span>
                  </button>
                </div>
              </nav>

              {/* Manuscript Structure Tree inside Drawer */}
              <div className="flex-1 min-w-0 flex flex-col h-full bg-[var(--bg-surface)]">
                <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-2 border-b border-[var(--gold-divider)]">
                  <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] tracking-wide truncate">
                    Структура рукопису
                  </h2>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setNewPartModalOpen(true)}
                      title="Додати нову частину"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] border border-transparent hover:border-[var(--gold-border-soft)] transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Частина</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      title="Закрити панель (Esc)"
                      aria-label="Закрити панель навігації та структури"
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2.5">
                  {structure.parts.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)] leading-relaxed">
                      Структура ще порожня. Створіть перший розділ або скористайтеся імпортом у розділі «Аналіз AI».
                    </div>
                  ) : (
                    structure.parts.map((part, partIdx) => {
                      const isCollapsed = Boolean(collapsedParts[part.id]);
                      return (
                        <div key={part.id} className="space-y-1">
                          {/* Part Row */}
                          <div className="group flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)] transition-colors">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedParts((prev) => ({
                                  ...prev,
                                  [part.id]: !prev[part.id],
                                }))
                              }
                              aria-label={
                                isCollapsed
                                  ? 'Розгорнути частину'
                                  : 'Згорнути частину'
                              }
                              className="p-0.5 text-[var(--gold-primary)] shrink-0"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <span
                              className="font-display text-[17px] font-medium text-[var(--text-primary)] truncate flex-1 cursor-pointer"
                              onClick={() =>
                                setCollapsedParts((prev) => ({
                                  ...prev,
                                  [part.id]: !prev[part.id],
                                }))
                              }
                              title={part.title}
                            >
                              {part.title}
                            </span>

                            {/* Part controls */}
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setNewChapterPartId(part.id);
                                  setNewChapterModalOpen(true);
                                }}
                                title="Новий розділ у цій частині"
                                aria-label="Новий розділ у цій частині"
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={partIdx === 0}
                                onClick={() => onMovePart(part.id, 'up')}
                                title="Перемістити частину вгору"
                                aria-label="Перемістити частину вгору"
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={partIdx === structure.parts.length - 1}
                                onClick={() => onMovePart(part.id, 'down')}
                                title="Перемістити частину вниз"
                                aria-label="Перемістити частину вниз"
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamePartTarget(part)}
                                title="Перейменувати частину"
                                aria-label="Перейменувати частину"
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePartTarget(part)}
                                title="Видалити частину"
                                aria-label="Видалити частину"
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Chapters List */}
                          {!isCollapsed && (
                            <div className="pl-3 space-y-1">
                              {part.chapterIds.length === 0 ? (
                                <div className="px-3 py-1.5 text-[11px] text-[var(--text-muted)] italic">
                                  Немає розділів
                                </div>
                              ) : (
                                part.chapterIds.map((chapterId, chIdx) => {
                                  const chapter = chaptersById.get(chapterId);
                                  if (!chapter) return null;
                                  const isActive = chapter.id === activeChapterId;
                                  return (
                                    <div
                                      key={chapter.id}
                                      className={`group flex items-center gap-1 px-2.5 py-2 rounded-md border transition-colors ${
                                        isActive
                                          ? 'bg-[var(--bg-active)] border-[var(--gold-border)] text-[var(--text-primary)]'
                                          : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSelectChapter(chapter.id);
                                          setDrawerOpen(false);
                                        }}
                                        className="flex-1 min-w-0 text-left font-editorial text-[15px] leading-snug truncate"
                                        title={`${chIdx + 1}. ${chapter.title}`}
                                      >
                                        <span className="text-[var(--gold-primary)]/85 tabular-nums mr-1">
                                          {chIdx + 1}.
                                        </span>
                                        <span>{chapter.title}</span>
                                      </button>

                                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                        <button
                                          type="button"
                                          disabled={chIdx === 0}
                                          onClick={() =>
                                            onMoveChapterOrder(
                                              part.id,
                                              chapter.id,
                                              'up'
                                            )
                                          }
                                          title="Вгору"
                                          aria-label="Перемістити розділ вгору"
                                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                                        >
                                          <ChevronUp className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            chIdx === part.chapterIds.length - 1
                                          }
                                          onClick={() =>
                                            onMoveChapterOrder(
                                              part.id,
                                              chapter.id,
                                              'down'
                                            )
                                          }
                                          title="Вниз"
                                          aria-label="Перемістити розділ вниз"
                                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                                        >
                                          <ChevronDown className="w-3 h-3" />
                                        </button>
                                        {structure.parts.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setMoveChapterTarget(chapter)
                                            }
                                            title="Перемістити в іншу частину"
                                            aria-label="Перемістити в іншу частину"
                                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                                          >
                                            <FolderInput className="w-3 h-3" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setRenameChapterTarget(chapter)
                                          }
                                          title="Перейменувати розділ"
                                          aria-label="Перейменувати розділ"
                                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                                        >
                                          <Edit3 className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeleteChapterTarget(chapter)
                                          }
                                          title="Видалити розділ"
                                          aria-label="Видалити розділ"
                                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)]"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom Action: + Новий розділ only */}
                <div className="p-3 border-t border-[var(--gold-divider)]">
                  <button
                    type="button"
                    onClick={() => {
                      setNewChapterPartId(
                        activeChapter?.partId ?? structure.parts[0]?.id ?? null
                      );
                      setNewChapterModalOpen(true);
                    }}
                    className="w-full px-3 py-2 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap text-center"
                  >
                    + Новий розділ
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CENTER PANE: Distraction-Free Manuscript Editor */}
        <main className="flex-1 flex flex-col min-w-0 h-full bg-[var(--bg-canvas)] relative">
          {/* Compact In-Chapter Search Bar (Ctrl+F) */}
          {searchOpen && activeChapter && (
            <div className="shrink-0 flex items-center justify-center px-6 py-2.5 border-b border-[var(--gold-divider)] bg-[var(--bg-surface)]">
              <div className="w-full max-w-xl flex items-center gap-2">
                <Search className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusMatch(e.shiftKey ? activeMatchIndex - 1 : activeMatchIndex + 1);
                    } else if (e.key === 'Escape') {
                      setSearchOpen(false);
                      editorRef.current?.focus();
                    }
                  }}
                  placeholder="Пошук у поточному розділі…"
                  className="flex-1 min-w-0 px-2.5 py-1 text-sm rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
                <span className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap px-1">
                  {searchQuery.trim()
                    ? searchMatches.length > 0
                      ? `${activeMatchIndex + 1} / ${searchMatches.length}`
                      : '0 збігів'
                    : '—'}
                </span>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => focusMatch(activeMatchIndex - 1)}
                  title="Попередній збіг (Shift+Enter)"
                  aria-label="Попередній збіг"
                  className="p-1.5 rounded border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => focusMatch(activeMatchIndex + 1)}
                  title="Наступний збіг (Enter)"
                  aria-label="Наступний збіг"
                  className="p-1.5 rounded border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    editorRef.current?.focus();
                  }}
                  aria-label="Закрити пошук"
                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Editorial Column */}
          <div
            data-editor-scroll="true"
            className="flex-1 overflow-y-auto px-6 sm:px-10 py-8"
          >
            {activeChapter ? (
              <div
                className="mx-auto flex flex-col"
                style={{ maxWidth: `${settings.maxWidth}px` }}
              >
                <OrnamentalDivider className="mb-8" />

                {/* Editable Chapter Heading matching PC-Editor.jpg */}
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitTitleChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTitleChange();
                      editorRef.current?.focus();
                    }
                  }}
                  aria-label="Назва розділу"
                  placeholder="Назва розділу"
                  className="w-full text-center font-display text-3xl sm:text-[32px] font-semibold tracking-[0.06em] uppercase text-[var(--text-primary)] bg-transparent border-b border-transparent hover:border-[var(--gold-divider)] focus:border-[var(--gold-primary)] focus:outline-none pb-2 mb-7 transition-colors"
                />

                {/* Plain Distraction-Free Markdown Editor */}
                <textarea
                  ref={editorRef}
                  value={chapterContent}
                  onChange={(e) => onChapterContentChange(e.target.value)}
                  onBlur={onFlushChapterContent}
                  placeholder="Почніть писати розділ… Для підзаголовків у структурі інспектора використовуйте ### Назва підзаголовка."
                  spellCheck
                  className={`w-full resize-none bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none overflow-hidden ${FONT_FAMILY_CLASS[settings.fontFamily]}`}
                  style={{
                    fontSize: `${settings.fontSize}px`,
                    lineHeight: settings.lineHeight,
                  }}
                />

                <OrnamentalDivider className="mt-10 mb-6" />
              </div>
            ) : (
              <div className="h-full flex items-center justify-center">
                <div className="w-full max-w-md">
                  <OrnateCard contentClassName="p-8 text-center">
                    <OpenBookIcon className="w-11 h-11 text-[var(--gold-primary)] mx-auto mb-3" />
                    <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                      Немає відкритого розділу
                    </h2>
                    <p className="text-sm text-[var(--text-muted)] mt-2 mb-6 leading-relaxed">
                      Створіть перший розділ у рукописі або скористайтеся імпортом у розділі «Аналіз AI».
                    </p>
                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setNewChapterPartId(structure.parts[0]?.id ?? null);
                          setNewChapterModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Новий розділ</span>
                      </button>
                    </div>
                  </OrnateCard>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Metrics Footer matching PC-Editor.jpg */}
          {activeChapter && (
            <footer className="shrink-0 py-2.5 px-6 border-t border-[var(--gold-divider)]/60 bg-[var(--bg-canvas)] text-center text-xs text-[var(--text-muted)] tabular-nums">
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
                <span>
                  {formatNumberUk(metrics.words)}{' '}
                  {pluralizeUk(metrics.words, 'слово', 'слова', 'слів')}
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {formatNumberUk(metrics.charsWithSpaces)}{' '}
                  {pluralizeUk(
                    metrics.charsWithSpaces,
                    'символ',
                    'символи',
                    'символів'
                  )}{' '}
                  <span className="opacity-75">
                    (без пробілів: {formatNumberUk(metrics.charsWithoutSpaces)})
                  </span>
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {formatReadingTimeUk(metrics.readingMinutes, metrics.words)}
                </span>
                <span aria-hidden="true">•</span>
                <span
                  className={
                    saveStatus === 'error' ? 'text-[var(--danger-text)]' : ''
                  }
                >
                  {footerAutosaveLabel}
                </span>
              </div>
            </footer>
          )}
        </main>

        {/* RIGHT PANE: Інспектор розділу + Нотатки до розділу */}
        {!focusMode && rightPaneOpen && (
          <aside
            aria-label="Інспектор та нотатки розділу"
            className="w-[296px] shrink-0 h-full overflow-y-auto p-3.5 space-y-3.5 bg-[var(--bg-sidebar)]/55 border-l border-[var(--gold-divider)]"
          >
            {/* Card 1: Інспектор розділу */}
            <OrnateCard contentClassName="p-4">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] mb-3">
                Інспектор розділу
              </h2>

              {activeChapter ? (
                <div className="space-y-4">
                  {/* Status selector styled like antique bronze badge in mockup */}
                  <div>
                    <label
                      htmlFor="chapter-status-select"
                      className="sr-only"
                    >
                      Статус розділу
                    </label>
                    <select
                      id="chapter-status-select"
                      value={activeChapter.status}
                      onChange={(e) =>
                        onChapterStatusChange(
                          activeChapter.id,
                          e.target.value as ChapterStatus
                        )
                      }
                      className="px-3 py-1 rounded-full bg-[var(--bg-active)] border border-[var(--gold-border)] text-xs font-medium text-[var(--gold-primary)] focus:outline-none focus:border-[var(--gold-primary)] cursor-pointer"
                    >
                      {(
                        Object.entries(CHAPTER_STATUS_LABELS) as [
                          ChapterStatus,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option
                          key={value}
                          value={value}
                          className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        >
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Created / Updated Timestamps */}
                  <div className="space-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                    <div>
                      Створено:{' '}
                      <span className="text-[var(--text-secondary)]">
                        {formatDateShortUk(activeChapter.createdAt)}
                      </span>
                    </div>
                    <div>
                      Змінено:{' '}
                      <span className="text-[var(--text-secondary)]">
                        {formatRelativeDateTimeUk(activeChapter.updatedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Clickable ### Subheadings Outline */}
                  <div className="pt-3 border-t border-[var(--gold-divider)]/70">
                    <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                      Підзаголовки розділу (###)
                    </div>
                    {subheadings.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        Додайте підзаголовок через{' '}
                        <code className="font-code text-[var(--gold-primary)]">
                          ### Назва
                        </code>{' '}
                        у тексті для швидкої навігації.
                      </p>
                    ) : (
                      <ul className="space-y-1 max-h-44 overflow-y-auto">
                        {subheadings.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() =>
                                jumpToSubheading(item.charOffset, item.lineIndex)
                              }
                              className="w-full text-left px-2 py-1.5 rounded text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors truncate"
                              title={item.title}
                            >
                              <span className="text-[var(--gold-primary)] mr-1.5">
                                ·
                              </span>
                              {item.title}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Оберіть або створіть розділ, щоб побачити його параметри.
                </p>
              )}
            </OrnateCard>

            {/* Card 2: Нотатки до розділу */}
            <OrnateCard contentClassName="p-4 flex flex-col">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Нотатки до розділу
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 mb-3">
                Локальні нотатки (не передаються ШІ)
              </p>

              {activeChapter ? (
                <>
                  <textarea
                    value={chapterNote}
                    onChange={(e) => onChapterNoteChange(e.target.value)}
                    onBlur={onFlushChapterNote}
                    rows={10}
                    placeholder="• Запишіть ідеї, правки або робочі деталі до цього розділу…"
                    className="w-full p-3 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm font-editorial italic text-[var(--text-secondary)] placeholder:text-[var(--text-muted)]/60 leading-relaxed resize-y min-h-[180px]"
                  />
                  <div className="mt-2 text-[11px] text-[var(--text-muted)] tabular-nums text-right">
                    {noteUpdatedAt
                      ? `Нотатки збережено ${formatTimeShortUk(noteUpdatedAt)}`
                      : 'Зберігаються окремо від тексту розділу'}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Нотатки з’являться після вибору розділу.
                </p>
              )}
            </OrnateCard>
          </aside>
        )}
      </div>

      {/* Modals for Part & Chapter Management */}
      <InputModal
        open={newPartModalOpen}
        title="Нова частина"
        label="Назва частини"
        placeholder={`Частина ${structure.parts.length + 1}`}
        submitLabel="Створити"
        onSubmit={(title) => {
          onCreatePart(title);
          setNewPartModalOpen(false);
        }}
        onClose={() => setNewPartModalOpen(false)}
      />

      <InputModal
        open={Boolean(renamePartTarget)}
        title="Перейменувати частину"
        label="Нова назва частини"
        initialValue={renamePartTarget?.title ?? ''}
        submitLabel="Зберегти"
        onSubmit={(title) => {
          if (renamePartTarget) onRenamePart(renamePartTarget.id, title);
          setRenamePartTarget(null);
        }}
        onClose={() => setRenamePartTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deletePartTarget)}
        title="Видалити частину?"
        description={
          deletePartTarget
            ? `Ви впевнені, що хочете видалити частину «${deletePartTarget.title}» разом із усіма її розділами (${deletePartTarget.chapterIds.length}) та локальними нотатками? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel="Видалити частину"
        onConfirm={() => {
          if (deletePartTarget) onDeletePart(deletePartTarget.id);
          setDeletePartTarget(null);
        }}
        onCancel={() => setDeletePartTarget(null)}
      />

      <InputModal
        open={newChapterModalOpen}
        title="Новий розділ"
        label="Назва розділу"
        placeholder={`Розділ ${chaptersMeta.length + 1}`}
        submitLabel="Створити"
        onSubmit={(title) => {
          onCreateChapter(newChapterPartId ?? undefined, title);
          setNewChapterModalOpen(false);
          setNewChapterPartId(null);
          setDrawerOpen(false);
        }}
        onClose={() => {
          setNewChapterModalOpen(false);
          setNewChapterPartId(null);
        }}
      />

      <InputModal
        open={Boolean(renameChapterTarget)}
        title="Перейменувати розділ"
        label="Нова назва розділу"
        initialValue={renameChapterTarget?.title ?? ''}
        submitLabel="Зберегти"
        onSubmit={(title) => {
          if (renameChapterTarget) onRenameChapter(renameChapterTarget.id, title);
          setRenameChapterTarget(null);
        }}
        onClose={() => setRenameChapterTarget(null)}
      />

      {moveChapterTarget && (
        <MoveChapterModal
          open={Boolean(moveChapterTarget)}
          chapterTitle={moveChapterTarget.title}
          currentPartId={moveChapterTarget.partId}
          parts={structure.parts}
          onMove={(targetPartId) => {
            onMoveChapterToPart(moveChapterTarget.id, targetPartId);
            setMoveChapterTarget(null);
          }}
          onClose={() => setMoveChapterTarget(null)}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteChapterTarget)}
        title="Видалити розділ?"
        description={
          deleteChapterTarget
            ? `Ви впевнені, що хочете видалити розділ «${deleteChapterTarget.title}» та його локальні нотатки? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel="Видалити розділ"
        onConfirm={() => {
          if (deleteChapterTarget) onDeleteChapter(deleteChapterTarget.id);
          setDeleteChapterTarget(null);
        }}
        onCancel={() => setDeleteChapterTarget(null)}
      />
    </div>
  );
}
