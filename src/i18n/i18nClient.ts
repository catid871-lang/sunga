import i18next, { i18n as I18nextInstance, Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  isSupportedLanguageCode,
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
import {
  enExt,
  frExt,
  kgExt,
  lnExt,
  luaExt,
  swExt,
} from './locales/extCongoleseEn';
import {
  deExt,
  esExt,
  itExt,
  nlExt,
  ptExt,
  trExt,
} from './locales/extIntlA';
import {
  bnExt,
  filExt,
  hiExt,
  idExt,
  jaExt,
  koExt,
  zhHansExt,
} from './locales/extIntlB';
import {
  arExt,
  elExt,
  plExt,
  roExt,
  ruExt,
  urExt,
} from './locales/extIntlC';
import {
  enExtraFallback,
  enV1Fallback,
  frExtraFallback,
  frV1Fallback,
} from './locales/v1ExtraFallback';
import {
  SungaBaseTranslations,
  SungaExtraDomains,
  SungaTranslations,
  SungaUiExtension,
  SungaV1Domains,
} from './types';

export const SUNGA_PREF_LANGUAGE_KEY = '@sunga_pref_language';

function composeLocale(
  base: SungaBaseTranslations,
  ext: SungaUiExtension,
  v1: SungaV1Domains,
  extra: SungaExtraDomains,
): SungaTranslations {
  return {
    ...base,
    ...ext,
    ...v1,
    ...extra,
    common: { ...base.common, ...v1.commonV1 },
    auth: { ...base.auth, ...v1.authV1 },
    missions: { ...ext.missions, ...v1.missionsV1 },
    chat: { ...base.chat, ...v1.chatV1 },
    notifications: { ...base.notifications, ...v1.notificationsV1 },
    settings: { ...base.settings, ...v1.settingsV1 },
    profile: { ...base.profile, ...v1.profileV1 },
  };
}

export const SUNGA_TRANSLATION_RESOURCES: Record<string, SungaTranslations> = {
  fr: composeLocale(fr, frExt, frV1Fallback, frExtraFallback),
  ln: composeLocale(ln, lnExt, frV1Fallback, frExtraFallback),
  kg: composeLocale(kg, kgExt, frV1Fallback, frExtraFallback),
  sw: composeLocale(sw, swExt, frV1Fallback, frExtraFallback),
  lua: composeLocale(lua, luaExt, frV1Fallback, frExtraFallback),
  en: composeLocale(en, enExt, enV1Fallback, enExtraFallback),
  es: composeLocale(es, esExt, enV1Fallback, enExtraFallback),
  de: composeLocale(de, deExt, enV1Fallback, enExtraFallback),
  pt: composeLocale(pt, ptExt, enV1Fallback, enExtraFallback),
  it: composeLocale(it, itExt, enV1Fallback, enExtraFallback),
  nl: composeLocale(nl, nlExt, enV1Fallback, enExtraFallback),
  'zh-Hans': composeLocale(zhHans, zhHansExt, enV1Fallback, enExtraFallback),
  ja: composeLocale(ja, jaExt, enV1Fallback, enExtraFallback),
  ko: composeLocale(ko, koExt, enV1Fallback, enExtraFallback),
  hi: composeLocale(hi, hiExt, enV1Fallback, enExtraFallback),
  bn: composeLocale(bn, bnExt, enV1Fallback, enExtraFallback),
  ur: composeLocale(ur, urExt, enV1Fallback, enExtraFallback),
  ar: composeLocale(ar, arExt, enV1Fallback, enExtraFallback),
  tr: composeLocale(tr, trExt, enV1Fallback, enExtraFallback),
  ru: composeLocale(ru, ruExt, enV1Fallback, enExtraFallback),
  id: composeLocale(id, idExt, enV1Fallback, enExtraFallback),
  fil: composeLocale(fil, filExt, enV1Fallback, enExtraFallback),
  ro: composeLocale(ro, roExt, enV1Fallback, enExtraFallback),
  pl: composeLocale(pl, plExt, enV1Fallback, enExtraFallback),
  el: composeLocale(el, elExt, enV1Fallback, enExtraFallback),
};

export const SUNGA_I18N_NAMESPACES = [
  'translation',
  'common',
  'nav',
  'auth',
  'home',
  'search',
  'client',
  'provider',
  'missions',
  'services',
  'chat',
  'notifications',
  'payments',
  'settings',
  'profile',
  'sunga_one',
  's1',
  'discovery',
  'errors',
  'validation',
  'onboarding',
  'live',
  'appearance',
  'languageScreen',
  'report',
  'about',
  'support',
  'ui',
  'spaces',
  'guard',
  'video',
  'authExtra',
  'onboardingExtra',
  'settingsExtra',
  'notificationsExtra',
  'supportExtra',
  'aboutExtra',
  'providerExtra',
  'validationExtra',
  'systemStates',
] as const;

export function readSavedLanguageSync(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SUNGA_PREF_LANGUAGE_KEY);
      if (raw && raw.trim().length > 0) {
        const normalized = normalizeLanguageCode(raw.trim());
        if (isSupportedLanguageCode(normalized) && SUNGA_TRANSLATION_RESOURCES[normalized]) {
          return normalized;
        }
      }
    }
  } catch {
    // Stockage local indisponible
  }
  return null;
}

export function detectBrowserLanguage(browserLang?: string | null): string | null {
  const raw =
    browserLang !== undefined
      ? browserLang
      : typeof window !== 'undefined' && typeof navigator !== 'undefined'
        ? navigator.language
        : null;
  if (!raw || raw.trim().length === 0) return null;
  const normalized = normalizeLanguageCode(raw);
  return SUNGA_TRANSLATION_RESOURCES[normalized] ? normalized : null;
}

export interface LanguagePriorityInput {
  accountPreferredLanguage?: string | null;
  savedLocalLanguage?: string | null;
  browserLanguage?: string | null;
}

/**
 * Priorité stricte de persistance SUNGA :
 * 1. Préférence du compte utilisateur authentifié (profiles.preferred_language)
 * 2. Préférence locale enregistrée (@sunga_pref_language)
 * 3. Langue du navigateur uniquement si aucun choix explicite n'a été enregistré
 * 4. Français ('fr') par défaut
 */
export function resolveInitialLanguage(input?: LanguagePriorityInput): string {
  const accountRaw = input?.accountPreferredLanguage;
  if (accountRaw && accountRaw.trim().length > 0) {
    const normalized = normalizeLanguageCode(accountRaw);
    if (isSupportedLanguageCode(normalized) && SUNGA_TRANSLATION_RESOURCES[normalized]) {
      return normalized;
    }
  }

  const localRaw =
    input?.savedLocalLanguage !== undefined
      ? input.savedLocalLanguage
      : readSavedLanguageSync();
  if (localRaw && localRaw.trim().length > 0) {
    const normalized = normalizeLanguageCode(localRaw);
    if (isSupportedLanguageCode(normalized) && SUNGA_TRANSLATION_RESOURCES[normalized]) {
      return normalized;
    }
  }

  const browserDetected = detectBrowserLanguage(input?.browserLanguage);
  if (browserDetected) {
    return browserDetected;
  }

  return 'fr';
}

function buildI18nextResources(): Resource {
  const resources: Resource = {};
  for (const meta of SUNGA_LANGUAGES) {
    const pack = SUNGA_TRANSLATION_RESOURCES[meta.code];
    resources[meta.code] = {
      translation: pack as unknown as Record<string, unknown>,
      common: pack.common as unknown as Record<string, unknown>,
      nav: pack.nav as unknown as Record<string, unknown>,
      auth: pack.auth as unknown as Record<string, unknown>,
      home: pack.home as unknown as Record<string, unknown>,
      search: pack.search as unknown as Record<string, unknown>,
      client: pack.client as unknown as Record<string, unknown>,
      provider: pack.provider as unknown as Record<string, unknown>,
      missions: pack.missions as unknown as Record<string, unknown>,
      services: pack.services as unknown as Record<string, unknown>,
      chat: pack.chat as unknown as Record<string, unknown>,
      notifications: pack.notifications as unknown as Record<string, unknown>,
      payments: pack.payments as unknown as Record<string, unknown>,
      settings: pack.settings as unknown as Record<string, unknown>,
      profile: pack.profile as unknown as Record<string, unknown>,
      sunga_one: pack.sunga_one as unknown as Record<string, unknown>,
      s1: pack.s1 as unknown as Record<string, unknown>,
      discovery: pack.discovery as unknown as Record<string, unknown>,
      errors: pack.errors as unknown as Record<string, unknown>,
      validation: pack.validation as unknown as Record<string, unknown>,
      onboarding: pack.onboarding as unknown as Record<string, unknown>,
      live: pack.live as unknown as Record<string, unknown>,
      appearance: pack.appearance as unknown as Record<string, unknown>,
      languageScreen: pack.languageScreen as unknown as Record<string, unknown>,
      report: pack.report as unknown as Record<string, unknown>,
      about: pack.about as unknown as Record<string, unknown>,
      support: pack.support as unknown as Record<string, unknown>,
      ui: pack.ui as unknown as Record<string, unknown>,
      spaces: pack.spaces as unknown as Record<string, unknown>,
      guard: pack.guard as unknown as Record<string, unknown>,
      video: pack.video as unknown as Record<string, unknown>,
      authExtra: pack.authExtra as unknown as Record<string, unknown>,
      onboardingExtra: pack.onboardingExtra as unknown as Record<string, unknown>,
      settingsExtra: pack.settingsExtra as unknown as Record<string, unknown>,
      notificationsExtra: pack.notificationsExtra as unknown as Record<string, unknown>,
      supportExtra: pack.supportExtra as unknown as Record<string, unknown>,
      aboutExtra: pack.aboutExtra as unknown as Record<string, unknown>,
      providerExtra: pack.providerExtra as unknown as Record<string, unknown>,
      validationExtra: pack.validationExtra as unknown as Record<string, unknown>,
      systemStates: pack.systemStates as unknown as Record<string, unknown>,
    };
  }
  return resources;
}

const INITIAL_ACTIVE_LANGUAGE = resolveInitialLanguage();

export const sungaI18n: I18nextInstance = i18next.createInstance();

void sungaI18n.use(initReactI18next).init({
  resources: buildI18nextResources(),
  lng: INITIAL_ACTIVE_LANGUAGE,
  fallbackLng: 'fr',
  supportedLngs: SUNGA_LANGUAGES.map((l) => l.code),
  ns: [...SUNGA_I18N_NAMESPACES],
  defaultNS: 'translation',
  keySeparator: '.',
  nsSeparator: ':',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

let activeSungaLanguage = INITIAL_ACTIVE_LANGUAGE;

sungaI18n.on('languageChanged', (lng: string) => {
  const normalized = normalizeLanguageCode(lng);
  if (SUNGA_TRANSLATION_RESOURCES[normalized]) {
    activeSungaLanguage = normalized;
  }
});

export function getActiveSungaLanguage(): string {
  return activeSungaLanguage;
}

export function setActiveSungaLanguage(langCode: string): string {
  const normalized = SUNGA_TRANSLATION_RESOURCES[langCode]
    ? langCode
    : normalizeLanguageCode(langCode);
  const resolved = SUNGA_TRANSLATION_RESOURCES[normalized] ? normalized : 'fr';
  activeSungaLanguage = resolved;
  if (sungaI18n.language !== resolved) {
    void sungaI18n.changeLanguage(resolved);
  }
  return resolved;
}

export function getSungaTranslations(langCode?: string | null): SungaTranslations {
  const code = langCode
    ? SUNGA_TRANSLATION_RESOURCES[langCode]
      ? langCode
      : normalizeLanguageCode(langCode)
    : activeSungaLanguage;
  return SUNGA_TRANSLATION_RESOURCES[code] ?? SUNGA_TRANSLATION_RESOURCES.fr;
}

export function translateSunga(
  key: string,
  vars?: Record<string, string | number>,
  langCode?: string | null,
): string {
  const resolved = langCode
    ? SUNGA_TRANSLATION_RESOURCES[langCode]
      ? langCode
      : normalizeLanguageCode(langCode)
    : activeSungaLanguage;
  const lng = SUNGA_TRANSLATION_RESOURCES[resolved] ? resolved : 'fr';
  return String(
    sungaI18n.t(key, {
      ...(vars ?? {}),
      lng,
    }),
  );
}
