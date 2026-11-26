import React from 'react';

interface IconProps {
  className?: string;
}

export function OverviewIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.5" y="4" width="7" height="16" rx="1.5" />
      <rect x="13.5" y="4" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="6.5" rx="1.5" />
    </svg>
  );
}

export function QuillIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.2 3.8C15.5 4.2 10.6 7.4 7.7 12.2L6.2 15.8L9.8 14.3C14.6 11.4 17.8 6.5 20.2 3.8Z" />
      <path d="M6.2 15.8L3.5 20.5" />
      <path d="M16.5 7.5L8.2 14.8" />
      <path d="M12.2 6.8L10.7 10.2" />
      <path d="M16.2 10.6L12.8 11.8" />
      <path d="M4.2 19.8H9.5" strokeOpacity="0.65" />
    </svg>
  );
}

export function OpenBookIcon({ className = 'w-8 h-8' }: IconProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 9.5C14.5 7.6 9.5 7.3 5 8.5V26.5C9.5 25.3 14.5 25.7 18 28C21.5 25.7 26.5 25.3 31 26.5V8.5C26.5 7.3 21.5 7.6 18 9.5Z" />
      <path d="M18 9.5V28" />
      <path d="M8.2 12.5H14.5" strokeOpacity="0.8" />
      <path d="M8.2 16H14.5" strokeOpacity="0.8" />
      <path d="M8.2 19.5H13.2" strokeOpacity="0.8" />
      <path d="M21.5 12.5H27.8" strokeOpacity="0.8" />
      <path d="M21.5 16H27.8" strokeOpacity="0.8" />
      <path d="M21.5 19.5H26.2" strokeOpacity="0.8" />
      <path d="M18 28L16 30.2M18 28L20 30.2" strokeOpacity="0.7" />
    </svg>
  );
}

export function ArmillaryGlobeIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="11" r="6.5" />
      <ellipse cx="12" cy="11" rx="2.8" ry="6.5" />
      <path d="M5.8 11H18.2" />
      <path d="M7.2 7.6C9.5 8.6 14.5 8.6 16.8 7.6" strokeOpacity="0.75" />
      <path d="M7.2 14.4C9.5 13.4 14.5 13.4 16.8 14.4" strokeOpacity="0.75" />
      <path d="M17.2 5.2A8.8 8.8 0 0 1 6.8 16.8" />
      <path d="M12 17.6V21" />
      <path d="M8.5 21H15.5" />
    </svg>
  );
}

export function InterlockingRingsIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9.2" cy="13.2" r="4.8" />
      <circle cx="14.8" cy="10.8" r="4.8" />
      <path d="M11.6 9.3A4.8 4.8 0 0 1 13.8 12.2" strokeOpacity="0.45" />
    </svg>
  );
}

export function BrainIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9.5 5.2C7.4 5.2 5.8 6.8 5.8 8.8C4.4 9.5 3.6 11 4 12.6C4.3 13.9 5.3 14.8 6.5 15.1C6.5 16.9 7.9 18.4 9.7 18.4C10.9 18.4 11.8 17.8 12 17.2" />
      <path d="M14.5 5.2C16.6 5.2 18.2 6.8 18.2 8.8C19.6 9.5 20.4 11 20 12.6C19.7 13.9 18.7 14.8 17.5 15.1C17.5 16.9 16.1 18.4 14.3 18.4C13.1 18.4 12.2 17.8 12 17.2" />
      <path d="M12 5.4V17.6" />
      <path d="M8.5 9.2C9.5 9.2 10.2 10 10.2 11" />
      <path d="M15.5 9.2C14.5 9.2 13.8 10 13.8 11" />
      <path d="M8.2 13.5C9.2 13.5 10 14.1 10.4 14.9" />
      <path d="M15.8 13.5C14.8 13.5 14 14.1 13.6 14.9" />
    </svg>
  );
}

export function GearIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function AlertTriangleIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10.4 4.2L2.8 17.5C2.1 18.7 3 20.2 4.4 20.2H19.6C21 20.2 21.9 18.7 21.2 17.5L13.6 4.2C12.9 3 11.1 3 10.4 4.2Z" />
      <path d="M12 9.2V13.8" />
      <circle cx="12" cy="16.8" r="0.6" fill="currentColor" />
    </svg>
  );
}

/**
 * Magnifying glass accented with a delicate 4-point star (✦) on the top-right/inside the lens
 * to distinguish global book search (🔍✦) from in-chapter search (🔍).
 */
export function GlobalSearchIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Magnifying glass lens & handle */}
      <circle cx="10.5" cy="10.8" r="6.8" />
      <path d="M15.4 15.7L20.5 20.8" strokeWidth="1.85" />
      {/* 4-point star (✦) inside/upper-right of lens */}
      <path
        d="M18.2 2.2L19.1 4.9L21.8 5.8L19.1 6.7L18.2 9.4L17.3 6.7L14.6 5.8L17.3 4.9L18.2 2.2Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        d="M10.5 7.6L11.1 9.8L13.3 10.4L11.1 11L10.5 13.2L9.9 11L7.7 10.4L9.9 9.8L10.5 7.6Z"
        fill="currentColor"
        fillOpacity="0.85"
        stroke="none"
      />
    </svg>
  );
}

// ============================================================================
// World Encyclopedia Category Icons (11 Engraved Antique-Gold Line Icons)
// ============================================================================

export function LoreScrollIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7 4.5H17.5C18.9 4.5 20 5.6 20 7C20 8.4 18.9 9.5 17.5 9.5H16V17.5C16 18.9 14.9 20 13.5 20H6.5C5.1 20 4 18.9 4 17.5C4 16.1 5.1 15 6.5 15H8V7C8 5.6 6.9 4.5 5.5 4.5C4.4 4.5 3.5 5.4 3.5 6.5V8H8" />
      <path d="M10.5 9.5H13.8" strokeOpacity="0.75" />
      <path d="M10.5 12.8H13.8" strokeOpacity="0.75" />
    </svg>
  );
}

export function CharacterBustIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 19.5C5.4 15.8 8.3 13.6 12 13.6C15.7 13.6 18.6 15.8 19 19.5" />
      <path d="M9.5 14.2L12 16.5L14.5 14.2" strokeOpacity="0.7" />
    </svg>
  );
}

export function LocationCompassIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" />
      <polygon points="15.4,8.6 13.4,13.4 8.6,15.4 10.6,10.6" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function ItemRelicIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18.8 4.5L15 5.2L7.5 12.7L11.3 16.5L18.8 9L19.5 5.2Z" />
      <path d="M6.2 11.4L12.6 17.8" />
      <path d="M7.6 16.4L4.5 19.5" />
      <circle cx="4.3" cy="19.7" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function OrganizationCrestIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3.5L19 6.2V11.8C19 16.2 16 19.4 12 20.8C8 19.4 5 16.2 5 11.8V6.2L12 3.5Z" />
      <path d="M12 7.5V16.5" strokeOpacity="0.7" />
      <path d="M8.5 11H15.5" strokeOpacity="0.7" />
    </svg>
  );
}

export function EventHourglassIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6.5 4H17.5" />
      <path d="M6.5 20H17.5" />
      <path d="M8 4V6.5C8 8.8 10 10.6 12 12C10 13.4 8 15.2 8 17.5V20" />
      <path d="M16 4V6.5C16 8.8 14 10.6 12 12C14 13.4 16 15.2 16 17.5V20" />
      <path d="M10.2 17.8H13.8" strokeOpacity="0.75" />
    </svg>
  );
}

export function CreatureFangIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.5 14.5C4.5 9.2 8.2 5.5 13 5.5C16.2 5.5 18.8 7.1 20 9.6L16.5 11.2L19 14.2C17.2 17.2 14.4 18.8 10.8 18.8C7.2 18.8 4.5 17 4.5 14.5Z" />
      <path d="M8.5 5.8L7 3.5" />
      <path d="M12.2 5.4L11.5 3.2" />
      <circle cx="13.8" cy="10.2" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function MagicArcaneIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3.2L14.2 9.8L20.8 12L14.2 14.2L12 20.8L9.8 14.2L3.2 12L9.8 9.8L12 3.2Z" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <path d="M5.5 5.5L7.2 7.2M18.5 5.5L16.8 7.2M5.5 18.5L7.2 16.8M18.5 18.5L16.8 16.8" strokeOpacity="0.6" />
    </svg>
  );
}

export function ReligionSunIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="10.5" r="3.6" />
      <path d="M12 3.5V5M12 16V20.5M9 18.2H15" />
      <path d="M5.2 10.5H6.8M17.2 10.5H18.8M7.2 5.8L8.3 6.9M16.8 5.8L15.7 6.9" strokeOpacity="0.8" />
    </svg>
  );
}

export function PlotThemeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.5 6.5C7 6.5 8.5 9.5 12 9.5C15.5 9.5 17 6.5 19.5 6.5" />
      <path d="M4.5 12C7.5 12 9 14.5 12 14.5C15 14.5 16.5 12 19.5 12" />
      <path d="M4.5 17.5C7.2 17.5 9.2 15.8 12 15.8C14.8 15.8 16.8 17.5 19.5 17.5" strokeOpacity="0.7" />
      <circle cx="12" cy="9.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function WorldConceptIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="9" cy="10" r="4.2" />
      <path d="M12.2 12.8L19.5 20" />
      <path d="M16.5 17L19 14.5" />
      <path d="M14.5 15L16.5 13" />
      <circle cx="9" cy="10" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function WorldCategoryIcon({
  code,
  className = 'w-4 h-4',
}: {
  code: string;
  className?: string;
}) {
  switch (code) {
    case 'LORE':
      return <LoreScrollIcon className={className} />;
    case 'CHARACTER':
      return <CharacterBustIcon className={className} />;
    case 'LOCATION':
      return <LocationCompassIcon className={className} />;
    case 'ITEM':
      return <ItemRelicIcon className={className} />;
    case 'ORGANIZATION':
      return <OrganizationCrestIcon className={className} />;
    case 'EVENT':
      return <EventHourglassIcon className={className} />;
    case 'CREATURE':
      return <CreatureFangIcon className={className} />;
    case 'MAGIC':
      return <MagicArcaneIcon className={className} />;
    case 'RELIGION':
      return <ReligionSunIcon className={className} />;
    case 'PLOT_THEME':
      return <PlotThemeIcon className={className} />;
    case 'WORLD_CONCEPT':
      return <WorldConceptIcon className={className} />;
    default:
      return <ArmillaryGlobeIcon className={className} />;
  }
}

export function OrnamentalDivider({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center gap-3 select-none ${className}`}
      aria-hidden="true"
    >
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--gold-border)] to-[var(--gold-border)]" />
      <svg
        width="18"
        height="12"
        viewBox="0 0 18 12"
        fill="none"
        className="text-[var(--gold-primary)] shrink-0 opacity-85"
      >
        <path
          d="M9 1L13.5 6L9 11L4.5 6L9 1Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <circle cx="9" cy="6" r="1.4" fill="currentColor" />
        <path d="M0 6H3.5M14.5 6H18" stroke="currentColor" strokeWidth="0.9" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[var(--gold-border)] to-[var(--gold-border)]" />
    </div>
  );
}

/**
 * Pure offline CSS + inline SVG atmospheric dark-fantasy header silhouette
 * matching the mood of PC-Dashboard.jpg and PC-Editor.jpg without external CDN images.
 */
export function AtmosphericBannerBg({
  compact = false,
}: {
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        {/* Subtle warm ambient vignette along top bar — zero silhouette behind right-side controls */}
        <div
          className="absolute inset-0 dark:opacity-100 opacity-45"
          style={{
            background:
              'radial-gradient(ellipse 42% 130% at 44% 0%, rgba(196, 152, 86, 0.14) 0%, rgba(120, 88, 48, 0.05) 55%, transparent 80%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Warm brooding amber-cloud radial wash */}
      <div
        className="absolute inset-0 dark:opacity-100 opacity-35"
        style={{
          background:
            'radial-gradient(ellipse 52% 95% at 76% 18%, rgba(201, 158, 92, 0.30) 0%, rgba(128, 92, 48, 0.14) 44%, transparent 76%)',
        }}
      />

      {/* Gothic spires & citadel silhouette (inline SVG, 100% offline) */}
      <svg
        viewBox="0 0 640 220"
        preserveAspectRatio="xMaxYMax slice"
        className="absolute right-0 bottom-0 h-full w-[540px] opacity-20 dark:opacity-55"
      >
        <defs>
          <linearGradient id="citadelFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.9" />
            <stop offset="75%" stopColor="currentColor" stopOpacity="0.65" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="cloudGlow" cx="62%" cy="34%" r="48%">
            <stop offset="0%" stopColor="#D8B376" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#8E6C3E" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#120F0C" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="640" height="220" fill="url(#cloudGlow)" />

        {/* Layered atmospheric clouds */}
        <path
          d="M120 96 C210 62, 310 74, 390 52 C465 32, 540 48, 640 24 L640 165 L120 165 Z"
          fill="#C9A66B"
          fillOpacity="0.06"
        />
        <path
          d="M210 132 C295 95, 385 112, 475 84 C545 64, 595 76, 640 62 L640 200 L210 200 Z"
          fill="#C9A66B"
          fillOpacity="0.05"
        />

        {/* Citadel gothic towers */}
        <g className="text-[#1A140F] dark:text-[#0C0907]" fill="url(#citadelFade)">
          {/* Far left outer spire */}
          <path d="M278 220 L278 144 L286 112 L294 144 L294 220 Z" />
          {/* Left turret */}
          <path d="M312 220 L312 118 L322 72 L332 118 L332 220 Z" />
          {/* Connecting curtain wall */}
          <path d="M292 220 L292 158 L385 150 L385 220 Z" />
          {/* Central cathedral spire */}
          <path d="M366 220 L366 96 L382 22 L398 96 L398 220 Z" />
          <path d="M350 220 L350 128 L358 92 L366 128 L366 220 Z" />
          <path d="M398 220 L398 118 L408 82 L418 118 L418 220 Z" />
          {/* Great hall roofline */}
          <path d="M416 220 L416 142 L456 126 L496 142 L496 220 Z" />
          {/* Right high tower */}
          <path d="M446 220 L446 88 L460 36 L474 88 L474 220 Z" />
          {/* Far right twin spires */}
          <path d="M500 220 L500 112 L512 64 L524 112 L524 220 Z" />
          <path d="M532 220 L532 138 L544 98 L556 138 L556 220 Z" />
          {/* Rampart base */}
          <path d="M230 220 L255 186 L585 180 L618 220 Z" />
        </g>

        {/* Subtle warm amber window pinpoints */}
        <g fill="#E4C183" fillOpacity="0.55">
          <rect x="380" y="106" width="2.5" height="6" rx="1" />
          <rect x="380" y="122" width="2.5" height="6" rx="1" />
          <rect x="459" y="102" width="2.5" height="5.5" rx="1" />
          <rect x="511" y="128" width="2" height="5" rx="1" />
          <rect x="321" y="132" width="2" height="5" rx="1" />
        </g>
      </svg>

      {/* Bottom and left fade into canvas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, transparent 22%, var(--bg-canvas) 100%), linear-gradient(90deg, var(--bg-canvas) 0%, transparent 45%)',
        }}
      />
    </div>
  );
}
