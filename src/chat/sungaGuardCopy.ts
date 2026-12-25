import { normalizeLanguageCode } from '../i18n/languages';
import { frExt, enExt, lnExt, kgExt, swExt, luaExt } from '../i18n/locales/extCongoleseEn';
import { esExt, deExt, ptExt, itExt, nlExt, trExt } from '../i18n/locales/extIntlA';
import { zhHansExt, jaExt, koExt, hiExt, bnExt, idExt, filExt } from '../i18n/locales/extIntlB';
import { urExt, arExt, ruExt, roExt, plExt, elExt } from '../i18n/locales/extIntlC';
import { SungaUiExtension } from '../i18n/types';
import { getSuspensionRemainingMs } from './sungaGuard';

export interface GuardUserCopy {
  blockedLines: readonly [string, string, string];
  warningLines: readonly [string, string];
  suspendedLine1: string;
  suspendedWithDuration: (duration: string) => string;
  suspendedFallback: string;
  networkError: string;
  composerSuspendedPlaceholder: string;
  closeNoticeLabel: string;
  oneHour: string;
  soon: string;
  hours: (n: number) => string;
  minutes: (n: number) => string;
  days: (n: number) => string;
  hoursAndMinutes: (h: number, m: number) => string;
  daysAndHours: (d: number, h: number) => string;
}

const GUARD_EXT_BY_LANG: Readonly<Record<string, SungaUiExtension['guard']>> = {
  fr: frExt.guard,
  en: enExt.guard,
  ln: lnExt.guard,
  kg: kgExt.guard,
  sw: swExt.guard,
  lua: luaExt.guard,
  es: esExt.guard,
  de: deExt.guard,
  pt: ptExt.guard,
  it: itExt.guard,
  nl: nlExt.guard,
  'zh-Hans': zhHansExt.guard,
  ja: jaExt.guard,
  ko: koExt.guard,
  hi: hiExt.guard,
  bn: bnExt.guard,
  ur: urExt.guard,
  ar: arExt.guard,
  tr: trExt.guard,
  ru: ruExt.guard,
  id: idExt.guard,
  fil: filExt.guard,
  ro: roExt.guard,
  pl: plExt.guard,
  el: elExt.guard,
};

function toGuardUserCopy(g: SungaUiExtension['guard']): GuardUserCopy {
  return {
    blockedLines: [g.blockedLine1, g.blockedLine2, g.blockedLine3],
    warningLines: [g.warningLine1, g.warningLine2],
    suspendedLine1: g.suspendedLine1,
    suspendedWithDuration: (duration) =>
      g.suspendedWithDuration.replace('{duration}', duration),
    suspendedFallback: g.suspendedFallback,
    networkError: g.networkError,
    composerSuspendedPlaceholder: g.composerSuspendedPlaceholder,
    closeNoticeLabel: g.closeNoticeLabel,
    oneHour: g.oneHour,
    soon: g.soon,
    hours: (n) => (n === 1 ? g.hourOne : g.hourMany.replace('{n}', String(n))),
    minutes: (n) => (n === 1 ? g.minuteOne : g.minuteMany.replace('{n}', String(n))),
    days: (n) => (n === 1 ? g.dayOne : g.dayMany.replace('{n}', String(n))),
    hoursAndMinutes: (h, m) =>
      g.hoursAndMinutes.replace('{h}', String(h)).replace('{m}', String(m)),
    daysAndHours: (d, h) =>
      g.daysAndHours.replace('{d}', String(d)).replace('{h}', String(h)),
  };
}

export function getGuardCopy(language?: string | null): GuardUserCopy {
  const code = normalizeLanguageCode(language ?? 'fr');
  const g = GUARD_EXT_BY_LANG[code] ?? GUARD_EXT_BY_LANG.fr;
  return toGuardUserCopy(g);
}

/**
 * Formate de façon humaine et naturelle la durée réelle de suspension fournie par Supabase.
 * Ne fabrique JAMAIS de durée fictive : retourne `null` si la date est absente ou invalide.
 */
export function formatHumanSuspensionDuration(
  suspendedUntil: string | null | undefined,
  language?: string | null,
  nowMs: number = Date.now(),
): string | null {
  if (!suspendedUntil) return null;
  const targetMs = Date.parse(suspendedUntil);
  if (!Number.isFinite(targetMs)) return null;
  const remainingMs = getSuspensionRemainingMs(suspendedUntil, nowMs);
  const copy = getGuardCopy(language);
  if (remainingMs <= 0) return null;

  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));

  // Fenêtre naturelle autour d'une heure (55 à 65 min) -> "une heure"
  if (totalMinutes >= 55 && totalMinutes <= 65) {
    return copy.oneHour;
  }

  if (totalMinutes < 2) {
    return copy.soon;
  }

  if (totalMinutes < 60) {
    return copy.minutes(totalMinutes);
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;

  if (totalHours < 24) {
    if (remMinutes === 0) return copy.hours(totalHours);
    return copy.hoursAndMinutes(totalHours, remMinutes);
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (remHours === 0) return copy.days(days);
  return copy.daysAndHours(days, remHours);
}

/**
 * Retourne vrai lorsque la réponse indique des tentatives répétées (à afficher en avertissement).
 */
export function isRepeatedGuardAttempt(violations30d: number | null | undefined): boolean {
  return typeof violations30d === 'number' && Number.isFinite(violations30d) && violations30d >= 2;
}

/**
 * Retourne les lignes humaines de blocage ou d'avertissement (sans aucun code technique ni compteur).
 */
export function getGuardNoticeLines(
  language: string | null | undefined,
  violations30d?: number | null,
): readonly string[] {
  const copy = getGuardCopy(language);
  return isRepeatedGuardAttempt(violations30d) ? copy.warningLines : copy.blockedLines;
}

export function getGuardBlockedUserMessage(
  language?: string | null,
  violations30d?: number | null,
): string {
  return getGuardNoticeLines(language, violations30d).join('\n');
}

export function getGuardSuspendedLines(
  suspendedUntil: string | null | undefined,
  language?: string | null,
  nowMs: number = Date.now(),
): readonly [string, string] {
  const copy = getGuardCopy(language);
  const duration = formatHumanSuspensionDuration(suspendedUntil, language, nowMs);
  return [
    copy.suspendedLine1,
    duration ? copy.suspendedWithDuration(duration) : copy.suspendedFallback,
  ];
}

export function getGuardSuspendedUserMessage(
  suspendedUntil: string | null | undefined,
  language?: string | null,
  nowMs: number = Date.now(),
): string {
  return getGuardSuspendedLines(suspendedUntil, language, nowMs).join('\n');
}

export function getGuardNetworkErrorMessage(language?: string | null): string {
  return getGuardCopy(language).networkError;
}
