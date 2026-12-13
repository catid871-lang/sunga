import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { loadSavedLanguage, saveLanguage } from '../utils/settingsPreferences';
import { getLanguageMeta, LanguageMeta, SUNGA_LANGUAGES } from './languages';
import { fr } from './locales/fr';
import { kg } from './locales/kg';
import { ln } from './locales/ln';
import { lua } from './locales/lua';
import { sw } from './locales/sw';
import { en } from './locales/en';
import {
  ar,
  bn,
  de,
  el,
  es,
  fil,
  hi,
  id,
  it,
  ja,
  ko,
  nl,
  pl,
  pt,
  ro,
  ru,
  tr,
  ur,
  zhHans,
} from './locales/otherLocales';
import { SungaTranslations } from './types';

export * from './languages';
export * from './types';

export const SUNGA_TRANSLATION_RESOURCES: Record<string, SungaTranslations> = {
  fr,
  ln,
  kg,
  sw,
  lua,
  en,
  es,
  de,
  pt,
  it,
  nl,
  'zh-Hans': zhHans,
  ja,
  ko,
  hi,
  bn,
  ur,
  ar,
  tr,
  ru,
  id,
  fil,
  ro,
  pl,
  el,
};

interface I18nContextValue {
  language: string;
  meta: LanguageMeta;
  t: SungaTranslations;
  setLanguage: (code: string) => Promise<void>;
  languages: readonly LanguageMeta[];
  isRTL: boolean;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'fr',
  meta: getLanguageMeta('fr'),
  t: fr,
  setLanguage: async () => {},
  languages: SUNGA_LANGUAGES,
  isRTL: false,
});

function detectInitialLanguage(): string {
  if (typeof navigator !== 'undefined' && navigator.language) {
    const raw = navigator.language.toLowerCase();
    for (const l of SUNGA_LANGUAGES) {
      if (raw.startsWith(l.code.toLowerCase())) {
        return l.code;
      }
    }
  }
  return 'fr';
}

export const SungaI18nProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<string>('fr');

  useEffect(() => {
    let mounted = true;
    loadSavedLanguage().then((saved) => {
      if (!mounted) return;
      if (saved && SUNGA_TRANSLATION_RESOURCES[saved]) {
        setLanguageState(saved);
      } else {
        const detected = detectInitialLanguage();
        setLanguageState(detected);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const meta = useMemo(() => getLanguageMeta(language), [language]);

  const t = useMemo(() => {
    return SUNGA_TRANSLATION_RESOURCES[language] || fr;
  }, [language]);

  const changeLanguage = async (nextCode: string) => {
    if (!SUNGA_TRANSLATION_RESOURCES[nextCode]) {
      console.warn(`[i18n] Langue non supportée: ${nextCode}`);
      return;
    }
    setLanguageState(nextCode);
    await saveLanguage(nextCode);
  };

  const isRTL = meta.isRTL;

  // Appliquer la direction du document html si sur le web
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
      document.documentElement.lang = language;
    }
  }, [isRTL, language]);

  return React.createElement(
    I18nContext.Provider,
    {
      value: {
        language,
        meta,
        t,
        setLanguage: changeLanguage,
        languages: SUNGA_LANGUAGES,
        isRTL,
      },
    },
    children,
  );
};

export function useSungaI18n(): I18nContextValue {
  return useContext(I18nContext);
}
