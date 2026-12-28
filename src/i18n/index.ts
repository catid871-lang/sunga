import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { loadSavedLanguageRaw, saveLanguage } from '../utils/settingsPreferences';
import {
  formatCurrencyCDF,
  formatDateLocale,
  formatNumberLocale,
  formatRelativeTimeLocale,
  formatTimeLocale,
} from './formatters';
import {
  getLanguageMeta,
  LanguageMeta,
  normalizeLanguageCode,
  SUNGA_LANGUAGES,
} from './languages';
import { fr } from './locales/fr';
import { kg } from './locales/kg';
import { ln } from './locales/ln';
import { lua } from './locales/lua';
import { sw } from './locales/sw';
import { en } from './locales/en';
import { de, es, it, nl, pt } from './locales/intlEuropeA';
import { bn, hi, ja, ko, zhHans } from './locales/intlAsia';
import { ar, id, ru, tr, ur } from './locales/intlRtlAndEast';
import { el, fil, pl, ro } from './locales/intlEuropeB';
import { enExt, frExt, kgExt, lnExt, luaExt, swExt } from './locales/extCongoleseEn';
import { deExt, esExt, itExt, nlExt, ptExt, trExt } from './locales/extIntlA';
import { bnExt, filExt, hiExt, idExt, jaExt, koExt, zhHansExt } from './locales/extIntlB';
import { arExt, elExt, plExt, roExt, ruExt, urExt } from './locales/extIntlC';
import { SungaBaseTranslations, SungaTranslations, SungaUiExtension } from './types';

export * from './languages';
export * from './types';
export * from './formatters';

function composeLocale(
  base: SungaBaseTranslations,
  ext: SungaUiExtension,
): SungaTranslations {
  return { ...base, ...ext };
}

export const SUNGA_TRANSLATION_RESOURCES: Record<string, SungaTranslations> = {
  fr: composeLocale(fr, frExt),
  ln: composeLocale(ln, lnExt),
  kg: composeLocale(kg, kgExt),
  sw: composeLocale(sw, swExt),
  lua: composeLocale(lua, luaExt),
  en: composeLocale(en, enExt),
  es: composeLocale(es, esExt),
  de: composeLocale(de, deExt),
  pt: composeLocale(pt, ptExt),
  it: composeLocale(it, itExt),
  nl: composeLocale(nl, nlExt),
  'zh-Hans': composeLocale(zhHans, zhHansExt),
  ja: composeLocale(ja, jaExt),
  ko: composeLocale(ko, koExt),
  hi: composeLocale(hi, hiExt),
  bn: composeLocale(bn, bnExt),
  ur: composeLocale(ur, urExt),
  ar: composeLocale(ar, arExt),
  tr: composeLocale(tr, trExt),
  ru: composeLocale(ru, ruExt),
  id: composeLocale(id, idExt),
  fil: composeLocale(fil, filExt),
  ro: composeLocale(ro, roExt),
  pl: composeLocale(pl, plExt),
  el: composeLocale(el, elExt),
};

export interface SetLanguageOptions {
  /**
   * Utilisé lors de l'hydratation depuis Supabase afin d'éviter un UPDATE redondant.
   */
  skipRemoteSync?: boolean;
}

export interface LanguageSyncOutcome {
  savedLocally: boolean;
  syncedToServer: boolean;
  error?: string;
}

export type RemoteLanguageSyncHandler = (
  code: string,
) => void | LanguageSyncOutcome | Promise<void | LanguageSyncOutcome>;

interface I18nContextValue {
  language: string;
  meta: LanguageMeta;
  t: SungaTranslations;
  setLanguage: (
    code: string,
    options?: SetLanguageOptions,
  ) => Promise<LanguageSyncOutcome>;
  registerRemoteSyncHandler: (handler: RemoteLanguageSyncHandler | null) => void;
  languages: readonly LanguageMeta[];
  isRTL: boolean;
  formatDate: (input: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (input: Date | string | number) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number) => string;
  formatRelativeTime: (input: Date | string | number, nowMs?: number) => string;
}

const DEFAULT_FR = SUNGA_TRANSLATION_RESOURCES.fr;

const I18nContext = createContext<I18nContextValue>({
  language: 'fr',
  meta: getLanguageMeta('fr'),
  t: DEFAULT_FR,
  setLanguage: async () => ({ savedLocally: false, syncedToServer: false }),
  registerRemoteSyncHandler: () => {},
  languages: SUNGA_LANGUAGES,
  isRTL: false,
  formatDate: (input, options) => formatDateLocale(input, 'fr', options),
  formatTime: (input) => formatTimeLocale(input, 'fr'),
  formatNumber: (value, options) => formatNumberLocale(value, 'fr', options),
  formatCurrency: (amount) => formatCurrencyCDF(amount, 'fr'),
  formatRelativeTime: (input, nowMs) => formatRelativeTimeLocale(input, 'fr', nowMs),
});

function detectInitialLanguage(): string {
  if (typeof navigator !== 'undefined' && navigator.language) {
    const normalized = normalizeLanguageCode(navigator.language);
    if (SUNGA_TRANSLATION_RESOURCES[normalized]) {
      return normalized;
    }
  }
  return 'fr';
}

export const SungaI18nProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<string>('fr');
  const remoteSyncRef = useRef<RemoteLanguageSyncHandler | null>(null);

  useEffect(() => {
    let mounted = true;
    loadSavedLanguageRaw().then((saved) => {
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
    return SUNGA_TRANSLATION_RESOURCES[language] || DEFAULT_FR;
  }, [language]);

  const registerRemoteSyncHandler = useCallback(
    (handler: RemoteLanguageSyncHandler | null) => {
      remoteSyncRef.current = handler;
    },
    [],
  );

  const changeLanguage = useCallback(
    async (
      nextCode: string,
      options?: SetLanguageOptions,
    ): Promise<LanguageSyncOutcome> => {
      const normalized = SUNGA_TRANSLATION_RESOURCES[nextCode]
        ? nextCode
        : normalizeLanguageCode(nextCode);
      if (!SUNGA_TRANSLATION_RESOURCES[normalized]) {
        console.warn(`[i18n] Langue non supportée: ${nextCode}`);
        return {
          savedLocally: false,
          syncedToServer: false,
          error: 'unsupported_language',
        };
      }
      setLanguageState(normalized);
      await saveLanguage(normalized);
      if (!options?.skipRemoteSync && remoteSyncRef.current) {
        try {
          const remoteResult = await remoteSyncRef.current(normalized);
          if (remoteResult && typeof remoteResult === 'object') {
            return {
              savedLocally: true,
              syncedToServer: Boolean(remoteResult.syncedToServer),
              error: remoteResult.error,
            };
          }
        } catch (err) {
          return {
            savedLocally: true,
            syncedToServer: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }
      return { savedLocally: true, syncedToServer: false };
    },
    [],
  );

  const isRTL = meta.isRTL;

  // Appliquer immédiatement la direction et la langue sur la racine HTML
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
      document.documentElement.lang = language;
      document.documentElement.dataset.sungaLang = language;
    }
  }, [isRTL, language]);

  const formatDate = useCallback(
    (input: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatDateLocale(input, language, options),
    [language],
  );
  const formatTime = useCallback(
    (input: Date | string | number) => formatTimeLocale(input, language),
    [language],
  );
  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      formatNumberLocale(value, language, options),
    [language],
  );
  const formatCurrency = useCallback(
    (amount: number) => formatCurrencyCDF(amount, language),
    [language],
  );
  const formatRelativeTime = useCallback(
    (input: Date | string | number, nowMs?: number) =>
      formatRelativeTimeLocale(input, language, nowMs),
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      meta,
      t,
      setLanguage: changeLanguage,
      registerRemoteSyncHandler,
      languages: SUNGA_LANGUAGES,
      isRTL,
      formatDate,
      formatTime,
      formatNumber,
      formatCurrency,
      formatRelativeTime,
    }),
    [
      language,
      meta,
      t,
      changeLanguage,
      registerRemoteSyncHandler,
      isRTL,
      formatDate,
      formatTime,
      formatNumber,
      formatCurrency,
      formatRelativeTime,
    ],
  );

  return React.createElement(I18nContext.Provider, { value }, children);
};

export function useSungaI18n(): I18nContextValue {
  return useContext(I18nContext);
}
