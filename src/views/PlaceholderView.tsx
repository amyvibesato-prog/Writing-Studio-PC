import React from 'react';
import { ArrowLeft, FileUp } from 'lucide-react';
import type { ActiveScreen } from '../types/models';
import {
  ArmillaryGlobeIcon,
  BrainIcon,
  InterlockingRingsIcon,
  OrnamentalDivider,
} from '../components/Icons';
import { OrnateCard } from '../components/OrnateCard';

interface PlaceholderViewProps {
  screen: 'world' | 'relations' | 'analysis';
  onNavigate: (screen: ActiveScreen) => void;
  onOpenMdImport?: () => void;
}

const PLACEHOLDER_META: Record<
  PlaceholderViewProps['screen'],
  {
    title: string;
    stageLabel: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  world: {
    title: 'Світ',
    stageLabel: 'Заплановано для Етапу 2',
    description:
      'Тут буде розташована офлайн-енциклопедія світу з 11 категоріями сутностей (персонажі, локації, артефакти, події тощо). На Етапі 1 цей розділ є заглушкою.',
    icon: ArmillaryGlobeIcon,
  },
  relations: {
    title: "Зв'язки",
    stageLabel: 'Заплановано для Етапу 3',
    description:
      'Тут буде редактор зв’язків між сутностями світу та подіями рукопису. На Етапі 1 цей розділ є заглушкою.',
    icon: InterlockingRingsIcon,
  },
  analysis: {
    title: 'Аналіз AI',
    stageLabel: 'Заплановано для Етапу 5',
    description:
      'Офлайн-експорт та імпорт пакетів за протоколом AI JSON v2.0 і звіти про суперечності заплановано для Етапу 5. Жодних зовнішніх AI API цей застосунок не використовує.',
    icon: BrainIcon,
  },
};

export function PlaceholderView({
  screen,
  onNavigate,
  onOpenMdImport,
}: PlaceholderViewProps) {
  const meta = PLACEHOLDER_META[screen];
  const Icon = meta.icon;

  if (screen === 'analysis') {
    return (
      <div className="flex-1 h-full overflow-y-auto bg-[var(--bg-canvas)] px-8 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <header className="pb-4 border-b border-[var(--gold-divider)]">
            <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)] tracking-wide">
              Аналіз AI
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Імпорт тексту рукопису та майбутні інструменти офлайн-аналізу
            </p>
          </header>

          {/* .md Manuscript Import Card */}
          <OrnateCard as="section" contentClassName="p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center shrink-0 mt-0.5">
                  <FileUp className="w-5 h-5 text-[var(--gold-primary)]" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    Імпорт рукопису (.md)
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    Завантажте локальний файл Markdown у кодуванні UTF-8. Якщо у файлі є заголовки{' '}
                    <code className="font-code text-[var(--gold-primary)]">## </code>,
                    ви зможете автоматично розділити текст на окремі розділи або імпортувати його як один розділ.
                  </p>
                </div>
              </div>

              {onOpenMdImport && (
                <button
                  type="button"
                  onClick={onOpenMdImport}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] text-sm font-medium hover:brightness-105 transition-all shrink-0 whitespace-nowrap shadow-sm"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Імпорт .md</span>
                </button>
              )}
            </div>
          </OrnateCard>

          {/* Stage 5 Placeholder Card */}
          <OrnateCard as="section" contentClassName="px-8 py-9 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
              <Icon className="w-7 h-7 text-[var(--gold-primary)]" />
            </div>
            <div className="text-xs font-medium text-[var(--gold-primary)] tracking-wide">
              {meta.stageLabel}
            </div>
            <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)] mt-1.5">
              Протокол AI JSON v2.0 та звіти
            </h2>
            <OrnamentalDivider className="w-40 mx-auto my-5" />
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-lg mx-auto mb-7">
              {meta.description}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>До огляду</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('manuscript')}
                className="px-5 py-2 text-sm font-medium rounded-md border border-[var(--gold-border)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors whitespace-nowrap"
              >
                Перейти до рукопису
              </button>
            </div>
          </OrnateCard>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 h-full flex items-center justify-center p-8 bg-[var(--bg-canvas)] overflow-y-auto">
      <div className="w-full max-w-xl">
        <OrnateCard contentClassName="px-8 py-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center mb-4">
            <Icon className="w-7 h-7 text-[var(--gold-primary)]" />
          </div>
          <div className="text-xs font-medium text-[var(--gold-primary)] tracking-wide">
            {meta.stageLabel}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)] mt-1.5">
            {meta.title}
          </h1>
          <OrnamentalDivider className="w-40 mx-auto my-5" />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-md mx-auto mb-7">
            {meta.description}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-md border border-[var(--gold-border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>До огляду</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('manuscript')}
              className="px-5 py-2 text-sm font-medium rounded-md bg-gradient-to-b from-[var(--cta-bg-from)] to-[var(--cta-bg-to)] text-[var(--cta-text)] hover:brightness-105 transition-all whitespace-nowrap"
            >
              Перейти до рукопису
            </button>
          </div>
        </OrnateCard>
      </div>
    </div>
  );
}
