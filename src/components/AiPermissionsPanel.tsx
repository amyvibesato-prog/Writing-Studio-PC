import React from 'react';
import { RotateCcw, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  normalizeAiPermissions,
  type AiProjectPermissions,
  type WorldSchema,
} from '../types/models';
import { formatDateShortUk, formatTimeShortUk } from '../utils/textMetrics';
import { OrnateCard } from './OrnateCard';
import {
  getLocalizedCategoryDefLabel,
  useI18n,
} from '../i18n/I18nContext';

interface AiPermissionsPanelProps {
  permissions?: AiProjectPermissions;
  worldSchema: WorldSchema;
  onUpdatePermissions: (
    next: AiProjectPermissions,
    actionLabel?: string
  ) => void | Promise<void>;
}

interface PermissionToggleRowProps {
  id: string;
  checked: boolean;
  title: string;
  description: string;
  onChange: (checked: boolean) => void;
}

function PermissionToggleRow({
  id,
  checked,
  title,
  description,
  onChange,
}: PermissionToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5 border-b border-[var(--gold-divider)]/60 last:border-b-0">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="text-sm font-medium text-[var(--text-primary)] cursor-pointer block"
        >
          {title}
        </label>
        <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold-primary)] ${
          checked
            ? 'bg-[var(--gold-primary)] border-[var(--gold-primary)]'
            : 'bg-[var(--bg-inset)] border-[var(--gold-border)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
            checked
              ? 'translate-x-5.5 bg-[var(--cta-text)]'
              : 'translate-x-1 bg-[var(--text-muted)]'
          }`}
        />
      </button>
    </div>
  );
}

export function AiPermissionsPanel({
  permissions,
  worldSchema,
  onUpdatePermissions,
}: AiPermissionsPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const current = normalizeAiPermissions(permissions);
  const activeCategories = worldSchema.categories
    .filter((c) => !c.archived)
    .sort((a, b) => a.order - b.order);

  const anyEnabled =
    current.allowCreateEntities ||
    current.allowUpdateEntities ||
    current.allowCreateRelations ||
    current.allowUpdateRelations;

  const isDefaultState =
    !anyEnabled &&
    current.allowedEntityCategories.length === 0 &&
    current.source === 'DEFAULT';

  const handleToggleField = (
    key:
      | 'allowCreateEntities'
      | 'allowUpdateEntities'
      | 'allowCreateRelations'
      | 'allowUpdateRelations',
    nextVal: boolean
  ) => {
    const updated: AiProjectPermissions = {
      ...current,
      [key]: nextVal,
      source: 'USER',
      updatedAt: new Date().toISOString(),
    };
    void onUpdatePermissions(
      updated,
      isEn
        ? 'Updated AI permission settings'
        : 'Оновлено налаштування дозволів ШІ'
    );
  };

  const handleToggleCategory = (code: string) => {
    const exists = current.allowedEntityCategories.includes(code);
    const nextCategories = exists
      ? current.allowedEntityCategories.filter((c) => c !== code)
      : [...current.allowedEntityCategories, code];
    const updated: AiProjectPermissions = {
      ...current,
      allowedEntityCategories: nextCategories,
      source: 'USER',
      updatedAt: new Date().toISOString(),
    };
    void onUpdatePermissions(
      updated,
      isEn
        ? 'Updated allowed AI categories'
        : 'Оновлено дозволені категорії ШІ'
    );
  };

  const handleClearCategoryRestriction = () => {
    if (current.allowedEntityCategories.length === 0) return;
    const updated: AiProjectPermissions = {
      ...current,
      allowedEntityCategories: [],
      source: 'USER',
      updatedAt: new Date().toISOString(),
    };
    void onUpdatePermissions(
      updated,
      isEn
        ? 'Cleared category restrictions for AI permissions'
        : 'Знято обмеження категорій для дозволів ШІ'
    );
  };

  const handleResetSafe = () => {
    const updated: AiProjectPermissions = {
      allowCreateEntities: false,
      allowUpdateEntities: false,
      allowCreateRelations: false,
      allowUpdateRelations: false,
      allowedEntityCategories: [],
      source: 'DEFAULT',
      updatedAt: new Date().toISOString(),
    };
    void onUpdatePermissions(
      updated,
      isEn
        ? 'Reset AI permissions to safe defaults'
        : 'Скинуто дозволи ШІ до безпечних значень за замовчуванням'
    );
  };

  return (
    <div className="space-y-6">
      <OrnateCard as="section" contentClassName="p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[var(--gold-divider)]">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[var(--bg-inset)] border border-[var(--gold-border)] flex items-center justify-center shrink-0 mt-0.5">
              {anyEnabled ? (
                <ShieldCheck className="w-5 h-5 text-[var(--gold-primary)]" />
              ) : (
                <Shield className="w-5 h-5 text-[var(--gold-primary)]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  {isEn
                    ? 'Project AI Permission Policy'
                    : 'Політика дозволів ШІ для проєкту'}
                </h2>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium border ${
                    current.source === 'USER'
                      ? 'border-[var(--gold-border)] bg-[var(--bg-active)] text-[var(--gold-primary)]'
                      : 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
                  }`}
                >
                  {current.source === 'USER'
                    ? isEn
                      ? 'Configured by author'
                      : 'Налаштовано автором'
                    : isEn
                    ? 'Default'
                    : 'За замовчуванням'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1.5">
                {isEn ? 'Last updated:' : 'Останнє оновлення:'}{' '}
                <span className="tabular-nums text-[var(--text-secondary)]">
                  {formatDateShortUk(current.updatedAt, lang)},{' '}
                  {formatTimeShortUk(current.updatedAt, lang)}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetSafe}
            disabled={isDefaultState}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-45 disabled:pointer-events-none transition-colors shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--gold-primary)]" />
            <span>{isEn ? 'Reset to safe defaults' : 'Скинути до безпечних'}</span>
          </button>
        </div>

        {/* Security & Protocol Note */}
        <div className="mt-5 p-3.5 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[var(--gold-primary)] shrink-0 mt-0.5" />
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {isEn ? (
              <>
                All permissions are off by default for maximum manuscript and
                encyclopedia protection. The policy is included in every{' '}
                <code className="font-code text-[var(--gold-primary)]">
                  v2.0
                </code>{' '}
                package, and an external AI JSON file{' '}
                <strong>can never</strong> expand or override these rights on
                its own or silently alter fields with{' '}
                <code className="font-code text-[var(--gold-primary)]">
                  USER
                </code>{' '}
                provenance.
              </>
            ) : (
              <>
                Усі дозволи типово вимкнено для максимального захисту рукопису та енциклопедії.
                Політика передається у кожному пакеті{' '}
                <code className="font-code text-[var(--gold-primary)]">v2.0</code>, а зовнішній
                AI JSON-файл <strong>ніколи не може</strong> самостійно розширювати чи
                перевизначати ці права або мовчки змінювати поля з походженням{' '}
                <code className="font-code text-[var(--gold-primary)]">USER</code>.
              </>
            )}
          </p>
        </div>

        {/* 4 Independent Toggles */}
        <div className="mt-5">
          <PermissionToggleRow
            id="perm-create-entities"
            checked={current.allowCreateEntities}
            title={
              isEn
                ? 'Allow AI to create new entities'
                : 'Дозволити ШІ створювати нові сутності'
            }
            description={
              isEn
                ? 'Allows proposing new world cards (characters, locations, artifacts, etc.) for author review.'
                : 'Дозволяє пропонувати нові картки світу (персонажів, локації, предмети тощо) на розгляд автора.'
            }
            onChange={(val) => handleToggleField('allowCreateEntities', val)}
          />
          <PermissionToggleRow
            id="perm-update-entities"
            checked={current.allowUpdateEntities}
            title={
              isEn
                ? 'Allow AI to update entity fields (excluding author USER fields)'
                : 'Дозволити ШІ оновлювати поля сутностей (окрім полів автора USER)'
            }
            description={
              isEn
                ? 'Allows proposing additions for empty or non-author fields of existing entities. Fields marked as "Author" remain protected.'
                : 'Дозволяє пропонувати доповнення для порожніх або неавторських полів наявних сутностей. Поля з позначкою «Автор» залишаються захищеними.'
            }
            onChange={(val) => handleToggleField('allowUpdateEntities', val)}
          />
          <PermissionToggleRow
            id="perm-create-relations"
            checked={current.allowCreateRelations}
            title={
              isEn
                ? 'Allow AI to create relationships'
                : 'Дозволити ШІ створювати зв’язки'
            }
            description={
              isEn
                ? 'Allows proposing new relationships between world entities linked to chapter quotes.'
                : 'Дозволяє пропонувати нові зв’язки між сутностями світу з прив’язкою до цитат із розділів.'
            }
            onChange={(val) => handleToggleField('allowCreateRelations', val)}
          />
          <PermissionToggleRow
            id="perm-update-relations"
            checked={current.allowUpdateRelations}
            title={
              isEn
                ? 'Allow AI to update relationships'
                : 'Дозволити ШІ оновлювати зв’язки'
            }
            description={
              isEn
                ? 'Allows proposing refinements to descriptions, sources, or history stages for existing relationships.'
                : 'Дозволяє пропонувати уточнення описів, джерел або етапів історії для наявних зв’язків.'
            }
            onChange={(val) => handleToggleField('allowUpdateRelations', val)}
          />
        </div>
      </OrnateCard>

      {/* Optional Category Scope Restriction */}
      <OrnateCard as="section" contentClassName="p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {isEn
                ? 'Entity Category Restrictions'
                : 'Обмеження за категоріями сутностей'}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {current.allowedEntityCategories.length === 0
                ? isEn
                  ? 'No restrictions set: allowed operations apply to all active categories.'
                  : 'Обмежень не задано: дозволені операції поширюються на всі активні категорії.'
                : isEn
                ? `Restricted to ${current.allowedEntityCategories.length} categories — other categories will be blocked for AI proposals.`
                : `Обмежено ${current.allowedEntityCategories.length} категоріями — інші категорії будуть заблоковані для пропозицій ШІ.`}
            </p>
          </div>
          {current.allowedEntityCategories.length > 0 && (
            <button
              type="button"
              onClick={handleClearCategoryRestriction}
              className="h-8 px-3 rounded-md border border-[var(--gold-border-soft)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              {isEn ? 'All categories (unrestricted)' : 'Усі категорії (без обмежень)'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {activeCategories.map((cat) => {
            const selected = current.allowedEntityCategories.includes(cat.code);
            return (
              <button
                key={cat.code}
                type="button"
                onClick={() => handleToggleCategory(cat.code)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                  selected
                    ? 'border-[var(--gold-primary)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'border-[var(--gold-border-soft)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--gold-border)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    selected
                      ? 'bg-[var(--gold-primary)]'
                      : 'bg-[var(--text-muted)]/40'
                  }`}
                />
                <span>{getLocalizedCategoryDefLabel(cat, lang)}</span>
              </button>
            );
          })}
        </div>
      </OrnateCard>
    </div>
  );
}
