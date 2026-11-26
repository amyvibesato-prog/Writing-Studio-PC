import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Heart,
  History,
  Keyboard,
  Link2Off,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { openMonobankSupportJar } from '../constants/support';
import type { LinkedDocumentPullPreview } from '../hooks/useStudioStore';
import {
  DEFAULT_EDITOR_HOTKEYS,
  HOTKEY_ACTION_LABELS,
  HOTKEY_ACTION_ORDER,
  type BookProject,
  type ChangelogEntry,
  type ChapterMeta,
  type EditorFontFamily,
  type EditorHotkeyAction,
  type EditorSettings,
  type ManuscriptStructure,
  type ProjectSnapshot,
  type StorageMode,
  type WorldEntity,
  type WorldSchema,
} from '../types/models';
import { OrnateCard } from '../components/OrnateCard';
import { ConfirmModal } from '../components/Modals';
import { ChangelogModal } from '../components/ChangelogModal';
import { BookExportCard } from '../components/BookExportCard';
import type { BookExportFormat, BookExportOptions } from '../utils/bookExport';
import {
  parseAndVerifyProjectZip,
  type ProjectZipManifest,
} from '../utils/zipArchive';
import { checkFileSystemSupport } from '../storage/FileSystemAdapter';
import {
  areHotkeysEqual,
  captureHotkeyFromEvent,
  formatHotkeyLabel,
  normalizeEditorHotkeys,
} from '../utils/hotkeyUtils';
import {
  formatDateShortUk,
  formatTimeShortUk,
  pluralizeUk,
} from '../utils/textMetrics';

interface SettingsViewProps {
  project: BookProject | null;
  projects: BookProject[];
  settings: EditorSettings;
  storageMode: StorageMode;
  storageLabel: string;
  folderName?: string;
  changelog: ChangelogEntry[];
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  structure: ManuscriptStructure;
  chaptersMeta: ChapterMeta[];
  onExportBook: (
    format: BookExportFormat,
    options: BookExportOptions
  ) => Promise<void>;
  onRollbackChangelog: (entryId: string) => Promise<boolean> | void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
  onNotifyWarning?: (message: string) => void;
  onNotifyError?: (message: string) => void;
  onConnectLocalFolder: () => void;
  onSwitchToIndexedDb: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onExportZip: () => Promise<void> | void;
  onRestoreZipSnapshot: (snapshot: ProjectSnapshot) => Promise<void> | void;
  onSelectBackupFolder?: () => Promise<void> | void;
  onClearBackupFolder?: () => Promise<void> | void;
  onPickLinkedDocument?: () => Promise<{
    status: 'linked' | 'fallback_input' | 'cancelled';
  }>;
  onBindFallbackLinkedDocumentFile?: (
    file: File
  ) => Promise<LinkedDocumentPullPreview | null>;
  onPreparePullFromLinkedDocument?: () => Promise<
    | { status: 'ready'; preview: LinkedDocumentPullPreview }
    | { status: 'needs_file' }
    | { status: 'error' }
  >;
  onApplyPullFromLinkedDocument?: (
    preview: LinkedDocumentPullPreview
  ) => Promise<void> | void;
  onPushToLinkedDocument?: () => Promise<void> | void;
  onUnlinkProjectDocument?: () => Promise<void> | void;
  onUpdateProjectMeta: (data: {
    title: string;
    author: string;
    description: string;
  }) => void;
  onDeleteProject: (projectId: string) => void;
}

const FONT_LABELS: { id: EditorFontFamily; label: string; sampleClass: string }[] = [
  { id: 'serif', label: 'Антиква (Serif)', sampleClass: 'font-editorial' },
  { id: 'sans', label: 'Гротеск (Sans)', sampleClass: 'font-ui' },
  { id: 'mono', label: 'Моноширинний (Mono)', sampleClass: 'font-code' },
];

export function SettingsView({
  project,
  projects,
  settings,
  storageMode,
  storageLabel,
  folderName,
  changelog,
  worldSchema,
  worldEntities,
  structure,
  chaptersMeta,
  onExportBook,
  onRollbackChangelog,
  onUpdateSettings,
  onNotifyWarning,
  onNotifyError,
  onConnectLocalFolder,
  onSwitchToIndexedDb,
  onExportJson,
  onImportJson,
  onExportZip,
  onRestoreZipSnapshot,
  onSelectBackupFolder,
  onClearBackupFolder,
  onPickLinkedDocument,
  onBindFallbackLinkedDocumentFile,
  onPreparePullFromLinkedDocument,
  onApplyPullFromLinkedDocument,
  onPushToLinkedDocument,
  onUnlinkProjectDocument,
  onUpdateProjectMeta,
  onDeleteProject,
}: SettingsViewProps) {
  const [title, setTitle] = useState(project?.title ?? '');
  const [author, setAuthor] = useState(project?.author ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [changelogModalOpen, setChangelogModalOpen] = useState(false);
  const [capturingAction, setCapturingAction] =
    useState<EditorHotkeyAction | null>(null);
  const [verifyingZip, setVerifyingZip] = useState(false);
  const [pendingZipRestore, setPendingZipRestore] = useState<{
    fileName: string;
    manifest: ProjectZipManifest;
    snapshot: ProjectSnapshot;
  } | null>(null);
  const [pendingLinkedPull, setPendingLinkedPull] =
    useState<LinkedDocumentPullPreview | null>(null);
  const [linkedFallbackNote, setLinkedFallbackNote] = useState<string | null>(
    null
  );
  const [pullAfterFallbackPick, setPullAfterFallbackPick] = useState(false);

  const hotkeysSectionRef = useRef<HTMLDivElement>(null);
  const zipFileInputRef = useRef<HTMLInputElement>(null);
  const linkedDocInputRef = useRef<HTMLInputElement>(null);

  const handleChooseLinkedDoc = async () => {
    setLinkedFallbackNote(null);
    if (!onPickLinkedDocument) {
      if (linkedDocInputRef.current) {
        linkedDocInputRef.current.value = '';
        linkedDocInputRef.current.click();
      }
      return;
    }
    const res = await onPickLinkedDocument();
    if (res.status === 'fallback_input') {
      setPullAfterFallbackPick(false);
      setLinkedFallbackNote(
        'Прямий доступ до файлу обмежений пісочницею браузера — обрано режим разового читання/завантаження файлу.'
      );
      if (linkedDocInputRef.current) {
        linkedDocInputRef.current.value = '';
        linkedDocInputRef.current.click();
      }
    }
  };

  const handleLinkedDocInputPicked = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onBindFallbackLinkedDocumentFile) return;
    const preview = await onBindFallbackLinkedDocumentFile(file);
    if (preview && pullAfterFallbackPick) {
      setPendingLinkedPull(preview);
    }
    setPullAfterFallbackPick(false);
  };

  const handlePullFromLinkedDocClick = async () => {
    if (!onPreparePullFromLinkedDocument) return;
    const res = await onPreparePullFromLinkedDocument();
    if (res.status === 'ready') {
      setPendingLinkedPull(res.preview);
    } else if (res.status === 'needs_file') {
      setPullAfterFallbackPick(true);
      setLinkedFallbackNote(
        'Оберіть пов’язаний файл (.md / .txt), щоб прочитати актуальний текст для синхронізації.'
      );
      if (linkedDocInputRef.current) {
        linkedDocInputRef.current.value = '';
        linkedDocInputRef.current.click();
      }
    }
  };

  const handleTriggerZipPicker = () => {
    if (zipFileInputRef.current) {
      zipFileInputRef.current.value = '';
      zipFileInputRef.current.click();
    }
  };

  const handleZipFilePicked = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVerifyingZip(true);
    try {
      const res = await parseAndVerifyProjectZip(file);
      if (!res.ok) {
        (onNotifyError ?? onNotifyWarning)?.(
          `${res.error} Наявні дані не змінено.`
        );
        return;
      }
      setPendingZipRestore({
        fileName: file.name,
        manifest: res.manifest,
        snapshot: res.snapshot,
      });
    } finally {
      setVerifyingZip(false);
    }
  };

  const fsSupport = checkFileSystemSupport();
  const hotkeys = useMemo(
    () => normalizeEditorHotkeys(settings.hotkeys),
    [settings.hotkeys]
  );
  const isDefaultHotkeys = useMemo(
    () => areHotkeysEqual(hotkeys, DEFAULT_EDITOR_HOTKEYS),
    [hotkeys]
  );
  const scale = settings.scale ?? 100;
  const typographyMenuAutoClose = settings.typographyMenuAutoClose !== false;
  const customContextMenu = settings.customContextMenu !== false;
  const alwaysCustomContextMenu = settings.alwaysCustomContextMenu === true;

  useEffect(() => {
    setTitle(project?.title ?? '');
    setAuthor(project?.author ?? '');
    setDescription(project?.description ?? '');
  }, [project?.id, project?.title, project?.author, project?.description]);

  // Capture key combination via e.code when rebinding a hotkey
  useEffect(() => {
    if (!capturingAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const res = captureHotkeyFromEvent(e);
      if (!res.ok) {
        if (res.reason === 'cancel') {
          setCapturingAction(null);
        } else if (res.reason === 'missing_modifier') {
          onNotifyWarning?.(
            'Для гарячої клавіші додайте Ctrl або Alt (наприклад, Ctrl + D).'
          );
        }
        return;
      }

      const conflictingAction = HOTKEY_ACTION_ORDER.find(
        (act) => act !== capturingAction && hotkeys[act] === res.combo
      );
      if (conflictingAction) {
        onNotifyWarning?.(
          `Комбінація «${formatHotkeyLabel(
            res.combo
          )}» вже призначена для дії «${HOTKEY_ACTION_LABELS[conflictingAction]}».`
        );
        return;
      }

      onUpdateSettings({
        hotkeys: {
          ...hotkeys,
          [capturingAction]: res.combo,
        },
      });
      setCapturingAction(null);
    };

    const handleMouseDownOutside = (e: MouseEvent) => {
      if (
        hotkeysSectionRef.current &&
        !hotkeysSectionRef.current.contains(e.target as Node)
      ) {
        setCapturingAction(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousedown', handleMouseDownOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('mousedown', handleMouseDownOutside);
    };
  }, [capturingAction, hotkeys, onNotifyWarning, onUpdateSettings]);

  const handleSaveProjectMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !title.trim()) return;
    onUpdateProjectMeta({
      title: title.trim(),
      author: author.trim(),
      description: description.trim(),
    });
  };

  const previewFontClass =
    settings.fontFamily === 'serif'
      ? 'font-editorial'
      : settings.fontFamily === 'sans'
        ? 'font-ui'
        : 'font-code';

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--bg-canvas)] px-8 py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="pb-4 border-b border-[var(--gold-divider)]">
          <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)] tracking-wide">
            Налаштування
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Оформлення редактора, локальне сховище та резервне копіювання проєктів
          </p>
        </header>

        {/* 1. Theme & Editor Typography */}
        <OrnateCard as="section" contentClassName="p-6 space-y-6">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Тема та типографіка редактора
          </h2>

          {/* Theme Selector */}
          <div>
            <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
              Колірна тема
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
                  settings.theme === 'dark'
                    ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Moon className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                <div>
                  <div className="text-sm font-medium">Темна (Обсидіан і золото)</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Глибокий теплий фон для тривалого письма
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
                  settings.theme === 'light'
                    ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Sun className="w-4 h-4 text-[var(--gold-primary)] shrink-0" />
                <div>
                  <div className="text-sm font-medium">Світла (Античний пергамент)</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Теплий паперовий фон для денного освітлення
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Font Family */}
          <div>
            <div className="text-xs font-medium text-[var(--text-muted)] mb-2">
              Шрифт рукопису
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {FONT_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fontFamily: item.id })}
                  className={`px-3.5 py-2.5 rounded-md border text-sm transition-colors ${
                    settings.fontFamily === item.id
                      ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--text-primary)] font-medium'
                      : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  } ${item.sampleClass}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="setting-font-size" className="text-[var(--text-muted)]">
                  Розмір шрифту
                </label>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {settings.fontSize} px
                </span>
              </div>
              <input
                id="setting-font-size"
                type="range"
                min={14}
                max={24}
                step={1}
                value={settings.fontSize}
                onChange={(e) =>
                  onUpdateSettings({ fontSize: Number(e.target.value) })
                }
                className="w-full accent-[var(--gold-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="setting-line-height" className="text-[var(--text-muted)]">
                  Міжрядковий інтервал
                </label>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {settings.lineHeight.toFixed(2)}
                </span>
              </div>
              <input
                id="setting-line-height"
                type="range"
                min={1.4}
                max={2.0}
                step={0.04}
                value={settings.lineHeight}
                onChange={(e) =>
                  onUpdateSettings({ lineHeight: Number(e.target.value) })
                }
                className="w-full accent-[var(--gold-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="setting-scale" className="text-[var(--text-muted)]">
                  Масштаб тексту
                </label>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {scale}%
                </span>
              </div>
              <input
                id="setting-scale"
                type="range"
                min={85}
                max={130}
                step={5}
                value={scale}
                onChange={(e) =>
                  onUpdateSettings({ scale: Number(e.target.value) })
                }
                className="w-full accent-[var(--gold-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="setting-max-width" className="text-[var(--text-muted)]">
                  Ширина тексту
                </label>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {settings.maxWidth} px
                </span>
              </div>
              <input
                id="setting-max-width"
                type="range"
                min={640}
                max={1500}
                step={20}
                value={settings.maxWidth}
                onChange={(e) =>
                  onUpdateSettings({ maxWidth: Number(e.target.value) })
                }
                className="w-full accent-[var(--gold-primary)]"
              />
            </div>
          </div>

          {/* Typography Menu Auto-Close Toggle */}
          <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Автоматичне закриття меню типографіки (30 с)
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                Закривати панель символів через 30 секунд без дій у ній
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={typographyMenuAutoClose}
              aria-label="Автоматичне закриття меню типографіки (30 с)"
              onClick={() =>
                onUpdateSettings({
                  typographyMenuAutoClose: !typographyMenuAutoClose,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                typographyMenuAutoClose
                  ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--gold-border)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  typographyMenuAutoClose
                    ? 'translate-x-6 bg-[var(--cta-text)]'
                    : 'translate-x-1 bg-[var(--text-muted)]'
                }`}
              />
            </button>
          </div>

          {/* Custom Context Menu Toggle */}
          <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Власне контекстне меню (ПКМ при виділенні)
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                Показувати письменницьке меню при натисканні ПКМ на виділеному тексті. Shift + ПКМ завжди відкриває стандартне меню браузера.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={customContextMenu}
              aria-label="Власне контекстне меню (ПКМ при виділенні)"
              onClick={() =>
                onUpdateSettings({
                  customContextMenu: !customContextMenu,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                customContextMenu
                  ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--gold-border)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  customContextMenu
                    ? 'translate-x-6 bg-[var(--cta-text)]'
                    : 'translate-x-1 bg-[var(--text-muted)]'
                }`}
              />
            </button>
          </div>

          {/* Always Custom Context Menu Sub-Toggle */}
          <div
            className={`p-4 sm:ml-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex items-center justify-between gap-4 transition-opacity ${
              customContextMenu ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Постійний ПКМ у рукописі
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                Відкривати власне контекстне меню в редакторі рукопису навіть без виділеного тексту. Shift + ПКМ завжди відкриває стандартне меню браузера.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              disabled={!customContextMenu}
              aria-disabled={!customContextMenu}
              aria-checked={alwaysCustomContextMenu}
              aria-label="Постійний ПКМ у рукописі"
              onClick={() => {
                if (!customContextMenu) return;
                onUpdateSettings({
                  alwaysCustomContextMenu: !alwaysCustomContextMenu,
                });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed ${
                alwaysCustomContextMenu
                  ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--gold-border)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  alwaysCustomContextMenu
                    ? 'translate-x-6 bg-[var(--cta-text)]'
                    : 'translate-x-1 bg-[var(--text-muted)]'
                }`}
              />
            </button>
          </div>

          {/* Live Preview */}
          <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)]">
            <div className="text-[11px] text-[var(--text-muted)] mb-2">
              Попередній перегляд тексту в редакторі
            </div>
            <p
              className={`text-[var(--text-primary)] ${previewFontClass}`}
              style={{
                fontSize: `${Math.round(settings.fontSize * (scale / 100) * 10) / 10}px`,
                lineHeight: settings.lineHeight,
              }}
            >
              Серед тиші вечірньої майстерні народжується перший рядок нової книги — спокійний, чистий і зосереджений.
            </p>
          </div>
        </OrnateCard>

        {/* 1.5. Customizable Hotkeys (Layout-Independent) */}
        <div ref={hotkeysSectionRef}>
          <OrnateCard as="section" contentClassName="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    Гарячі клавіші
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Комбінації прив&apos;язані до фізичних клавіш (працюють однаково
                  в українській та англійській розкладках). Натисніть на
                  поточну комбінацію, щоб перепризначити її.
                </p>
              </div>

              <button
                type="button"
                disabled={isDefaultHotkeys}
                onClick={() => {
                  setCapturingAction(null);
                  onUpdateSettings({
                    hotkeys: { ...DEFAULT_EDITOR_HOTKEYS },
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap self-start sm:self-center shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                <span>Скинути за замовчуванням</span>
              </button>
            </div>

            <div className="divide-y divide-[var(--gold-divider)]/60 rounded-lg border border-[var(--gold-border-soft)] bg-[var(--bg-inset)]/70">
              {HOTKEY_ACTION_ORDER.map((action) => {
                const isCapturing = capturingAction === action;
                const combo = hotkeys[action];
                return (
                  <div
                    key={action}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text-primary)]">
                        {HOTKEY_ACTION_LABELS[action]}
                      </div>
                      {isCapturing ? (
                        <div className="text-[11px] text-[var(--gold-primary)] mt-0.5">
                          Натисніть Ctrl / Alt / Shift + клавішу або Esc для
                          скасування
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Діє у робочому просторі «Рукопис»
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCapturingAction((prev) =>
                          prev === action ? null : action
                        )
                      }
                      className={`h-9 min-w-[168px] px-3.5 rounded-md border text-xs font-code transition-all whitespace-nowrap shrink-0 ${
                        isCapturing
                          ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--gold-bright)] ring-1 ring-[var(--gold-primary)]/45 animate-pulse'
                          : 'bg-[var(--bg-surface)] border-[var(--gold-border-soft)] hover:border-[var(--gold-primary)] text-[var(--text-primary)]'
                      }`}
                    >
                      {isCapturing
                        ? 'Натисніть комбінацію…'
                        : formatHotkeyLabel(combo)}
                    </button>
                  </div>
                );
              })}
            </div>
          </OrnateCard>
        </div>

        {/* 2. Local Storage & Backup */}
        <OrnateCard as="section" contentClassName="p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Локальне сховище та резервні копії
          </h2>

          <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <HardDrive className="w-5 h-5 text-[var(--gold-primary)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  Активний режим: {storageLabel}
                  {folderName ? ` (${folderName})` : ''}
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  {storageMode === 'filesystem'
                    ? 'Файли проєкту зберігаються напряму в обраній локальній папці (project.json, manuscript/structure.json, manuscript/chapters/*.md, notes/chapter-notes.json, notes/fragment-notes.json, world/*, history/changelog.jsonl).'
                    : 'Дані автоматично зберігаються локально в IndexedDB вашого браузера без передачі на зовнішні сервери.'}
                </p>
                {fsSupport.reason && storageMode === 'indexeddb' && (
                  <p className="text-xs text-[var(--gold-primary)] mt-1.5">
                    {fsSupport.reason}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {storageMode === 'filesystem' ? (
                <button
                  type="button"
                  onClick={onSwitchToIndexedDb}
                  className="px-3.5 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  Перейти на IndexedDB
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onConnectLocalFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                  <span>Підключити локальну папку</span>
                </button>
              )}
            </div>
          </div>

          {/* Dedicated Backup Folder Selector (Stage 7D) */}
          <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Archive className="w-5 h-5 text-[var(--gold-primary)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  Папка для бекапів
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                  {settings.backupFolderPath || settings.backupFolderName ? (
                    <>
                      Обрано:{' '}
                      <span className="font-code text-[var(--gold-primary)]">
                        {settings.backupFolderPath || settings.backupFolderName}
                      </span>
                    </>
                  ) : (
                    'Не обрано — стандартне завантаження браузера'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void onSelectBackupFolder?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                <span>Обрати папку бекапів</span>
              </button>

              {(settings.backupFolderName || settings.backupFolderPath) && (
                <button
                  type="button"
                  onClick={() => void onClearBackupFolder?.()}
                  className="px-3 py-2 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  Скинути
                </button>
              )}
            </div>
          </div>

          <input
            ref={zipFileInputRef}
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => void handleZipFilePicked(e)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={!project}
              onClick={() => void onExportZip()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-45 transition-all whitespace-nowrap"
            >
              <Archive className="w-4 h-4" />
              <span>
                {settings.backupFolderName || settings.backupFolderPath
                  ? 'Зберегти ZIP у папку'
                  : 'Завантажити ZIP-бекап'}
              </span>
            </button>

            <button
              type="button"
              disabled={verifyingZip}
              onClick={handleTriggerZipPicker}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>
                {verifyingZip ? 'Перевірка ZIP…' : 'Відновити з ZIP'}
              </span>
            </button>

            <button
              type="button"
              disabled={!project}
              onClick={onExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>Експортувати резервну копію (.json)</span>
            </button>

            <button
              type="button"
              onClick={onImportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[var(--gold-primary)]" />
              <span>Відновити проєкт із JSON</span>
            </button>
          </div>
        </OrnateCard>

        {/* 2.15. Linked Source Document (Stage 7D) */}
        {project && (
          <OrnateCard as="section" contentClassName="p-6 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Пов&apos;язаний документ рукопису
                </h2>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
                Прив&apos;яжіть один канонічний файл{' '}
                <code className="font-code text-[var(--gold-primary)]">
                  .md
                </code>{' '}
                або{' '}
                <code className="font-code text-[var(--gold-primary)]">
                  .txt
                </code>{' '}
                до книги, щоб підтягувати оновлення розділів із диска або
                записувати чистий текст рукопису назад у файл (приватні нотатки,
                Світ і Зв&apos;язки залишаються недоторканими).
              </p>
            </div>

            <input
              ref={linkedDocInputRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              onChange={(e) => void handleLinkedDocInputPicked(e)}
              className="hidden"
            />

            <div className="p-4 rounded-lg bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                {project.linkedDocument ? (
                  <>
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      Документ:{' '}
                      <span className="font-code text-[var(--gold-primary)]">
                        {project.linkedDocument.fileName}
                      </span>
                    </div>
                    {project.linkedDocument.filePath && (
                      <div className="text-xs font-code text-[var(--text-muted)] truncate">
                        Шлях: {project.linkedDocument.filePath}
                      </div>
                    )}
                    <div className="text-xs text-[var(--text-secondary)]">
                      {project.linkedDocument.lastSyncedAt ? (
                        <>
                          Остання синхронізація:{' '}
                          <span className="tabular-nums">
                            {formatDateShortUk(
                              project.linkedDocument.lastSyncedAt
                            )}{' '}
                            о{' '}
                            {formatTimeShortUk(
                              project.linkedDocument.lastSyncedAt
                            )}
                          </span>{' '}
                          (
                          {project.linkedDocument.lastDirection === 'push'
                            ? 'запис у файл'
                            : 'підтягнуто з файлу'}
                          )
                        </>
                      ) : (
                        'Ще не синхронізовано'
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[var(--text-muted)]">
                    До цієї книги ще не прив&apos;язано зовнішній файл рукопису.
                  </div>
                )}

                {linkedFallbackNote && (
                  <p className="text-xs text-[var(--gold-primary)] pt-1">
                    {linkedFallbackNote}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleChooseLinkedDoc()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-surface)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                  <span>Обрати документ (.md / .txt)</span>
                </button>

                {project.linkedDocument && (
                  <button
                    type="button"
                    onClick={() => void onUnlinkProjectDocument?.()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-surface)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)] text-xs text-[var(--text-secondary)] transition-colors whitespace-nowrap"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    <span>Відв&apos;язати</span>
                  </button>
                )}
              </div>
            </div>

            {project.linkedDocument && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handlePullFromLinkedDocClick()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-xs font-medium hover:brightness-105 transition-all whitespace-nowrap"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Підтягнути з файлу</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onPushToLinkedDocument?.()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
                  <span>Записати у файл</span>
                </button>
              </div>
            )}
          </OrnateCard>
        )}

        {/* 2.25. Book Manuscript Export (Stage 6B) */}
        <BookExportCard
          project={project}
          structure={structure}
          chaptersMeta={chaptersMeta}
          onExportBook={onExportBook}
        />

        {/* 2.5. Project-Wide Changelog & Rollback (Stage 4) */}
        {project && (
          <OrnateCard as="section" contentClassName="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <History className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    Журнал змін
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
                  Покрокова історія редагувань полів сутностей світу та зв&apos;язків
                  (формат «Було → Стало», зберігається в{' '}
                  <code className="font-code text-[var(--gold-primary)]">
                    history/changelog.jsonl
                  </code>
                  ). Ви можете відкотити будь-яке окреме поле без втрати решти
                  даних.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                  {changelog.length}{' '}
                  {pluralizeUk(changelog.length, 'запис', 'записи', 'записів')}
                </span>
                <button
                  type="button"
                  onClick={() => setChangelogModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:border-[var(--gold-primary)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] transition-colors whitespace-nowrap"
                >
                  <History className="w-4 h-4 text-[var(--gold-primary)]" />
                  <span>Відкрити журнал змін</span>
                </button>
              </div>
            </div>
          </OrnateCard>
        )}

        {/* 3. Active Book Metadata & Danger Zone */}
        {project && (
          <OrnateCard as="section" contentClassName="p-6 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              Параметри поточної книги
            </h2>

            <form onSubmit={handleSaveProjectMeta} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Назва книги
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Автор
                  </label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  Опис книги
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)] resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--gold-divider)]">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs font-medium text-[var(--danger-text)] hover:brightness-110 transition-all whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Видалити поточну книгу</span>
                </button>

                <button
                  type="submit"
                  disabled={!title.trim()}
                  className="px-5 py-2 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium disabled:opacity-45 transition-all whitespace-nowrap"
                >
                  Зберегти зміни
                </button>
              </div>
            </form>
          </OrnateCard>
        )}

        {/* 4. Tasteful Author Support (Stage 7D) */}
        <OrnateCard as="section" contentClassName="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-[var(--gold-primary)] shrink-0" />
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Підтримати автора
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Writing Studio PC — повністю офлайн-майстерня без реклами та
                підписок. Якщо застосунок допомагає вам працювати над книгами,
                ви можете підтримати розвиток проєкту.
              </p>
            </div>

            <button
              type="button"
              onClick={openMonobankSupportJar}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all whitespace-nowrap self-start sm:self-center shrink-0"
            >
              <span>Підтримати (Моно-банка)</span>
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        </OrnateCard>
      </div>

      <ConfirmModal
        open={Boolean(pendingLinkedPull)}
        title="Підтягнути розділи з пов’язаного документа?"
        danger={false}
        confirmLabel="Підтягнути з файлу"
        description={
          pendingLinkedPull ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Файл:</span>
                  <span className="font-code text-[var(--gold-primary)] truncate">
                    {pendingLinkedPull.fileName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">
                    Усього розділів у файлі:
                  </span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {pendingLinkedPull.chapters.length}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">
                    Буде оновлено наявних:
                  </span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {pendingLinkedPull.updatedCount}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">
                    Буде додано нових:
                  </span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {pendingLinkedPull.createdCount}
                  </span>
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Енциклопедія «Світу», зв&apos;язки між сутностями, журнал змін та
                приватні нотатки до розділів і фрагментів залишаться повністю
                недоторканими.
              </p>
            </div>
          ) : (
            ''
          )
        }
        onConfirm={() => {
          if (pendingLinkedPull) {
            void onApplyPullFromLinkedDocument?.(pendingLinkedPull);
          }
          setPendingLinkedPull(null);
        }}
        onCancel={() => setPendingLinkedPull(null)}
      />

      <ConfirmModal
        open={deleteModalOpen}
        title="Видалити книгу?"
        description={
          project
            ? `Ви впевнені, що хочете повністю видалити проєкт «${project.title}», усі його частини, розділи та локальні нотатки? Рекомендуємо попередньо створити резервну копію JSON.`
            : ''
        }
        confirmLabel="Видалити книгу"
        onConfirm={() => {
          if (project) onDeleteProject(project.id);
          setDeleteModalOpen(false);
        }}
        onCancel={() => setDeleteModalOpen(false)}
      />

      <ConfirmModal
        open={Boolean(pendingZipRestore)}
        title="Відновити проєкт із ZIP-архіву?"
        danger={false}
        confirmLabel="Відновити з ZIP"
        description={
          pendingZipRestore ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">Книга:</span>
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                    «{pendingZipRestore.manifest.project_title}»
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">
                    Дата архіву:
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {formatDateShortUk(pendingZipRestore.manifest.exported_at)}{' '}
                    о{' '}
                    {formatTimeShortUk(pendingZipRestore.manifest.exported_at)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-[var(--gold-divider)] flex items-center gap-2 text-xs text-[var(--gold-primary)]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Цілісність підтверджено (CRC-32 + SHA-256)</span>
                </div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {pendingZipRestore.manifest.counts.chapters}{' '}
                  {pluralizeUk(
                    pendingZipRestore.manifest.counts.chapters,
                    'розділ',
                    'розділи',
                    'розділів'
                  )}{' '}
                  • {pendingZipRestore.manifest.counts.entities}{' '}
                  {pluralizeUk(
                    pendingZipRestore.manifest.counts.entities,
                    'сутність',
                    'сутності',
                    'сутностей'
                  )}{' '}
                  • {pendingZipRestore.manifest.counts.relations}{' '}
                  {pluralizeUk(
                    pendingZipRestore.manifest.counts.relations,
                    "зв'язок",
                    "зв'язки",
                    "зв'язків"
                  )}
                </div>
              </div>

              {projects.some(
                (p) => p.id === pendingZipRestore.snapshot.project.id
              ) && (
                <div className="p-3 rounded-md bg-[var(--danger-bg)] border border-[var(--danger-border)] flex items-start gap-2.5 text-xs text-[var(--danger-text)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    У робочому просторі вже існує книга з таким ID («
                    {
                      projects.find(
                        (p) => p.id === pendingZipRestore.snapshot.project.id
                      )?.title
                    }
                    »). Підтвердження перезапише її дані версією з цього
                    ZIP-архіву.
                  </span>
                </div>
              )}
            </div>
          ) : (
            ''
          )
        }
        onConfirm={() => {
          if (pendingZipRestore) {
            void onRestoreZipSnapshot(pendingZipRestore.snapshot);
          }
          setPendingZipRestore(null);
        }}
        onCancel={() => setPendingZipRestore(null)}
      />

      <ChangelogModal
        open={changelogModalOpen}
        title={project ? `Журнал змін: ${project.title}` : 'Журнал змін проєкту'}
        entries={changelog}
        schema={worldSchema}
        entities={worldEntities}
        chaptersMeta={chaptersMeta}
        onRollback={onRollbackChangelog}
        onClose={() => setChangelogModalOpen(false)}
      />
    </div>
  );
}
