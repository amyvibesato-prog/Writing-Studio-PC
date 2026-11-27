import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

export interface CustomSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  id?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
}

export function CustomSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  ariaLabel,
  className = '',
  triggerClassName = '',
  menuClassName = '',
}: CustomSelectProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const effectivePlaceholder =
    placeholder ?? (isEn ? 'Select an option…' : 'Оберіть варіант…');
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const generatedId = useId();
  const listboxId = `${generatedId}-listbox`;

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );

  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const findNextEnabledIndex = useCallback(
    (startIndex: number, step: 1 | -1): number => {
      if (options.length === 0) return -1;
      for (let i = 0; i < options.length; i++) {
        const idx =
          (((startIndex + step * (i + 1)) % options.length) + options.length) %
          options.length;
        if (!options[idx].disabled) {
          return idx;
        }
      }
      return -1;
    },
    [options]
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const estimatedMenuHeight = Math.min(options.length * 38 + 12, 264);
    const spaceBelow = viewportH - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUpward =
      spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;

    const minWidth = Math.max(rect.width, 160);
    const maxWidth = Math.min(viewportW - 16, Math.max(rect.width, 320));
    const clampedLeft = Math.max(
      8,
      Math.min(rect.left, viewportW - minWidth - 8)
    );

    setMenuPos({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? viewportH - rect.top + 6 : undefined,
      left: clampedLeft,
      minWidth,
      maxWidth,
    });
  }, [options.length]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    const initialIndex =
      selectedIndex >= 0 && !options[selectedIndex]?.disabled
        ? selectedIndex
        : options.findIndex((o) => !o.disabled);
    setHighlightedIndex(initialIndex);
  }, [disabled, options, selectedIndex]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setHighlightedIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const selectIndex = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [closeMenu, onChange, options]
  );

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  // Reposition on window resize or ancestor scroll
  useEffect(() => {
    if (!open) return;
    const handleReposition = () => updateMenuPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updateMenuPosition]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open, closeMenu]);

  // Global Escape handler while open so Escape closes dropdown before modal/card
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, closeMenu]);

  // Keep highlighted option scrolled into view
  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const el = optionRefs.current[highlightedIndex];
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightedIndex]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        findNextEnabledIndex(prev < 0 ? selectedIndex : prev, 1)
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        findNextEnabledIndex(prev < 0 ? selectedIndex : prev, -1)
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightedIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (highlightedIndex >= 0) {
        selectIndex(highlightedIndex);
      } else {
        closeMenu(true);
      }
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && highlightedIndex >= 0
            ? `${listboxId}-opt-${highlightedIndex}`
            : undefined
        }
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`h-10 box-border w-full inline-flex items-center justify-between gap-2 px-3 rounded-lg text-sm text-left transition-colors bg-[var(--bg-inset)] dark:bg-[#1A1510] border text-[var(--text-primary)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none ${
          open
            ? 'border-[var(--gold-primary)] ring-1 ring-[var(--gold-primary)]/45'
            : 'border-[var(--gold-border-soft)] hover:border-[var(--gold-border)] focus:border-[var(--gold-primary)] focus:ring-1 focus:ring-[var(--gold-primary)]/45'
        } ${triggerClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption
              ? 'text-current'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {selectedOption ? selectedOption.label : effectivePlaceholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-[var(--gold-primary)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              maxWidth: menuPos.maxWidth,
            }}
            className={`z-[90] rounded-lg py-1 max-h-64 overflow-y-auto bg-[#FBF7F0] dark:bg-[#18130E] border border-[#8C6F41]/60 dark:border-[#C9A66B]/45 shadow-[0_12px_30px_rgba(31,25,20,0.16)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.68)] ${menuClassName}`}
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[var(--text-muted)]">
                {isEn ? 'No options available' : 'Немає доступних варіантів'}
              </div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => {
                      if (!opt.disabled) setHighlightedIndex(idx);
                    }}
                    onMouseDown={(e) => {
                      // Prevent trigger blur before click fires
                      e.preventDefault();
                    }}
                    onClick={() => selectIndex(idx)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm text-left transition-colors focus:outline-none ${
                      opt.disabled
                        ? 'opacity-45 cursor-not-allowed text-[var(--text-muted)]'
                        : isSelected
                        ? 'bg-[#8C6F41]/18 dark:bg-[#C9A66B]/20 text-[#8C6F41] dark:text-[#DFBE82] font-medium cursor-pointer'
                        : isHighlighted
                        ? 'bg-[#8C6F41]/12 dark:bg-[#C9A66B]/15 text-[#1F1914] dark:text-[#F0E6D6] cursor-pointer'
                        : 'text-[#1F1914] dark:text-[#F0E6D6] cursor-pointer'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0 text-[#8C6F41] dark:text-[#C9A66B]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
