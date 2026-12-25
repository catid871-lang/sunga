import { ChatMessage } from '../data/sungaMockData';
import { ChatOperationErrorCode } from './chatTypes';

export type SungaGuardStatus = 'sent' | 'blocked_by_guard' | 'messaging_suspended';

export interface SungaGuardBlockInfo {
  status: 'blocked_by_guard';
  ruleCodes: readonly string[];
  violations30d: number | null;
  message: string;
}

export interface SungaGuardSuspensionInfo {
  status: 'messaging_suspended';
  suspendedUntil: string;
  ruleCodes: readonly string[];
  violations30d: number | null;
  message: string;
}

export type SungaGuardSendOutcome =
  | {
      status: 'sent';
      message: ChatMessage;
      clientRequestId: string;
    }
  | {
      status: 'blocked_by_guard';
      ruleCodes: readonly string[];
      violations30d: number | null;
      message: string;
      clientRequestId: string;
    }
  | {
      status: 'messaging_suspended';
      suspendedUntil: string;
      ruleCodes: readonly string[];
      violations30d: number | null;
      message: string;
      clientRequestId: string;
    }
  | {
      status: 'technical_error';
      error: string;
      errorCode?: ChatOperationErrorCode;
      clientRequestId: string;
    };

export const GUARD_VIOLATION_WINDOW_DAYS = 30;
export const GUARD_VIOLATIONS_BEFORE_SUSPENSION = 5;

export const CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE =
  'L’envoi de fichiers, photos et vidéos est temporairement indisponible pendant la mise en place de la vérification de sécurité.';

const RULE_CODE_LABELS: Readonly<Record<string, string>> = {
  external_link: 'Partage de lien externe interdit',
  url: 'Partage de lien externe interdit',
  link: 'Partage de lien externe interdit',
  website: 'Partage d’adresse web externe interdit',
  phone_number: 'Partage de numéro de téléphone interdit',
  phone: 'Partage de numéro de téléphone interdit',
  telephone: 'Partage de numéro de téléphone interdit',
  contact_number: 'Partage de numéro de téléphone interdit',
  email: 'Partage d’adresse e-mail interdit',
  email_address: 'Partage d’adresse e-mail interdit',
  external_platform: 'Mention d’une plateforme externe interdite',
  off_platform: 'Invitation à quitter SUNGA interdite',
  off_platform_contact: 'Coordonnées hors plateforme interdites',
  social_media: 'Partage de réseau social externe interdit',
  whatsapp: 'Mention de WhatsApp interdite dans les messages',
  telegram: 'Mention de Telegram interdite dans les messages',
  messenger: 'Mention de Messenger interdite dans les messages',
  instagram: 'Mention d’Instagram interdite dans les messages',
  facebook: 'Mention de Facebook interdite dans les messages',
  tiktok: 'Mention de TikTok interdite dans les messages',
  signal: 'Mention de Signal interdite dans les messages',
  payment_bypass: 'Contournement du paiement SUNGA interdit',
  external_payment: 'Demande de paiement hors SUNGA interdite',
  contact_info: 'Partage de coordonnées personnelles interdit',
  obfuscated_contact: 'Coordonnées masquées détectées',
  obfuscated_phone: 'Numéro de téléphone masqué détecté',
  obfuscated_link: 'Lien externe masqué détecté',
  spam: 'Contenu assimilé à du spam',
  harassment: 'Propos inappropriés détectés',
};

/**
 * Génère un UUID v4 unique côté client pour `p_client_request_id`.
 * Permet l'idempotence en cas de nouvelle tentative technique du même envoi.
 */
export function createClientRequestId(): string {
  const globalCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === 'function') {
    return globalCrypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalCrypto && typeof globalCrypto.getRandomValues === 'function') {
    globalCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Traduit un `rule_code` renvoyé par le backend SUNGA GUARD en libellé clair et professionnel.
 */
export function explainGuardRuleCode(code: string): string {
  const normalized = code.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!normalized) {
    return 'Contenu non conforme aux règles de messagerie SUNGA';
  }
  const exact = RULE_CODE_LABELS[normalized];
  if (exact) return exact;

  if (normalized.includes('url') || normalized.includes('link') || normalized.includes('domain')) {
    return 'Partage de lien externe interdit';
  }
  if (normalized.includes('phone') || normalized.includes('tel') || normalized.includes('number')) {
    return 'Partage de numéro de téléphone interdit';
  }
  if (normalized.includes('mail')) {
    return 'Partage d’adresse e-mail interdit';
  }
  if (
    normalized.includes('platform') ||
    normalized.includes('whatsapp') ||
    normalized.includes('telegram') ||
    normalized.includes('social') ||
    normalized.includes('off_')
  ) {
    return 'Mention d’une plateforme externe interdite';
  }
  if (normalized.includes('pay')) {
    return 'Contournement du paiement SUNGA interdit';
  }
  return 'Contenu non conforme aux règles de sécurité SUNGA';
}

export function explainGuardRuleCodes(codes: readonly string[]): string {
  const uniqueLabels: string[] = [];
  for (const code of codes) {
    const label = explainGuardRuleCode(code);
    if (!uniqueLabels.includes(label)) {
      uniqueLabels.push(label);
    }
  }
  if (uniqueLabels.length === 0) {
    return 'Ce message contient des éléments non autorisés sur la messagerie SUNGA.';
  }
  if (uniqueLabels.length === 1) {
    return `${uniqueLabels[0]}.`;
  }
  return `${uniqueLabels.join(' · ')}.`;
}

export function formatViolationCountLabel(violations30d: number | null | undefined): string | null {
  if (violations30d === null || violations30d === undefined || !Number.isFinite(violations30d)) {
    return null;
  }
  const count = Math.max(0, Math.floor(violations30d));
  const plural = count > 1 ? 's' : '';
  return `${count} infraction${plural} sur les ${GUARD_VIOLATION_WINDOW_DAYS} derniers jours`;
}

export function getSuspensionRemainingMs(
  suspendedUntil: string | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (!suspendedUntil) return 0;
  const targetMs = Date.parse(suspendedUntil);
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, targetMs - nowMs);
}

export function isMessagingSuspended(
  suspendedUntil: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  return getSuspensionRemainingMs(suspendedUntil, nowMs) > 0;
}

export function formatSuspensionRemaining(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  if (totalSeconds <= 0) return '0 s';

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  if (days > 0) {
    return `${days} j ${pad(hours)} h ${pad(minutes)} min`;
  }
  if (hours > 0) {
    return `${hours} h ${pad(minutes)} min ${pad(seconds)} s`;
  }
  if (minutes > 0) {
    return `${minutes} min ${pad(seconds)} s`;
  }
  return `${seconds} s`;
}

export interface ParsedGuardedMessageRpcResponse {
  status: SungaGuardStatus;
  messageId?: string;
  conversationId?: string;
  senderId?: string;
  body?: string | null;
  replyTo?: string | null;
  createdAt?: string;
  messageType?: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  ruleCodes: readonly string[];
  violations30d: number | null;
  suspendedUntil?: string | null;
  serverMessage?: string | null;
}

function readString(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

function readNullableString(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | null | undefined {
  for (const key of keys) {
    if (key in record) {
      const val = record[key];
      if (val === null) return null;
      if (typeof val === 'string') return val;
    }
  }
  return undefined;
}

function readNumber(record: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function readStringArray(record: Record<string, unknown>, keys: readonly string[]): readonly string[] {
  for (const key of keys) {
    const val = record[key];
    if (Array.isArray(val)) {
      return val
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
    }
    if (typeof val === 'string' && val.trim()) {
      return val
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
}

/**
 * Parse strictement la réponse retournée par la RPC `public.submit_guarded_message`.
 * Ne fabrique JAMAIS un verdict de modération côté client : toute réponse absente
 * ou invalide retourne `null` et doit être traitée comme erreur technique.
 */
export function parseSubmitGuardedMessageResponse(
  raw: unknown,
): ParsedGuardedMessageRpcResponse | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }

  const record = candidate as Record<string, unknown>;
  const rawStatus = readString(record, ['status', 'result_status']);
  if (
    rawStatus !== 'sent' &&
    rawStatus !== 'blocked_by_guard' &&
    rawStatus !== 'messaging_suspended'
  ) {
    return null;
  }

  const nestedMessage =
    record.message && typeof record.message === 'object'
      ? (record.message as Record<string, unknown>)
      : null;

  const messageId =
    readString(record, ['message_id', 'id']) ??
    (nestedMessage ? readString(nestedMessage, ['id', 'message_id']) : undefined);
  const conversationId =
    readString(record, ['conversation_id']) ??
    (nestedMessage ? readString(nestedMessage, ['conversation_id']) : undefined);
  const senderId =
    readString(record, ['sender_id']) ??
    (nestedMessage ? readString(nestedMessage, ['sender_id']) : undefined);
  const body =
    readNullableString(record, ['body']) ??
    (nestedMessage ? readNullableString(nestedMessage, ['body']) : undefined);
  const replyTo =
    readNullableString(record, ['reply_to']) ??
    (nestedMessage ? readNullableString(nestedMessage, ['reply_to']) : undefined);
  const createdAt =
    readString(record, ['created_at']) ??
    (nestedMessage ? readString(nestedMessage, ['created_at']) : undefined);
  const messageType =
    readString(record, ['message_type']) ??
    (nestedMessage ? readString(nestedMessage, ['message_type']) : undefined);
  const editedAt =
    readNullableString(record, ['edited_at']) ??
    (nestedMessage ? readNullableString(nestedMessage, ['edited_at']) : undefined);
  const deletedAt =
    readNullableString(record, ['deleted_at']) ??
    (nestedMessage ? readNullableString(nestedMessage, ['deleted_at']) : undefined);

  const ruleCodes = readStringArray(record, ['rule_codes', 'ruleCodes', 'rules']);
  const violations30d = readNumber(record, [
    'violations_30d',
    'violation_count_30d',
    'violations_last_30_days',
    'violation_count',
    'violations30d',
  ]);
  const suspendedUntil =
    readNullableString(record, ['suspended_until', 'suspendedUntil']) ?? null;
  const serverMessage =
    typeof record.message === 'string' && record.message.trim()
      ? record.message.trim()
      : readString(record, ['reason', 'warning', 'detail']) ?? null;

  return {
    status: rawStatus,
    messageId,
    conversationId,
    senderId,
    body,
    replyTo,
    createdAt,
    messageType,
    editedAt,
    deletedAt,
    ruleCodes,
    violations30d,
    suspendedUntil,
    serverMessage,
  };
}
