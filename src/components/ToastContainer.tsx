import React from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type { ToastNotice } from '../types/models';
import { useI18n } from '../i18n/I18nContext';

interface ToastContainerProps {
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-md w-[calc(100vw-2rem)] pointer-events-none"
      role="region"
      aria-label={isEn ? 'Notifications' : 'Сповіщення'}
    >
      {toasts.map((toast) => {
        const icon =
          toast.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--danger-text)]" />
          ) : toast.kind === 'warning' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--gold-primary)]" />
          ) : toast.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--gold-primary)]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 text-[var(--gold-primary)]" />
          );

        const label =
          toast.kind === 'error'
            ? isEn
              ? 'Error'
              : 'Помилка'
            : toast.kind === 'warning'
              ? isEn
                ? 'Warning'
                : 'Увага'
              : toast.kind === 'success'
                ? isEn
                  ? 'Done'
                  : 'Готово'
                : isEn
                  ? 'Info'
                  : 'Інформація';

        return (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--gold-border)] shadow-xl text-sm text-[var(--text-primary)]"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-[var(--gold-primary)] mb-0.5">
                {label}
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] break-words">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={isEn ? 'Close notification' : 'Закрити сповіщення'}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
