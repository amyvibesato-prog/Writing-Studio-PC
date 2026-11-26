import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FolderOpen,
  HardDrive,
  History,
  Keyboard,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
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
  type StorageMode,
  type WorldEntity,
  type WorldSchema,
} from '../types/models';
import { OrnateCard } from '../components/OrnateCard';
import { ConfirmModal } from '../components/Modals';
import { ChangelogModal } from '../components/ChangelogModal';
import { checkFileSystemSupport } from '../storage/FileSystemAdapter';
import {
  areHotkeysEqual,
  captureHotkeyFromEvent,
  formatHotkeyLabel,
  normalizeEditorHotkeys,
} from '../utils/hotkeyUtils';
import { pluralizeUk } from '../utils/textMetrics';

interface SettingsViewProps {
  project: BookProject | null;
  settings: EditorSettings;
  storageMode: StorageMode;
  storageLabel: string;
  folderName?: string;
  changelog: ChangelogEntry[];
  worldSchema: WorldSchema;
  worldEntities: WorldEntity[];
  chaptersMeta: ChapterMeta[];
  onRollbackChangelog: (entryId: string) => Promise<boolean> | void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
  onNotifyWarning?: (message: string) => void;
  onConnectLocalFolder: () => void;
  onSwitchToIndexedDb: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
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
  settings,
  storageMode,
  storageLabel,
  folderName,
  changelog,
  worldSchema,
  worldEntities,
  chaptersMeta,
  onRollbackChangelog,
  onUpdateSettings,
  onNotifyWarning,
  onConnectLocalFolder,
  onSwitchToIndexedDb,
  onExportJson,
  onImportJson,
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
  const hotkeysSectionRef = useRef<HTMLDivElement>(null);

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
                  Ширина колонки
                </label>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {settings.maxWidth} px
                </span>
              </div>
              <input
                id="setting-max-width"
                type="range"
                min={640}
                max={920}
                step={20}
                value={settings.maxWidth}
                onChange={(e) =>
                  onUpdateSettings({ maxWidth: Number(e.target.value) })
                }
                className="w-full accent-[var(--gold-primary)]"
              />
            </div>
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

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={!project}
              onClick={onExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 disabled:opacity-45 transition-all whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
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
      </div>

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
