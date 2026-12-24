import { ClassifiedSystemErrorResult, SystemStateId } from './systemStateTypes';

export interface ErrorClassificationContext {
  /** Contexte fonctionnel permettant de lever l'ambiguïté sur NotAllowedError / upload / paiement. */
  scope?:
    | 'general'
    | 'auth'
    | 'upload'
    | 'payment'
    | 'camera'
    | 'mic'
    | 'location'
    | 'storage'
    | 'navigation';
  /** Indique si le navigateur est explicitement hors ligne. */
  isOnline?: boolean;
}

const SCHEMA_ERROR_CODES = new Set(['42703', 'PGRST204', '42P01', 'PGRST205']);

function extractErrorFields(error: unknown): {
  code: string;
  name: string;
  status: number | null;
  message: string;
  retryAfterSeconds?: number;
} {
  if (!error) {
    return { code: '', name: '', status: null, message: '' };
  }
  if (typeof error === 'string') {
    return { code: '', name: '', status: null, message: error };
  }
  if (typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    const rawCode = String(obj.code ?? obj.errorCode ?? obj.error_code ?? '').trim();
    const name = String(obj.name ?? '').trim();
    const rawStatus = obj.status ?? obj.statusCode ?? obj.httpStatus;
    const status =
      typeof rawStatus === 'number' && Number.isFinite(rawStatus)
        ? rawStatus
        : null;
    const message = String(
      obj.message ?? obj.errorDescription ?? obj.error_description ?? obj.rawMessage ?? '',
    ).trim();

    let retryAfterSeconds: number | undefined;
    const rawRetry = obj.retryAfterSeconds ?? obj.retry_after ?? obj.retryAfter;
    if (typeof rawRetry === 'number' && Number.isFinite(rawRetry) && rawRetry > 0) {
      retryAfterSeconds = Math.ceil(rawRetry);
    } else if (typeof rawRetry === 'string') {
      const parsed = Number.parseInt(rawRetry, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        retryAfterSeconds = parsed;
      }
    }

    return { code: rawCode, name, status, message, retryAfterSeconds };
  }
  return { code: '', name: '', status: null, message: String(error) };
}

function parseRetrySecondsFromMessage(message: string): number | undefined {
  const match = message.match(/(\d+)\s*(?:s|sec|second|secondes?)/i);
  if (!match) return undefined;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Classificateur central et déterministe des erreurs réelles de SUNGA.
 *
 * Règles strictes :
 * - Ne masque JAMAIS une erreur SQL/schéma Supabase (`42703`, `PGRST204`, `42P01`, `PGRST205`)
 *   en erreur réseau ou erreur serveur générique : retourne `schema_error_passthrough`.
 * - Ne confond JAMAIS un refus RLS (`42501`) avec un problème réseau : retourne `access_denied`.
 * - Respecte le cooldown serveur (`429` / rate limit) sans contournement.
 * - Ne relance jamais automatiquement un paiement (`payment_failed`).
 */
export function classifySystemError(
  error: unknown,
  context: ErrorClassificationContext = {},
): ClassifiedSystemErrorResult {
  const { code, name, status, message, retryAfterSeconds } = extractErrorFields(error);
  const combined = `${code} ${name} ${message}`.toLowerCase();
  const isOnline =
    context.isOnline !== undefined
      ? context.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

  // 1. Erreurs de schéma / SQL Supabase : ne JAMAIS les déguiser en offline ou server_error
  if (
    SCHEMA_ERROR_CODES.has(code) ||
    combined.includes('does not exist') &&
      (combined.includes('column ') || combined.includes('relation ')) ||
    combined.includes('could not find the ') && combined.includes('schema cache')
  ) {
    return {
      kind: 'schema_error_passthrough',
      rawCode: code || 'SCHEMA_ERROR',
      message: message || 'Erreur SQL / schéma Supabase.',
    };
  }

  // 2. Hors ligne explicite (sauf erreur Auth identifiants/validation déjà renvoyée)
  if (!isOnline && status === null && !code) {
    return { kind: 'system_state', stateId: 'offline' };
  }

  // 3. Quota mémoire local dépassé
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    combined.includes('quotaexceedederror') ||
    combined.includes('quota exceeded') ||
    combined.includes('storage full')
  ) {
    return { kind: 'system_state', stateId: 'storage_full', rawCode: name || code };
  }

  // 4. Rate limit / HTTP 429 (avant les autres erreurs HTTP)
  if (
    status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    combined.includes('over_request_rate_limit') ||
    combined.includes('over_email_send_rate_limit') ||
    combined.includes('rate limit') ||
    combined.includes('too many requests') ||
    combined.includes('for security purposes, you can only request this after')
  ) {
    return {
      kind: 'system_state',
      stateId: 'rate_limited',
      rawCode: code || String(status ?? 429),
      retryAfterSeconds:
        retryAfterSeconds ?? parseRetrySecondsFromMessage(message),
    };
  }

  // 5. Erreurs Auth précises
  if (
    code === 'invalid_credentials' ||
    combined.includes('invalid login credentials') ||
    combined.includes('invalid_credentials')
  ) {
    return {
      kind: 'system_state',
      stateId: 'invalid_credentials',
      rawCode: code || 'invalid_credentials',
    };
  }

  if (
    code === 'email_not_confirmed' ||
    combined.includes('email not confirmed') ||
    combined.includes('email_not_confirmed')
  ) {
    return {
      kind: 'system_state',
      stateId: 'email_unverified',
      rawCode: code || 'email_not_confirmed',
    };
  }

  if (
    code === 'otp_expired' ||
    code === 'token_expired' ||
    code === 'flow_state_expired' ||
    combined.includes('otp_expired') ||
    combined.includes('token_expired') ||
    combined.includes('flow_state_expired') ||
    combined.includes('email link is invalid or has expired')
  ) {
    return {
      kind: 'system_state',
      stateId: 'code_expired',
      rawCode: code || 'otp_expired',
    };
  }

  // 6. Compte suspendu / désactivé (depuis provider_profiles.account_status ou backend)
  if (
    combined.includes('account_suspended') ||
    combined.includes('compte suspendu') ||
    combined.includes('user is banned') ||
    combined.includes('account disabled')
  ) {
    return {
      kind: 'system_state',
      stateId: 'account_suspended',
      rawCode: code || 'account_suspended',
    };
  }

  // 7. Refus RLS / autorisation insuffisante (42501 / 403)
  if (
    code === '42501' ||
    status === 403 ||
    combined.includes('row-level security') ||
    combined.includes('permission denied for table') ||
    combined.includes('insufficient privilege') ||
    (context.scope !== 'camera' &&
      context.scope !== 'mic' &&
      context.scope !== 'location' &&
      code === 'access_denied')
  ) {
    return {
      kind: 'system_state',
      stateId: 'access_denied',
      rawCode: code || String(status ?? 403),
    };
  }

  // 8. Session expirée / 401
  if (
    status === 401 ||
    code === 'PGRST301' ||
    code === 'session_not_found' ||
    combined.includes('jwt expired') ||
    combined.includes('invalid jwt') ||
    combined.includes('session_not_found') ||
    combined.includes('session expired')
  ) {
    return {
      kind: 'system_state',
      stateId: 'session_expired',
      rawCode: code || String(status ?? 401),
    };
  }

  // 9. Erreurs de paiement (jamais relancé automatiquement)
  if (
    context.scope === 'payment' ||
    code === 'payment_failed' ||
    combined.includes('payment_failed') ||
    combined.includes('paiement refusé') ||
    combined.includes('paiement non abouti')
  ) {
    return {
      kind: 'system_state',
      stateId: 'payment_failed',
      rawCode: code || 'payment_failed',
    };
  }

  // 10. Fichiers : taille / format / interruption
  if (
    combined.includes('file_too_large') ||
    combined.includes('dépasse') && combined.includes('mo') ||
    combined.includes('exceeded the maximum allowed size') ||
    status === 413
  ) {
    return {
      kind: 'system_state',
      stateId: 'file_too_large',
      rawCode: code || String(status ?? 'file_too_large'),
    };
  }

  if (
    combined.includes('unsupported_format') ||
    combined.includes('format non autorisé') ||
    combined.includes('format interdit') ||
    combined.includes('type mime non autorisé') ||
    combined.includes('mime type') && combined.includes('not supported')
  ) {
    return {
      kind: 'system_state',
      stateId: 'unsupported_format',
      rawCode: code || 'unsupported_format',
    };
  }

  // 11. Permissions matérielles / appareil (caméra, micro, localisation, général)
  const isPermissionError =
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    combined.includes('permission denied') ||
    combined.includes('not allowed');

  const isDeviceMissing =
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'NotReadableError' ||
    name === 'TrackStartError';

  if (context.scope === 'location') {
    if (
      isPermissionError ||
      code === '1' ||
      code === '2' ||
      code === '3' ||
      combined.includes('position unavailable') ||
      combined.includes('geolocation')
    ) {
      return {
        kind: 'system_state',
        stateId: 'location_unavailable',
        rawCode: code || name || 'location_unavailable',
      };
    }
  }

  if (context.scope === 'camera' && (isPermissionError || isDeviceMissing)) {
    return {
      kind: 'system_state',
      stateId: 'camera_unavailable',
      rawCode: name || code || 'camera_unavailable',
    };
  }

  if (context.scope === 'mic' && (isPermissionError || isDeviceMissing)) {
    return {
      kind: 'system_state',
      stateId: 'mic_unavailable',
      rawCode: name || code || 'mic_unavailable',
    };
  }

  if (isPermissionError) {
    return {
      kind: 'system_state',
      stateId: 'permission_required',
      rawCode: name || code || 'permission_required',
    };
  }

  // 12. Timeout / délai dépassé
  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    status === 408 ||
    status === 504 ||
    combined.includes('timed out') ||
    combined.includes('timeout') ||
    combined.includes('aborted')
  ) {
    if (context.scope === 'upload') {
      return {
        kind: 'system_state',
        stateId: 'upload_interrupted',
        rawCode: name || code || 'upload_interrupted',
      };
    }
    return {
      kind: 'system_state',
      stateId: 'timeout',
      rawCode: name || code || String(status ?? 'timeout'),
    };
  }

  // 13. Ressource absente / retirée
  if (
    code === 'PGRST116' ||
    status === 404 ||
    combined.includes('pgrst116') ||
    combined.includes('no rows returned')
  ) {
    return {
      kind: 'system_state',
      stateId: context.scope === 'navigation' ? 'not_found' : 'content_unavailable',
      rawCode: code || String(status ?? 404),
    };
  }

  // 14. Erreur serveur 5xx
  if (status !== null && status >= 500 && status <= 599) {
    return {
      kind: 'system_state',
      stateId: 'server_error',
      rawCode: String(status),
    };
  }

  // 15. Échec réseau / upload interrompu
  if (
    combined.includes('failed to fetch') ||
    combined.includes('networkerror') ||
    combined.includes('network request failed') ||
    combined.includes('err_internet_disconnected') ||
    combined.includes('err_network')
  ) {
    if (context.scope === 'upload') {
      return {
        kind: 'system_state',
        stateId: 'upload_interrupted',
        rawCode: code || name || 'upload_interrupted',
      };
    }
    return {
      kind: 'system_state',
      stateId: isOnline ? 'server_error' : 'offline',
      rawCode: code || name || 'network',
    };
  }

  if (context.scope === 'upload') {
    return {
      kind: 'system_state',
      stateId: 'upload_interrupted',
      rawCode: code || name || 'upload_interrupted',
    };
  }

  // 16. Fallback non classifié
  if (error instanceof Error || message) {
    return {
      kind: 'system_state',
      stateId: 'unexpected_error',
      rawCode: code || name || 'unexpected_error',
      detail: undefined,
    };
  }

  return { kind: 'none' };
}

/** Utilitaire pour savoir si un statut `provider_profiles.account_status` est suspendu. */
export function isAccountStatusSuspended(status: string | null | undefined): boolean {
  const normalized = String(status ?? '').trim().toLowerCase();
  return normalized === 'suspended' || normalized === 'disabled';
}

/** Compare deux versions sémantiques simples (ex. "1.2.0" < "1.3.0"). */
export function isVersionOlderThan(currentVersion: string, minVersion: string): boolean {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const curr = clean(currentVersion);
  const min = clean(minVersion);
  const len = Math.max(curr.length, min.length, 3);
  for (let i = 0; i < len; i += 1) {
    const a = curr[i] ?? 0;
    const b = min[i] ?? 0;
    if (a < b) return true;
    if (a > b) return false;
  }
  return false;
}

/**
 * Helper sûr pour identifier un QuotaExceededError sans crasher l'application.
 */
export function isQuotaExceededError(error: unknown): boolean {
  return classifySystemError(error).kind === 'system_state'
    ? (classifySystemError(error) as { stateId: SystemStateId }).stateId === 'storage_full'
    : false;
}
