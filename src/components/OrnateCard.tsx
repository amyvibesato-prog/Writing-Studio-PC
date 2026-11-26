import React from 'react';

interface OrnateCardProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  onClick?: () => void;
  interactive?: boolean;
  as?: 'div' | 'section' | 'article';
}

function CornerFlourish({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const transforms: Record<typeof position, string> = {
    tl: 'top-1 left-1',
    tr: 'top-1 right-1 -scale-x-100',
    bl: 'bottom-1 left-1 -scale-y-100',
    br: 'bottom-1 right-1 -scale-x-100 -scale-y-100',
  };

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute ${transforms[position]} text-[var(--gold-primary)] opacity-75`}
    >
      <path
        d="M1.5 14V5.8C1.5 3.4 3.4 1.5 5.8 1.5H14"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M4.2 10.5V6.6C4.2 5.3 5.3 4.2 6.6 4.2H10.5"
        stroke="currentColor"
        strokeWidth="0.85"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      <circle cx="2.8" cy="2.8" r="1.05" fill="currentColor" fillOpacity="0.8" />
    </svg>
  );
}

export function OrnateCard({
  children,
  className = '',
  contentClassName = '',
  onClick,
  interactive = false,
  as = 'div',
}: OrnateCardProps) {
  const isClickable = Boolean(onClick) || interactive;

  const baseClasses = [
    'relative rounded-[10px] bg-[var(--bg-surface)]',
    'border border-[var(--gold-border)]',
    'shadow-[var(--shadow-card)]',
    'transition-[border-color,background-color,transform] duration-150',
    isClickable
      ? 'cursor-pointer hover:border-[var(--gold-primary)] hover:bg-[var(--bg-surface-elevated)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold-primary)]'
      : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${baseClasses} w-full text-left`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[4px] rounded-[7px] border border-[var(--gold-border-soft)]"
        />
        <CornerFlourish position="tl" />
        <CornerFlourish position="tr" />
        <CornerFlourish position="bl" />
        <CornerFlourish position="br" />
        <div className={`relative z-10 ${contentClassName}`}>{children}</div>
      </button>
    );
  }

  const Tag = as;
  return (
    <Tag className={baseClasses}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4px] rounded-[7px] border border-[var(--gold-border-soft)]"
      />
      <CornerFlourish position="tl" />
      <CornerFlourish position="tr" />
      <CornerFlourish position="bl" />
      <CornerFlourish position="br" />
      <div className={`relative z-10 ${contentClassName}`}>{children}</div>
    </Tag>
  );
}
