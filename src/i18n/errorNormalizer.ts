import {
  classifySystemError,
  ErrorClassificationContext,
} from '../systemStates/classifySystemError';
import { SystemStateId } from '../systemStates/systemStateTypes';
import { getSystemStateLocalePack } from './locales/systemStates25';
import { getActiveSungaLanguage } from './i18nClient';

export interface UserFacingError {
  readonly stateId: SystemStateId;
  readonly translationKey: string;
  readonly code: string;
  readonly title: string;
  readonly message: string;
  readonly primaryLabel: string;
  readonly isRetryable: boolean;
  readonly retryAfterSeconds?: number;
}

export interface NormalizeErrorOptions {
  readonly context?: ErrorClassificationContext;
  readonly language?: string | null;
  /** Callback optionnel réservé aux logs de développement (jamais affiché à l'utilisateur). */
  readonly onDevLog?: (detail: {
    rawCode?: string;
    rawMessage?: string;
    stateId: SystemStateId | 'schema_error_masked';
  }) => void;
}

const NON_RETRYABLE_STATES = new Set<SystemStateId>([
  'access_denied',
  'account_suspended',
  'email_unverified',
  'invalid_credentials',
  'code_expired',
  'payment_failed',
  'file_too_large',
  'unsupported_format',
  'permission_required',
  'camera_unavailable',
  'mic_unavailable',
  'location_unavailable',
  'storage_full',
  'not_found',
  'content_unavailable',
  'update_required',
]);

function isDevRuntime(): boolean {
  try {
    return typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

function logTechnicalDetail(
  detail: { rawCode?: string; rawMessage?: string; stateId: SystemStateId | 'schema_error_masked' },
  onDevLog?: NormalizeErrorOptions['onDevLog'],
): void {
  if (onDevLog) {
    onDevLog(detail);
    return;
  }
  if (isDevRuntime()) {
    // eslint-disable-next-line no-console
    console.warn('[SUNGA i18n errorNormalizer]', detail);
  }
}

function interpolateSeconds(template: string, seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return template;
  return template.replace(/\{seconds\}/g, String(Math.max(1, Math.ceil(seconds))));
}

function isLikelyRawTechnicalString(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    /pgrst\d{3}/i.test(value) ||
    /\b42[0-9a-z]{3}\b/i.test(value) ||
    /\b235\d{2}\b/.test(value) ||
    lower.includes('schema cache') ||
    lower.includes('does not exist') ||
    lower.includes('row-level security') ||
    lower.includes('permission denied for table') ||
    lower.includes('syntax error at or near') ||
    lower.includes('violates check constraint') ||
    lower.includes('violates foreign key constraint') ||
    lower.includes('duplicate key value') ||
    lower.includes('stack trace') ||
    lower.includes('at object.') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('typeerror:') ||
    lower.includes('referenceerror:') ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt')
  );
}

/**
 * Retourne le texte localisé d'un état système SUNGA pour une langue donnée.
 */
export function getLocalizedSystemState(
  stateId: SystemStateId,
  language?: string | null,
): { title: string; message: string; primaryLabel: string } {
  const pack = getSystemStateLocalePack(language ?? getActiveSungaLanguage());
  return pack.states[stateId] ?? pack.states.unexpected_error;
}

/**
 * Normalise N'IMPORTE QUELLE erreur technique (Supabase, PostgreSQL, PostgREST,
 * Edge Function, API, réseau, JS) en un message utilisateur propre et localisé.
 *
 * Garantie de sécurité UX :
 * - Aucun message SQL, nom de colonne, code PostgREST ni stack trace n'est
 *   exposé dans `title` ou `message`.
 * - Les détails techniques bruts sont uniquement transmis au logger dev (`onDevLog`).
 */
export function normalizeUserFacingError(
  error: unknown,
  options: NormalizeErrorOptions = {},
): UserFacingError {
  const lang = options.language ?? getActiveSungaLanguage();
  const pack = getSystemStateLocalePack(lang);
  const classified = classifySystemError(error, options.context);

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : error && typeof error === 'object' && 'message' in error
          ? String((error as Record<string, unknown>).message ?? '')
          : '';

  if (classified.kind === 'schema_error_passthrough') {
    logTechnicalDetail(
      {
        rawCode: classified.rawCode,
        rawMessage: classified.message,
        stateId: 'schema_error_masked',
      },
      options.onDevLog,
    );
    return {
      stateId: 'server_error',
      translationKey: 'systemStates.schemaErrorSafeMessage',
      code: 'DATA_UNAVAILABLE',
      title: pack.schemaErrorSafeTitle,
      message: pack.schemaErrorSafeMessage,
      primaryLabel: pack.states.server_error.primaryLabel,
      isRetryable: true,
    };
  }

  if (classified.kind === 'none') {
    const fallback = pack.states.unexpected_error;
    return {
      stateId: 'unexpected_error',
      translationKey: 'systemStates.states.unexpected_error',
      code: 'UNEXPECTED_ERROR',
      title: fallback.title,
      message: fallback.message,
      primaryLabel: fallback.primaryLabel,
      isRetryable: true,
    };
  }

  const stateId = classified.stateId;
  const localized = pack.states[stateId] ?? pack.states.unexpected_error;

  if (classified.rawCode || isLikelyRawTechnicalString(rawMessage)) {
    logTechnicalDetail(
      {
        rawCode: classified.rawCode,
        rawMessage: rawMessage || undefined,
        stateId,
      },
      options.onDevLog,
    );
  }

  const message =
    stateId === 'rate_limited' && classified.retryAfterSeconds
      ? `${localized.message} (${interpolateSeconds(pack.cooldownWait, classified.retryAfterSeconds)})`
      : localized.message;

  return {
    stateId,
    translationKey: `systemStates.states.${stateId}`,
    code: stateId.toUpperCase(),
    title: localized.title,
    message,
    primaryLabel: localized.primaryLabel,
    isRetryable: !NON_RETRYABLE_STATES.has(stateId),
    retryAfterSeconds: classified.retryAfterSeconds,
  };
}
