import {
  DEFAULT_EDITOR_HOTKEYS,
  DEFAULT_EDITOR_SETTINGS,
  DEFAULT_STYLE_LINTER_WORDS,
  type EditorFontFamily,
  type EditorHotkeyAction,
  type EditorHotkeys,
  type EditorSettings,
} from '../types/models';

export interface ParsedHotkey {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  code: string;
}

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
]);

const CODE_DISPLAY_LABELS: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

export function parseHotkeyCombo(combo: string | undefined): ParsedHotkey | null {
  if (!combo || typeof combo !== 'string') return null;
  const parts = combo
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let code = '';

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta') {
      ctrl = true;
    } else if (lower === 'alt' || lower === 'option') {
      alt = true;
    } else if (lower === 'shift') {
      shift = true;
    } else {
      code = part;
    }
  }

  if (!code || MODIFIER_CODES.has(code)) return null;
  return { ctrl, alt, shift, code };
}

export function serializeHotkey(parsed: ParsedHotkey): string {
  const parts: string[] = [];
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');
  parts.push(parsed.code);
  return parts.join('+');
}

export function formatCodeLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad') && code.length === 7) {
    return `Num ${code.slice(6)}`;
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  return CODE_DISPLAY_LABELS[code] ?? code;
}

export function formatHotkeyLabel(combo: string | undefined): string {
  const parsed = parseHotkeyCombo(combo);
  if (!parsed) return '—';
  const parts: string[] = [];
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');
  parts.push(formatCodeLabel(parsed.code));
  return parts.join(' + ');
}

export function matchesHotkey(
  e: KeyboardEvent | React.KeyboardEvent,
  combo: string | undefined
): boolean {
  const parsed = parseHotkeyCombo(combo);
  if (!parsed) return false;

  const ctrlPressed = e.ctrlKey || e.metaKey;
  return (
    ctrlPressed === parsed.ctrl &&
    e.altKey === parsed.alt &&
    e.shiftKey === parsed.shift &&
    e.code === parsed.code
  );
}

export type HotkeyCaptureResult =
  | { ok: true; combo: string }
  | {
      ok: false;
      reason: 'cancel' | 'modifier_only' | 'missing_modifier' | 'unsupported';
    };

export function captureHotkeyFromEvent(
  e: KeyboardEvent | React.KeyboardEvent
): HotkeyCaptureResult {
  if (e.code === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    return { ok: false, reason: 'cancel' };
  }

  if (!e.code || MODIFIER_CODES.has(e.code)) {
    return { ok: false, reason: 'modifier_only' };
  }

  const ctrl = e.ctrlKey || e.metaKey;
  const alt = e.altKey;
  const shift = e.shiftKey;
  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(e.code);

  // Require Ctrl or Alt for normal keys so typing is never shadowed (function keys F1-F12 allowed standalone)
  if (!ctrl && !alt && !isFunctionKey) {
    return { ok: false, reason: 'missing_modifier' };
  }

  const combo = serializeHotkey({ ctrl, alt, shift, code: e.code });
  if (!parseHotkeyCombo(combo)) {
    return { ok: false, reason: 'unsupported' };
  }

  return { ok: true, combo };
}

export function normalizeEditorHotkeys(
  raw: Partial<EditorHotkeys> | undefined | null
): EditorHotkeys {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const pick = (key: EditorHotkeyAction): string => {
    const candidate = safe[key];
    return typeof candidate === 'string' && parseHotkeyCombo(candidate)
      ? serializeHotkey(parseHotkeyCombo(candidate)!)
      : DEFAULT_EDITOR_HOTKEYS[key];
  };

  return {
    toggleTypographyMenu: pick('toggleTypographyMenu'),
    toggleDrawer: pick('toggleDrawer'),
    toggleFocusMode: pick('toggleFocusMode'),
    toggleSearch: pick('toggleSearch'),
    toggleGlobalSearch: pick('toggleGlobalSearch'),
  };
}

export function areHotkeysEqual(
  a: EditorHotkeys | undefined,
  b: EditorHotkeys | undefined
): boolean {
  const normA = normalizeEditorHotkeys(a);
  const normB = normalizeEditorHotkeys(b);
  return (
    normA.toggleTypographyMenu === normB.toggleTypographyMenu &&
    normA.toggleDrawer === normB.toggleDrawer &&
    normA.toggleFocusMode === normB.toggleFocusMode &&
    normA.toggleSearch === normB.toggleSearch &&
    normA.toggleGlobalSearch === normB.toggleGlobalSearch
  );
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function normalizeEditorSettings(raw: unknown): EditorSettings {
  const obj =
    raw && typeof raw === 'object' ? (raw as Partial<EditorSettings>) : {};

  const language = obj.language === 'en' ? 'en' : 'uk';
  const theme = obj.theme === 'light' ? 'light' : 'dark';
  const fontFamily: EditorFontFamily =
    obj.fontFamily === 'sans' || obj.fontFamily === 'mono'
      ? obj.fontFamily
      : 'serif';

  let styleLinterWords: string[];
  if (Array.isArray(obj.styleLinterWords)) {
    const seen = new Set<string>();
    styleLinterWords = [];
    for (const item of obj.styleLinterWords) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLocaleLowerCase('uk-UA');
      if (seen.has(lower)) continue;
      seen.add(lower);
      styleLinterWords.push(trimmed);
    }
  } else {
    styleLinterWords = [...DEFAULT_STYLE_LINTER_WORDS];
  }

  return {
    language,
    theme,
    fontFamily,
    fontSize: Math.round(
      clampNumber(obj.fontSize, DEFAULT_EDITOR_SETTINGS.fontSize, 14, 24)
    ),
    lineHeight: Number(
      clampNumber(obj.lineHeight, DEFAULT_EDITOR_SETTINGS.lineHeight, 1.4, 2.0).toFixed(2)
    ),
    maxWidth: Math.round(
      clampNumber(obj.maxWidth, DEFAULT_EDITOR_SETTINGS.maxWidth, 640, 1500)
    ),
    scale: Math.round(
      clampNumber(obj.scale, DEFAULT_EDITOR_SETTINGS.scale ?? 100, 85, 130)
    ),
    typographyMenuAutoClose: obj.typographyMenuAutoClose !== false,
    customContextMenu: obj.customContextMenu !== false,
    alwaysCustomContextMenu: obj.alwaysCustomContextMenu === true,
    hotkeys: normalizeEditorHotkeys(obj.hotkeys),
    styleLinterWords,
    backupFolderName:
      typeof obj.backupFolderName === 'string' && obj.backupFolderName.trim()
        ? obj.backupFolderName.trim()
        : null,
    backupFolderPath:
      typeof obj.backupFolderPath === 'string' && obj.backupFolderPath.trim()
        ? obj.backupFolderPath.trim()
        : null,
    showTechnicalDetails: obj.showTechnicalDetails === true,
  };
}
