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
  SUNGA_TRANSLATION_RESOURCES,
  getActiveSungaLanguage,
  setActiveSungaLanguage,
  getSungaTranslations,
  translateSunga,
} from './i18nClient';
import { SUNGA_LANGUAGES, LanguageMeta, getLanguageMeta, normalizeLanguageCode } from './languages';
import { SungaTranslations } from './types';
import {
  formatCurrencyCDF,
  formatDateLocale,
  formatNumberLocale,
  formatRelativeTimeLocale,
  formatTimeLocale,
} from './formatters';

export * from './i18nClient';
export * from './languages';
export * from './types';
export * from './formatters';
export * from './errorNormalizer';
export * from './locales/pulseNotif25';
export * from './locales/systemStates25';
export * from './locales/uiChrome25';
export * from './locales/cayoAi25';
export * from './locales/cayoAiCenter25';
export * from './locales/chatSearchProfile25';

export interface SetLanguageOptions {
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

export const SungaI18nProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<string>(() => getActiveSungaLanguage());
  const remoteSyncRef = useRef<RemoteLanguageSyncHandler | null>(null);

  useEffect(() => {
    let mounted = true;
    loadSavedLanguageRaw().then((saved) => {
      if (!mounted) return;
      if (saved) {
        const resolved = setActiveSungaLanguage(saved);
        setLanguageState(resolved);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const meta = useMemo(() => getLanguageMeta(language), [language]);
  const t = useMemo(() => getSungaTranslations(language), [language]);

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
      const resolved = setActiveSungaLanguage(nextCode);
      setLanguageState(resolved);
      await saveLanguage(resolved);
      if (!options?.skipRemoteSync && remoteSyncRef.current) {
        try {
          const remoteResult = await remoteSyncRef.current(resolved);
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
