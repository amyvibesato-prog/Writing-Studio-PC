import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Columns2,
  Edit3,
  FolderInput,
  Link2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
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
  DEFAULT_STYLE_LINTER_WORDS,
  type ActiveScreen,
  type BookProject,
  type ChapterMeta,
  type ChapterStatus,
  type EditorSettings,
  type FragmentNote,
  type ManuscriptStructure,
  type Part,
  type SaveStatus,
  type ToastNotice,
  type WorldEntity,
  type WorldRelation,
  type WorldSchema,
} from '../types/models';
import '../types/desktopBridge';
import {
  AtmosphericBannerBg,
  GearIcon,
  GlobalSearchIcon,
  InterlockingRingsIcon,
  OpenBookIcon,
  OrnamentalDivider,
  QuillIcon,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';
import { CustomSelect } from '../components/CustomSelect';
import { ProjectSwitcher } from '../components/ProjectSwitcher';
import { Sidebar } from '../components/Sidebar';
import {
  ConfirmModal,
  InputModal,
  MoveChapterModal,
} from '../components/Modals';
import {
  RelationModal,
  type RelationFormPayload,
} from '../components/RelationModal';
import {
  TypographyMenu,
  type QuickSymbolAction,
} from '../components/TypographyMenu';
import { ManuscriptContextMenu } from '../components/ManuscriptContextMenu';
import { EntityMentionsCard } from '../components/EntityMentionsCard';
import {
  SplitViewPane,
  type SplitViewMode,
} from '../components/SplitViewPane';
import { StyleLinterCard } from '../components/StyleLinterCard';
import {
  formatHotkeyLabel,
  matchesHotkey,
  normalizeEditorHotkeys,
} from '../utils/hotkeyUtils';
import {
  getRelationDisplayLabel,
  getRelationsForChapter,
} from '../utils/worldUtils';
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
import { useI18n, getChapterStatusLabel } from '../i18n/I18nContext';

interface ManuscriptViewProps {
  projects: BookProject[];
  activeProject: BookProject;
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  activeChapterId: string | null;
  chapterContent: string;
  chapterNote: string;
  noteUpdatedAt: string | null;
  fragmentNotes: FragmentNote[];
  settings: EditorSettings;
  storageLabel: string;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  worldRelations: WorldRelation[];
  worldEntitiesCount: number;
  aiExportsCount?: number;
  pendingProposalsCount?: number;
  focusMode: boolean;
  onSetFocusMode: (enabled: boolean) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRestoreJson: () => void;
  onNavigate: (screen: ActiveScreen) => void;
  onOpenEntityInWorld: (entityId: string) => void;
  onCreateRelation: (payload: RelationFormPayload) => void;
  onUpdateRelation: (relationId: string, payload: RelationFormPayload) => void;
  onToggleTheme: () => void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
  onNotify?: (kind: ToastNotice['kind'], message: string) => void;
  onSelectChapter: (chapterId: string) => void;
  onChapterContentChange: (content: string) => void;
  onFlushChapterContent: () => void;
  onChapterTitleChange: (chapterId: string, title: string) => void;
  onChapterStatusChange: (chapterId: string, status: ChapterStatus) => void;
  onChapterNoteChange: (noteContent: string) => void;
  onFlushChapterNote: () => void;
  onCreateFragmentNote: (
    chapterId: string,
    startOffset: number,
    endOffset: number,
    noteText: string
  ) => Promise<FragmentNote | null>;
  onUpdateFragmentNoteText: (noteId: string, noteText: string) => Promise<void>;
  onReanchorFragmentNote: (
    noteId: string,
    startOffset: number,
    endOffset: number
  ) => Promise<boolean>;
  onDeleteFragmentNote: (noteId: string) => Promise<void>;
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
  onOpenGlobalSearch: () => void;
  pendingSearchJump?: {
    chapterId: string;
    startOffset: number;
    endOffset: number;
    token: number;
  } | null;
  onConsumeSearchJump?: () => void;
  onLoadAllChaptersContent?: () => Promise<Record<string, string>>;
}

const FONT_FAMILY_CLASS: Record<EditorSettings['fontFamily'], string> = {
  serif: 'font-editorial',
  sans: 'font-ui',
  mono: 'font-code',
};

export function ManuscriptView({
  projects,
  activeProject,
  structure,
  chaptersMeta,
  activeChapterId,
  chapterContent,
  chapterNote,
  noteUpdatedAt,
  fragmentNotes,
  settings,
  storageLabel,
  saveStatus,
  lastSavedAt,
  worldSchema,
  worldEntities,
  worldRelations,
  worldEntitiesCount,
  aiExportsCount = 0,
  pendingProposalsCount = 0,
  focusMode,
  onSetFocusMode,
  onSelectProject,
  onCreateProject,
  onRestoreJson,
  onNavigate,
  onOpenEntityInWorld,
  onCreateRelation,
  onUpdateRelation,
  onToggleTheme,
  onUpdateSettings,
  onNotify,
  onSelectChapter,
  onChapterContentChange,
  onFlushChapterContent,
  onChapterTitleChange,
  onChapterStatusChange,
  onChapterNoteChange,
  onFlushChapterNote,
  onCreateFragmentNote,
  onUpdateFragmentNoteText,
  onReanchorFragmentNote,
  onDeleteFragmentNote,
  onCreatePart,
  onRenamePart,
  onMovePart,
  onDeletePart,
  onCreateChapter,
  onRenameChapter,
  onMoveChapterOrder,
  onMoveChapterToPart,
  onDeleteChapter,
  onOpenGlobalSearch,
  pendingSearchJump,
  onConsumeSearchJump,
  onLoadAllChaptersContent,
}: ManuscriptViewProps) {
  const { lang, t } = useI18n();
  const isEn = lang === 'en';
  const [collapsedParts, setCollapsedParts] = useState<Record<string, boolean>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rightPaneOpen, setRightPaneOpen] = useState(true);
  const [typographyMenuOpen, setTypographyMenuOpen] = useState(false);
  const [editorFocused, setEditorFocused] = useState(false);

  // Stage 7E: Split-View Reference Pane state
  const [splitViewOpen, setSplitViewOpen] = useState(false);
  const [splitViewMode, setSplitViewMode] = useState<SplitViewMode>('entity');
  const [splitViewEntityId, setSplitViewEntityId] = useState<string | null>(null);
  const [splitViewChapterId, setSplitViewChapterId] = useState<string | null>(
    null
  );
  const [splitChaptersContent, setSplitChaptersContent] = useState<
    Record<string, string>
  >({});
  const [loadingSplitChapters, setLoadingSplitChapters] = useState(false);
  const [contextMenuState, setContextMenuState] = useState<{
    x: number;
    y: number;
    start: number;
    end: number;
    text: string;
    misspelledWord?: string;
    dictionarySuggestions?: string[];
  } | null>(null);
  const [chapterInspectorExpanded, setChapterInspectorExpanded] = useState(true);
  const [chapterNotesExpanded, setChapterNotesExpanded] = useState(true);
  const [fragmentNotesExpanded, setFragmentNotesExpanded] = useState(true);
  const [chapterRelationsExpanded, setChapterRelationsExpanded] = useState(true);

  // Fragment-anchored notes state (Stage 4)
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
    text: string;
  } | null>(null);
  const [addingFragmentNote, setAddingFragmentNote] = useState<{
    start: number;
    end: number;
    quote: string;
  } | null>(null);
  const [newFragmentNoteText, setNewFragmentNoteText] = useState('');
  const [addSelectionHint, setAddSelectionHint] = useState(false);
  const [editingFragmentNoteId, setEditingFragmentNoteId] = useState<string | null>(
    null
  );
  const [editingFragmentNoteText, setEditingFragmentNoteText] = useState('');
  const [reanchorHintNoteId, setReanchorHintNoteId] = useState<string | null>(
    null
  );
  const [deleteFragmentNoteTarget, setDeleteFragmentNoteTarget] =
    useState<FragmentNote | null>(null);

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
  const [relationModalOpen, setRelationModalOpen] = useState(false);
  const [editingRelation, setEditingRelation] = useState<WorldRelation | null>(
    null
  );

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const editorScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const newFragmentInputRef = useRef<HTMLTextAreaElement>(null);

  const hotkeys = useMemo(
    () => normalizeEditorHotkeys(settings.hotkeys),
    [settings.hotkeys]
  );

  const scaleFactor = (settings.scale ?? 100) / 100;
  const effectiveFontSize = Math.round(settings.fontSize * scaleFactor * 10) / 10;
  const effectiveHeadingSize = Math.round(32 * scaleFactor);
  const effectiveMaxWidth = Math.round(settings.maxWidth * scaleFactor);

  const chaptersById = useMemo(() => {
    const map = new Map<string, ChapterMeta>();
    for (const ch of chaptersMeta) {
      map.set(ch.id, ch);
    }
    return map;
  }, [chaptersMeta]);

  const entitiesById = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const entity of worldEntities) {
      map.set(entity.id, entity);
    }
    return map;
  }, [worldEntities]);

  const activeChapter = activeChapterId
    ? chaptersById.get(activeChapterId) ?? null
    : null;

  const chapterRelations = useMemo(
    () =>
      activeChapter
        ? getRelationsForChapter(activeChapter.id, worldRelations)
        : [],
    [activeChapter, worldRelations]
  );

  const chapterFragmentNotes = useMemo(() => {
    if (!activeChapter) return [];
    return fragmentNotes
      .filter((note) => note.chapterId === activeChapter.id)
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'anchored' ? -1 : 1;
        }
        if (a.startOffset !== b.startOffset) {
          return a.startOffset - b.startOffset;
        }
        return (
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      });
  }, [activeChapter, fragmentNotes]);

  const orphanedFragmentCount = useMemo(
    () => chapterFragmentNotes.filter((n) => n.status === 'orphaned').length,
    [chapterFragmentNotes]
  );

  // Local editable title synced with activeChapter
  const [titleDraft, setTitleDraft] = useState(activeChapter?.title ?? '');
  useEffect(() => {
    setTitleDraft(activeChapter?.title ?? '');
  }, [activeChapter?.id, activeChapter?.title]);

  // Reset transient fragment selection/editing state when switching chapters
  useEffect(() => {
    setSelectionRange(null);
    setContextMenuState(null);
    setAddingFragmentNote(null);
    setNewFragmentNoteText('');
    setAddSelectionHint(false);
    setEditingFragmentNoteId(null);
    setEditingFragmentNoteText('');
    setReanchorHintNoteId(null);
    setDeleteFragmentNoteTarget(null);
  }, [activeChapterId]);

  // Keep Split-View default entity/chapter selection valid
  useEffect(() => {
    if (!splitViewOpen) return;
    if (
      splitViewMode === 'entity' &&
      (!splitViewEntityId || !entitiesById.has(splitViewEntityId))
    ) {
      setSplitViewEntityId(worldEntities[0]?.id ?? null);
    }
    if (
      splitViewMode === 'chapter' &&
      (!splitViewChapterId || !chaptersById.has(splitViewChapterId))
    ) {
      const alternateChapter =
        chaptersMeta.find((ch) => ch.id !== activeChapterId) ??
        chaptersMeta[0] ??
        null;
      setSplitViewChapterId(alternateChapter?.id ?? null);
    }
  }, [
    splitViewOpen,
    splitViewMode,
    splitViewEntityId,
    splitViewChapterId,
    entitiesById,
    chaptersById,
    worldEntities,
    chaptersMeta,
    activeChapterId,
  ]);

  // Load all chapters content when Split-View is open in 'chapter' mode
  useEffect(() => {
    if (
      !splitViewOpen ||
      splitViewMode !== 'chapter' ||
      !onLoadAllChaptersContent
    ) {
      return;
    }
    let cancelled = false;
    setLoadingSplitChapters(true);
    void onLoadAllChaptersContent()
      .then((map) => {
        if (!cancelled) {
          setSplitChaptersContent(map);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSplitChapters(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    splitViewOpen,
    splitViewMode,
    chaptersMeta,
    activeChapterId,
    onLoadAllChaptersContent,
  ]);

  // Optional native desktop (Electron) spellcheck context-menu bridge
  useEffect(() => {
    const bridge = window.writingStudioDesktop;
    if (
      !bridge?.onSpellcheckContextMenu ||
      settings.customContextMenu === false ||
      !activeChapter ||
      !editorFocused
    ) {
      return;
    }

    const unsubscribe = bridge.onSpellcheckContextMenu((payload) => {
      const textarea = editorRef.current;
      if (!textarea || document.activeElement !== textarea) return;

      const start = textarea.selectionStart ?? 0;
      const end = textarea.selectionEnd ?? 0;
      const hasSel = end > start;
      const misspelledWord =
        typeof payload.misspelledWord === 'string'
          ? payload.misspelledWord.trim()
          : '';
      const dictionarySuggestions = Array.isArray(payload.dictionarySuggestions)
        ? payload.dictionarySuggestions
            .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
            .slice(0, 6)
        : [];

      if (
        !misspelledWord &&
        !hasSel &&
        settings.alwaysCustomContextMenu !== true
      ) {
        return;
      }

      setContextMenuState((prev) => ({
        x: typeof payload.x === 'number' ? payload.x : prev?.x ?? 0,
        y: typeof payload.y === 'number' ? payload.y : prev?.y ?? 0,
        start: prev?.start ?? start,
        end: prev?.end ?? end,
        text: prev?.text ?? (hasSel ? textarea.value.slice(start, end) : ''),
        misspelledWord: misspelledWord || undefined,
        dictionarySuggestions,
      }));
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [
    activeChapter,
    editorFocused,
    settings.alwaysCustomContextMenu,
    settings.customContextMenu,
  ]);

  // Auto-grow editor textarea height smoothly for comfortable reading/writing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(460, el.scrollHeight)}px`;
  }, [
    chapterContent,
    settings.fontSize,
    settings.lineHeight,
    settings.maxWidth,
    settings.scale,
    activeChapterId,
    focusMode,
  ]);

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
    const approxLinePx = effectiveFontSize * settings.lineHeight;
    const scrollContainer = textarea.closest('[data-editor-scroll="true"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: Math.max(0, lineNumber * approxLinePx - 140),
        behavior: 'smooth',
      });
    }
  };

  // Focus & scroll to match when jumping from Global Search Modal (Stage 7A)
  useEffect(() => {
    if (
      !pendingSearchJump ||
      pendingSearchJump.chapterId !== activeChapterId
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const textarea = editorRef.current;
      if (!textarea) return;
      const safeStart = Math.max(
        0,
        Math.min(pendingSearchJump.startOffset, chapterContent.length)
      );
      const safeEnd = Math.max(
        safeStart,
        Math.min(pendingSearchJump.endOffset, chapterContent.length)
      );
      textarea.focus();
      textarea.setSelectionRange(safeStart, safeEnd);

      const precedingText = chapterContent.slice(0, safeStart);
      const lineNumber = precedingText.split('\n').length - 1;
      const approxLinePx = effectiveFontSize * settings.lineHeight;
      const scrollContainer =
        editorScrollRef.current ??
        textarea.closest('[data-editor-scroll="true"]');
      if (scrollContainer) {
        scrollContainer.scrollTo({
          top: Math.max(0, lineNumber * approxLinePx - 140),
          behavior: 'smooth',
        });
      }
      onConsumeSearchJump?.();
    }, 35);

    return () => window.clearTimeout(timer);
  }, [
    activeChapterId,
    chapterContent,
    effectiveFontSize,
    onConsumeSearchJump,
    pendingSearchJump,
    settings.lineHeight,
  ]);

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
    Boolean(deleteChapterTarget) ||
    Boolean(deleteFragmentNoteTarget) ||
    relationModalOpen;

  // Global layout-independent keyboard shortcuts (using e.code)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesHotkey(e, hotkeys.toggleTypographyMenu)) {
        if (anyModalOpen) return;
        e.preventDefault();
        setTypographyMenuOpen((prev) => !prev);
        return;
      }
      if (matchesHotkey(e, hotkeys.toggleDrawer)) {
        if (anyModalOpen) return;
        if (!focusMode) {
          e.preventDefault();
          setDrawerOpen((prev) => !prev);
        }
        return;
      }
      if (matchesHotkey(e, hotkeys.toggleFocusMode)) {
        if (anyModalOpen) return;
        e.preventDefault();
        onSetFocusMode(!focusMode);
        return;
      }
      if (matchesHotkey(e, hotkeys.toggleSearch)) {
        if (anyModalOpen) return;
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
        if (typographyMenuOpen) {
          e.preventDefault();
          setTypographyMenuOpen(false);
        } else if (drawerOpen) {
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
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeChapter,
    anyModalOpen,
    drawerOpen,
    focusMode,
    hotkeys,
    onSetFocusMode,
    searchOpen,
    typographyMenuOpen,
  ]);

  const jumpToSubheading = (charOffset: number, lineIndex: number) => {
    const textarea = editorRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(charOffset, charOffset);
    const approxLinePx = effectiveFontSize * settings.lineHeight;
    const scrollContainer = textarea.closest('[data-editor-scroll="true"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: Math.max(0, lineIndex * approxLinePx - 80),
        behavior: 'smooth',
      });
    }
  };

  const scrollEditorTo = (target: 'top' | 'bottom') => {
    const scrollContainer =
      editorScrollRef.current ??
      editorRef.current?.closest('[data-editor-scroll="true"]') ??
      null;
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: target === 'top' ? 0 : scrollContainer.scrollHeight,
        behavior: 'smooth',
      });
    }
    const textarea = editorRef.current;
    if (textarea && textarea.scrollHeight > textarea.clientHeight) {
      textarea.scrollTo({
        top: target === 'top' ? 0 : textarea.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  const applyEditorReplacement = (
    start: number,
    end: number,
    replacement: string,
    nextSelStart: number,
    nextSelEnd: number
  ) => {
    const textarea = editorRef.current;
    if (!textarea || !activeChapter) return;

    const currentText = textarea.value;
    const safeStart = Math.max(0, Math.min(start, currentText.length));
    const safeEnd = Math.max(safeStart, Math.min(end, currentText.length));
    const expected =
      currentText.slice(0, safeStart) +
      replacement +
      currentText.slice(safeEnd);

    textarea.focus();
    textarea.setSelectionRange(safeStart, safeEnd);

    let appliedViaExec = false;
    try {
      if (typeof document.execCommand === 'function') {
        appliedViaExec =
          replacement === ''
            ? document.execCommand('delete', false)
            : document.execCommand('insertText', false, replacement);
      }
    } catch {
      appliedViaExec = false;
    }

    if (!appliedViaExec || textarea.value !== expected) {
      onChapterContentChange(expected);
    }

    requestAnimationFrame(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
      if (nextSelEnd > nextSelStart) {
        const nextSelected = el.value.slice(nextSelStart, nextSelEnd);
        setSelectionRange(
          nextSelected.trim().length > 0
            ? { start: nextSelStart, end: nextSelEnd, text: nextSelected }
            : null
        );
      } else {
        setSelectionRange(null);
      }
    });
  };

  const insertQuickSymbol = (
    action: QuickSymbolAction,
    overrideRange?: { start: number; end: number }
  ) => {
    const textarea = editorRef.current;
    if (!textarea || !activeChapter) return;

    const currentText = textarea.value;
    const rawStart = overrideRange
      ? overrideRange.start
      : textarea.selectionStart ?? currentText.length;
    const rawEnd = overrideRange
      ? overrideRange.end
      : textarea.selectionEnd ?? rawStart;
    const start = Math.max(0, Math.min(rawStart, currentText.length));
    const end = Math.max(start, Math.min(rawEnd, currentText.length));
    const selected = currentText.slice(start, end);

    let replacement = '';
    let nextSelStart = start;
    let nextSelEnd = start;

    if (action === 'guillemets') {
      if (start !== end) {
        replacement = `«${selected}»`;
        nextSelStart = start;
        nextSelEnd = start + replacement.length;
      } else {
        replacement = '«»';
        nextSelStart = start + 1;
        nextSelEnd = start + 1;
      }
    } else if (action === 'quotes') {
      if (start !== end) {
        replacement = `„${selected}“`;
        nextSelStart = start;
        nextSelEnd = start + replacement.length;
      } else {
        replacement = '„“';
        nextSelStart = start + 1;
        nextSelEnd = start + 1;
      }
    } else if (action === 'emdash') {
      replacement = '—';
      nextSelStart = start + 1;
      nextSelEnd = start + 1;
    } else if (action === 'ellipsis') {
      replacement = '…';
      nextSelStart = start + 1;
      nextSelEnd = start + 1;
    } else if (action === 'scenebreak') {
      const before = currentText.slice(0, start);
      const after = currentText.slice(end);
      const prefix =
        before.length === 0 || before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
      const suffix = after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
          ? '\n'
          : '\n\n';
      replacement = `${prefix}* * *${suffix}`;
      nextSelStart = start + replacement.length;
      nextSelEnd = nextSelStart;
    }

    applyEditorReplacement(start, end, replacement, nextSelStart, nextSelEnd);
  };

  const formatSelectionAsSubheading = (overrideRange?: {
    start: number;
    end: number;
  }) => {
    const textarea = editorRef.current;
    if (!textarea || !activeChapter) return;

    const currentText = textarea.value;
    const rawStart = overrideRange
      ? overrideRange.start
      : textarea.selectionStart ?? currentText.length;
    const rawEnd = overrideRange
      ? overrideRange.end
      : textarea.selectionEnd ?? rawStart;
    const start = Math.max(0, Math.min(rawStart, currentText.length));
    const end = Math.max(start, Math.min(rawEnd, currentText.length));

    const before = currentText.slice(0, start);
    const after = currentText.slice(end);

    if (start === end) {
      const prefix = before.length === 0 || before.endsWith('\n') ? '' : '\n';
      const suffix =
        after.length === 0 || after.startsWith('\n') ? '' : '\n';
      const marker = '### ';
      const replacement = `${prefix}${marker}${suffix}`;
      const nextCursor = start + prefix.length + marker.length;
      applyEditorReplacement(start, end, replacement, nextCursor, nextCursor);
      return;
    }

    const cleanedTitle = currentText
      .slice(start, end)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^#+\s*/, '');
    if (!cleanedTitle) return;

    const prefix = before.length === 0 || before.endsWith('\n') ? '' : '\n\n';
    const suffix = after.length === 0 || after.startsWith('\n') ? '' : '\n\n';

    const headingLine = `### ${cleanedTitle}`;
    const replacement = `${prefix}${headingLine}${suffix}`;
    const nextSelStart = start + prefix.length;
    const nextSelEnd = nextSelStart + headingLine.length;

    applyEditorReplacement(start, end, replacement, nextSelStart, nextSelEnd);
  };

  const handleEditorContextMenu = (
    e: React.MouseEvent<HTMLTextAreaElement>
  ) => {
    if (settings.customContextMenu === false || e.shiftKey) return;
    const textarea = editorRef.current;
    if (!textarea || !activeChapter) return;

    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const hasSel = end > start;
    if (!hasSel && settings.alwaysCustomContextMenu !== true) return;

    e.preventDefault();
    setContextMenuState({
      x: e.clientX,
      y: e.clientY,
      start,
      end,
      text: hasSel ? textarea.value.slice(start, end) : '',
    });
  };

  const handleReplaceMisspelling = (replacement: string) => {
    const bridge = window.writingStudioDesktop;
    if (typeof bridge?.replaceMisspelling === 'function') {
      bridge.replaceMisspelling(replacement);
      return;
    }
    if (contextMenuState && contextMenuState.end > contextMenuState.start) {
      const start = contextMenuState.start;
      applyEditorReplacement(
        start,
        contextMenuState.end,
        replacement,
        start + replacement.length,
        start + replacement.length
      );
    }
  };

  const handleAddWordToDictionary = (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    window.writingStudioDesktop?.addWordToDictionary?.(clean);
    onNotify?.(
      'success',
      isEn
        ? `Word "${clean}" added to dictionary.`
        : `Слово «${clean}» додано до словника.`
    );
  };

  const copySelectionToClipboard = async (
    start: number,
    end: number,
    text: string
  ): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback to execCommand below
    }
    const textarea = editorRef.current;
    if (textarea) {
      try {
        textarea.focus();
        textarea.setSelectionRange(start, end);
        if (document.execCommand('copy')) {
          return true;
        }
      } catch {
        // Ignore
      }
    }
    return false;
  };

  const handleContextCopy = async () => {
    if (!contextMenuState) return;
    const ok = await copySelectionToClipboard(
      contextMenuState.start,
      contextMenuState.end,
      contextMenuState.text
    );
    if (ok) {
      onNotify?.(
        'info',
        isEn ? 'Copied to clipboard.' : 'Скопійовано до буфера обміну.'
      );
    } else {
      onNotify?.(
        'warning',
        isEn
          ? 'Could not copy. Please use Ctrl+C.'
          : 'Не вдалося скопіювати. Скористайтесь Ctrl+C.'
      );
    }
  };

  const handleContextCut = async () => {
    if (!contextMenuState) return;
    const { start, end, text } = contextMenuState;
    const ok = await copySelectionToClipboard(start, end, text);
    if (!ok) {
      onNotify?.(
        'warning',
        isEn
          ? 'Could not copy before cutting. Please use Ctrl+X.'
          : 'Не вдалося скопіювати перед вирізанням. Скористайтесь Ctrl+X.'
      );
    }
    applyEditorReplacement(start, end, '', start, start);
  };

  const handleContextPaste = async () => {
    if (!contextMenuState) return;
    const { start, end } = contextMenuState;
    try {
      if (
        !navigator.clipboard ||
        typeof navigator.clipboard.readText !== 'function'
      ) {
        onNotify?.(
          'info',
          isEn ? 'Use Ctrl+V to paste' : 'Скористайтесь Ctrl+V для вставки'
        );
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (typeof clipText !== 'string') {
        onNotify?.(
          'info',
          isEn ? 'Use Ctrl+V to paste' : 'Скористайтесь Ctrl+V для вставки'
        );
        return;
      }
      applyEditorReplacement(
        start,
        end,
        clipText,
        start + clipText.length,
        start + clipText.length
      );
    } catch {
      onNotify?.(
        'info',
        isEn ? 'Use Ctrl+V to paste' : 'Скористайтесь Ctrl+V для вставки'
      );
    }
  };

  const syncEditorSelection = () => {
    const textarea = editorRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    if (end > start) {
      const selected = textarea.value.slice(start, end);
      if (selected.trim().length > 0) {
        setSelectionRange({ start, end, text: selected });
        setAddSelectionHint(false);
        setReanchorHintNoteId(null);
        return;
      }
    }
    setSelectionRange(null);
  };

  const selectEditorSpan = (startOffset: number, endOffset: number) => {
    const textarea = editorRef.current;
    if (!textarea) return;
    const clampedStart = Math.max(
      0,
      Math.min(startOffset, chapterContent.length)
    );
    const clampedEnd = Math.max(
      clampedStart,
      Math.min(endOffset, chapterContent.length)
    );
    textarea.focus();
    textarea.setSelectionRange(clampedStart, clampedEnd);
    const selectedText = chapterContent.slice(clampedStart, clampedEnd);
    if (selectedText.trim().length > 0) {
      setSelectionRange({
        start: clampedStart,
        end: clampedEnd,
        text: selectedText,
      });
    }

    const precedingText = chapterContent.slice(0, clampedStart);
    const lineNumber = precedingText.split('\n').length - 1;
    const approxLinePx = effectiveFontSize * settings.lineHeight;
    const scrollContainer =
      editorScrollRef.current ??
      textarea.closest('[data-editor-scroll="true"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({
        top: Math.max(0, lineNumber * approxLinePx - 140),
        behavior: 'smooth',
      });
    }
  };

  const focusFragmentAnchor = (note: FragmentNote) => {
    if (note.status !== 'anchored') return;
    selectEditorSpan(note.startOffset, note.endOffset);
  };

  const startCreateFragmentNote = () => {
    if (!activeChapter) return;
    if (!selectionRange || selectionRange.end > chapterContent.length) {
      setAddSelectionHint(true);
      return;
    }
    setRightPaneOpen(true);
    setFragmentNotesExpanded(true);
    setAddSelectionHint(false);
    setAddingFragmentNote({
      start: selectionRange.start,
      end: selectionRange.end,
      quote: selectionRange.text,
    });
    setNewFragmentNoteText('');
    setTimeout(() => {
      newFragmentInputRef.current?.focus();
    }, 30);
  };

  const handleConfirmCreateFragmentNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChapter || !addingFragmentNote) return;
    const created = await onCreateFragmentNote(
      activeChapter.id,
      addingFragmentNote.start,
      addingFragmentNote.end,
      newFragmentNoteText
    );
    if (created) {
      setAddingFragmentNote(null);
      setNewFragmentNoteText('');
    }
  };

  const handleSaveEditedFragmentNote = async (noteId: string) => {
    await onUpdateFragmentNoteText(noteId, editingFragmentNoteText);
    setEditingFragmentNoteId(null);
    setEditingFragmentNoteText('');
  };

  const handleReanchorNoteClick = async (note: FragmentNote) => {
    if (
      !selectionRange ||
      selectionRange.end > chapterContent.length ||
      selectionRange.text.trim().length === 0
    ) {
      setReanchorHintNoteId(note.id);
      return;
    }
    const ok = await onReanchorFragmentNote(
      note.id,
      selectionRange.start,
      selectionRange.end
    );
    if (ok) {
      setReanchorHintNoteId(null);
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
      ? isEn
        ? 'Saving…'
        : 'Збереження…'
      : saveStatus === 'error'
        ? isEn
          ? 'Save error'
          : 'Помилка збереження'
        : isEn
          ? 'Saved'
          : 'Збережено';

  const footerAutosaveLabel =
    saveStatus === 'saving'
      ? isEn
        ? 'Saving…'
        : 'Збереження…'
      : saveStatus === 'error'
        ? isEn
          ? 'Save error'
          : 'Помилка збереження'
        : lastSavedAt
          ? `${isEn ? 'Autosaved' : 'Автозбережено'} ${formatTimeShortUk(lastSavedAt, lang)}`
          : activeChapter
            ? `${isEn ? 'Autosaved' : 'Автозбережено'} ${formatTimeShortUk(activeChapter.updatedAt, lang)}`
            : isEn
              ? 'Saved'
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
              title={`${
                isEn ? 'Navigation & Structure' : 'Навігація та структура'
              } (${formatHotkeyLabel(hotkeys.toggleDrawer)})`}
              aria-label={
                isEn ? 'Navigation & Structure' : 'Навігація та структура'
              }
              aria-expanded={drawerOpen}
              className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
            >
              {drawerOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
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
              <span>
                {storageLabel === 'Локальна папка'
                  ? t('storage.localFolder')
                  : storageLabel === 'Сховище браузера'
                    ? t('storage.browserStorage')
                    : storageLabel}
              </span>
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

          {/* Right: Typography Menu, Search, Focus Mode, Theme toggle, Inspector toggle, Settings */}
          <div className="relative z-10 flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onMouseDown={(e) => {
                // Keep active text selection intact in the editor textarea
                e.preventDefault();
              }}
              onClick={() => setTypographyMenuOpen((prev) => !prev)}
              title={`${
                isEn ? 'Typography & Symbols' : 'Типографіка та символи'
              } (${formatHotkeyLabel(hotkeys.toggleTypographyMenu)})`}
              aria-label={
                isEn ? 'Typography & Symbols' : 'Типографіка та символи'
              }
              aria-expanded={typographyMenuOpen}
              className={`h-8 min-w-8 px-2 rounded-md border transition-colors inline-flex items-center justify-center font-display text-sm font-semibold leading-none ${
                typographyMenuOpen
                  ? 'bg-[var(--bg-active)] border-[var(--gold-border-soft)] text-[var(--gold-primary)]'
                  : 'border-transparent text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              Aa
            </button>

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
              title={`${
                isEn ? 'Find in chapter' : 'Пошук у розділі'
              } (${formatHotkeyLabel(hotkeys.toggleSearch)})`}
              aria-label={isEn ? 'Find in chapter' : 'Пошук у розділі'}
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
              onClick={onOpenGlobalSearch}
              title={`${
                isEn ? 'Global Book Search' : 'Глобальний пошук по книзі'
              } (${formatHotkeyLabel(hotkeys.toggleGlobalSearch)})`}
              aria-label={
                isEn ? 'Global Book Search' : 'Глобальний пошук по книзі'
              }
              className="p-2 rounded-md text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <GlobalSearchIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSplitViewOpen((prev) => !prev)}
              title={
                isEn
                  ? 'Split-View: side-by-side reference pane'
                  : 'Split-View: два вікна поруч'
              }
              aria-label={
                isEn
                  ? 'Split-View: side-by-side reference pane'
                  : 'Split-View: два вікна поруч'
              }
              aria-pressed={splitViewOpen}
              className={`p-2 rounded-md border transition-colors ${
                splitViewOpen
                  ? 'bg-[var(--bg-active)] border-[var(--gold-border-soft)] text-[var(--gold-primary)]'
                  : 'border-transparent text-[var(--gold-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Columns2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onSetFocusMode(true)}
              title={`${
                isEn ? 'Focus Mode' : 'Режим фокусу'
              } (${formatHotkeyLabel(hotkeys.toggleFocusMode)})`}
              className="px-3.5 py-1.5 rounded-md bg-[var(--bg-surface)]/90 border border-[var(--gold-border)] hover:border-[var(--gold-primary)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {isEn ? 'Focus Mode' : 'Режим фокусу'}
            </button>

            {/* Dual Moon/Sun Theme Pill matching PC-Editor.jpg */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                settings.theme === 'dark'
                  ? isEn
                    ? 'Switch to light theme'
                    : 'Увімкнути світлу тему'
                  : isEn
                    ? 'Switch to dark theme'
                    : 'Увімкнути темну тему'
              }
              aria-label={
                isEn
                  ? 'Toggle dark or light theme'
                  : 'Перемкнути темну або світлу тему'
              }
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
                  ? isEn
                    ? 'Hide inspector and notes'
                    : 'Сховати інспектор і нотатки'
                  : isEn
                    ? 'Show inspector and notes'
                    : 'Показати інспектор і нотатки'
              }
              aria-label={isEn ? 'Toggle right panel' : 'Перемкнути праву панель'}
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
              title={isEn ? 'Settings' : 'Налаштування'}
              aria-label={isEn ? 'Open settings' : 'Відкрити налаштування'}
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
              <span>{isEn ? 'Exit Focus (Esc)' : 'Вийти з фокусу (Esc)'}</span>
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
              aria-label={
                isEn
                  ? 'Navigation & Manuscript Structure'
                  : 'Навігація та структура рукопису'
              }
              className={`relative z-10 h-full w-[544px] max-w-[94vw] flex bg-[var(--bg-sidebar)] border-r border-[var(--gold-border)] shadow-2xl transition-transform duration-200 ease-out ${
                drawerOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              {/* Full Standard Navigation Sidebar inside Drawer */}
              <Sidebar
                activeScreen="manuscript"
                worldEntitiesCount={worldEntitiesCount}
                worldRelationsCount={worldRelations.length}
                aiExportsCount={aiExportsCount}
                pendingProposalsCount={pendingProposalsCount}
                onOpenGlobalSearch={() => {
                  setDrawerOpen(false);
                  onOpenGlobalSearch();
                }}
                globalSearchHotkeyLabel={formatHotkeyLabel(
                  hotkeys.toggleGlobalSearch
                )}
                onNavigate={(screen) => {
                  setDrawerOpen(false);
                  onNavigate(screen);
                }}
                projects={projects}
                activeProject={activeProject}
                onSelectProject={(id) => {
                  setDrawerOpen(false);
                  onSelectProject(id);
                }}
                onCreateProject={() => {
                  setDrawerOpen(false);
                  onCreateProject();
                }}
                onRestoreJson={() => {
                  setDrawerOpen(false);
                  onRestoreJson();
                }}
                storageLabel={storageLabel}
                saveStatus={saveStatus}
                compactRail={false}
                collapsed={false}
                onToggleCollapse={() => setDrawerOpen(false)}
              />

              {/* Manuscript Structure Tree inside Drawer */}
              <div className="flex-1 min-w-0 flex flex-col h-full bg-[var(--bg-surface)]">
                <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-2 border-b border-[var(--gold-divider)]">
                  <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] tracking-wide truncate">
                    {isEn ? 'Manuscript Structure' : 'Структура рукопису'}
                  </h2>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setNewPartModalOpen(true)}
                      title={isEn ? 'Add new part' : 'Додати нову частину'}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] border border-transparent hover:border-[var(--gold-border-soft)] transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Part' : 'Частина'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      title={isEn ? 'Close drawer (Esc)' : 'Згорнути панель (Esc)'}
                      aria-label={
                        isEn
                          ? 'Close navigation & structure drawer'
                          : 'Згорнути панель навігації та структури'
                      }
                      className="p-2 rounded-md text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <PanelLeftClose className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2.5">
                  {structure.parts.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)] leading-relaxed">
                      {isEn
                        ? 'Structure is empty. Create your first chapter or import via AI Analysis.'
                        : 'Структура ще порожня. Створіть перший розділ або скористайтеся імпортом у розділі «Аналіз AI».'}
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
                                  ? isEn
                                    ? 'Expand part'
                                    : 'Розгорнути частину'
                                  : isEn
                                    ? 'Collapse part'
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
                                title={
                                  isEn
                                    ? 'New chapter in this part'
                                    : 'Новий розділ у цій частині'
                                }
                                aria-label={
                                  isEn
                                    ? 'New chapter in this part'
                                    : 'Новий розділ у цій частині'
                                }
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={partIdx === 0}
                                onClick={() => onMovePart(part.id, 'up')}
                                title={isEn ? 'Move part up' : 'Перемістити частину вгору'}
                                aria-label={
                                  isEn ? 'Move part up' : 'Перемістити частину вгору'
                                }
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={partIdx === structure.parts.length - 1}
                                onClick={() => onMovePart(part.id, 'down')}
                                title={
                                  isEn ? 'Move part down' : 'Перемістити частину вниз'
                                }
                                aria-label={
                                  isEn ? 'Move part down' : 'Перемістити частину вниз'
                                }
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] disabled:opacity-30"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamePartTarget(part)}
                                title={isEn ? 'Rename part' : 'Перейменувати частину'}
                                aria-label={
                                  isEn ? 'Rename part' : 'Перейменувати частину'
                                }
                                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePartTarget(part)}
                                title={isEn ? 'Delete part' : 'Видалити частину'}
                                aria-label={isEn ? 'Delete part' : 'Видалити частину'}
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
                                  {isEn ? 'No chapters' : 'Немає розділів'}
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
                                          title={isEn ? 'Up' : 'Вгору'}
                                          aria-label={
                                            isEn
                                              ? 'Move chapter up'
                                              : 'Перемістити розділ вгору'
                                          }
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
                                          title={isEn ? 'Down' : 'Вниз'}
                                          aria-label={
                                            isEn
                                              ? 'Move chapter down'
                                              : 'Перемістити розділ вниз'
                                          }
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
                                            title={
                                              isEn
                                                ? 'Move to another part'
                                                : 'Перемістити в іншу частину'
                                            }
                                            aria-label={
                                              isEn
                                                ? 'Move to another part'
                                                : 'Перемістити в іншу частину'
                                            }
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
                                          title={
                                            isEn
                                              ? 'Rename chapter'
                                              : 'Перейменувати розділ'
                                          }
                                          aria-label={
                                            isEn
                                              ? 'Rename chapter'
                                              : 'Перейменувати розділ'
                                          }
                                          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)]"
                                        >
                                          <Edit3 className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeleteChapterTarget(chapter)
                                          }
                                          title={
                                            isEn ? 'Delete chapter' : 'Видалити розділ'
                                          }
                                          aria-label={
                                            isEn ? 'Delete chapter' : 'Видалити розділ'
                                          }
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
                    {isEn ? '+ New chapter' : '+ Новий розділ'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CENTER PANE: Distraction-Free Manuscript Editor (+ optional Split-View Reference Pane) */}
        <div className="flex-1 flex min-w-0 h-full overflow-hidden">
          <main className="flex-1 flex flex-col min-w-0 h-full bg-[var(--bg-canvas)] relative">
            {/* Floating Writer Typography & Quick Symbols Menu */}
            <TypographyMenu
              open={typographyMenuOpen}
              focusMode={focusMode}
              hasActiveChapter={Boolean(activeChapter)}
              hasSelection={Boolean(selectionRange)}
              settings={settings}
              hotkeyCombo={hotkeys.toggleTypographyMenu}
              onInsertSymbol={insertQuickSymbol}
              onUpdateSettings={onUpdateSettings}
              onClose={() => setTypographyMenuOpen(false)}
            />

          {/* Compact In-Chapter Search Bar */}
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
                  placeholder={
                    isEn
                      ? 'Find in current chapter…'
                      : 'Пошук у поточному розділі…'
                  }
                  className="flex-1 min-w-0 px-2.5 py-1 text-sm rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
                <span className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap px-1">
                  {searchQuery.trim()
                    ? searchMatches.length > 0
                      ? `${activeMatchIndex + 1} / ${searchMatches.length}`
                      : isEn
                        ? '0 matches'
                        : '0 збігів'
                    : '—'}
                </span>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => focusMatch(activeMatchIndex - 1)}
                  title={
                    isEn ? 'Previous match (Shift+Enter)' : 'Попередній збіг (Shift+Enter)'
                  }
                  aria-label={isEn ? 'Previous match' : 'Попередній збіг'}
                  className="p-1.5 rounded border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => focusMatch(activeMatchIndex + 1)}
                  title={isEn ? 'Next match (Enter)' : 'Наступний збіг (Enter)'}
                  aria-label={isEn ? 'Next match' : 'Наступний збіг'}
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
                  aria-label={isEn ? 'Close search' : 'Закрити пошук'}
                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Editorial Column */}
          <div
            ref={editorScrollRef}
            data-editor-scroll="true"
            className="flex-1 overflow-y-auto px-6 sm:px-10 py-8"
          >
            {activeChapter ? (
              <div
                className="mx-auto flex flex-col w-full"
                style={{ maxWidth: `${effectiveMaxWidth}px` }}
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
                  aria-label={isEn ? 'Chapter title' : 'Назва розділу'}
                  placeholder={isEn ? 'Chapter title' : 'Назва розділу'}
                  className="w-full text-center font-display font-semibold tracking-[0.06em] uppercase text-[var(--text-primary)] bg-transparent border-b border-transparent hover:border-[var(--gold-divider)] focus:border-[var(--gold-primary)] focus:outline-none pb-2 mb-7 transition-colors"
                  style={{ fontSize: `${effectiveHeadingSize}px` }}
                />

                {/* Plain Distraction-Free Markdown Editor */}
                <textarea
                  ref={editorRef}
                  value={chapterContent}
                  onChange={(e) => onChapterContentChange(e.target.value)}
                  onFocus={() => setEditorFocused(true)}
                  onBlur={() => {
                    setEditorFocused(false);
                    onFlushChapterContent();
                  }}
                  onSelect={syncEditorSelection}
                  onMouseUp={syncEditorSelection}
                  onKeyUp={syncEditorSelection}
                  onContextMenu={handleEditorContextMenu}
                  placeholder={
                    isEn
                      ? 'Start writing your chapter… Use ### Subheading title to create outline items in the inspector.'
                      : 'Почніть писати розділ… Для підзаголовків у структурі інспектора використовуйте ### Назва підзаголовка.'
                  }
                  spellCheck
                  className={`w-full resize-none bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none overflow-hidden ${FONT_FAMILY_CLASS[settings.fontFamily]}`}
                  style={{
                    fontSize: `${effectiveFontSize}px`,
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
                      {isEn ? 'No Chapter Open' : 'Немає відкритого розділу'}
                    </h2>
                    <p className="text-sm text-[var(--text-muted)] mt-2 mb-6 leading-relaxed">
                      {isEn
                        ? 'Create your first chapter in the manuscript or import via AI Analysis.'
                        : 'Створіть перший розділ у рукописі або скористайтеся імпортом у розділі «Аналіз AI».'}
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
                        <span>{isEn ? 'New chapter' : 'Новий розділ'}</span>
                      </button>
                    </div>
                  </OrnateCard>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Metrics Footer matching PC-Editor.jpg + Quick Scroll Top/Bottom */}
          {activeChapter && (
            <footer className="shrink-0 py-2 px-4 sm:px-6 border-t border-[var(--gold-divider)]/60 bg-[var(--bg-canvas)] text-xs text-[var(--text-muted)] tabular-nums flex items-center justify-between gap-3">
              <div className="hidden sm:block w-[60px] shrink-0" aria-hidden="true" />
              <div className="flex-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-center">
                {!focusMode && selectionRange && (
                  <>
                    <button
                      type="button"
                      onClick={startCreateFragmentNote}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--bg-active)] border border-[var(--gold-primary)]/80 text-[11px] font-medium text-[var(--gold-bright)] hover:brightness-110 transition-all whitespace-nowrap"
                    >
                      <Bookmark className="w-3 h-3 text-[var(--gold-primary)]" />
                      <span>
                        {isEn ? '+ Fragment note' : '+ Нотатка до фрагмента'}
                      </span>
                    </button>
                    <span aria-hidden="true">•</span>
                  </>
                )}
                <span>
                  {formatNumberUk(metrics.words)}{' '}
                  {isEn
                    ? metrics.words === 1
                      ? 'word'
                      : 'words'
                    : pluralizeUk(metrics.words, 'слово', 'слова', 'слів')}
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {formatNumberUk(metrics.charsWithSpaces)}{' '}
                  {isEn
                    ? metrics.charsWithSpaces === 1
                      ? 'char'
                      : 'chars'
                    : pluralizeUk(
                        metrics.charsWithSpaces,
                        'символ',
                        'символи',
                        'символів'
                      )}{' '}
                  <span className="opacity-75">
                    ({isEn ? 'no spaces' : 'без пробілів'}:{' '}
                    {formatNumberUk(metrics.charsWithoutSpaces)})
                  </span>
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  {formatReadingTimeUk(
                    metrics.readingMinutes,
                    metrics.words,
                    lang
                  )}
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
              <div className="shrink-0 flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => scrollEditorTo('top')}
                  title={isEn ? 'Scroll to top of chapter' : 'На початок розділу'}
                  aria-label={isEn ? 'Scroll to top of chapter' : 'На початок розділу'}
                  className="w-7 h-7 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)]/80 hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--gold-primary)] inline-flex items-center justify-center transition-colors"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => scrollEditorTo('bottom')}
                  title={isEn ? 'Scroll to end of chapter' : 'В кінець розділу'}
                  aria-label={isEn ? 'Scroll to end of chapter' : 'В кінець розділу'}
                  className="w-7 h-7 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)]/80 hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--gold-primary)] inline-flex items-center justify-center transition-colors"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </footer>
          )}
          </main>

          {/* Stage 7E: Read-only Split-View Reference Pane */}
          {!focusMode && splitViewOpen && (
            <SplitViewPane
              mode={splitViewMode}
              onModeChange={setSplitViewMode}
              selectedEntityId={splitViewEntityId}
              onSelectEntityId={setSplitViewEntityId}
              selectedChapterId={splitViewChapterId}
              onSelectChapterId={setSplitViewChapterId}
              worldSchema={worldSchema}
              worldEntities={worldEntities}
              worldRelations={worldRelations}
              structure={structure}
              chaptersMeta={chaptersMeta}
              activeChapterId={activeChapterId}
              activeChapterLiveContent={chapterContent}
              chaptersContentMap={splitChaptersContent}
              loadingChapters={loadingSplitChapters}
              settings={settings}
              onOpenEntityInWorld={onOpenEntityInWorld}
              onSwitchEditorToChapter={onSelectChapter}
              onClose={() => setSplitViewOpen(false)}
            />
          )}
        </div>

        {/* RIGHT PANE: Інспектор розділу + Нотатки до розділу */}
        {!focusMode && rightPaneOpen && (
          <aside
            aria-label={
              isEn ? 'Chapter Inspector & Notes' : 'Інспектор та нотатки розділу'
            }
            className="w-[296px] shrink-0 h-full overflow-y-auto p-3.5 space-y-3.5 bg-[var(--bg-sidebar)]/55 border-l border-[var(--gold-divider)]"
          >
            {/* Card 1: Інспектор розділу (collapsible) */}
            <OrnateCard contentClassName="p-3.5 flex flex-col">
              <button
                type="button"
                onClick={() => setChapterInspectorExpanded((v) => !v)}
                aria-expanded={chapterInspectorExpanded}
                className="w-full h-7 flex items-center justify-between gap-2 text-left group"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <OpenBookIcon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                    {isEn ? 'Chapter Inspector' : 'Інспектор розділу'}
                  </h2>
                  {activeChapter && (
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      ({subheadings.length})
                    </span>
                  )}
                </span>
                {chapterInspectorExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                )}
              </button>

              {chapterInspectorExpanded && (
                <div className="mt-3">
                  {activeChapter ? (
                    <div className="space-y-4">
                      {/* Status selector styled like antique bronze badge in mockup */}
                      <div>
                        <label
                          htmlFor="chapter-status-select"
                          className="sr-only"
                        >
                          {isEn ? 'Chapter status' : 'Статус розділу'}
                        </label>
                        <CustomSelect
                          id="chapter-status-select"
                          value={activeChapter.status}
                          ariaLabel={isEn ? 'Chapter status' : 'Статус розділу'}
                          options={(
                            Object.keys(CHAPTER_STATUS_LABELS) as ChapterStatus[]
                          ).map((value) => ({
                            value,
                            label: getChapterStatusLabel(value, lang),
                          }))}
                          onChange={(val) =>
                            onChapterStatusChange(
                              activeChapter.id,
                              val as ChapterStatus
                            )
                          }
                          className="inline-block min-w-[144px]"
                          triggerClassName="!h-8 !rounded-full !px-3.5 !bg-[var(--bg-active)] !border-[var(--gold-border)] !text-xs font-medium !text-[var(--gold-primary)]"
                        />
                      </div>

                      {/* Created / Updated Timestamps */}
                      <div className="space-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                        <div>
                          {isEn ? 'Created:' : 'Створено:'}{' '}
                          <span className="text-[var(--text-secondary)]">
                            {formatDateShortUk(activeChapter.createdAt, lang)}
                          </span>
                        </div>
                        <div>
                          {isEn ? 'Updated:' : 'Змінено:'}{' '}
                          <span className="text-[var(--text-secondary)]">
                            {formatRelativeDateTimeUk(activeChapter.updatedAt, lang)}
                          </span>
                        </div>
                      </div>

                      {/* Clickable ### Subheadings Outline */}
                      <div className="pt-3 border-t border-[var(--gold-divider)]/70">
                        <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                          {isEn
                            ? 'Chapter subheadings (###)'
                            : 'Підзаголовки розділу (###)'}
                        </div>
                        {subheadings.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                            {isEn ? (
                              <>
                                Add a subheading with{' '}
                                <code className="font-code text-[var(--gold-primary)]">
                                  ### Title
                                </code>{' '}
                                in the text for quick navigation.
                              </>
                            ) : (
                              <>
                                Додайте підзаголовок через{' '}
                                <code className="font-code text-[var(--gold-primary)]">
                                  ### Назва
                                </code>{' '}
                                у тексті для швидкої навігації.
                              </>
                            )}
                          </p>
                        ) : (
                          <ul className="space-y-1 max-h-44 overflow-y-auto">
                            {subheadings.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    jumpToSubheading(
                                      item.charOffset,
                                      item.lineIndex
                                    )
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
                      {isEn
                        ? 'Select or create a chapter to view its properties.'
                        : 'Оберіть або створіть розділ, щоб побачити його параметри.'}
                    </p>
                  )}
                </div>
              )}
            </OrnateCard>

            {/* Card 2: Нотатки до розділу (collapsible) */}
            <OrnateCard contentClassName="p-3.5 flex flex-col">
              <button
                type="button"
                onClick={() => setChapterNotesExpanded((v) => !v)}
                aria-expanded={chapterNotesExpanded}
                className="w-full h-7 flex items-center justify-between gap-2 text-left group"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <QuillIcon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                    {isEn ? 'Chapter Notes' : 'Нотатки до розділу'}
                  </h2>
                  {activeChapter && (
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      ({chapterNote.trim().length > 0 ? 1 : 0})
                    </span>
                  )}
                </span>
                {chapterNotesExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                )}
              </button>

              {chapterNotesExpanded && (
                <div className="mt-3 flex flex-col">
                  <p className="text-[11px] text-[var(--text-muted)] mb-2.5">
                    {isEn
                      ? 'Local notes (never sent to AI)'
                      : 'Локальні нотатки (не передаються ШІ)'}
                  </p>
                  {activeChapter ? (
                    <>
                      <textarea
                        value={chapterNote}
                        onChange={(e) => onChapterNoteChange(e.target.value)}
                        onBlur={onFlushChapterNote}
                        rows={8}
                        placeholder={
                          isEn
                            ? '• Jot down ideas, revisions, or working notes for this chapter…'
                            : '• Запишіть ідеї, правки або робочі деталі до цього розділу…'
                        }
                        className="w-full p-3 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-sm font-editorial italic text-[var(--text-secondary)] placeholder:text-[var(--text-muted)]/60 leading-relaxed resize-y min-h-[150px]"
                      />
                      <div className="mt-2 text-[11px] text-[var(--text-muted)] tabular-nums text-right">
                        {noteUpdatedAt
                          ? `${isEn ? 'Notes saved' : 'Нотатки збережено'} ${formatTimeShortUk(noteUpdatedAt, lang)}`
                          : isEn
                            ? 'Stored separately from chapter prose'
                            : 'Зберігаються окремо від тексту розділу'}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      {isEn
                        ? 'Notes will appear after selecting a chapter.'
                        : 'Нотатки з’являться після вибору розділу.'}
                    </p>
                  )}
                </div>
              )}
            </OrnateCard>

            {/* Card 2.5: Фрагментні нотатки (detached from pure .md, collapsible) */}
            <OrnateCard contentClassName="p-3.5 flex flex-col">
              <button
                type="button"
                onClick={() => setFragmentNotesExpanded((v) => !v)}
                aria-expanded={fragmentNotesExpanded}
                className="w-full h-7 flex items-center justify-between gap-2 text-left group"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Bookmark className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                    {isEn ? 'Fragment Notes' : 'Фрагментні нотатки'}
                  </h2>
                  {activeChapter && (
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      ({chapterFragmentNotes.length})
                    </span>
                  )}
                </span>
                {fragmentNotesExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                )}
              </button>

              {fragmentNotesExpanded && (
                <div className="mt-3 space-y-2.5">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {isEn
                      ? 'Local notes (never sent to AI)'
                      : 'Локальні нотатки (не передаються ШІ)'}
                  </p>
                  {!activeChapter ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {isEn
                        ? 'Fragment notes will appear after selecting a chapter.'
                        : 'Фрагментні нотатки з’являться після вибору розділу.'}
                    </p>
                  ) : (
                    <>
                      {/* Add Fragment Note Action */}
                      {!addingFragmentNote && (
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            onClick={startCreateFragmentNote}
                            className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                              selectionRange
                                ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] hover:brightness-105'
                                : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                            <span>
                              {isEn ? 'Fragment note' : 'Нотатка до фрагмента'}
                            </span>
                          </button>

                          {addSelectionHint && (
                            <p className="text-[11px] text-[#94631A] dark:text-[#DDA95F] leading-snug">
                              {isEn
                                ? 'Select a passage in the chapter editor to attach a note to it.'
                                : "Виділіть фрагмент тексту в редакторі розділу, щоб прив'язати до нього нотатку."}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Inline Creation Form */}
                      {addingFragmentNote && (
                        <form
                          onSubmit={(e) => void handleConfirmCreateFragmentNote(e)}
                          className="p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-primary)]/70 space-y-2"
                        >
                          <div className="text-[11px] font-editorial italic text-[var(--text-secondary)] border-l-2 border-[var(--gold-primary)] pl-2 line-clamp-3 break-words">
                            «{addingFragmentNote.quote.trim()}»
                          </div>
                          <textarea
                            ref={newFragmentInputRef}
                            rows={3}
                            value={newFragmentNoteText}
                            onChange={(e) =>
                              setNewFragmentNoteText(e.target.value)
                            }
                            placeholder={
                              isEn
                                ? 'Your note for the selected fragment…'
                                : 'Ваш коментар до виділеного фрагмента…'
                            }
                            className="w-full p-2 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 leading-relaxed resize-y"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAddingFragmentNote(null);
                                setNewFragmentNoteText('');
                              }}
                              className="px-2.5 py-1 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              {isEn ? 'Cancel' : 'Скасувати'}
                            </button>
                            <button
                              type="submit"
                              disabled={!newFragmentNoteText.trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-[11px] font-medium disabled:opacity-45 transition-all"
                            >
                              <Check className="w-3 h-3" />
                              <span>{isEn ? 'Save' : 'Зберегти'}</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Lost-anchor summary if any */}
                      {orphanedFragmentCount > 0 && (
                        <div className="px-2.5 py-1.5 rounded-md bg-[#AD7726]/10 dark:bg-[#D49B4B]/10 border border-[#AD7726]/35 dark:border-[#D49B4B]/35 text-[11px] text-[#94631A] dark:text-[#DDA95F] flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isEn
                              ? `Lost anchor: ${orphanedFragmentCount}`
                              : `Втрачено прив'язку: ${orphanedFragmentCount}`}
                          </span>
                        </div>
                      )}

                      {/* Notes List */}
                      {chapterFragmentNotes.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {isEn
                            ? 'Select any text passage and click "+ Fragment note". Your pure chapter (.md) text stays untouched.'
                            : 'Виділіть будь-який уривок тексту й натисніть «+ Нотатка до фрагмента». Текст розділу (.md) при цьому залишається чистим.'}
                        </p>
                      ) : (
                        <ul className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                          {chapterFragmentNotes.map((note) => {
                            const isOrphaned = note.status === 'orphaned';
                            const isEditing = editingFragmentNoteId === note.id;

                            return (
                              <li
                                key={note.id}
                                className={`p-2.5 rounded-md bg-[var(--bg-inset)] border transition-colors space-y-1.5 ${
                                  isOrphaned
                                    ? 'border-[#AD7726]/45 dark:border-[#D49B4B]/45'
                                    : 'border-[var(--gold-border-soft)]/80 hover:border-[var(--gold-border)]'
                                }`}
                              >
                                {/* Quote & Actions Header */}
                                <div className="flex items-start justify-between gap-1.5">
                                  {isOrphaned ? (
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#94631A] dark:text-[#DDA95F]">
                                        <AlertTriangle className="w-3 h-3 shrink-0" />
                                        <span>
                                          {isEn ? 'Lost anchor' : "Втрачена прив'язка"}
                                        </span>
                                      </span>
                                      <p className="text-[11px] font-editorial italic text-[var(--text-muted)] line-clamp-2 border-l-2 border-[#AD7726]/55 dark:border-[#D49B4B]/55 pl-2 break-words">
                                        «{note.quote}»
                                      </p>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => focusFragmentAnchor(note)}
                                      title={
                                        isEn
                                          ? 'Jump to fragment in chapter text'
                                          : 'Перейти до фрагмента в тексті розділу'
                                      }
                                      className="min-w-0 flex-1 text-left group/quote space-y-1"
                                    >
                                      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)] group-hover/quote:text-[var(--gold-primary)] transition-colors">
                                        <span
                                          aria-hidden="true"
                                          className="w-1.5 h-1.5 rounded-full bg-[var(--gold-primary)]"
                                        />
                                        <span>
                                          {isEn
                                            ? 'Anchored · jump'
                                            : "Прив'язано · перейти"}
                                        </span>
                                      </span>
                                      <p className="text-[11px] font-editorial italic text-[var(--text-secondary)] group-hover/quote:text-[var(--text-primary)] line-clamp-2 border-l-2 border-[var(--gold-primary)]/70 pl-2 break-words transition-colors">
                                        «{note.quote}»
                                      </p>
                                    </button>
                                  )}

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingFragmentNoteId(note.id);
                                        setEditingFragmentNoteText(note.noteText);
                                      }}
                                      title={isEn ? 'Edit note' : 'Редагувати нотатку'}
                                      aria-label={
                                        isEn
                                          ? 'Edit fragment note'
                                          : 'Редагувати фрагментну нотатку'
                                      }
                                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteFragmentNoteTarget(note)
                                      }
                                      title={isEn ? 'Delete note' : 'Видалити нотатку'}
                                      aria-label={
                                        isEn
                                          ? 'Delete fragment note'
                                          : 'Видалити фрагментну нотатку'
                                      }
                                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--danger-bg)] transition-colors"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>

                                {/* Note Text or Inline Editor */}
                                {isEditing ? (
                                  <div className="space-y-1.5 pt-0.5">
                                    <textarea
                                      rows={3}
                                      value={editingFragmentNoteText}
                                      onChange={(e) =>
                                        setEditingFragmentNoteText(e.target.value)
                                      }
                                      className="w-full p-2 rounded bg-[var(--bg-surface)] border border-[var(--gold-border-soft)] focus:border-[var(--gold-primary)] focus:outline-none text-xs text-[var(--text-primary)] leading-relaxed resize-y"
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingFragmentNoteId(null);
                                          setEditingFragmentNoteText('');
                                        }}
                                        className="px-2 py-1 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                                      >
                                        {isEn ? 'Cancel' : 'Скасувати'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!editingFragmentNoteText.trim()}
                                        onClick={() =>
                                          void handleSaveEditedFragmentNote(
                                            note.id
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-[11px] font-medium disabled:opacity-45"
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>{isEn ? 'Save' : 'Зберегти'}</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words">
                                    {note.noteText}
                                  </p>
                                )}

                                {/* Re-anchor action for orphaned notes */}
                                {isOrphaned && !isEditing && (
                                  <div className="pt-1 space-y-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleReanchorNoteClick(note)
                                      }
                                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded border border-[#AD7726]/45 dark:border-[#D49B4B]/45 bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] text-[11px] font-medium text-[#94631A] dark:text-[#DDA95F] hover:text-[var(--gold-bright)] transition-colors"
                                    >
                                      <Link2 className="w-3 h-3 shrink-0" />
                                      <span>
                                        {isEn
                                          ? 'Re-anchor to selection'
                                          : "Переприв'язати до виділеного"}
                                      </span>
                                    </button>
                                    {reanchorHintNoteId === note.id && (
                                      <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                                        {isEn
                                          ? 'First select the target passage in the editor, then click again.'
                                          : 'Спочатку виділіть потрібний фрагмент тексту в редакторі, а потім натисніть ще раз.'}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}
            </OrnateCard>

            {/* Card 3: Зв'язки розділу (collapsible) */}
            <OrnateCard contentClassName="p-3.5 flex flex-col">
              <button
                type="button"
                onClick={() => setChapterRelationsExpanded((v) => !v)}
                aria-expanded={chapterRelationsExpanded}
                className="w-full h-7 flex items-center justify-between gap-2 text-left group"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <InterlockingRingsIcon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                    {isEn ? 'Chapter Relationships' : "Зв'язки розділу"}
                  </h2>
                  {activeChapter && (
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      ({chapterRelations.length})
                    </span>
                  )}
                </span>
                {chapterRelationsExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--gold-primary)] transition-colors shrink-0" />
                )}
              </button>

              {chapterRelationsExpanded && (
                <div className="mt-3 space-y-2.5">
                  {!activeChapter ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {isEn
                        ? 'Relationships will appear after selecting a chapter.'
                        : "Зв'язки з’являться після вибору розділу."}
                    </p>
                  ) : (
                    <>
                      {chapterRelations.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {isEn
                            ? 'No relationships linked to this chapter yet.'
                            : "У цьому розділі ще немає прив'язаних зв'язків."}
                        </p>
                      ) : (
                        <ul className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                          {chapterRelations.map((rel) => {
                            const sourceEntity = entitiesById.get(
                              rel.sourceEntityId
                            );
                            const targetEntity = entitiesById.get(
                              rel.targetEntityId
                            );
                            const relationLabel = getRelationDisplayLabel(
                              rel,
                              worldSchema,
                              undefined,
                              lang
                            );
                            const viaHistoryOnly =
                              rel.sourceChapterId !== activeChapter.id;

                            return (
                              <li
                                key={rel.id}
                                className="p-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]/80 hover:border-[var(--gold-border)] transition-colors space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug">
                                    {sourceEntity ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenEntityInWorld(sourceEntity.id)
                                        }
                                        className="font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)] underline-offset-2 hover:underline text-left truncate max-w-[115px]"
                                        title={
                                          isEn
                                            ? `Open "${sourceEntity.name}" in World`
                                            : `Відкрити «${sourceEntity.name}» у Світі`
                                        }
                                      >
                                        {sourceEntity.name}
                                      </button>
                                    ) : (
                                      <span className="text-[var(--text-muted)] italic">
                                        {isEn ? 'Unknown entity' : 'Невідома сутність'}
                                      </span>
                                    )}

                                    <span className="inline-flex items-center text-[var(--gold-primary)] shrink-0">
                                      {rel.direction === 'bidirectional' ? (
                                        <ArrowLeftRight className="w-3 h-3" />
                                      ) : (
                                        <ArrowRight className="w-3 h-3" />
                                      )}
                                    </span>

                                    {targetEntity ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenEntityInWorld(targetEntity.id)
                                        }
                                        className="font-medium text-[var(--text-primary)] hover:text-[var(--gold-primary)] underline-offset-2 hover:underline text-left truncate max-w-[115px]"
                                        title={
                                          isEn
                                            ? `Open "${targetEntity.name}" in World`
                                            : `Відкрити «${targetEntity.name}» у Світі`
                                        }
                                      >
                                        {targetEntity.name}
                                      </button>
                                    ) : (
                                      <span className="text-[var(--text-muted)] italic">
                                        {isEn ? 'Unknown entity' : 'Невідома сутність'}
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRelation(rel);
                                      setRelationModalOpen(true);
                                    }}
                                    title={
                                      isEn ? 'Edit relationship' : "Редагувати зв'язок"
                                    }
                                    aria-label={
                                      isEn ? 'Edit relationship' : "Редагувати зв'язок"
                                    }
                                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--gold-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--gold-border-soft)] text-[11px] font-medium text-[var(--gold-primary)]">
                                    {relationLabel}
                                  </span>
                                  {viaHistoryOnly && (
                                    <span className="text-[10px] text-[var(--text-muted)]">
                                      {isEn ? 'from change history' : 'з історії змін'}
                                    </span>
                                  )}
                                </div>

                                {rel.sourceQuote &&
                                  rel.sourceChapterId === activeChapter.id && (
                                    <p className="text-[11px] font-editorial italic text-[var(--text-muted)] line-clamp-2 border-l-2 border-[var(--gold-border-soft)] pl-2">
                                      «{rel.sourceQuote}»
                                    </p>
                                  )}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <button
                        type="button"
                        disabled={worldEntities.length < 2}
                        onClick={() => {
                          setEditingRelation(null);
                          setRelationModalOpen(true);
                        }}
                        title={
                          worldEntities.length < 2
                            ? isEn
                              ? 'At least 2 World entities required'
                              : 'Потрібно щонайменше 2 сутності у Світі'
                            : isEn
                              ? 'Create relationship for this chapter'
                              : "Створити зв'язок для цього розділу"
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                        <span>{isEn ? 'Add relationship' : "Додати зв'язок"}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </OrnateCard>

            {/* Card 4: Mentioned Entities Detector (Stage 7C) */}
            <EntityMentionsCard
              hasActiveChapter={Boolean(activeChapter)}
              chapterContent={chapterContent}
              worldEntities={worldEntities}
              worldSchema={worldSchema}
              onSelectSpan={selectEditorSpan}
              onOpenEntity={onOpenEntityInWorld}
              onOpenInSplitView={(entityId) => {
                setSplitViewEntityId(entityId);
                setSplitViewMode('entity');
                setSplitViewOpen(true);
              }}
            />

            {/* Card 5: Local Style Linter (Stage 7B) */}
            <StyleLinterCard
              hasActiveChapter={Boolean(activeChapter)}
              chapterContent={chapterContent}
              customWords={
                settings.styleLinterWords ?? DEFAULT_STYLE_LINTER_WORDS
              }
              onUpdateCustomWords={(words) =>
                onUpdateSettings({ styleLinterWords: words })
              }
              onSelectSpan={selectEditorSpan}
            />
          </aside>
        )}
      </div>

      {/* Modals for Part & Chapter Management */}
      <InputModal
        open={newPartModalOpen}
        title={isEn ? 'New Part' : 'Нова частина'}
        label={isEn ? 'Part title' : 'Назва частини'}
        placeholder={
          isEn
            ? `Part ${structure.parts.length + 1}`
            : `Частина ${structure.parts.length + 1}`
        }
        submitLabel={isEn ? 'Create' : 'Створити'}
        onSubmit={(title) => {
          onCreatePart(title);
          setNewPartModalOpen(false);
        }}
        onClose={() => setNewPartModalOpen(false)}
      />

      <InputModal
        open={Boolean(renamePartTarget)}
        title={isEn ? 'Rename Part' : 'Перейменувати частину'}
        label={isEn ? 'New part title' : 'Нова назва частини'}
        initialValue={renamePartTarget?.title ?? ''}
        submitLabel={isEn ? 'Save' : 'Зберегти'}
        onSubmit={(title) => {
          if (renamePartTarget) onRenamePart(renamePartTarget.id, title);
          setRenamePartTarget(null);
        }}
        onClose={() => setRenamePartTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deletePartTarget)}
        title={isEn ? 'Delete Part?' : 'Видалити частину?'}
        description={
          deletePartTarget
            ? isEn
              ? `Are you sure you want to delete part "${deletePartTarget.title}" along with all its chapters (${deletePartTarget.chapterIds.length}) and local notes? This action cannot be undone.`
              : `Ви впевнені, що хочете видалити частину «${deletePartTarget.title}» разом із усіма її розділами (${deletePartTarget.chapterIds.length}) та локальними нотатками? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel={isEn ? 'Delete Part' : 'Видалити частину'}
        onConfirm={() => {
          if (deletePartTarget) onDeletePart(deletePartTarget.id);
          setDeletePartTarget(null);
        }}
        onCancel={() => setDeletePartTarget(null)}
      />

      <InputModal
        open={newChapterModalOpen}
        title={isEn ? 'New Chapter' : 'Новий розділ'}
        label={isEn ? 'Chapter title' : 'Назва розділу'}
        placeholder={
          isEn
            ? `Chapter ${chaptersMeta.length + 1}`
            : `Розділ ${chaptersMeta.length + 1}`
        }
        submitLabel={isEn ? 'Create' : 'Створити'}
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
        title={isEn ? 'Rename Chapter' : 'Перейменувати розділ'}
        label={isEn ? 'New chapter title' : 'Нова назва розділу'}
        initialValue={renameChapterTarget?.title ?? ''}
        submitLabel={isEn ? 'Save' : 'Зберегти'}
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
        title={isEn ? 'Delete Chapter?' : 'Видалити розділ?'}
        description={
          deleteChapterTarget
            ? isEn
              ? `Are you sure you want to delete chapter "${deleteChapterTarget.title}" and its local notes? This action cannot be undone.`
              : `Ви впевнені, що хочете видалити розділ «${deleteChapterTarget.title}» та його локальні нотатки? Цю дію неможливо скасувати.`
            : ''
        }
        confirmLabel={isEn ? 'Delete Chapter' : 'Видалити розділ'}
        onConfirm={() => {
          if (deleteChapterTarget) onDeleteChapter(deleteChapterTarget.id);
          setDeleteChapterTarget(null);
        }}
        onCancel={() => setDeleteChapterTarget(null)}
      />

      <RelationModal
        open={relationModalOpen}
        schema={worldSchema}
        entities={worldEntities}
        chaptersMeta={chaptersMeta}
        initialRelation={editingRelation}
        prefillChapterId={editingRelation ? undefined : activeChapter?.id ?? null}
        onClose={() => {
          setRelationModalOpen(false);
          setEditingRelation(null);
        }}
        onSave={(payload, editingId) => {
          if (editingId) {
            onUpdateRelation(editingId, payload);
          } else {
            onCreateRelation(payload);
          }
          setRelationModalOpen(false);
          setEditingRelation(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteFragmentNoteTarget)}
        title={isEn ? 'Delete Fragment Note?' : 'Видалити фрагментну нотатку?'}
        description={
          deleteFragmentNoteTarget
            ? isEn
              ? `Are you sure you want to delete the local note for fragment "${
                  deleteFragmentNoteTarget.quote.length > 72
                    ? `${deleteFragmentNoteTarget.quote.slice(0, 72)}…`
                    : deleteFragmentNoteTarget.quote
                }"? The chapter prose will remain unchanged.`
              : `Ви впевнені, що хочете видалити локальну нотатку до фрагмента «${
                  deleteFragmentNoteTarget.quote.length > 72
                    ? `${deleteFragmentNoteTarget.quote.slice(0, 72)}…`
                    : deleteFragmentNoteTarget.quote
                }»? Текст розділу залишиться без змін.`
            : ''
        }
        confirmLabel={isEn ? 'Delete Note' : 'Видалити нотатку'}
        danger
        onConfirm={() => {
          if (deleteFragmentNoteTarget) {
            void onDeleteFragmentNote(deleteFragmentNoteTarget.id);
          }
          setDeleteFragmentNoteTarget(null);
        }}
        onCancel={() => setDeleteFragmentNoteTarget(null)}
      />

      <ManuscriptContextMenu
        open={Boolean(contextMenuState)}
        x={contextMenuState?.x ?? 0}
        y={contextMenuState?.y ?? 0}
        hasSelection={Boolean(
          contextMenuState && contextMenuState.end > contextMenuState.start
        )}
        misspelledWord={contextMenuState?.misspelledWord}
        dictionarySuggestions={contextMenuState?.dictionarySuggestions}
        typographyHotkeyLabel={formatHotkeyLabel(hotkeys.toggleTypographyMenu)}
        searchHotkeyLabel={formatHotkeyLabel(hotkeys.toggleSearch)}
        onClose={() => setContextMenuState(null)}
        onReplaceMisspelling={handleReplaceMisspelling}
        onAddWordToDictionary={handleAddWordToDictionary}
        onWrapGuillemets={() => {
          if (contextMenuState) {
            insertQuickSymbol('guillemets', {
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onWrapQuotes={() => {
          if (contextMenuState) {
            insertQuickSymbol('quotes', {
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onMakeSubheading={() => {
          if (contextMenuState) {
            formatSelectionAsSubheading({
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onInsertSceneBreak={() => {
          if (contextMenuState) {
            insertQuickSymbol('scenebreak', {
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onInsertEmDash={() => {
          if (contextMenuState) {
            insertQuickSymbol('emdash', {
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onInsertEllipsis={() => {
          if (contextMenuState) {
            insertQuickSymbol('ellipsis', {
              start: contextMenuState.start,
              end: contextMenuState.end,
            });
          }
        }}
        onCreateFragmentNote={() => {
          if (!activeChapter || !contextMenuState) return;
          if (!contextMenuState.text.trim()) {
            onNotify?.(
              'warning',
              isEn
                ? 'Select a non-empty text passage to create a fragment note.'
                : 'Виділіть непорожній фрагмент тексту для нотатки.'
            );
            return;
          }
          if (focusMode) {
            onSetFocusMode(false);
          }
          setSelectionRange({
            start: contextMenuState.start,
            end: contextMenuState.end,
            text: contextMenuState.text,
          });
          setRightPaneOpen(true);
          setFragmentNotesExpanded(true);
          setAddSelectionHint(false);
          setAddingFragmentNote({
            start: contextMenuState.start,
            end: contextMenuState.end,
            quote: contextMenuState.text,
          });
          setNewFragmentNoteText('');
          setTimeout(() => {
            newFragmentInputRef.current?.focus();
          }, 40);
        }}
        onFindInChapter={() => {
          if (!activeChapter || !contextMenuState) return;
          const needle = contextMenuState.text.replace(/\r?\n/g, ' ').trim();
          setSearchOpen(true);
          if (needle) {
            setSearchQuery(needle);
          }
          setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 20);
        }}
        onOpenTypographyMenu={() => {
          setTypographyMenuOpen(true);
        }}
        onCopy={() => void handleContextCopy()}
        onCut={() => void handleContextCut()}
        onPaste={() => void handleContextPaste()}
      />
    </div>
  );
}
