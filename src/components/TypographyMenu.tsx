import React, { useCallback, useEffect, useRef } from 'react';
import { RotateCcw, Type, X } from 'lucide-react';
import type { EditorFontFamily, EditorSettings } from '../types/models';
import { OrnateCard } from './OrnateCard';
import { formatHotkeyLabel } from '../utils/hotkeyUtils';
import { useI18n } from '../i18n/I18nContext';

const AUTO_CLOSE_INACTIVITY_MS = 30_000;

export type QuickSymbolAction =
  | 'guillemets'
  | 'quotes'
  | 'emdash'
  | 'ellipsis'
  | 'scenebreak';

interface TypographyMenuProps {
  open: boolean;
  focusMode: boolean;
  hasActiveChapter: boolean;
  hasSelection: boolean;
  settings: EditorSettings;
  hotkeyCombo: string;
  onInsertSymbol: (action: QuickSymbolAction) => void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
  onClose: () => void;
}

export function TypographyMenu({
  open,
  focusMode,
  hasActiveChapter,
  hasSelection,
  settings,
  hotkeyCombo,
  onInsertSymbol,
  onUpdateSettings,
  onClose,
}: TypographyMenuProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const autoCloseTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const autoCloseEnabled = settings.typographyMenuAutoClose !== false;

  const clearAutoCloseTimer = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, []);

  const scheduleAutoCloseTimer = useCallback(() => {
    clearAutoCloseTimer();
    autoCloseTimerRef.current = window.setTimeout(() => {
      autoCloseTimerRef.current = null;
      onCloseRef.current();
    }, AUTO_CLOSE_INACTIVITY_MS);
  }, [clearAutoCloseTimer]);

  useEffect(() => {
    if (!open || !autoCloseEnabled) {
      clearAutoCloseTimer();
      return;
    }
    scheduleAutoCloseTimer();
    return clearAutoCloseTimer;
  }, [open, autoCloseEnabled, clearAutoCloseTimer, scheduleAutoCloseTimer]);

  const handleMenuActivity = () => {
    if (open && autoCloseEnabled) {
      scheduleAutoCloseTimer();
    }
  };

  if (!open) return null;

  const scale = settings.scale ?? 100;

  const fontOptions: {
    id: EditorFontFamily;
    label: string;
    title: string;
    sampleClass: string;
  }[] = [
    {
      id: 'serif',
      label: 'Serif',
      title: isEn ? 'Editorial Serif' : 'Антиква (Serif)',
      sampleClass: 'font-editorial',
    },
    {
      id: 'sans',
      label: 'Sans',
      title: isEn ? 'Clean Sans' : 'Гротеск (Sans)',
      sampleClass: 'font-ui',
    },
    {
      id: 'mono',
      label: 'Mono',
      title: isEn ? 'Monospace (Mono)' : 'Моноширинний (Mono)',
      sampleClass: 'font-code',
    },
  ];

  const quickSymbols: {
    id: QuickSymbolAction;
    glyph: string;
    label: string;
    title: string;
  }[] = [
    {
      id: 'guillemets',
      glyph: '« »',
      label: isEn ? 'Guillemets' : 'Ялинки',
      title: isEn
        ? 'Guillemets «…» (wraps selection or inserts)'
        : 'Лапки-ялинки «…» (обгортає виділення або вставляє)',
    },
    {
      id: 'quotes',
      glyph: '„ “',
      label: isEn ? 'Quotes' : 'Лапки',
      title: isEn
        ? 'Quotes „…“ (wraps selection or inserts)'
        : 'Лапки „…“ (обгортає виділення або вставляє)',
    },
    {
      id: 'emdash',
      glyph: '—',
      label: isEn ? 'Em Dash' : 'Тире',
      title: isEn ? 'Em dash (—)' : 'Довге тире (—)',
    },
    {
      id: 'ellipsis',
      glyph: '…',
      label: isEn ? 'Ellipsis' : 'Три крапки',
      title: isEn ? 'Ellipsis (…)' : 'Три крапки (…)',
    },
    {
      id: 'scenebreak',
      glyph: '* * *',
      label: isEn ? 'Scene' : 'Сцена',
      title: isEn ? 'Scene break (* * *)' : 'Роздільник сцени (* * *)',
    },
  ];

  return (
    <div
      role="dialog"
      aria-label={
        isEn
          ? 'Typography and quick symbols menu'
          : 'Меню типографіки та швидких символів'
      }
      onPointerDown={handleMenuActivity}
      onClick={handleMenuActivity}
      onInput={handleMenuActivity}
      onChange={handleMenuActivity}
      onKeyDown={handleMenuActivity}
      className={`absolute right-5 z-30 w-[348px] sm:w-[372px] max-w-[calc(100vw-2rem)] ${
        focusMode ? 'top-14' : 'top-3'
      }`}
    >
      <OrnateCard
        className="shadow-[0_18px_42px_rgba(0,0,0,0.45)]"
        contentClassName="p-4 space-y-4 bg-[var(--bg-surface)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--gold-divider)]">
          <div className="flex items-center gap-2 min-w-0">
            <Type className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)] truncate">
              {isEn ? 'Typography & Symbols' : 'Типографіка та символи'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[10px] font-code text-[var(--text-muted)] whitespace-nowrap">
              {formatHotkeyLabel(hotkeyCombo)}
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClose}
              title={isEn ? 'Close (Esc)' : 'Закрити (Esc)'}
              aria-label={
                isEn ? 'Close typography menu' : 'Закрити меню типографіки'
              }
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Section A: Quick Symbols */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--gold-primary)]">
              {isEn ? 'Quick Symbols' : 'Швидкі символи'}
            </span>
            {hasActiveChapter && hasSelection && (
              <span className="text-[10px] text-[var(--text-muted)]">
                {isEn ? 'Selection preserved' : 'Виділення збережено'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {quickSymbols.map((sym) => (
              <button
                key={sym.id}
                type="button"
                disabled={!hasActiveChapter}
                onMouseDown={(e) => {
                  // Prevent stealing focus or clearing textarea selection
                  e.preventDefault();
                }}
                onClick={() => onInsertSymbol(sym.id)}
                title={sym.title}
                className="flex flex-col items-center justify-center gap-0.5 px-1.5 py-2 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="font-editorial text-sm font-semibold leading-none text-[var(--gold-bright)] whitespace-nowrap">
                  {sym.glyph}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] leading-tight truncate max-w-full">
                  {sym.label}
                </span>
              </button>
            ))}
          </div>

          {!hasActiveChapter && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {isEn
                ? 'Open a chapter to insert symbols into the text.'
                : 'Відкрийте розділ, щоб вставляти символи в текст.'}
            </p>
          )}
        </div>

        {/* Section B: Live Typography & Scale Controls */}
        <div className="pt-3 border-t border-[var(--gold-divider)]/70 space-y-3">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-[var(--gold-primary)]">
            {isEn ? 'Typography & Scale' : 'Типографіка та масштаб'}
          </span>

          {/* Font Family Segmented Selector */}
          <div className="space-y-1.5">
            <div className="text-xs text-[var(--text-muted)]">
              {isEn ? 'Font Family' : 'Шрифт'}
            </div>
            <div
              role="group"
              aria-label={isEn ? 'Editor font family' : 'Шрифт редактора'}
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]"
            >
              {fontOptions.map((opt) => {
                const active = settings.fontFamily === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.title}
                    aria-pressed={active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onUpdateSettings({ fontFamily: opt.id })}
                    className={`py-1.5 px-2 rounded-md text-xs transition-colors ${opt.sampleClass} ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--gold-bright)] font-medium shadow-[inset_0_0_0_1px_var(--gold-border-soft)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="typo-font-size"
                className="text-[var(--text-muted)]"
              >
                {isEn ? 'Font Size' : 'Кегль'}
              </label>
              <span className="text-[var(--text-primary)] font-medium tabular-nums">
                {settings.fontSize} px
              </span>
            </div>
            <input
              id="typo-font-size"
              type="range"
              min={14}
              max={24}
              step={1}
              value={settings.fontSize}
              onChange={(e) =>
                onUpdateSettings({ fontSize: Number(e.target.value) })
              }
              className="w-full accent-[var(--gold-primary)] cursor-pointer"
            />
          </div>

          {/* Line Height */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="typo-line-height"
                className="text-[var(--text-muted)]"
              >
                {isEn ? 'Line Height' : 'Міжрядковий інтервал'}
              </label>
              <span className="text-[var(--text-primary)] font-medium tabular-nums">
                {settings.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              id="typo-line-height"
              type="range"
              min={1.4}
              max={2.0}
              step={0.04}
              value={settings.lineHeight}
              onChange={(e) =>
                onUpdateSettings({ lineHeight: Number(e.target.value) })
              }
              className="w-full accent-[var(--gold-primary)] cursor-pointer"
            />
          </div>

          {/* Zoom Scale */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="typo-scale"
                className="text-[var(--text-muted)]"
              >
                {isEn ? 'Scale' : 'Масштаб'}
              </label>
              <div className="flex items-center gap-1.5">
                {scale !== 100 && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onUpdateSettings({ scale: 100 })}
                    title={isEn ? 'Reset scale to 100%' : 'Скинути масштаб на 100%'}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[10px] text-[var(--gold-primary)] transition-colors"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>100%</span>
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onUpdateSettings({ scale: 100 })}
                  title={isEn ? 'Click to reset to 100%' : 'Натисніть, щоб скинути до 100%'}
                  className="text-[var(--text-primary)] font-medium tabular-nums hover:text-[var(--gold-primary)] transition-colors"
                >
                  {scale}%
                </button>
              </div>
            </div>
            <input
              id="typo-scale"
              type="range"
              min={85}
              max={130}
              step={5}
              value={scale}
              onChange={(e) =>
                onUpdateSettings({ scale: Number(e.target.value) })
              }
              className="w-full accent-[var(--gold-primary)] cursor-pointer"
            />
          </div>

          {/* Max Text Width */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="typo-max-width"
                className="text-[var(--text-muted)]"
              >
                {isEn ? 'Column Width' : 'Ширина тексту'}
              </label>
              <span className="text-[var(--text-primary)] font-medium tabular-nums">
                {settings.maxWidth} px
              </span>
            </div>
            <input
              id="typo-max-width"
              type="range"
              min={640}
              max={1500}
              step={20}
              value={settings.maxWidth}
              onChange={(e) =>
                onUpdateSettings({ maxWidth: Number(e.target.value) })
              }
              className="w-full accent-[var(--gold-primary)] cursor-pointer"
            />
          </div>
        </div>
      </OrnateCard>
    </div>
  );
}
