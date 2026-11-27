import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookPlus,
  Check,
  ClipboardPaste,
  Copy,
  Heading3,
  Scissors,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

export interface ManuscriptContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  hasSelection: boolean;
  misspelledWord?: string;
  dictionarySuggestions?: string[];
  typographyHotkeyLabel: string;
  searchHotkeyLabel: string;
  onClose: () => void;
  onReplaceMisspelling?: (replacement: string) => void;
  onAddWordToDictionary?: (word: string) => void;
  onWrapGuillemets: () => void;
  onWrapQuotes: () => void;
  onMakeSubheading: () => void;
  onInsertSceneBreak: () => void;
  onInsertEmDash: () => void;
  onInsertEllipsis: () => void;
  onCreateFragmentNote: () => void;
  onFindInChapter: () => void;
  onOpenTypographyMenu: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
}

const VIEWPORT_PADDING = 8;

export function ManuscriptContextMenu({
  open,
  x,
  y,
  hasSelection,
  misspelledWord,
  dictionarySuggestions = [],
  typographyHotkeyLabel,
  searchHotkeyLabel,
  onClose,
  onReplaceMisspelling,
  onAddWordToDictionary,
  onWrapGuillemets,
  onWrapQuotes,
  onMakeSubheading,
  onInsertSceneBreak,
  onInsertEmDash,
  onInsertEllipsis,
  onCreateFragmentNote,
  onFindInChapter,
  onOpenTypographyMenu,
  onCopy,
  onCut,
  onPaste,
}: ManuscriptContextMenuProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: x,
    top: y,
  });

  const cleanMisspelledWord = misspelledWord?.trim() ?? '';
  const hasSpellcheck = cleanMisspelledWord.length > 0;
  const visibleSuggestions = hasSpellcheck
    ? dictionarySuggestions.slice(0, 6)
    : [];

  // Measure menu box and clamp within viewport synchronously to avoid overflow/clipping
  useLayoutEffect(() => {
    if (!open) return;
    const el = menuRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = el?.offsetWidth ?? 268;
    const height = el?.offsetHeight ?? 410;

    const clampedLeft = Math.max(
      VIEWPORT_PADDING,
      Math.min(x, vw - width - VIEWPORT_PADDING)
    );
    const clampedTop = Math.max(
      VIEWPORT_PADDING,
      Math.min(y, vh - height - VIEWPORT_PADDING)
    );
    setPos({ left: clampedLeft, top: clampedTop });
  }, [open, x, y, hasSelection, cleanMisspelledWord, visibleSuggestions.length]);

  // Close on outside click, Escape, scroll, or window resize
  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    const handleScrollOrResize = () => {
      onCloseRef.current();
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const runAction = (action: () => void, disabled = false) => {
    if (disabled) return;
    onClose();
    action();
  };

  const itemClass =
    'w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:text-[var(--gold-bright)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[var(--text-primary)] transition-colors';

  const sectionTitleClass =
    'px-2.5 pt-1.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--gold-primary)]/90';

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={isEn ? 'Manuscript context menu' : 'Контекстне меню рукопису'}
      onMouseDown={(e) => {
        // Keep active textarea text selection / cursor position completely intact
        e.preventDefault();
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-50 w-[268px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto rounded-lg bg-[var(--bg-surface)] border border-[var(--gold-border)] shadow-[0_18px_42px_rgba(0,0,0,0.48)] p-1.5 select-none"
    >
      {/* Group 0 (Desktop Electron only): Орфографія */}
      {hasSpellcheck && (
        <>
          <div className={sectionTitleClass}>
            {isEn ? 'Spelling' : 'Орфографія'}
          </div>
          <div className="space-y-0.5">
            {visibleSuggestions.length > 0 ? (
              visibleSuggestions.map((word, idx) => (
                <button
                  key={`${word}-${idx}`}
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    runAction(() => onReplaceMisspelling?.(word))
                  }
                  className={itemClass}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Check className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
                    <span className="truncate font-medium">{word}</span>
                  </span>
                </button>
              ))
            ) : (
              <div className="px-2.5 py-1 text-[11px] text-[var(--text-muted)] italic">
                {isEn ? 'No suggestions available' : 'Немає варіантів заміни'}
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                runAction(() => onAddWordToDictionary?.(cleanMisspelledWord))
              }
              className={itemClass}
            >
              <span className="flex items-center gap-2 min-w-0">
                <BookPlus className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
                <span className="truncate">
                  {isEn
                    ? `Add “${cleanMisspelledWord}” to dictionary`
                    : `Додати «${cleanMisspelledWord}» до словника`}
                </span>
              </span>
            </button>
          </div>

          <div className="my-1.5 border-t border-[var(--gold-divider)]/70" />
        </>
      )}

      {/* Group 1: Письменницька типографіка */}
      <div className={sectionTitleClass}>
        {isEn ? 'Writer’s Typography' : 'Письменницька типографіка'}
      </div>
      <div className="space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onWrapGuillemets)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-5 text-center font-editorial font-semibold text-[var(--gold-primary)] shrink-0">
              «»
            </span>
            <span className="truncate">
              {hasSelection
                ? isEn
                  ? 'Wrap in «…»'
                  : 'Огорнути в «…»'
                : isEn
                ? 'Insert « »'
                : 'Вставити « »'}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onWrapQuotes)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-5 text-center font-editorial font-semibold text-[var(--gold-primary)] shrink-0">
              „“
            </span>
            <span className="truncate">
              {hasSelection
                ? isEn
                  ? 'Wrap in „…“'
                  : 'Огорнути в „…“'
                : isEn
                ? 'Insert „ “'
                : 'Вставити „ “'}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onMakeSubheading)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Heading3 className="w-4 h-4 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">
              {hasSelection
                ? isEn
                  ? 'Make Subheading (### )'
                  : 'Зробити підзаголовком (### )'
                : isEn
                ? 'Subheading (### )'
                : 'Підзаголовок (### )'}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onInsertSceneBreak)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">
              {isEn ? 'Scene Break (* * *)' : 'Роздільник сцени (* * *)'}
            </span>
          </span>
        </button>

        {/* Compact inline quick-symbol row */}
        <div className="grid grid-cols-2 gap-1 px-1 pt-1 pb-0.5">
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runAction(onInsertEmDash)}
            title={
              hasSelection
                ? isEn
                  ? 'Replace selection with em dash (—)'
                  : 'Замінити виділення на довге тире (—)'
                : isEn
                ? 'Insert em dash (—)'
                : 'Вставити довге тире (—)'
            }
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] transition-colors"
          >
            <span className="font-editorial font-semibold text-[var(--gold-bright)]">
              —
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {isEn ? 'Em Dash' : 'Тире'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => runAction(onInsertEllipsis)}
            title={
              hasSelection
                ? isEn
                  ? 'Replace selection with ellipsis (…)'
                  : 'Замінити виділення на три крапки (…)'
                : isEn
                ? 'Insert ellipsis (…)'
                : 'Вставити три крапки (…)'
            }
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] transition-colors"
          >
            <span className="font-editorial font-semibold text-[var(--gold-bright)]">
              …
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {isEn ? 'Ellipsis' : 'Три крапки'}
            </span>
          </button>
        </div>
      </div>

      <div className="my-1.5 border-t border-[var(--gold-divider)]/70" />

      {/* Group 2: Рукопис */}
      <div className={sectionTitleClass}>
        {isEn ? 'Manuscript' : 'Рукопис'}
      </div>
      <div className="space-y-0.5">
        <button
          type="button"
          role="menuitem"
          disabled={!hasSelection}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onCreateFragmentNote, !hasSelection)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Bookmark className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">
              {isEn ? '+ Fragment Note' : '+ Нотатка до фрагмента'}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          disabled={!hasSelection}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onFindInChapter, !hasSelection)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">
              {isEn ? 'Find in Chapter' : 'Знайти в розділі'}
            </span>
          </span>
          <span className="text-[10px] font-code text-[var(--text-muted)] shrink-0">
            {searchHotkeyLabel}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onOpenTypographyMenu)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Type className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">
              {isEn ? 'Typography Menu' : 'Меню типографіки'}
            </span>
          </span>
          <span className="text-[10px] font-code text-[var(--text-muted)] shrink-0">
            {typographyHotkeyLabel}
          </span>
        </button>
      </div>

      <div className="my-1.5 border-t border-[var(--gold-divider)]/70" />

      {/* Group 3: Буфер обміну */}
      <div className={sectionTitleClass}>
        {isEn ? 'Clipboard' : 'Буфер обміну'}
      </div>
      <div className="space-y-0.5">
        <button
          type="button"
          role="menuitem"
          disabled={!hasSelection}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onCopy, !hasSelection)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Copy className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">{isEn ? 'Copy' : 'Копіювати'}</span>
          </span>
          <span className="text-[10px] font-code text-[var(--text-muted)] shrink-0">
            Ctrl+C
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          disabled={!hasSelection}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onCut, !hasSelection)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Scissors className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">{isEn ? 'Cut' : 'Вирізати'}</span>
          </span>
          <span className="text-[10px] font-code text-[var(--text-muted)] shrink-0">
            Ctrl+X
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runAction(onPaste)}
          className={itemClass}
        >
          <span className="flex items-center gap-2 min-w-0">
            <ClipboardPaste className="w-3.5 h-3.5 ml-0.5 text-[var(--gold-primary)] shrink-0" />
            <span className="truncate">{isEn ? 'Paste' : 'Вставити'}</span>
          </span>
          <span className="text-[10px] font-code text-[var(--text-muted)] shrink-0">
            Ctrl+V
          </span>
        </button>
      </div>
    </div>,
    document.body
  );
}
