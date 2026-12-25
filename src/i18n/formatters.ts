import { normalizeLanguageCode } from './languages';

/**
 * Correspondance BCP-47 pour Intl.DateTimeFormat, Intl.NumberFormat et Intl.RelativeTimeFormat
 * couvrant les 25 langues de SUNGA (avec repli propre si le moteur JS ne connaît pas une locale).
 */
const INTL_LOCALE_BY_LANG: Readonly<Record<string, string>> = {
  fr: 'fr-CD',
  ln: 'ln-CD',
  kg: 'fr-CD',
  sw: 'sw-CD',
  lua: 'fr-CD',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  pt: 'pt-PT',
  it: 'it-IT',
  nl: 'nl-NL',
  'zh-Hans': 'zh-Hans',
  ja: 'ja-JP',
  ko: 'ko-KR',
  hi: 'hi-IN',
  bn: 'bn-BD',
  ur: 'ur-PK',
  ar: 'ar-SA',
  tr: 'tr-TR',
  ru: 'ru-RU',
  id: 'id-ID',
  fil: 'fil-PH',
  ro: 'ro-RO',
  pl: 'pl-PL',
  el: 'el-GR',
};

export function getIntlLocale(language: string | null | undefined): string {
  const code = normalizeLanguageCode(language);
  return INTL_LOCALE_BY_LANG[code] ?? 'fr-FR';
}

export function formatDateLocale(
  input: Date | string | number,
  language: string | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const locale = getIntlLocale(language);
  const fmtOptions: Intl.DateTimeFormatOptions = options ?? {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  };
  try {
    return new Intl.DateTimeFormat(locale, fmtOptions).format(date);
  } catch {
    return new Intl.DateTimeFormat('fr-FR', fmtOptions).format(date);
  }
}

export function formatTimeLocale(
  input: Date | string | number,
  language: string | null | undefined,
): string {
  return formatDateLocale(input, language, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatNumberLocale(
  value: number,
  language: string | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return '0';
  const locale = getIntlLocale(language);
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return new Intl.NumberFormat('fr-FR', options).format(value);
  }
}

export function formatCurrencyCDF(
  amount: number,
  language: string | null | undefined,
): string {
  const formatted = formatNumberLocale(Math.round(amount), language);
  return `${formatted} FC`;
}

export function formatRelativeTimeLocale(
  input: Date | string | number,
  language: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((date.getTime() - nowMs) / 1000);
  const absSec = Math.abs(diffSec);
  const locale = getIntlLocale(language);

  let value: number;
  let unit: Intl.RelativeTimeFormatUnit;
  if (absSec < 60) {
    value = 0;
    unit = 'second';
  } else if (absSec < 3600) {
    value = Math.round(diffSec / 60);
    unit = 'minute';
  } else if (absSec < 86400) {
    value = Math.round(diffSec / 3600);
    unit = 'hour';
  } else if (absSec < 604800) {
    value = Math.round(diffSec / 86400);
    unit = 'day';
  } else {
    return formatDateLocale(date, language);
  }

  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    return rtf.format(value, unit);
  } catch {
    return formatDateLocale(date, language);
  }
}
