const FORBIDDEN_KEY_FRAGMENTS = [
  'auth',
  'session',
  'token',
  'password',
  'passwd',
  'otp',
  'secret',
  'service_role',
  'payment',
  'checkout',
  'mobile_money',
  's1_verification_docs',
  'guard_audit',
  'credential',
  'cookie',
] as const;

const FORBIDDEN_FIELD_NAMES = new Set([
  'access_token',
  'refresh_token',
  'provider_token',
  'provider_refresh_token',
  'id_token',
  'password',
  'passwd',
  'pin',
  'cvv',
  'cardnumber',
  'card_number',
  'service_role',
  'service_role_key',
  'secret',
  'api_key',
  'apikey',
  'authorization',
  'cookie',
  'set-cookie',
]);

export type OnlineOnlyActionKind =
  | 'payment'
  | 's1_order'
  | 'verification_upload'
  | 'auth'
  | 'delete_account'
  | 'chat_attachment';

export function normalizeAccountScope(userId?: string | null): string {
  const trimmed = typeof userId === 'string' ? userId.trim() : '';
  return trimmed.length > 0 ? trimmed : 'anon';
}

export function isSafeToPersistKey(queryKey: readonly unknown[]): boolean {
  if (!Array.isArray(queryKey) || queryKey.length === 0) return false;
  for (const part of queryKey) {
    const str = String(part ?? '').toLowerCase();
    for (const forbidden of FORBIDDEN_KEY_FRAGMENTS) {
      if (str.includes(forbidden)) {
        return false;
      }
    }
  }
  return true;
}

export function redactSensitiveFields<T>(value: T, seen?: WeakSet<object>): T {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t !== 'object') return value;

  const visited = seen ?? new WeakSet<object>();
  const obj = value as unknown as object;
  if (visited.has(obj)) return undefined as unknown as T;
  visited.add(obj);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, visited)) as unknown as T;
  }

  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_FIELD_NAMES.has(k.toLowerCase())) {
      continue;
    }
    if (typeof v === 'function' || typeof v === 'symbol') {
      continue;
    }
    out[k] = redactSensitiveFields(v, visited);
  }
  return out as T;
}

export function isExpiredRecord(expiresAt: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(expiresAt)) return true;
  return expiresAt <= nowMs;
}

export function parseExpiresAtMs(expiresAt?: string | number | null): number | null {
  if (expiresAt === null || expiresAt === undefined) return null;
  if (typeof expiresAt === 'number') {
    return Number.isFinite(expiresAt) ? expiresAt : null;
  }
  const parsed = Date.parse(String(expiresAt));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Vérifie qu'une URL signée Supabase n'est pas expirée (marge de sécurité de 30s).
 * Retourne false si l'expiration est connue et déjà dépassée.
 */
export function isSignedUrlUsable(
  expiresAt?: string | number | null,
  nowMs: number = Date.now(),
): boolean {
  const ms = parseExpiresAtMs(expiresAt);
  if (ms === null) return true;
  return ms - 30_000 > nowMs;
}

export function getOnlineOnlyActionGuardResult(
  isOnline: boolean,
  action: OnlineOnlyActionKind,
): { allowed: boolean; error?: string } {
  if (isOnline) return { allowed: true };
  const messages: Record<OnlineOnlyActionKind, string> = {
    payment: 'Paiement impossible hors ligne. Veuillez rétablir votre connexion Internet.',
    s1_order:
      'La commande et le paiement SUNGA ONE nécessitent une connexion Internet active.',
    verification_upload:
      'L’envoi de documents de vérification nécessite une connexion Internet active.',
    auth: 'La connexion et la création de compte nécessitent Internet.',
    delete_account: 'La suppression du compte nécessite une connexion Internet active.',
    chat_attachment:
      'L’envoi de fichiers ou médias dans le chat nécessite une connexion Internet.',
  };
  return {
    allowed: false,
    error: messages[action],
  };
}
