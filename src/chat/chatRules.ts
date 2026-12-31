import { ChatMessage, DemoConversation } from '../data/sungaMockData';
import {
  ChatAttachment,
  ChatDataSource,
  ChatDeliveryStatus,
  ChatMessageType,
  ChatOperationErrorCode,
  SendMessageInput,
} from './chatTypes';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const DEFAULT_CHAT_PAGE_SIZE = 30;
export const MAX_CHAT_PAGE_SIZE = 100;

export function isValidUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_PATTERN.test(value.trim());
}

export function isRealSupabaseConversation(
  conversation: Pick<DemoConversation, 'dataSource' | 'isDemo'>,
): boolean {
  return conversation.dataSource === 'supabase_remote' && conversation.isDemo !== true;
}

export function resolveChatDataSourceLabel(source?: ChatDataSource): string {
  switch (source) {
    case 'supabase_remote':
      return 'Supabase';
    case 'local_session':
      return 'Session locale';
    case 'local_demo':
    default:
      return 'Démonstration locale';
  }
}

export function validateDirectConversationRequest(
  currentUserId: string,
  otherUserId: string,
): { valid: boolean; errorCode?: ChatOperationErrorCode; error?: string } {
  const me = currentUserId.trim();
  const other = otherUserId.trim();
  if (!me) {
    return {
      valid: false,
      errorCode: 'UNAUTHENTICATED',
      error: 'Authentification requise pour démarrer une conversation.',
    };
  }
  if (!isValidUuid(me) || !isValidUuid(other)) {
    return {
      valid: false,
      errorCode: 'INVALID_INPUT',
      error: 'Identifiant utilisateur invalide (UUID attendu).',
    };
  }
  if (me.toLowerCase() === other.toLowerCase()) {
    return {
      valid: false,
      errorCode: 'SELF_CONVERSATION_FORBIDDEN',
      error: 'Impossible de créer une conversation avec vous-même.',
    };
  }
  return { valid: true };
}

export function validateSendMessageInput(
  input: SendMessageInput,
): { valid: boolean; trimmedBody: string; errorCode?: ChatOperationErrorCode; error?: string } {
  const trimmedBody = input.body.trim();
  const filesCount = input.files?.length ?? 0;
  const localAttsCount = input.localAttachments?.length ?? 0;

  if (!input.conversationId.trim() || !input.senderId.trim()) {
    return {
      valid: false,
      trimmedBody,
      errorCode: 'INVALID_INPUT',
      error: 'Conversation et expéditeur requis.',
    };
  }
  if (!trimmedBody && filesCount === 0 && localAttsCount === 0) {
    return {
      valid: false,
      trimmedBody,
      errorCode: 'INVALID_INPUT',
      error: 'Écrivez un message ou ajoutez une pièce jointe.',
    };
  }
  if (input.replyTo && !input.replyTo.trim()) {
    return {
      valid: false,
      trimmedBody,
      errorCode: 'INVALID_INPUT',
      error: 'Référence reply_to invalide.',
    };
  }
  return { valid: true, trimmedBody };
}

export function inferMessageTypeFromAttachments(
  body: string,
  attachments: readonly Pick<ChatAttachment, 'kind'>[],
): ChatMessageType {
  if (attachments.length === 0) {
    return 'text';
  }
  const firstKind = attachments[0].kind;
  if (body.trim().length > 0 && attachments.length > 1) {
    return 'file';
  }
  if (firstKind === 'image') return 'image';
  if (firstKind === 'video') return 'video';
  if (firstKind === 'audio') return 'audio';
  return 'file';
}

/**
 * Déduit le statut vérifiable d'un message envoyé par l'utilisateur courant
 * STRICTEMENT à partir de `conversation_members.last_read_at` de l'interlocuteur.
 * Ne prétend JAMAIS qu'un message est « livré » (absence de `delivered_at`).
 */
export function resolveMessageStatusFromReadReceipt(params: {
  senderId: string;
  currentUserId: string;
  messageCreatedAt: string;
  otherMemberLastReadAt?: string | null;
}): ChatDeliveryStatus | undefined {
  if (params.senderId !== params.currentUserId) {
    return undefined;
  }
  if (!params.otherMemberLastReadAt) {
    return 'sent_server';
  }
  const msgMs = Date.parse(params.messageCreatedAt);
  const readMs = Date.parse(params.otherMemberLastReadAt);
  if (Number.isNaN(msgMs) || Number.isNaN(readMs)) {
    return 'sent_server';
  }
  return readMs >= msgMs ? 'read_by_peer' : 'sent_server';
}

/**
 * Calcule le nombre de messages non lus reçus à partir de `conversation_members.last_read_at`.
 */
export function computeUnreadCountFromLastRead(
  messages: readonly Pick<ChatMessage, 'sender' | 'createdAt'>[],
  currentUserLastReadAt?: string | null,
): number {
  const readMs = currentUserLastReadAt ? Date.parse(currentUserLastReadAt) : Number.NaN;
  return messages.reduce((count, msg) => {
    if (msg.sender !== 'them') return count;
    if (!msg.createdAt) return count;
    const msgMs = Date.parse(msg.createdAt);
    if (Number.isNaN(msgMs)) return count;
    if (Number.isNaN(readMs) || msgMs > readMs) {
      return count + 1;
    }
    return count;
  }, 0);
}

/**
 * Fusionne sans doublon et trie chronologiquement (du plus ancien au plus récent)
 * les pages de messages et les événements temps réel.
 */
export function mergePaginatedMessages(
  existing: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const msg of existing) {
    byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    const prev = byId.get(msg.id);
    byId.set(msg.id, prev ? { ...prev, ...msg } : msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) {
      return ta - tb;
    }
    return a.id.localeCompare(b.id);
  });
}

export function applyRealtimeMessageInsert(
  existing: readonly ChatMessage[],
  incoming: ChatMessage,
): ChatMessage[] {
  if (existing.some((m) => m.id === incoming.id)) {
    return [...existing];
  }
  return mergePaginatedMessages(existing, [incoming]);
}

export function formatIsoToShortTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Hier';
  }
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

export function formatDeliveryStatusLabel(status?: ChatDeliveryStatus): string {
  switch (status) {
    case 'sending':
      return 'Envoi…';
    case 'sent_local':
      return 'Envoyé (local)';
    case 'read_local':
      return 'Lu (local)';
    case 'sent_server':
      return 'Reçu par le serveur (livraison non vérifiée)';
    case 'read_by_peer':
      return 'Lu';
    case 'failed':
      return 'Échec · Réessayer';
    default:
      return '';
  }
}

/**
 * Retourne true UNIQUEMENT quand le serveur a confirmé la lecture par l'interlocuteur
 * via `conversation_members.last_read_at >= message.created_at`.
 */
export function shouldShowConfirmedReadReceipt(status?: ChatDeliveryStatus): boolean {
  return status === 'read_by_peer';
}

export interface ConversationListOutboundStatus {
  label: string;
  tone: 'muted' | 'read' | 'failed';
}

/**
 * Retourne le statut d'envoi concis à afficher avant l'aperçu du dernier message
 * lorsque le dernier message de la conversation a été envoyé par l'utilisateur courant.
 */
export function getConversationListOutboundStatus(
  conversation: Pick<DemoConversation, 'messages'>,
): ConversationListOutboundStatus | null {
  const lastMsg = conversation.messages[conversation.messages.length - 1];
  if (!lastMsg || lastMsg.sender !== 'me') {
    return null;
  }
  switch (lastMsg.deliveryStatus) {
    case 'sending':
      return { label: 'Envoi…', tone: 'muted' };
    case 'read_by_peer':
      return { label: 'Lu', tone: 'read' };
    case 'failed':
      return { label: 'Échec', tone: 'failed' };
    case 'sent_server':
    case 'sent_local':
    case 'read_local':
    default:
      return { label: 'Envoyé', tone: 'muted' };
  }
}

/**
 * Formate proprement le rôle affiché dans l'en-tête et la liste des discussions
 * (ex. "Prestataire SUNGA" -> "Prestataire", "Client SUNGA" -> "Client").
 */
export function formatParticipantRoleLabel(role?: string | null): string {
  const trimmed = (role ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'prestataire sunga' || lower === 'provider') return 'Prestataire';
  if (lower === 'client sunga' || lower === 'client') return 'Client';
  return trimmed;
}

/**
 * Formate l'heure concise affichée dans la ligne <time> d'une bulle.
 */
export function formatMessageBubbleTime(
  message: Pick<ChatMessage, 'timestamp' | 'createdAt'>,
): string {
  if (message.createdAt) {
    const date = new Date(message.createdAt);
    if (!Number.isNaN(date.getTime())) {
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }
  }
  return message.timestamp ?? '';
}

export function normalizeChatPageLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit) || limit <= 0) {
    return DEFAULT_CHAT_PAGE_SIZE;
  }
  return Math.min(Math.floor(limit), MAX_CHAT_PAGE_SIZE);
}

export function isUnresolvedParticipantPlaceholder(name?: string | null): boolean {
  const trimmed = (name ?? '').trim().toLowerCase();
  return (
    !trimmed ||
    trimmed === 'utilisateur sunga' ||
    trimmed === 'contact' ||
    trimmed === 'client' ||
    trimmed === 'prestataire'
  );
}

