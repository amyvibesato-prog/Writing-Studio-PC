import React from 'react';
import type { ProvenanceStatus } from '../types/models';
import {
  useI18n,
  getLocalizedProvenanceLabel,
  getLocalizedProvenanceTooltip,
} from '../i18n/I18nContext';

interface ProvenanceBadgeProps {
  status?: ProvenanceStatus;
  /**
   * 'field' — quiet compact dot next to form field labels (reveals text on non-USER or hover).
   * 'inline' — calm dot + quiet label for cards and history entries.
   */
  variant?: 'field' | 'inline';
  /** When provided, clicking toggles USER <-> UNVERIFIED for author verification tracking. */
  onToggle?: () => void;
  className?: string;
}

const DOT_BG_CLASS: Record<ProvenanceStatus, string> = {
  USER: 'bg-[#9E7C44] dark:bg-[#C9A66B]',
  AI_IMPORTED: 'bg-[#497387] dark:bg-[#6B93A6]',
  SYSTEM: 'bg-[#7C6E5B] dark:bg-[#9A8D7A]',
  PENDING: 'bg-[#AD7726] dark:bg-[#D49B4B]',
  UNVERIFIED: 'bg-[#A95244] dark:bg-[#C46D5E]',
};

const TEXT_COLOR_CLASS: Record<ProvenanceStatus, string> = {
  USER: 'text-[#8C6F41] dark:text-[#C9A66B]',
  AI_IMPORTED: 'text-[#3D6578] dark:text-[#82A8BA]',
  SYSTEM: 'text-[#6F6251] dark:text-[#9A8D7A]',
  PENDING: 'text-[#94631A] dark:text-[#DDA95F]',
  UNVERIFIED: 'text-[#964336] dark:text-[#D17F71]',
};

export function ProvenanceBadge({
  status = 'USER',
  variant = 'field',
  onToggle,
  className = '',
}: ProvenanceBadgeProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const label = getLocalizedProvenanceLabel(status, lang);
  const dotClass = DOT_BG_CLASS[status] ?? DOT_BG_CLASS.USER;
  const textClass = TEXT_COLOR_CLASS[status] ?? TEXT_COLOR_CLASS.USER;

  const baseTooltip = `${isEn ? 'Provenance' : 'Походження'}: ${label} (${getLocalizedProvenanceTooltip(status, lang)})`;
  const toggleHint =
    status === 'UNVERIFIED'
      ? isEn
        ? ' · Click to verify as "Author"'
        : ' · Натисніть, щоб підтвердити як «Автор»'
      : isEn
        ? ' · Click to mark as "Unverified"'
        : ' · Натисніть, щоб позначити «Не перевірено»';
  const titleText = onToggle ? `${baseTooltip}${toggleHint}` : baseTooltip;

  // Always show text alongside non-USER status so state is never conveyed by color alone.
  const showLabel = variant === 'inline' || status !== 'USER';

  if (onToggle) {
    return (
      <button
        type="button"
        onClick={onToggle}
        title={titleText}
        aria-label={titleText}
        className={`group/prov inline-flex items-center gap-1.5 rounded px-1 py-0.5 -mx-1 hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--gold-primary)] transition-colors ${className}`}
      >
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 transition-transform group-hover/prov:scale-110 ${dotClass}`}
        />
        {showLabel ? (
          <span
            className={`text-[10px] font-medium normal-case tracking-normal leading-none whitespace-nowrap ${textClass}`}
          >
            {label}
          </span>
        ) : (
          <span
            className={`text-[10px] font-normal normal-case tracking-normal leading-none whitespace-nowrap opacity-0 group-hover/prov:opacity-100 group-focus-visible/prov:opacity-100 transition-opacity ${textClass}`}
          >
            {label}
          </span>
        )}
      </button>
    );
  }

  return (
    <span
      title={titleText}
      aria-label={titleText}
      className={`inline-flex items-center gap-1.5 select-none ${className}`}
    >
      <span
        aria-hidden="true"
        className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`}
      />
      {showLabel && (
        <span
          className={`text-[11px] font-normal normal-case tracking-normal leading-none whitespace-nowrap ${textClass}`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
