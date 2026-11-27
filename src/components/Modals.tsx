import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, FileText } from 'lucide-react';
import { OrnateCard } from './OrnateCard';
import { CustomSelect } from './CustomSelect';
import type { Part } from '../types/models';
import {
  parseMarkdownImport,
  pluralizeUk,
  type ParsedMdChapter,
  type ParsedMdImport,
} from '../utils/textMetrics';
import { useI18n } from '../i18n/I18nContext';

interface ModalShellProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ModalShell({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalShellProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidthClass}`}>
        <OrnateCard contentClassName="p-6">
          <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-[var(--gold-divider)]">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] tracking-wide">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('modal.closeAria')}
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {children}
        </OrnateCard>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { t } = useI18n();
  const resolvedConfirmLabel = confirmLabel ?? t('modal.delete');

  return (
    <ModalShell open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <div className="text-sm leading-relaxed text-[var(--text-secondary)] mb-6 whitespace-pre-line">
        {description}
      </div>
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
        >
          {t('modal.cancel')}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            danger
              ? 'bg-[var(--danger-bg)] border border-[var(--danger-border)] text-[var(--danger-text)] hover:brightness-110'
              : 'bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)]'
          }`}
        >
          {resolvedConfirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

interface InputModalProps {
  open: boolean;
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  submitLabel?: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}

export function InputModal({
  open,
  title,
  label,
  initialValue = '',
  placeholder = '',
  submitLabel,
  onSubmit,
  onClose,
}: InputModalProps) {
  const { t } = useI18n();
  const resolvedSubmitLabel = submitLabel ?? t('modal.save');
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    }
  }, [open, initialValue]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  return (
    <ModalShell open={open} title={title} onClose={onClose} maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            {label}
          </label>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
          />
        </div>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
          >
            {t('modal.cancel')}
          </button>
          <button
            type="submit"
            disabled={!value.trim()}
            className="px-5 py-2 text-sm font-medium rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] disabled:opacity-45 transition-opacity whitespace-nowrap"
          >
            {resolvedSubmitLabel}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { title: string; author: string; description: string }) => void;
}

export function CreateProjectModal({
  open,
  onClose,
  onCreate,
}: CreateProjectModalProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setAuthor('');
      setDescription('');
      setTimeout(() => titleRef.current?.focus(), 20);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      author: author.trim(),
      description: description.trim(),
    });
  };

  return (
    <ModalShell open={open} title={t('modal.createBookTitle')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            {t('modal.bookTitleLabel')}
          </label>
          <input
            ref={titleRef}
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('modal.bookTitlePlaceholder')}
            className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            {t('modal.bookAuthorLabel')}
          </label>
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder={t('modal.bookAuthorPlaceholder')}
            className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            {t('modal.bookDescLabel')}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('modal.bookDescPlaceholder')}
            className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold-primary)] resize-none"
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
          >
            {t('modal.cancel')}
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="px-5 py-2 text-sm font-medium rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] disabled:opacity-45 transition-opacity whitespace-nowrap"
          >
            {t('modal.createBookSubmit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface MoveChapterModalProps {
  open: boolean;
  chapterTitle: string;
  currentPartId: string;
  parts: Part[];
  onMove: (targetPartId: string) => void;
  onClose: () => void;
}

export function MoveChapterModal({
  open,
  chapterTitle,
  currentPartId,
  parts,
  onMove,
  onClose,
}: MoveChapterModalProps) {
  const { t } = useI18n();
  const [selectedPartId, setSelectedPartId] = useState(currentPartId);

  useEffect(() => {
    if (open) setSelectedPartId(currentPartId);
  }, [open, currentPartId]);

  return (
    <ModalShell
      open={open}
      title={t('modal.moveChapterTitle')}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <p className="text-sm text-[var(--text-secondary)] mb-4">
        {t('modal.moveChapterPromptPrefix')}{' '}
        <span className="text-[var(--text-primary)] font-medium">
          «{chapterTitle}»
        </span>
        :
      </p>
      <div className="space-y-2 mb-6 max-h-60 overflow-y-auto">
        {parts.map((part) => (
          <label
            key={part.id}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-md border cursor-pointer transition-colors ${
              selectedPartId === part.id
                ? 'bg-[var(--bg-active)] border-[var(--gold-primary)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <input
              type="radio"
              name="target-part"
              value={part.id}
              checked={selectedPartId === part.id}
              onChange={() => setSelectedPartId(part.id)}
              className="accent-[var(--gold-primary)]"
            />
            <span className="text-sm truncate">{part.title}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          {t('modal.cancel')}
        </button>
        <button
          type="button"
          disabled={!selectedPartId || selectedPartId === currentPartId}
          onClick={() => onMove(selectedPartId)}
          className="px-5 py-2 text-sm font-medium rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] disabled:opacity-45 transition-opacity"
        >
          {t('modal.moveChapterSubmit')}
        </button>
      </div>
    </ModalShell>
  );
}

interface MdImportModalProps {
  open: boolean;
  parts: Part[];
  createNewBookMode?: boolean;
  onClose: () => void;
  onImport: (payload: {
    fileName: string;
    chapters: ParsedMdChapter[];
    targetPartId: string | 'new';
    newBookTitle?: string;
  }) => void;
}

export function MdImportModal({
  open,
  parts,
  createNewBookMode = false,
  onClose,
  onImport,
}: MdImportModalProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedMdImport | null>(null);
  const [splitMode, setSplitMode] = useState<'split' | 'single'>('split');
  const [targetPartId, setTargetPartId] = useState<string | 'new'>('new');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFileName('');
      setParsed(null);
      setSplitMode('split');
      setTargetPartId(parts[0]?.id ?? 'new');
      setNewBookTitle('');
      setError(null);
    }
  }, [open, parts]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      setError(t('modal.mdImportErrExt'));
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) {
        setError(t('modal.mdImportErrEmpty'));
        return;
      }
      const result = parseMarkdownImport(text, file.name);
      setFileName(file.name);
      setParsed(result);
      setSplitMode(result.hasH2Headings ? 'split' : 'single');
      if (createNewBookMode) {
        setNewBookTitle(
          file.name.replace(/\.(md|markdown|txt)$/i, '').trim() ||
            t('modal.mdImportFallbackNewBook')
        );
      }
    } catch {
      setError(t('modal.mdImportErrRead'));
    }
  };

  const selectedChapters = parsed
    ? splitMode === 'split' && parsed.hasH2Headings
      ? parsed.splitChapters
      : [parsed.singleChapter]
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed || selectedChapters.length === 0) return;
    if (createNewBookMode && !newBookTitle.trim()) return;

    onImport({
      fileName,
      chapters: selectedChapters,
      targetPartId: createNewBookMode ? 'new' : targetPartId,
      newBookTitle: createNewBookMode ? newBookTitle.trim() : undefined,
    });
  };

  return (
    <ModalShell
      open={open}
      title={
        createNewBookMode
          ? t('modal.mdImportNewBookTitle')
          : t('modal.mdImportIntoBookTitle')
      }
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex flex-col items-center justify-center gap-2 py-6 px-4 rounded-lg border border-dashed border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] transition-colors text-center"
          >
            {fileName ? (
              <>
                <FileText className="w-6 h-6 text-[var(--gold-primary)]" />
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {fileName}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {t('modal.mdImportChangeFile')}
                </span>
              </>
            ) : (
              <>
                <Upload className="w-6 h-6 text-[var(--gold-primary)]" />
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {t('modal.mdImportPickFile')}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {t('modal.mdImportPickHint')}
                </span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-md bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs text-[var(--danger-text)]">
            {error}
          </div>
        )}

        {parsed && (
          <div className="space-y-4">
            {createNewBookMode && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                  {t('modal.mdImportNewBookTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={newBookTitle}
                  onChange={(e) => setNewBookTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-primary)]"
                />
              </div>
            )}

            {parsed.hasH2Headings ? (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  {t('modal.mdImportFoundH2Prefix')}{' '}
                  <code className="font-code text-[var(--gold-primary)]">## </code>:
                </div>
                <label
                  className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                    splitMode === 'split'
                      ? 'bg-[var(--bg-active)] border-[var(--gold-primary)]'
                      : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="md-split-mode"
                    checked={splitMode === 'split'}
                    onChange={() => setSplitMode('split')}
                    className="mt-0.5 accent-[var(--gold-primary)]"
                  />
                  <div>
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      {t('modal.mdImportSplitAuto', {
                        count: parsed.splitChapters.length,
                        unit: pluralizeUk(
                          parsed.splitChapters.length,
                          t('unit.chapter.one'),
                          t('unit.chapter.few'),
                          t('unit.chapter.many')
                        ),
                      })}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      {t('modal.mdImportSplitAutoHint')}
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                    splitMode === 'single'
                      ? 'bg-[var(--bg-active)] border-[var(--gold-primary)]'
                      : 'bg-[var(--bg-inset)] border-[var(--gold-border-soft)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="md-split-mode"
                    checked={splitMode === 'single'}
                    onChange={() => setSplitMode('single')}
                    className="mt-0.5 accent-[var(--gold-primary)]"
                  />
                  <div>
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      {t('modal.mdImportSingle')}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      {t('modal.mdImportSingleHint', {
                        title: parsed.singleChapter.title,
                      })}
                    </div>
                  </div>
                </label>
              </div>
            ) : (
              <div className="px-3.5 py-2.5 rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] text-xs text-[var(--text-secondary)]">
                {t('modal.mdImportNoH2Prefix')}{' '}
                <code className="font-code text-[var(--gold-primary)]">## </code>{' '}
                {t('modal.mdImportNoH2Mid')}{' '}
                <strong className="text-[var(--text-primary)]">
                  {parsed.singleChapter.title}
                </strong>
                .
              </div>
            )}

            {!createNewBookMode && (
              <div>
                <label
                  htmlFor="md-import-target-part"
                  className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
                >
                  {t('modal.mdImportTargetPartLabel')}
                </label>
                <CustomSelect
                  id="md-import-target-part"
                  value={targetPartId}
                  ariaLabel={t('modal.mdImportTargetPartLabel')}
                  options={[
                    ...parts.map((part) => ({
                      value: part.id,
                      label: part.title,
                    })),
                    { value: 'new', label: t('modal.mdImportCreateNewPart') },
                  ]}
                  onChange={setTargetPartId}
                />
              </div>
            )}

            {selectedChapters.length > 1 && (
              <div className="max-h-36 overflow-y-auto rounded-md bg-[var(--bg-inset)] border border-[var(--gold-border-soft)] p-3">
                <div className="text-xs text-[var(--text-muted)] mb-1.5">
                  {t('modal.mdImportPreviewChapters')}
                </div>
                <ol className="space-y-1 text-xs text-[var(--text-secondary)] list-decimal list-inside">
                  {selectedChapters.map((ch, idx) => (
                    <li key={`${ch.title}-${idx}`} className="truncate">
                      {ch.title}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
          >
            {t('modal.cancel')}
          </button>
          <button
            type="submit"
            disabled={!parsed || (createNewBookMode && !newBookTitle.trim())}
            className="px-5 py-2 text-sm font-medium rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] disabled:opacity-45 transition-opacity whitespace-nowrap"
          >
            {t('modal.mdImportSubmit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
