import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import type { InterfaceLanguage } from '../types/models';
import { uk, type TranslationDictionary, type TranslationKey } from './uk';
import { en } from './en';

const DICTIONARIES: Record<InterfaceLanguage, TranslationDictionary> = {
  uk,
  en,
};

export interface I18nContextValue {
  lang: InterfaceLanguage;
  isEn: boolean;
  t: (
    key: TranslationKey,
    vars?: Record<string, string | number>
  ) => string;
}

function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, token: string) => {
    const val = vars[token];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'uk',
  isEn: false,
  t: (key, vars) => interpolate(uk[key] ?? key, vars),
});

interface I18nProviderProps {
  language?: InterfaceLanguage;
  children: React.ReactNode;
}

export function I18nProvider({ language = 'uk', children }: I18nProviderProps) {
  const lang: InterfaceLanguage = language === 'en' ? 'en' : 'uk';

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>): string => {
      const dict = DICTIONARIES[lang] ?? uk;
      const raw = dict[key] ?? uk[key] ?? key;
      return interpolate(raw, vars);
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      t,
    }),
    [lang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export type { TranslationKey, TranslationDictionary };
export * from './taxonomy';
