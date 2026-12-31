import { ChatMessage, DemoConversation } from '../data/sungaMockData';
import {
  getSungaAvatarPublicUrl,
  getSupabaseAnonKey,
  getSupabaseUrl,
} from '../services/supabaseClient';
import { PUBLIC_PROFILE_SELECT_COLUMNS } from '../services/providerService';
import { isVerificationBadgeValid } from '../utils/sungaLogic';
import {
  buildChatAttachmentObjectPath,
  CHAT_SIGNED_URL_TTL_SECONDS,
  CHAT_STORAGE_BUCKET,
  CHAT_TUS_CHUNK_SIZE_BYTES,
  CHAT_TUS_UPLOAD_THRESHOLD_BYTES,
  classifyAttachmentKind,
  isForbiddenChatPublicUrl,
  isSafePreviewableImageAttachment,
  isSafePreviewableVideoAttachment,
  isValidChatAttachmentObjectPath,
  MAX_REMOTE_CHAT_FILE_SIZE_BYTES,
  validateRemoteChatFile,
} from './chatAttachmentUtils';
import {
  CHAT_REALTIME_PUBLICATION,
  CHAT_REALTIME_PUBLICATION_CONFIRMED,
  ChatRealtimeEvent,
} from './chatRealtime';
import {
  computeUnreadCountFromLastRead,
  DEFAULT_CHAT_PAGE_SIZE,
  formatIsoToShortTime,
  isUnresolvedParticipantPlaceholder,
  isValidUuid,
  mergePaginatedMessages,
  normalizeChatPageLimit,
  resolveMessageStatusFromReadReceipt,
  validateDirectConversationRequest,
  validateSendMessageInput,
} from './chatRules';
import {
  ChatAdapterCapabilities,
  ChatAttachment,
  ChatOperationErrorCode,
  ChatOperationResult,
  ChatPaginatedMessagesResult,
  ChatServiceAdapter,
  ChatStagedUploadResumeEntry,
  CreateDirectConversationInput,
  LoadMessagesInput,
  LoadMessageTranslationsInput,
  SendMessageInput,
  SupabaseChatUserSummary,
  SupabaseConversationMemberRow,
  SupabaseConversationRow,
  SupabaseMessageAttachmentRow,
  SupabaseMessageRow,
  SupabaseMessageTranslationRow,
} from './chatTypes';
import {
  createClientRequestId,
  parseSubmitGuardedMessageResponse,
} from './sungaGuard';
import {
  getGuardBlockedUserMessage,
  getGuardNetworkErrorMessage,
  getGuardSuspendedUserMessage,
} from './sungaGuardCopy';
import { mergeMessageTranslations, normalizeTargetLanguage } from './sungaLingua';

/**
 * Contrat d'intégration strictement aligné sur le schéma Supabase distant confirmé
 * (projet esmgbldyqkyqusyvdpdt — eu-west-1 — PostgreSQL 17.12).
 */
export const CHAT_SCHEMA_CONTRACT = {
  rpcSchema: 'public',
  realtimePublication: CHAT_REALTIME_PUBLICATION,
  tables: {
    conversations: 'conversations',
    conversationMembers: 'conversation_members',
    messages: 'messages',
    messageAttachments: 'message_attachments',
    messageTranslations: 'message_translations',
  },
  rpcs: {
    createDirectConversation: 'create_direct_conversation',
    isConversationMember: 'is_conversation_member',
    submitGuardedMessage: 'submit_guarded_message',
    getChatContactProfiles: 'get_chat_contact_profiles',
    getConversationParticipants: 'get_conversation_participants',
  },
  storageBucket: CHAT_STORAGE_BUCKET,
  maxFileSizeBytes: MAX_REMOTE_CHAT_FILE_SIZE_BYTES,
  objectPathPattern: '{conversation_id}/{user_id}/{filename}',
} as const;

export const SUPABASE_CHAT_ADAPTER_CAPABILITIES: ChatAdapterCapabilities = {
  mode: 'supabase_remote',
  supportsRemotePersistence: true,
  supportsDirectConversationRpc: true,
  supportsGuardedSendRpc: true,
  supportsTranslationsRead: true,
  supportsPagination: true,
  supportsReplies: true,
  supportsReadReceipts: true,
  supportsDeliveryReceipts: false,
  supportsAttachments: true,
  supportsSignedUrls: true,
  supportsMutePersistence: true,
  supportsArchivePersistence: false,
  supportsDeletePersistence: false,
  supportsRealtime: CHAT_REALTIME_PUBLICATION_CONFIRMED,
};

export interface SupabaseQueryError {
  message: string;
  code?: string;
}

export interface ChatHttpRequest {
  method: 'POST' | 'PATCH' | 'HEAD' | 'GET';
  url: string;
  headers: Record<string, string>;
  body?: Blob | File | ArrayBuffer | Uint8Array;
  timeoutMs?: number;
  signal?: AbortSignal;
  onUploadProgress?: (loadedBytes: number, totalBytes: number) => void;
}

export interface ChatHttpResponse {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
}

export interface ChatHttpTransport {
  request: (req: ChatHttpRequest) => Promise<ChatHttpResponse>;
}

/**
 * Interface minimale et injectable compatible avec @supabase/supabase-js.
 */
export interface SupabaseChatClientLike {
  auth: {
    getSession: () => Promise<{
      data: { session: { user: { id: string }; access_token?: string } | null };
      error: SupabaseQueryError | null;
    }>;
  };
  from: (table: string) => unknown;
  rpc: (
    fnName: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: SupabaseQueryError | null }>;
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        fileBody: File | Blob | ArrayBuffer | Uint8Array,
        fileOptions?: { contentType?: string; upsert?: boolean; cacheControl?: string },
      ) => Promise<{ data: { path?: string } | null; error: SupabaseQueryError | null }>;
      createSignedUrl: (
        path: string,
        expiresIn: number,
      ) => Promise<{
        data: { signedUrl?: string | null } | null;
        error: SupabaseQueryError | null;
      }>;
      remove: (
        paths: string[],
      ) => Promise<{ data: unknown; error: SupabaseQueryError | null }>;
    };
  };
}

interface SelectChain<T> {
  select: (columns: string) => SelectChain<T>;
  eq: (column: string, value: string | boolean | number) => SelectChain<T>;
  in: (column: string, values: readonly string[]) => SelectChain<T>;
  is: (column: string, value: null) => SelectChain<T>;
  lt: (column: string, value: string) => SelectChain<T>;
  order: (
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean },
  ) => SelectChain<T>;
  limit: (count: number) => Promise<{ data: T[] | null; error: SupabaseQueryError | null }>;
  single?: () => Promise<{ data: T | null; error: SupabaseQueryError | null }>;
  maybeSingle?: () => Promise<{ data: T | null; error: SupabaseQueryError | null }>;
  then?: PromiseLike<{ data: T[] | null; error: SupabaseQueryError | null }>['then'];
}

interface MutationChain<T> {
  insert: (
    payload: Record<string, unknown> | readonly Record<string, unknown>[],
  ) => {
    select: (columns: string) => {
      single: () => Promise<{ data: T | null; error: SupabaseQueryError | null }>;
    };
    then?: PromiseLike<{ data: T | null; error: SupabaseQueryError | null }>['then'];
  };
  update: (payload: Record<string, unknown>) => {
    eq: (column: string, value: string) => {
      eq: (column2: string, value2: string) => Promise<{ error: SupabaseQueryError | null }>;
    };
  };
}

function classifySupabaseError(err: SupabaseQueryError | null | undefined): {
  code: ChatOperationErrorCode;
  message: string;
} {
  if (!err) {
    return { code: 'UNKNOWN_ERROR', message: 'Erreur Supabase inconnue.' };
  }
  const lower = err.message.toLowerCase();
  if (
    err.code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('not allowed') ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden')
  ) {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Accès refusé par les politiques de sécurité Supabase.',
    };
  }
  if (
    lower.includes('soi-même') ||
    lower.includes('soi-meme') ||
    lower.includes('same user') ||
    lower.includes('cannot start a conversation with yourself')
  ) {
    return {
      code: 'SELF_CONVERSATION_FORBIDDEN',
      message: 'Impossible de créer une conversation avec vous-même.',
    };
  }
  if (
    err.code === 'PGRST301' ||
    err.code === 'PGRST303' ||
    err.code === '401' ||
    lower.includes('jwt') ||
    lower.includes('auth') ||
    lower.includes('token expired')
  ) {
    return { code: 'UNAUTHENTICATED', message: 'Session expirée ou authentification requise.' };
  }
  if (err.code === 'PGRST116' || lower.includes('not found') || lower.includes('introuvable')) {
    return { code: 'NOT_FOUND', message: 'Élément ou interlocuteur introuvable.' };
  }
  if (
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('load failed') ||
    lower.includes('err_network') ||
    lower.includes('offline') ||
    lower.includes('timeout')
  ) {
    return { code: 'NETWORK_ERROR', message: 'Erreur réseau lors de la communication avec Supabase.' };
  }
  return { code: 'UNKNOWN_ERROR', message: err.message };
}

function buildInitialsFromName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function mapSupabaseAttachmentToUi(
  row: SupabaseMessageAttachmentRow,
  signedUrl?: string,
  expiresAt?: string,
): ChatAttachment {
  const kind = classifyAttachmentKind(row.mime_type, row.file_name);
  const safeSignedUrl =
    signedUrl && !isForbiddenChatPublicUrl(signedUrl) ? signedUrl : undefined;
  const allowInlinePreview =
    Boolean(safeSignedUrl) &&
    (isSafePreviewableImageAttachment({
      kind,
      mimeType: row.mime_type || 'application/octet-stream',
      name: row.file_name,
    }) ||
      isSafePreviewableVideoAttachment({
        kind,
        mimeType: row.mime_type || 'application/octet-stream',
        name: row.file_name,
      }) ||
      kind === 'audio');

  return {
    id: row.id,
    name: row.file_name,
    size: Number(row.size_bytes) || 0,
    mimeType: row.mime_type || 'application/octet-stream',
    kind,
    previewUrl: allowInlinePreview ? safeSignedUrl : undefined,
    signedUrl: safeSignedUrl,
    signedUrlExpiresAt: safeSignedUrl ? expiresAt : undefined,
    persistedLocally: false,
    messageId: row.message_id,
    conversationId: row.conversation_id,
    uploaderId: row.uploader_id,
    bucket: CHAT_STORAGE_BUCKET,
    objectPath: row.object_path,
    uploadStatus: 'uploaded',
    createdAt: row.created_at,
  };
}

export function mapSupabaseMessageToUi(params: {
  row: SupabaseMessageRow;
  currentUserId: string;
  otherMemberLastReadAt?: string | null;
  attachments?: readonly ChatAttachment[];
  replyLookup?: ReadonlyMap<string, SupabaseMessageRow>;
  peerName?: string;
}): ChatMessage {
  const { row, currentUserId, otherMemberLastReadAt, attachments = [], replyLookup, peerName } =
    params;
  const isMe = row.sender_id === currentUserId;
  const isDeleted = Boolean(row.deleted_at);
  const text = isDeleted ? 'Message supprimé' : (row.body ?? '');

  const replyTarget = row.reply_to ? replyLookup?.get(row.reply_to) : undefined;
  const deliveryStatus = resolveMessageStatusFromReadReceipt({
    senderId: row.sender_id,
    currentUserId,
    messageCreatedAt: row.created_at,
    otherMemberLastReadAt,
  });

  return {
    id: row.id,
    sender: isMe ? 'me' : 'them',
    text,
    timestamp: formatIsoToShortTime(row.created_at),
    createdAt: row.created_at,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    messageType: row.message_type,
    senderId: row.sender_id,
    replyTo: row.reply_to,
    ...(replyTarget
      ? {
          replyPreview: {
            id: replyTarget.id,
            senderLabel:
              replyTarget.sender_id === currentUserId
                ? 'Vous'
                : (peerName || 'Interlocuteur'),
            text: replyTarget.deleted_at
              ? 'Message supprimé'
              : (replyTarget.body ?? 'Pièce jointe'),
          },
        }
      : {}),
    ...(deliveryStatus ? { deliveryStatus } : {}),
    ...(attachments.length > 0 ? { attachments: [...attachments] } : {}),
  };
}

export function mapSupabaseConversationToUi(params: {
  conversation: SupabaseConversationRow;
  members: readonly SupabaseConversationMemberRow[];
  currentUserId: string;
  lastMessage?: ChatMessage | null;
  unreadMessages?: readonly Pick<ChatMessage, 'sender' | 'createdAt'>[];
  userSummaries?: ReadonlyMap<string, SupabaseChatUserSummary>;
  conversationSummary?: SupabaseChatUserSummary;
}): DemoConversation {
  const {
    conversation,
    members,
    currentUserId,
    lastMessage = null,
    unreadMessages = [],
    userSummaries,
    conversationSummary,
  } = params;

  const myMember = members.find((m) => m.user_id === currentUserId);
  const otherMember = members.find((m) => m.user_id !== currentUserId);
  const otherUserId = otherMember?.user_id;
  const summary =
    conversationSummary ?? (otherUserId ? userSummaries?.get(otherUserId) : undefined);
  const resolvedPeerId = otherUserId ?? summary?.id;

  const summaryName = summary?.fullName?.trim();
  const realSummaryName =
    summaryName && !isUnresolvedParticipantPlaceholder(summaryName)
      ? summaryName
      : undefined;
  const titleName = conversation.title?.trim();
  const participantName = realSummaryName || titleName || 'Contact';

  const lastActivityIso = lastMessage?.createdAt ?? conversation.last_message_at ?? conversation.created_at;
  const unreadCount = computeUnreadCountFromLastRead(
    unreadMessages,
    myMember?.last_read_at ?? null,
  );

  let lastMessageText = '';
  if (lastMessage) {
    if (lastMessage.text.trim()) {
      lastMessageText = lastMessage.text.trim();
    } else if (lastMessage.attachments && lastMessage.attachments.length > 0) {
      lastMessageText =
        lastMessage.attachments.length === 1
          ? `Pièce jointe : ${lastMessage.attachments[0].name}`
          : `${lastMessage.attachments.length} pièces jointes`;
    } else if (lastMessage.messageType && lastMessage.messageType !== 'text') {
      lastMessageText =
        lastMessage.messageType === 'image'
          ? 'Photo'
          : lastMessage.messageType === 'video'
            ? 'Vidéo'
            : lastMessage.messageType === 'audio'
              ? 'Audio'
              : 'Pièce jointe';
    }
  }

  return {
    id: conversation.id,
    providerId: resolvedPeerId,
    participantUserId: resolvedPeerId,
    participantAccountType: summary?.accountType ?? null,
    participantName,
    participantRole: summary?.roleLabel ?? '',
    initials: summary?.initials ?? buildInitialsFromName(participantName),
    avatarUrl: summary?.avatarUrl,
    locationLabel: summary?.locationLabel,
    lastMessage: lastMessageText,
    lastTime: formatIsoToShortTime(lastActivityIso),
    unreadCount,
    // La présence en ligne n'existe pas dans le schéma SQL confirmé.
    availabilityKnown: false,
    isOnline: undefined,
    isArchived: false,
    muted: Boolean(myMember?.is_muted),
    updatedAt: lastActivityIso,
    lastReadAt: myMember?.last_read_at ?? null,
    otherMemberLastReadAt: otherMember?.last_read_at ?? null,
    isDemo: false,
    isVerified: summary?.isVerified === true,
    dataSource: 'supabase_remote',
    messages: lastMessage ? [lastMessage] : [],
  };
}

export interface SupabaseChatAdapterOptions {
  /** Permet d'injecter un résolveur de profils autorisés (ex. public.public_profiles). */
  resolveUserSummaries?: (
    client: SupabaseChatClientLike,
    userIds: readonly string[],
  ) => Promise<Map<string, SupabaseChatUserSummary>>;
  signedUrlTtlSeconds?: number;
  pageSize?: number;
  httpTransport?: ChatHttpTransport;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  tusThresholdBytes?: number;
  tusChunkSizeBytes?: number;
}

function isMissingColumnErrorForChat(err: SupabaseQueryError | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').trim().toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && msg.includes('does not exist')) ||
    msg.includes('schema cache')
  );
}

interface ParticipantIdentityRow {
  conversation_id?: string | null;
  user_id?: string | null;
  id?: string | null;
  participant_id?: string | null;
  contact_user_id?: string | null;
  account_type?: string | null;
  role?: string | null;
  full_name?: string | null;
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  avatar_path?: string | null;
  avatar_url?: string | null;
  commune?: string | null;
  neighborhood?: string | null;
  quartier?: string | null;
  location_label?: string | null;
  is_verified?: boolean | null;
  verification_badge_status?: string | null;
  verification_valid_until?: string | null;
}

function resolveAvatarFromRpcFields(
  avatarUrl?: string | null,
  avatarPath?: string | null,
): string | undefined {
  const cleanUrl = (avatarUrl ?? '').trim();
  if (cleanUrl && /^https?:\/\//i.test(cleanUrl)) {
    return cleanUrl;
  }
  return getSungaAvatarPublicUrl(avatarPath ?? (cleanUrl || null)) ?? undefined;
}

function buildSummaryFromIdentityFields(input: {
  userId: string;
  accountType?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  fullName?: string | null;
  avatarPath?: string | null;
  avatarUrl?: string | null;
  commune?: string | null;
  neighborhood?: string | null;
  locationLabel?: string | null;
  isVerified: boolean;
}): SupabaseChatUserSummary {
  const personName = [input.firstName, input.lastName]
    .filter((p): p is string => Boolean(p && p.trim()))
    .map((p) => p.trim())
    .join(' ');
  const publicDisplay = input.displayName?.trim() || '';
  const rawFull = input.fullName?.trim() || '';
  const validFull =
    rawFull && !isUnresolvedParticipantPlaceholder(rawFull) ? rawFull : '';
  const validPerson =
    personName && !isUnresolvedParticipantPlaceholder(personName) ? personName : '';
  const validDisplay =
    publicDisplay && !isUnresolvedParticipantPlaceholder(publicDisplay) ? publicDisplay : '';

  const acct = (input.accountType ?? '').trim().toLowerCase();
  const isProvider =
    acct === 'provider' ||
    acct === 'prestataire' ||
    (acct !== 'client' && Boolean(validDisplay));
  const resolvedAccountType: 'client' | 'provider' = isProvider ? 'provider' : 'client';

  const fullName = isProvider
    ? validDisplay || validFull || validPerson || 'Prestataire'
    : validFull || validPerson || validDisplay || 'Client';

  const locationLabel =
    input.locationLabel?.trim() ||
    [input.commune, input.neighborhood]
      .filter((p): p is string => Boolean(p && p.trim()))
      .map((p) => p.trim())
      .join(', ');

  const roleLabel = isProvider ? 'Prestataire SUNGA' : 'Client SUNGA';

  return {
    id: input.userId,
    fullName,
    initials: buildInitialsFromName(fullName || 'CT'),
    roleLabel,
    accountType: resolvedAccountType,
    avatarUrl: resolveAvatarFromRpcFields(input.avatarUrl, input.avatarPath),
    locationLabel: locationLabel || undefined,
    isVerified: isProvider ? input.isVerified : false,
  };
}

function mapParticipantRpcRowToSummary(
  rawRow: unknown,
  currentUserId: string,
  allowedConvSet: ReadonlySet<string>,
): { userId: string; conversationId: string; summary: SupabaseChatUserSummary } | null {
  if (!rawRow || typeof rawRow !== 'object') return null;
  const row = rawRow as ParticipantIdentityRow;
  const uid = String(
    row.user_id ?? row.contact_user_id ?? row.participant_id ?? row.id ?? '',
  ).trim();
  const cid = typeof row.conversation_id === 'string' ? row.conversation_id.trim() : '';
  if (!uid || uid === currentUserId) return null;
  if (cid && !allowedConvSet.has(cid)) return null;

  const isVerified =
    row.verification_badge_status !== undefined || row.verification_valid_until !== undefined
      ? isVerificationBadgeValid(
          row.verification_badge_status ?? (row.is_verified ? 'verified' : null),
          row.verification_valid_until ?? null,
        )
      : row.is_verified === true;

  return {
    userId: uid,
    conversationId: cid,
    summary: buildSummaryFromIdentityFields({
      userId: uid,
      accountType: row.account_type ?? row.role,
      firstName: row.first_name,
      lastName: row.last_name,
      displayName: row.display_name,
      fullName: row.full_name ?? row.name,
      avatarPath: row.avatar_path,
      avatarUrl: row.avatar_url,
      commune: row.commune,
      neighborhood: row.neighborhood ?? row.quartier,
      locationLabel: row.location_label,
      isVerified,
    }),
  };
}

/**
 * Résout le profil non sensible de l'interlocuteur via la nouvelle RPC Supabase
 * `get_chat_contact_profiles(p_conversation_id)` (excluant toujours `currentUserId`).
 * Garde une compatibilité de repli avec `get_conversation_participants`.
 */
async function resolveParticipantsViaRpc(
  client: SupabaseChatClientLike,
  conversationIds: readonly string[],
  currentUserId: string,
): Promise<{
  byUserId: Map<string, SupabaseChatUserSummary>;
  byConversationId: Map<string, SupabaseChatUserSummary>;
}> {
  const byUserId = new Map<string, SupabaseChatUserSummary>();
  const byConversationId = new Map<string, SupabaseChatUserSummary>();
  if (conversationIds.length === 0 || typeof client.rpc !== 'function') {
    return { byUserId, byConversationId };
  }

  const allowedConvSet = new Set(conversationIds);
  const resolvedConvIds = new Set<string>();

  try {
    const contactResponses = await Promise.all(
      conversationIds.map(async (convId) => {
        try {
          const res = await client.rpc(CHAT_SCHEMA_CONTRACT.rpcs.getChatContactProfiles, {
            p_conversation_id: convId,
          });
          return { convId, res };
        } catch {
          return { convId, res: { data: null, error: null } };
        }
      }),
    );

    for (const { convId, res } of contactResponses) {
      if (res.error) continue;
      const rows = Array.isArray(res.data)
        ? res.data
        : res.data && typeof res.data === 'object'
          ? [res.data]
          : [];
      for (const rawRow of rows) {
        const mapped = mapParticipantRpcRowToSummary(rawRow, currentUserId, allowedConvSet);
        if (!mapped) continue;
        const targetConvId = mapped.conversationId || convId;
        byUserId.set(mapped.userId, mapped.summary);
        byConversationId.set(targetConvId, mapped.summary);
        resolvedConvIds.add(targetConvId);
      }
    }
  } catch {
    // Poursuit vers les replis autorisés ci-dessous.
  }

  const unresolvedConvIds = conversationIds.filter((id) => !resolvedConvIds.has(id));
  if (unresolvedConvIds.length > 0) {
    try {
      const rpcRes = await client.rpc(
        CHAT_SCHEMA_CONTRACT.rpcs.getConversationParticipants,
        { p_conversation_ids: unresolvedConvIds },
      );
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        for (const rawRow of rpcRes.data) {
          const mapped = mapParticipantRpcRowToSummary(rawRow, currentUserId, allowedConvSet);
          if (!mapped) continue;
          if (!byUserId.has(mapped.userId)) {
            byUserId.set(mapped.userId, mapped.summary);
          }
          if (mapped.conversationId && !byConversationId.has(mapped.conversationId)) {
            byConversationId.set(mapped.conversationId, mapped.summary);
          }
        }
      }
    } catch {
      // Repli automatique vers public_profiles + provider_profiles si la RPC n'est pas encore déployée.
    }
  }

  return { byUserId, byConversationId };
}

async function defaultResolveUserSummaries(
  client: SupabaseChatClientLike,
  userIds: readonly string[],
): Promise<Map<string, SupabaseChatUserSummary>> {
  const result = new Map<string, SupabaseChatUserSummary>();
  if (userIds.length === 0) return result;

  type PublicProfileRow = {
    id: string;
    first_name: string | null;
    last_name: string | null;
    commune: string | null;
    neighborhood: string | null;
    avatar_path: string | null;
    account_type: string | null;
  };
  type ProviderProfileRow = {
    user_id: string;
    display_name?: string | null;
    commune?: string | null;
    neighborhood?: string | null;
    avatar_path?: string | null;
    verification_badge_status?: string | null;
    verification_valid_until?: string | null;
  };

  try {
    const pubQuery = client.from('public_profiles') as SelectChain<PublicProfileRow>;
    const pubPromise = pubQuery
      .select(PUBLIC_PROFILE_SELECT_COLUMNS)
      .in('id', userIds)
      .limit(userIds.length)
      .catch(() => ({ data: null, error: null }));

    const queryProviderProfiles = async (): Promise<{
      data: ProviderProfileRow[] | null;
      error: SupabaseQueryError | null;
    }> => {
      try {
        const ppQuery = client.from('provider_profiles') as SelectChain<ProviderProfileRow>;
        const primary = await ppQuery
          .select(
            'user_id, display_name, commune, neighborhood, avatar_path, verification_badge_status, verification_valid_until',
          )
          .in('user_id', userIds)
          .limit(userIds.length);

        if (primary.error && isMissingColumnErrorForChat(primary.error)) {
          const ppRetry = client.from('provider_profiles') as SelectChain<ProviderProfileRow>;
          return await ppRetry
            .select(
              'user_id, display_name, commune, neighborhood, avatar_path, verification_badge_status',
            )
            .in('user_id', userIds)
            .limit(userIds.length);
        }
        return primary;
      } catch {
        return { data: null, error: null };
      }
    };

    const [pubRes, ppRes] = await Promise.all([pubPromise, queryProviderProfiles()]);

    const pubByUser = new Map<string, PublicProfileRow>();
    if (pubRes.error && typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        '[SUNGA Chat] Lecture public_profiles impossible pour résoudre les interlocuteurs:',
        pubRes.error.code || pubRes.error.message,
      );
    } else if (Array.isArray(pubRes.data)) {
      for (const row of pubRes.data) {
        if (row?.id) pubByUser.set(row.id, row);
      }
    }

    const ppByUser = new Map<string, ProviderProfileRow>();
    if (ppRes.error && typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        '[SUNGA Chat] Lecture provider_profiles impossible pour résoudre les interlocuteurs:',
        ppRes.error.code || ppRes.error.message,
      );
    } else if (Array.isArray(ppRes.data)) {
      for (const pp of ppRes.data) {
        if (pp?.user_id) ppByUser.set(pp.user_id, pp);
      }
    }

    for (const uid of userIds) {
      const pub = pubByUser.get(uid);
      const pp = ppByUser.get(uid);
      if (!pub && !pp) continue;

      const isVerified = pp
        ? isVerificationBadgeValid(
            pp.verification_badge_status,
            pp.verification_valid_until ?? null,
          )
        : false;

      result.set(
        uid,
        buildSummaryFromIdentityFields({
          userId: uid,
          accountType: pp ? 'provider' : pub?.account_type,
          firstName: pub?.first_name,
          lastName: pub?.last_name,
          displayName: pp?.display_name,
          avatarPath: pp?.avatar_path || pub?.avatar_path || null,
          commune: pp?.commune || pub?.commune || null,
          neighborhood: pp?.neighborhood || pub?.neighborhood || null,
          isVerified,
        }),
      );
    }
  } catch {
    return result;
  }

  return result;
}

function encodeBase64Utf8(value: string): string {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64');
  }
  return '';
}

function encodeTusUploadMetadata(metadata: Record<string, string>): string {
  return Object.entries(metadata)
    .map(([key, val]) => `${key} ${encodeBase64Utf8(val)}`)
    .join(',');
}

function createDefaultBrowserXhrTransport(): ChatHttpTransport | null {
  if (typeof XMLHttpRequest === 'undefined') {
    return null;
  }
  return {
    request(req: ChatHttpRequest): Promise<ChatHttpResponse> {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(req.method, req.url, true);
        if (req.timeoutMs && req.timeoutMs > 0) {
          xhr.timeout = req.timeoutMs;
        }
        for (const [k, v] of Object.entries(req.headers)) {
          if (k.toLowerCase() === 'content-length') continue;
          xhr.setRequestHeader(k, v);
        }

        const onAbort = () => {
          xhr.abort();
        };
        if (req.signal) {
          if (req.signal.aborted) {
            reject(new DOMException('Upload cancelled', 'AbortError'));
            return;
          }
          req.signal.addEventListener('abort', onAbort, { once: true });
        }

        const cleanupSignal = () => {
          if (req.signal) {
            req.signal.removeEventListener('abort', onAbort);
          }
        };

        if (req.onUploadProgress && xhr.upload) {
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              req.onUploadProgress?.(ev.loaded, ev.total);
            }
          };
        }

        xhr.onload = () => {
          cleanupSignal();
          const rawHeaders = xhr.getAllResponseHeaders();
          const parsedHeaders: Record<string, string> = {};
          for (const line of rawHeaders.split(/[\r\n]+/)) {
            const idx = line.indexOf(':');
            if (idx > 0) {
              const name = line.slice(0, idx).trim().toLowerCase();
              const val = line.slice(idx + 1).trim();
              parsedHeaders[name] = val;
            }
          }
          resolve({
            status: xhr.status,
            headers: parsedHeaders,
            bodyText: xhr.responseText ?? '',
          });
        };

        xhr.onerror = () => {
          cleanupSignal();
          reject(new Error('Network error during file upload'));
        };

        xhr.ontimeout = () => {
          cleanupSignal();
          reject(new Error('Timeout during file upload'));
        };

        xhr.onabort = () => {
          cleanupSignal();
          reject(new DOMException('Upload cancelled', 'AbortError'));
        };

        xhr.send((req.body as XMLHttpRequestBodyInit | undefined) ?? null);
      });
    },
  };
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { name?: string; message?: string };
  return (
    record.name === 'AbortError' ||
    String(record.message ?? '').toLowerCase().includes('abort') ||
    String(record.message ?? '').toLowerCase().includes('cancel')
  );
}

/**
 * Télécharge de façon sûre une pièce jointe depuis son URL signée Supabase
 * en Blob binaire brut sans jamais ouvrir/exécuter HTML, SVG ou JS dans un onglet.
 */
export async function downloadChatAttachmentBlob(
  signedUrl: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; contentType: string }> {
  if (!signedUrl || isForbiddenChatPublicUrl(signedUrl)) {
    throw new Error('URL signée invalide ou interdite.');
  }
  const response = await fetch(signedUrl, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    throw new Error(`Téléchargement impossible (${response.status}).`);
  }
  const blob = await response.blob();
  const contentType =
    response.headers.get('content-type') || blob.type || 'application/octet-stream';
  return { blob, contentType };
}

/**
 * Adaptateur Supabase réel de messagerie SUNGA.
 * - Bucket privé `sunga-chat-files` (250 Mo max, `allowed_mime_types: null`).
 * - Upload standard (<= 6 Mo) et upload résumable TUS (> 6 Mo).
 * - URL signées temporaires uniquement.
 * - Identité des correspondants via `get_chat_contact_profiles(p_conversation_id)`.
 */
export function createSupabaseChatAdapter(
  getClient: () => SupabaseChatClientLike | null,
  options: SupabaseChatAdapterOptions = {},
): ChatServiceAdapter {
  const signedUrlTtl = options.signedUrlTtlSeconds ?? CHAT_SIGNED_URL_TTL_SECONDS;
  const defaultPageSize = normalizeChatPageLimit(options.pageSize ?? DEFAULT_CHAT_PAGE_SIZE);
  const resolveSummaries = options.resolveUserSummaries ?? defaultResolveUserSummaries;
  const tusThresholdBytes = options.tusThresholdBytes ?? CHAT_TUS_UPLOAD_THRESHOLD_BYTES;
  const tusChunkSizeBytes = options.tusChunkSizeBytes ?? CHAT_TUS_CHUNK_SIZE_BYTES;

  async function requireClientAndUser(
    explicitUserId?: string,
  ): Promise<
    | { ok: true; client: SupabaseChatClientLike; userId: string; accessToken: string }
    | { ok: false; result: ChatOperationResult<never> }
  > {
    const client = getClient();
    if (!client) {
      return {
        ok: false,
        result: {
          success: false,
          errorCode: 'NOT_CONFIGURED',
          requiresConfiguration: true,
          error:
            'Supabase n’est pas configuré (VITE_SUPABASE_ANON_KEY absente). Aucune donnée distante n’a été consultée.',
        },
      };
    }

    const { data, error } = await client.auth.getSession();
    const sessionUserId = data.session?.user?.id ?? '';
    const accessToken =
      typeof data.session?.access_token === 'string' ? data.session.access_token : '';
    if (error || !sessionUserId) {
      return {
        ok: false,
        result: {
          success: false,
          errorCode: 'UNAUTHENTICATED',
          error: 'Connectez-vous à votre compte SUNGA pour accéder à la messagerie.',
        },
      };
    }
    if (explicitUserId && explicitUserId !== sessionUserId) {
      return {
        ok: false,
        result: {
          success: false,
          errorCode: 'PERMISSION_DENIED',
          error: 'Identifiant utilisateur incohérent avec la session active.',
        },
      };
    }
    return { ok: true, client, userId: sessionUserId, accessToken };
  }

  async function getAttachmentSignedUrlInternal(
    client: SupabaseChatClientLike,
    params: {
      objectPath: string;
      conversationId?: string;
      expiresInSeconds?: number;
    },
  ): Promise<ChatOperationResult<{ signedUrl: string; expiresAt: string }>> {
    if (isForbiddenChatPublicUrl(params.objectPath)) {
      return {
        success: false,
        errorCode: 'PUBLIC_URL_FORBIDDEN',
        error: 'Les URL publiques sont interdites pour le bucket privé sunga-chat-files.',
      };
    }
    if (!isValidChatAttachmentObjectPath(params.objectPath, params.conversationId)) {
      return {
        success: false,
        errorCode: 'INVALID_OBJECT_PATH',
        error: 'Chemin de pièce jointe invalide.',
      };
    }

    const ttl = Math.max(60, Math.min(params.expiresInSeconds ?? signedUrlTtl, 3600 * 6));
    const { data, error } = await client.storage
      .from(CHAT_STORAGE_BUCKET)
      .createSignedUrl(params.objectPath, ttl);

    if (error || !data?.signedUrl) {
      const classified = classifySupabaseError(error);
      return {
        success: false,
        errorCode: classified.code === 'PERMISSION_DENIED' ? 'PERMISSION_DENIED' : 'SIGNING_FAILED',
        error: classified.message || 'Impossible de générer une URL signée pour cette pièce jointe.',
      };
    }
    if (isForbiddenChatPublicUrl(data.signedUrl)) {
      return {
        success: false,
        errorCode: 'PUBLIC_URL_FORBIDDEN',
        error: 'URL publique rejetée pour des raisons de sécurité.',
      };
    }

    return {
      success: true,
      data: {
        signedUrl: data.signedUrl,
        expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      },
    };
  }

  return {
    mode: 'supabase_remote',
    isSynchronized: true,
    capabilities: SUPABASE_CHAT_ADAPTER_CAPABILITIES,

    async loadConversations(params) {
      const authCtx = await requireClientAndUser(params?.currentUserId);
      if (!authCtx.ok) return authCtx.result;
      const { client, userId } = authCtx;

      try {
        // 1. Récupérer les affiliations de l'utilisateur courant
        const myMembersQuery = client.from(
          CHAT_SCHEMA_CONTRACT.tables.conversationMembers,
        ) as SelectChain<SupabaseConversationMemberRow>;
        const myMembersRes = await myMembersQuery
          .select('conversation_id, user_id, joined_at, last_read_at, is_muted')
          .eq('user_id', userId)
          .limit(200);

        if (myMembersRes.error) {
          const classified = classifySupabaseError(myMembersRes.error);
          return { success: false, errorCode: classified.code, error: classified.message };
        }

        const myMemberships = myMembersRes.data ?? [];
        if (myMemberships.length === 0) {
          return { success: true, data: [] };
        }

        const convIds = Array.from(new Set(myMemberships.map((m) => m.conversation_id)));

        // 2. Récupérer les conversations autorisées par RLS
        const convQuery = client.from(
          CHAT_SCHEMA_CONTRACT.tables.conversations,
        ) as SelectChain<SupabaseConversationRow>;
        const convRes = await convQuery
          .select('id, created_by, conversation_type, title, created_at, last_message_at')
          .in('id', convIds)
          .order('last_message_at', { ascending: false, nullsFirst: false })
          .limit(convIds.length);

        if (convRes.error) {
          const classified = classifySupabaseError(convRes.error);
          return { success: false, errorCode: classified.code, error: classified.message };
        }

        const conversations = convRes.data ?? [];
        if (conversations.length === 0) {
          return { success: true, data: [] };
        }

        // 3. Récupérer tous les membres de ces conversations
        const allMembersQuery = client.from(
          CHAT_SCHEMA_CONTRACT.tables.conversationMembers,
        ) as SelectChain<SupabaseConversationMemberRow>;
        const allMembersRes = await allMembersQuery
          .select('conversation_id, user_id, joined_at, last_read_at, is_muted')
          .in('conversation_id', convIds)
          .limit(500);

        const allMembers = !allMembersRes.error && Array.isArray(allMembersRes.data)
          ? allMembersRes.data
          : myMemberships;

        const otherUserIds = Array.from(
          new Set(allMembers.filter((m) => m.user_id !== userId).map((m) => m.user_id)),
        );
        let userSummaries: Map<string, SupabaseChatUserSummary>;
        let conversationSummaries = new Map<string, SupabaseChatUserSummary>();
        if (options.resolveUserSummaries) {
          userSummaries = await resolveSummaries(client, otherUserIds);
        } else {
          const rpcResolved = await resolveParticipantsViaRpc(client, convIds, userId);
          userSummaries = rpcResolved.byUserId;
          conversationSummaries = rpcResolved.byConversationId;
          const missingIds = otherUserIds.filter((uid) => !userSummaries.has(uid));
          if (missingIds.length > 0) {
            const fallbackSummaries = await defaultResolveUserSummaries(client, missingIds);
            for (const [uid, summary] of fallbackSummaries.entries()) {
              userSummaries.set(uid, summary);
            }
          }
        }

        // 4. Charger les derniers messages pour l'aperçu et le compteur de non-lus basé sur last_read_at
        const recentMsgsQuery = client.from(
          CHAT_SCHEMA_CONTRACT.tables.messages,
        ) as SelectChain<SupabaseMessageRow>;
        const recentMsgsRes = await recentMsgsQuery
          .select(
            'id, conversation_id, sender_id, message_type, body, reply_to, created_at, edited_at, deleted_at',
          )
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(Math.min(convIds.length * 10, 500));

        const recentMsgs = !recentMsgsRes.error && Array.isArray(recentMsgsRes.data)
          ? recentMsgsRes.data
          : [];

        const mapped = conversations.map((conv) => {
          const convMembers = allMembers.filter((m) => m.conversation_id === conv.id);
          const otherMember = convMembers.find((m) => m.user_id !== userId);
          const convMessages = recentMsgs.filter((msg) => msg.conversation_id === conv.id);
          const latestRow = convMessages[0] ?? null;

          const latestUi = latestRow
            ? mapSupabaseMessageToUi({
                row: latestRow,
                currentUserId: userId,
                otherMemberLastReadAt: otherMember?.last_read_at ?? null,
              })
            : null;

          const unreadCandidates = convMessages.map((msg) => ({
            sender: (msg.sender_id === userId ? 'me' : 'them') as 'me' | 'them',
            createdAt: msg.created_at,
          }));

          return mapSupabaseConversationToUi({
            conversation: conv,
            members: convMembers,
            currentUserId: userId,
            lastMessage: latestUi,
            unreadMessages: unreadCandidates,
            userSummaries,
            conversationSummary: conversationSummaries.get(conv.id),
          });
        });

        return { success: true, data: mapped };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Impossible de charger les conversations Supabase.',
        };
      }
    },

    async openOrCreateDirectConversation(input: CreateDirectConversationInput) {
      const check = validateDirectConversationRequest(input.currentUserId, input.otherUserId);
      if (!check.valid) {
        return {
          success: false,
          errorCode: check.errorCode,
          error: check.error,
        };
      }

      const authCtx = await requireClientAndUser(input.currentUserId);
      if (!authCtx.ok) return authCtx.result;
      const { client } = authCtx;

      try {
        // Utilise strictement la RPC confirmée create_direct_conversation(p_other_user_id)
        const { data, error } = await client.rpc(
          CHAT_SCHEMA_CONTRACT.rpcs.createDirectConversation,
          { p_other_user_id: input.otherUserId.trim() },
        );

        if (error) {
          const classified = classifySupabaseError(error);
          return {
            success: false,
            errorCode: classified.code,
            error: classified.message,
          };
        }

        const convId =
          typeof data === 'string'
            ? data
            : data && typeof data === 'object'
              ? typeof (data as { id?: unknown }).id === 'string'
                ? (data as { id: string }).id
                : typeof (data as { conversation_id?: unknown }).conversation_id === 'string'
                  ? (data as { conversation_id: string }).conversation_id
                  : ''
              : '';

        if (!isValidUuid(convId)) {
          return {
            success: false,
            errorCode: 'UNKNOWN_ERROR',
            error: 'Réponse invalide de create_direct_conversation.',
          };
        }

        return { success: true, data: { conversationId: convId } };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Erreur réseau lors de la création de la conversation.',
        };
      }
    },

    async loadMessagesPage(input: LoadMessagesInput): Promise<ChatOperationResult<ChatPaginatedMessagesResult>> {
      if (!isValidUuid(input.conversationId)) {
        return {
          success: false,
          errorCode: 'INVALID_INPUT',
          error: 'Identifiant de conversation invalide.',
        };
      }

      const authCtx = await requireClientAndUser(input.currentUserId);
      if (!authCtx.ok) return authCtx.result;
      const { client, userId } = authCtx;
      const limit = normalizeChatPageLimit(input.limit ?? defaultPageSize);

      try {
        let query = (client.from(CHAT_SCHEMA_CONTRACT.tables.messages) as SelectChain<SupabaseMessageRow>)
          .select(
            'id, conversation_id, sender_id, message_type, body, reply_to, created_at, edited_at, deleted_at',
          )
          .eq('conversation_id', input.conversationId);

        if (input.beforeCreatedAt) {
          query = query.lt('created_at', input.beforeCreatedAt);
        }

        // Récupère limit + 1 pour détecter fidèlement la pagination `hasMore`.
        const { data, error } = await query
          .order('created_at', { ascending: false })
          .limit(limit + 1);

        if (error) {
          const classified = classifySupabaseError(error);
          return { success: false, errorCode: classified.code, error: classified.message };
        }

        const rawRows = Array.isArray(data) ? data : [];
        const hasMore = rawRows.length > limit;
        const pageRowsDesc = hasMore ? rawRows.slice(0, limit) : rawRows;
        const pageRowsAsc = [...pageRowsDesc].reverse();

        if (pageRowsAsc.length === 0) {
          return {
            success: true,
            data: { messages: [], hasMore: false, nextCursor: null },
          };
        }

        const msgIds = pageRowsAsc.map((r) => r.id);

        // Charger les pièces jointes associées
        const attMap = new Map<string, ChatAttachment[]>();
        try {
          const attQuery = client.from(
            CHAT_SCHEMA_CONTRACT.tables.messageAttachments,
          ) as SelectChain<SupabaseMessageAttachmentRow>;
          const attRes = await attQuery
            .select(
              'id, message_id, conversation_id, uploader_id, object_path, file_name, mime_type, size_bytes, created_at',
            )
            .eq('conversation_id', input.conversationId)
            .in('message_id', msgIds)
            .limit(500);

          if (!attRes.error && Array.isArray(attRes.data)) {
            const validRows = attRes.data.filter((attRow) =>
              isValidChatAttachmentObjectPath(attRow.object_path, input.conversationId),
            );
            const signedEntries = await Promise.all(
              validRows.map(async (attRow) => {
                const signed = await getAttachmentSignedUrlInternal(client, {
                  objectPath: attRow.object_path,
                  conversationId: input.conversationId,
                });
                return {
                  messageId: attRow.message_id,
                  attachment: mapSupabaseAttachmentToUi(
                    attRow,
                    signed.success ? signed.data?.signedUrl : undefined,
                    signed.success ? signed.data?.expiresAt : undefined,
                  ),
                };
              }),
            );
            for (const entry of signedEntries) {
              const list = attMap.get(entry.messageId) ?? [];
              list.push(entry.attachment);
              attMap.set(entry.messageId, list);
            }
          }
        } catch {
          // Ne pas bloquer la lecture des messages texte si le chargement des pièces jointes échoue.
        }

        // Index pour résoudre les aperçus reply_to présents dans la page
        const replyLookup = new Map<string, SupabaseMessageRow>();
        for (const r of pageRowsAsc) {
          replyLookup.set(r.id, r);
        }

        const messages = pageRowsAsc.map((row) =>
          mapSupabaseMessageToUi({
            row,
            currentUserId: userId,
            otherMemberLastReadAt: input.otherMemberLastReadAt ?? null,
            attachments: attMap.get(row.id) ?? [],
            replyLookup,
          }),
        );

        return {
          success: true,
          data: {
            messages,
            hasMore,
            nextCursor: hasMore ? pageRowsAsc[0].created_at : null,
          },
        };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Impossible de charger les messages distants.',
        };
      }
    },

    async sendMessage(input: SendMessageInput) {
      const clientRequestId =
        input.clientRequestId && isValidUuid(input.clientRequestId.trim())
          ? input.clientRequestId.trim()
          : createClientRequestId();

      const files = input.files ?? [];
      const check = validateSendMessageInput({ ...input, files });
      if (!check.valid) {
        return {
          success: false,
          errorCode: check.errorCode,
          error: check.error,
          clientRequestId,
        };
      }
      if (!isValidUuid(input.conversationId)) {
        return {
          success: false,
          errorCode: 'INVALID_INPUT',
          error: 'Identifiant de conversation invalide.',
          clientRequestId,
        };
      }
      if (input.replyTo && !isValidUuid(input.replyTo)) {
        return {
          success: false,
          errorCode: 'INVALID_INPUT',
          error: 'Identifiant reply_to invalide.',
          clientRequestId,
        };
      }

      // Valider chaque fichier avant toute opération réseau (limite 250 Mo, allowed_mime_types: null)
      const validatedFiles: Array<{
        file: File;
        normalizedMimeType: string;
        uploadContentType: string;
        kind: ChatAttachment['kind'];
      }> = [];
      for (const file of files) {
        const fileCheck = validateRemoteChatFile({
          name: file.name,
          size: file.size,
          type: file.type,
        });
        if (!fileCheck.valid || !fileCheck.normalizedMimeType || !fileCheck.uploadContentType) {
          return {
            success: false,
            errorCode: 'INVALID_INPUT',
            error: fileCheck.error || `Fichier invalide : ${file.name}`,
            clientRequestId,
          };
        }
        validatedFiles.push({
          file,
          normalizedMimeType: fileCheck.normalizedMimeType,
          uploadContentType: fileCheck.uploadContentType,
          kind: classifyAttachmentKind(fileCheck.normalizedMimeType, file.name),
        });
      }

      if (input.signal?.aborted) {
        return {
          success: false,
          errorCode: 'CANCELLED',
          error: 'Envoi annulé.',
          clientRequestId,
        };
      }

      const authCtx = await requireClientAndUser(input.senderId);
      if (!authCtx.ok) {
        return { ...authCtx.result, clientRequestId };
      }
      const { client, userId, accessToken } = authCtx;

      const uploadedPaths: string[] = [];
      const cleanupUploadedObjects = async (): Promise<boolean> => {
        if (uploadedPaths.length === 0) return false;
        try {
          const rmRes = await client.storage
            .from(CHAT_STORAGE_BUCKET)
            .remove([...uploadedPaths]);
          return !rmRes.error;
        } catch {
          return false;
        }
      };

      const httpTransport = options.httpTransport ?? createDefaultBrowserXhrTransport();
      const resolvedSupabaseUrl = (options.supabaseUrl ?? getSupabaseUrl()).replace(/\/+$/, '');
      const resolvedAnonKey = (options.supabaseAnonKey ?? getSupabaseAnonKey()).trim();
      const canUseHttpTransport = Boolean(
        httpTransport &&
          resolvedSupabaseUrl &&
          accessToken &&
          (resolvedAnonKey || options.httpTransport),
      );

      try {
        // 1. Upload sécurisé vers le bucket privé `sunga-chat-files` AVANT création des métadonnées `message_attachments`.
        const stagedUploads: Array<{
          objectPath: string;
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          kind: ChatAttachment['kind'];
        }> = [];

        if (validatedFiles.length > 0) {
          const reqPrefix = clientRequestId.replace(/-/g, '').slice(0, 12);
          const totalFiles = validatedFiles.length;

          for (let i = 0; i < totalFiles; i += 1) {
            const entry = validatedFiles[i];
            if (input.signal?.aborted) {
              input.onUploadProgress?.({
                clientRequestId,
                fileIndex: i,
                fileName: entry.file.name,
                totalFiles,
                loadedBytes: 0,
                totalBytes: entry.file.size,
                percent: 0,
                status: 'cancelled',
              });
              const cleaned = await cleanupUploadedObjects();
              return {
                success: false,
                errorCode: 'CANCELLED',
                error: 'Envoi annulé.',
                cleanupPerformed: cleaned,
                clientRequestId,
              };
            }

            const resumeEntry = input.resumeUploads?.[i];
            const reusablePath =
              resumeEntry?.objectPath &&
              isValidChatAttachmentObjectPath(resumeEntry.objectPath, input.conversationId, userId)
                ? resumeEntry.objectPath
                : null;
            const pathRes = reusablePath
              ? { objectPath: reusablePath }
              : buildChatAttachmentObjectPath(
                  input.conversationId,
                  userId,
                  entry.file.name,
                  `${reqPrefix}_${i}`,
                );

            if (
              !pathRes.objectPath ||
              !isValidChatAttachmentObjectPath(pathRes.objectPath, input.conversationId, userId)
            ) {
              const cleaned = await cleanupUploadedObjects();
              return {
                success: false,
                errorCode: 'INVALID_OBJECT_PATH',
                error: pathRes.error || 'Chemin de stockage de pièce jointe invalide.',
                cleanupPerformed: cleaned,
                clientRequestId,
              };
            }

            const objectPath = pathRes.objectPath;
            const emitProgress = (
              loadedBytes: number,
              status: 'uploading' | 'uploaded' | 'failed' | 'cancelled',
              tusUrl?: string | null,
              errorMessage?: string,
            ) => {
              const clampedLoaded = Math.max(0, Math.min(entry.file.size, loadedBytes));
              const percent =
                status === 'uploaded'
                  ? 100
                  : entry.file.size > 0
                    ? Math.min(99, Math.round((clampedLoaded / entry.file.size) * 100))
                    : 0;
              input.onUploadProgress?.({
                clientRequestId,
                fileIndex: i,
                fileName: entry.file.name,
                totalFiles,
                loadedBytes: clampedLoaded,
                totalBytes: entry.file.size,
                percent,
                status,
                objectPath,
                tusUploadUrl: tusUrl,
                errorMessage,
              });
            };

            const saveCheckpoint = (checkpoint: ChatStagedUploadResumeEntry) => {
              input.onUploadCheckpoint?.(i, checkpoint);
            };

            if (resumeEntry?.uploaded) {
              uploadedPaths.push(objectPath);
              emitProgress(entry.file.size, 'uploaded', resumeEntry.tusUploadUrl ?? null);
            } else if (
              entry.file.size > tusThresholdBytes &&
              canUseHttpTransport &&
              httpTransport
            ) {
              // Upload résumable TUS 1.0.0 pour gros fichiers (> 6 Mo jusqu'à 250 Mo)
              const baseHeaders: Record<string, string> = {
                Authorization: `Bearer ${accessToken}`,
                ...(resolvedAnonKey ? { apikey: resolvedAnonKey } : {}),
                'Tus-Resumable': '1.0.0',
              };

              let tusUploadUrl = resumeEntry?.tusUploadUrl ?? null;
              let offset = 0;

              const queryTusOffset = async (targetUrl: string): Promise<{ ok: boolean; offset: number; expired?: boolean }> => {
                try {
                  const headRes = await httpTransport.request({
                    method: 'HEAD',
                    url: targetUrl,
                    headers: baseHeaders,
                    timeoutMs: 30_000,
                    signal: input.signal,
                  });
                  if (headRes.status >= 200 && headRes.status < 300) {
                    const parsedOffset = Number(headRes.headers['upload-offset']);
                    return {
                      ok: true,
                      offset: Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0,
                    };
                  }
                  if (headRes.status === 404 || headRes.status === 410 || headRes.status === 412) {
                    return { ok: false, offset: 0, expired: true };
                  }
                  return { ok: false, offset: 0 };
                } catch {
                  return { ok: false, offset: 0 };
                }
              };

              if (tusUploadUrl) {
                const head = await queryTusOffset(tusUploadUrl);
                if (head.ok) {
                  offset = head.offset;
                } else {
                  tusUploadUrl = null;
                  offset = 0;
                }
              }

              if (!tusUploadUrl) {
                try {
                  const createRes = await httpTransport.request({
                    method: 'POST',
                    url: `${resolvedSupabaseUrl}/storage/v1/upload/resumable`,
                    headers: {
                      ...baseHeaders,
                      'Upload-Length': String(entry.file.size),
                      'Upload-Metadata': encodeTusUploadMetadata({
                        bucketName: CHAT_STORAGE_BUCKET,
                        objectName: objectPath,
                        contentType: entry.uploadContentType,
                        cacheControl: '3600',
                      }),
                      'x-upsert': 'false',
                    },
                    timeoutMs: 30_000,
                    signal: input.signal,
                  });

                  if (createRes.status < 200 || createRes.status >= 300) {
                    const rawBody = createRes.bodyText.toLowerCase();
                    const isDup =
                      createRes.status === 409 ||
                      rawBody.includes('already exists') ||
                      rawBody.includes('duplicate');
                    if (isDup) {
                      offset = entry.file.size;
                    } else {
                      const errCode: ChatOperationErrorCode =
                        createRes.status === 401
                          ? 'UNAUTHENTICATED'
                          : createRes.status === 403
                            ? 'PERMISSION_DENIED'
                            : createRes.status >= 500
                              ? 'NETWORK_ERROR'
                              : 'UPLOAD_FAILED';
                      const errMsg = `Échec d’initialisation du transfert pour « ${entry.file.name} » (${createRes.status}).`;
                      emitProgress(0, 'failed', null, errMsg);
                      const cleaned = await cleanupUploadedObjects();
                      return {
                        success: false,
                        errorCode: errCode,
                        error: errMsg,
                        cleanupPerformed: cleaned,
                        clientRequestId,
                      };
                    }
                  } else {
                    const loc = createRes.headers['location'] ?? '';
                    if (!loc) {
                      const errMsg = `Réponse TUS invalide pour « ${entry.file.name} ».`;
                      emitProgress(0, 'failed', null, errMsg);
                      const cleaned = await cleanupUploadedObjects();
                      return {
                        success: false,
                        errorCode: 'UPLOAD_FAILED',
                        error: errMsg,
                        cleanupPerformed: cleaned,
                        clientRequestId,
                      };
                    }
                    tusUploadUrl = new URL(loc, resolvedSupabaseUrl).toString();
                    saveCheckpoint({
                      objectPath,
                      tusUploadUrl,
                      uploaded: false,
                      fileName: entry.file.name,
                      mimeType: entry.normalizedMimeType,
                      uploadContentType: entry.uploadContentType,
                      sizeBytes: entry.file.size,
                    });
                  }
                } catch (err) {
                  if (isAbortError(err) || input.signal?.aborted) {
                    emitProgress(0, 'cancelled', tusUploadUrl);
                    const cleaned = await cleanupUploadedObjects();
                    return {
                      success: false,
                      errorCode: 'CANCELLED',
                      error: 'Envoi annulé.',
                      cleanupPerformed: cleaned,
                      clientRequestId,
                    };
                  }
                  const errMsg = getGuardNetworkErrorMessage('fr');
                  emitProgress(0, 'failed', null, errMsg);
                  const cleaned = await cleanupUploadedObjects();
                  return {
                    success: false,
                    errorCode: 'NETWORK_ERROR',
                    error: errMsg,
                    cleanupPerformed: cleaned,
                    clientRequestId,
                  };
                }
              }

              emitProgress(offset, 'uploading', tusUploadUrl);

              let chunkRetries = 0;
              while (offset < entry.file.size && tusUploadUrl) {
                if (input.signal?.aborted) {
                  emitProgress(offset, 'cancelled', tusUploadUrl);
                  const cleaned = await cleanupUploadedObjects();
                  return {
                    success: false,
                    errorCode: 'CANCELLED',
                    error: 'Envoi annulé.',
                    cleanupPerformed: cleaned,
                    clientRequestId,
                  };
                }

                const baseOffset = offset;
                const nextEnd = Math.min(entry.file.size, baseOffset + tusChunkSizeBytes);
                const chunkBlob = entry.file.slice(baseOffset, nextEnd);

                try {
                  const patchRes = await httpTransport.request({
                    method: 'PATCH',
                    url: tusUploadUrl,
                    headers: {
                      ...baseHeaders,
                      'Upload-Offset': String(baseOffset),
                      'Content-Type': 'application/offset+octet-stream',
                    },
                    body: chunkBlob,
                    timeoutMs: 90_000,
                    signal: input.signal,
                    onUploadProgress: (loadedInChunk) => {
                      emitProgress(baseOffset + loadedInChunk, 'uploading', tusUploadUrl);
                    },
                  });

                  if (patchRes.status >= 200 && patchRes.status < 300) {
                    const headerOffset = Number(patchRes.headers['upload-offset']);
                    offset =
                      Number.isFinite(headerOffset) && headerOffset > baseOffset
                        ? headerOffset
                        : nextEnd;
                    chunkRetries = 0;
                    emitProgress(
                      offset,
                      offset >= entry.file.size ? 'uploaded' : 'uploading',
                      tusUploadUrl,
                    );
                    continue;
                  }

                  if (
                    (patchRes.status === 409 || patchRes.status >= 500) &&
                    chunkRetries < 2
                  ) {
                    chunkRetries += 1;
                    const head = await queryTusOffset(tusUploadUrl);
                    if (head.ok) {
                      offset = head.offset;
                      continue;
                    }
                  }

                  const errCode: ChatOperationErrorCode =
                    patchRes.status === 403
                      ? 'PERMISSION_DENIED'
                      : patchRes.status === 401
                        ? 'UNAUTHENTICATED'
                        : patchRes.status >= 500
                          ? 'NETWORK_ERROR'
                          : 'UPLOAD_FAILED';
                  const errMsg = `Échec du transfert de « ${entry.file.name} » (${patchRes.status}).`;
                  emitProgress(offset, 'failed', tusUploadUrl, errMsg);
                  // Conserve tusUploadUrl dans le checkpoint pour permettre une reprise sans perte
                  return {
                    success: false,
                    errorCode: errCode,
                    error: errMsg,
                    cleanupPerformed: false,
                    clientRequestId,
                  };
                } catch (err) {
                  if (isAbortError(err) || input.signal?.aborted) {
                    emitProgress(offset, 'cancelled', tusUploadUrl);
                    const cleaned = await cleanupUploadedObjects();
                    return {
                      success: false,
                      errorCode: 'CANCELLED',
                      error: 'Envoi annulé.',
                      cleanupPerformed: cleaned,
                      clientRequestId,
                    };
                  }
                  if (chunkRetries < 2) {
                    chunkRetries += 1;
                    const head = await queryTusOffset(tusUploadUrl);
                    if (head.ok) {
                      offset = head.offset;
                      continue;
                    }
                  }
                  const errMsg =
                    'Connexion interrompue pendant le transfert. Appuyez sur Réessayer pour reprendre.';
                  emitProgress(offset, 'failed', tusUploadUrl, errMsg);
                  return {
                    success: false,
                    errorCode: 'NETWORK_ERROR',
                    error: errMsg,
                    cleanupPerformed: false,
                    clientRequestId,
                  };
                }
              }

              saveCheckpoint({
                objectPath,
                tusUploadUrl,
                uploaded: true,
                fileName: entry.file.name,
                mimeType: entry.normalizedMimeType,
                uploadContentType: entry.uploadContentType,
                sizeBytes: entry.file.size,
              });
              uploadedPaths.push(objectPath);
              emitProgress(entry.file.size, 'uploaded', tusUploadUrl);
            } else if (canUseHttpTransport && httpTransport) {
              // Upload standard authentifié (<= 6 Mo) avec progression réelle et annulation
              emitProgress(0, 'uploading');
              const encodedPath = objectPath
                .split('/')
                .map((seg) => encodeURIComponent(seg))
                .join('/');
              const objectEndpoint = `${resolvedSupabaseUrl}/storage/v1/object/${CHAT_STORAGE_BUCKET}/${encodedPath}`;
              try {
                const postRes = await httpTransport.request({
                  method: 'POST',
                  url: objectEndpoint,
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    ...(resolvedAnonKey ? { apikey: resolvedAnonKey } : {}),
                    'Content-Type': entry.uploadContentType,
                    'Cache-Control': 'max-age=3600',
                    'x-upsert': 'false',
                  },
                  body: entry.file,
                  timeoutMs: 120_000,
                  signal: input.signal,
                  onUploadProgress: (loaded) => {
                    emitProgress(loaded, 'uploading');
                  },
                });

                if (postRes.status >= 200 && postRes.status < 300) {
                  uploadedPaths.push(objectPath);
                  saveCheckpoint({
                    objectPath,
                    tusUploadUrl: null,
                    uploaded: true,
                    fileName: entry.file.name,
                    mimeType: entry.normalizedMimeType,
                    uploadContentType: entry.uploadContentType,
                    sizeBytes: entry.file.size,
                  });
                  emitProgress(entry.file.size, 'uploaded');
                } else {
                  const rawBody = postRes.bodyText.toLowerCase();
                  const isDup =
                    postRes.status === 409 ||
                    rawBody.includes('already exists') ||
                    rawBody.includes('duplicate');
                  if (isDup) {
                    uploadedPaths.push(objectPath);
                    saveCheckpoint({
                      objectPath,
                      tusUploadUrl: null,
                      uploaded: true,
                      fileName: entry.file.name,
                      mimeType: entry.normalizedMimeType,
                      uploadContentType: entry.uploadContentType,
                      sizeBytes: entry.file.size,
                    });
                    emitProgress(entry.file.size, 'uploaded');
                  } else {
                    const errCode: ChatOperationErrorCode =
                      postRes.status === 403
                        ? 'PERMISSION_DENIED'
                        : postRes.status === 401
                          ? 'UNAUTHENTICATED'
                          : postRes.status >= 500
                            ? 'NETWORK_ERROR'
                            : 'UPLOAD_FAILED';
                    const errMsg = `Échec de l’envoi du fichier « ${entry.file.name} ».`;
                    emitProgress(0, 'failed', null, errMsg);
                    const cleaned = await cleanupUploadedObjects();
                    return {
                      success: false,
                      errorCode: errCode,
                      error: errMsg,
                      cleanupPerformed: cleaned,
                      clientRequestId,
                    };
                  }
                }
              } catch (err) {
                if (isAbortError(err) || input.signal?.aborted) {
                  emitProgress(0, 'cancelled');
                  const cleaned = await cleanupUploadedObjects();
                  return {
                    success: false,
                    errorCode: 'CANCELLED',
                    error: 'Envoi annulé.',
                    cleanupPerformed: cleaned,
                    clientRequestId,
                  };
                }
                const errMsg = 'Connexion interrompue pendant l’envoi du fichier. Veuillez réessayer.';
                emitProgress(0, 'failed', null, errMsg);
                const cleaned = await cleanupUploadedObjects();
                return {
                  success: false,
                  errorCode: 'NETWORK_ERROR',
                  error: errMsg,
                  cleanupPerformed: cleaned,
                  clientRequestId,
                };
              }
            } else {
              // Fallback SDK standard (@supabase/supabase-js ou client mocké en mémoire)
              emitProgress(0, 'uploading');
              const uploadRes = await client.storage
                .from(CHAT_STORAGE_BUCKET)
                .upload(objectPath, entry.file, {
                  contentType: entry.uploadContentType,
                  upsert: false,
                });

              if (input.signal?.aborted) {
                emitProgress(0, 'cancelled');
                const cleaned = await cleanupUploadedObjects();
                return {
                  success: false,
                  errorCode: 'CANCELLED',
                  error: 'Envoi annulé.',
                  cleanupPerformed: cleaned,
                  clientRequestId,
                };
              }

              if (uploadRes.error) {
                const rawMsg = String(uploadRes.error.message ?? '').toLowerCase();
                const isDuplicate =
                  rawMsg.includes('already exists') ||
                  rawMsg.includes('duplicate') ||
                  uploadRes.error.code === '409';
                if (!isDuplicate) {
                  emitProgress(0, 'failed', null, uploadRes.error.message);
                  const cleaned = await cleanupUploadedObjects();
                  const classified = classifySupabaseError(uploadRes.error);
                  return {
                    success: false,
                    errorCode:
                      classified.code === 'PERMISSION_DENIED'
                        ? 'PERMISSION_DENIED'
                        : classified.code === 'NETWORK_ERROR'
                          ? 'NETWORK_ERROR'
                          : 'UPLOAD_FAILED',
                    error:
                      classified.code === 'NETWORK_ERROR'
                        ? 'Connexion interrompue pendant l’envoi du fichier. Veuillez réessayer.'
                        : classified.message || `Échec de l’envoi du fichier « ${entry.file.name} ».`,
                    cleanupPerformed: cleaned,
                    clientRequestId,
                  };
                }
              } else {
                uploadedPaths.push(objectPath);
              }
              saveCheckpoint({
                objectPath,
                tusUploadUrl: null,
                uploaded: true,
                fileName: entry.file.name,
                mimeType: entry.normalizedMimeType,
                uploadContentType: entry.uploadContentType,
                sizeBytes: entry.file.size,
              });
              emitProgress(entry.file.size, 'uploaded');
            }

            stagedUploads.push({
              objectPath,
              fileName: entry.file.name,
              mimeType: entry.normalizedMimeType,
              sizeBytes: entry.file.size,
              kind: entry.kind,
            });
          }
        }

        // 2. Créer le message serveur :
        //    - Texte présent : passage OBLIGATOIRE par SUNGA GUARD (`submit_guarded_message`).
        //    - Pièce jointe seule (texte vide) : insertion directe autorisée dans `public.messages`.
        let effectiveRow: SupabaseMessageRow | null = null;
        const primaryMsgType =
          stagedUploads.length > 0
            ? stagedUploads[0].kind === 'image'
              ? 'image'
              : stagedUploads[0].kind === 'video'
                ? 'video'
                : stagedUploads[0].kind === 'audio'
                  ? 'audio'
                  : 'file'
            : 'text';

        if (check.trimmedBody) {
          const rpcRes = await client.rpc(CHAT_SCHEMA_CONTRACT.rpcs.submitGuardedMessage, {
            p_conversation_id: input.conversationId,
            p_body: check.trimmedBody,
            p_client_request_id: clientRequestId,
            p_reply_to: input.replyTo ?? null,
          });

          if (rpcRes.error) {
            const cleaned = await cleanupUploadedObjects();
            const classified = classifySupabaseError(rpcRes.error);
            return {
              success: false,
              errorCode: classified.code,
              error: classified.message,
              cleanupPerformed: cleaned,
              clientRequestId,
            };
          }

          const parsed = parseSubmitGuardedMessageResponse(rpcRes.data);
          if (!parsed) {
            const cleaned = await cleanupUploadedObjects();
            return {
              success: false,
              errorCode: 'UNKNOWN_ERROR',
              error: 'Réponse inattendue du serveur de messagerie. Aucun message envoyé.',
              cleanupPerformed: cleaned,
              clientRequestId,
            };
          }

          if (parsed.status === 'blocked_by_guard') {
            const cleaned = await cleanupUploadedObjects();
            const userMessage = getGuardBlockedUserMessage('fr', parsed.violations30d);
            return {
              success: false,
              errorCode: 'GUARD_BLOCKED',
              error: userMessage,
              cleanupPerformed: cleaned,
              clientRequestId,
              guardBlock: {
                status: 'blocked_by_guard',
                ruleCodes: parsed.ruleCodes,
                violations30d: parsed.violations30d,
                message: userMessage,
              },
            };
          }

          if (parsed.status === 'messaging_suspended') {
            const cleaned = await cleanupUploadedObjects();
            const suspendedUntil = parsed.suspendedUntil ?? '';
            const userMessage = getGuardSuspendedUserMessage(suspendedUntil, 'fr');
            return {
              success: false,
              errorCode: 'MESSAGING_SUSPENDED',
              error: userMessage,
              cleanupPerformed: cleaned,
              clientRequestId,
              guardSuspension: {
                status: 'messaging_suspended',
                suspendedUntil,
                ruleCodes: parsed.ruleCodes,
                violations30d: parsed.violations30d,
                message: userMessage,
              },
            };
          }

          if (parsed.messageId && parsed.createdAt) {
            effectiveRow = {
              id: parsed.messageId,
              conversation_id: parsed.conversationId ?? input.conversationId,
              sender_id: parsed.senderId ?? userId,
              message_type: parsed.messageType ?? primaryMsgType,
              body: parsed.body !== undefined ? parsed.body : check.trimmedBody,
              reply_to: parsed.replyTo !== undefined ? parsed.replyTo : (input.replyTo ?? null),
              created_at: parsed.createdAt,
              edited_at: parsed.editedAt ?? null,
              deleted_at: parsed.deletedAt ?? null,
            };
          } else if (parsed.messageId) {
            try {
              const msgSelect = client.from(
                CHAT_SCHEMA_CONTRACT.tables.messages,
              ) as SelectChain<SupabaseMessageRow>;
              const fetched = await msgSelect
                .select(
                  'id, conversation_id, sender_id, message_type, body, reply_to, created_at, edited_at, deleted_at',
                )
                .eq('id', parsed.messageId)
                .limit(1);
              if (fetched.data && fetched.data.length > 0) {
                effectiveRow = fetched.data[0];
              }
            } catch {
              // Fallback utilisant la confirmation serveur
            }
          }

          if (!effectiveRow) {
            effectiveRow = {
              id: parsed.messageId ?? clientRequestId,
              conversation_id: parsed.conversationId ?? input.conversationId,
              sender_id: parsed.senderId ?? userId,
              message_type: parsed.messageType ?? primaryMsgType,
              body: parsed.body !== undefined ? parsed.body : check.trimmedBody,
              reply_to: parsed.replyTo !== undefined ? parsed.replyTo : (input.replyTo ?? null),
              created_at: parsed.createdAt ?? new Date().toISOString(),
              edited_at: parsed.editedAt ?? null,
              deleted_at: parsed.deletedAt ?? null,
            };
          }
        } else {
          // Message composé uniquement de pièces jointes
          const msgChain = client.from(
            CHAT_SCHEMA_CONTRACT.tables.messages,
          ) as MutationChain<SupabaseMessageRow>;
          const insertRes = await msgChain
            .insert({
              conversation_id: input.conversationId,
              sender_id: userId,
              message_type: primaryMsgType,
              body: null,
              reply_to: input.replyTo ?? null,
            })
            .select(
              'id, conversation_id, sender_id, message_type, body, reply_to, created_at, edited_at, deleted_at',
            )
            .single();

          if (insertRes.error || !insertRes.data) {
            const cleaned = await cleanupUploadedObjects();
            const classified = classifySupabaseError(insertRes.error);
            return {
              success: false,
              errorCode: classified.code,
              error: classified.message || 'Impossible de créer le message avec pièce jointe.',
              cleanupPerformed: cleaned,
              clientRequestId,
            };
          }
          effectiveRow = insertRes.data;
        }

        // 3. Insérer les métadonnées `message_attachments` (avec déduplication sur reprise)
        const mappedAttachments: ChatAttachment[] = [];
        if (stagedUploads.length > 0) {
          const attSelect = client.from(
            CHAT_SCHEMA_CONTRACT.tables.messageAttachments,
          ) as SelectChain<SupabaseMessageAttachmentRow>;
          const existingAttsRes = await attSelect
            .select(
              'id, message_id, conversation_id, uploader_id, object_path, file_name, mime_type, size_bytes, created_at',
            )
            .eq('conversation_id', input.conversationId)
            .eq('message_id', effectiveRow.id)
            .limit(50);

          const existingByPath = new Map<string, SupabaseMessageAttachmentRow>();
          if (!existingAttsRes.error && Array.isArray(existingAttsRes.data)) {
            for (const row of existingAttsRes.data) {
              existingByPath.set(row.object_path, row);
            }
          }

          for (const staged of stagedUploads) {
            let attRow = existingByPath.get(staged.objectPath) ?? null;
            if (!attRow) {
              const attChain = client.from(
                CHAT_SCHEMA_CONTRACT.tables.messageAttachments,
              ) as MutationChain<SupabaseMessageAttachmentRow>;
              const attInsertRes = await attChain
                .insert({
                  message_id: effectiveRow.id,
                  conversation_id: input.conversationId,
                  uploader_id: userId,
                  object_path: staged.objectPath,
                  file_name: staged.fileName,
                  mime_type: staged.mimeType,
                  size_bytes: staged.sizeBytes,
                })
                .select(
                  'id, message_id, conversation_id, uploader_id, object_path, file_name, mime_type, size_bytes, created_at',
                )
                .single();

              if (attInsertRes.error || !attInsertRes.data) {
                const cleaned = await cleanupUploadedObjects();
                const classified = classifySupabaseError(attInsertRes.error);
                return {
                  success: false,
                  errorCode:
                    classified.code === 'PERMISSION_DENIED'
                      ? 'PERMISSION_DENIED'
                      : 'ATTACHMENT_METADATA_FAILED',
                  error:
                    classified.message ||
                    'Échec de l’enregistrement de la pièce jointe. Le message n’a pas été marqué comme envoyé.',
                  cleanupPerformed: cleaned,
                  clientRequestId,
                };
              }
              attRow = attInsertRes.data;
            }

            const signed = await getAttachmentSignedUrlInternal(client, {
              objectPath: attRow.object_path,
              conversationId: input.conversationId,
            });
            mappedAttachments.push(
              mapSupabaseAttachmentToUi(
                attRow,
                signed.success ? signed.data?.signedUrl : undefined,
                signed.success ? signed.data?.expiresAt : undefined,
              ),
            );
          }
        }

        const mappedMessage = mapSupabaseMessageToUi({
          row: effectiveRow,
          currentUserId: userId,
          attachments: mappedAttachments,
        });

        return {
          success: true,
          clientRequestId,
          data:
            input.replyPreview && effectiveRow.reply_to
              ? { ...mappedMessage, replyPreview: input.replyPreview }
              : mappedMessage,
        };
      } catch (err) {
        const cleaned = await cleanupUploadedObjects();
        if (isAbortError(err) || input.signal?.aborted) {
          return {
            success: false,
            errorCode: 'CANCELLED',
            error: 'Envoi annulé.',
            cleanupPerformed: cleaned,
            clientRequestId,
          };
        }
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: getGuardNetworkErrorMessage('fr'),
          cleanupPerformed: cleaned,
          clientRequestId,
        };
      }
    },

    async markConversationAsRead(params) {
      if (!isValidUuid(params.conversationId)) {
        return {
          success: false,
          errorCode: 'INVALID_INPUT',
          error: 'Identifiant de conversation invalide.',
        };
      }

      const authCtx = await requireClientAndUser(params.userId);
      if (!authCtx.ok) return authCtx.result;
      const { client, userId } = authCtx;
      const readAt = params.readAt ?? new Date().toISOString();

      try {
        const memberChain = client.from(
          CHAT_SCHEMA_CONTRACT.tables.conversationMembers,
        ) as MutationChain<SupabaseConversationMemberRow>;
        const { error } = await memberChain
          .update({ last_read_at: readAt })
          .eq('conversation_id', params.conversationId)
          .eq('user_id', userId);

        if (error) {
          const classified = classifySupabaseError(error);
          return { success: false, errorCode: classified.code, error: classified.message };
        }
        return { success: true, data: { lastReadAt: readAt } };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Impossible de mettre à jour le statut de lecture.',
        };
      }
    },

    async setConversationMuted(params) {
      if (!isValidUuid(params.conversationId)) {
        return {
          success: false,
          errorCode: 'INVALID_INPUT',
          error: 'Identifiant de conversation invalide.',
        };
      }

      const authCtx = await requireClientAndUser(params.userId);
      if (!authCtx.ok) return authCtx.result;
      const { client, userId } = authCtx;

      try {
        const memberChain = client.from(
          CHAT_SCHEMA_CONTRACT.tables.conversationMembers,
        ) as MutationChain<SupabaseConversationMemberRow>;
        const { error } = await memberChain
          .update({ is_muted: params.isMuted })
          .eq('conversation_id', params.conversationId)
          .eq('user_id', userId);

        if (error) {
          const classified = classifySupabaseError(error);
          return { success: false, errorCode: classified.code, error: classified.message };
        }
        return { success: true, data: { isMuted: params.isMuted } };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Impossible de modifier le mode silencieux.',
        };
      }
    },

    async getAttachmentSignedUrl(params) {
      const authCtx = await requireClientAndUser();
      if (!authCtx.ok) return authCtx.result;
      return getAttachmentSignedUrlInternal(authCtx.client, params);
    },

    async loadMessageTranslations(input: LoadMessageTranslationsInput) {
      const uniqueIds = Array.from(
        new Set(input.messageIds.map((id) => id.trim()).filter((id) => isValidUuid(id))),
      );
      if (uniqueIds.length === 0) {
        return { success: true, data: {} };
      }

      const authCtx = await requireClientAndUser(input.currentUserId);
      if (!authCtx.ok) return authCtx.result;
      const { client, userId } = authCtx;
      const targetLanguage = normalizeTargetLanguage(input.targetLanguage);

      try {
        // Lecture stricte de `public.message_translations` limitée au destinataire connecté
        // et à sa langue préférée (`target_language`). Aucune traduction n'est simulée.
        const chain = client.from(
          CHAT_SCHEMA_CONTRACT.tables.messageTranslations,
        ) as SelectChain<SupabaseMessageTranslationRow>;
        const res = await chain
          .select('message_id, recipient_id, target_language, translated_body, provider, created_at')
          .eq('recipient_id', userId)
          .eq('target_language', targetLanguage)
          .in('message_id', uniqueIds)
          .limit(Math.max(100, uniqueIds.length));

        if (res.error) {
          const classified = classifySupabaseError(res.error);
          return {
            success: false,
            errorCode: classified.code,
            error: classified.message,
          };
        }

        const merged = mergeMessageTranslations(
          {},
          res.data ?? [],
          userId,
          targetLanguage,
        );
        return { success: true, data: merged };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: 'Impossible de charger les traductions pour cette conversation.',
        };
      }
    },
  };
}

function summarizeUiMessageForPreview(msg: ChatMessage | undefined): string {
  if (!msg) return '';
  if (msg.text.trim()) return msg.text.trim();
  if (msg.attachments && msg.attachments.length > 0) {
    return msg.attachments.length === 1
      ? `Pièce jointe : ${msg.attachments[0].name}`
      : `${msg.attachments.length} pièces jointes`;
  }
  if (msg.messageType && msg.messageType !== 'text') {
    return msg.messageType === 'image'
      ? 'Photo'
      : msg.messageType === 'video'
        ? 'Vidéo'
        : msg.messageType === 'audio'
          ? 'Audio'
          : 'Pièce jointe';
  }
  return '';
}

/**
 * Réconcilie de manière pure et idempotente un événement Realtime des 4 tables
 * (`messages`, `message_attachments`, `conversation_members`, `conversations`)
 * sur la liste des conversations distantes SUNGA.
 */
export function applyRealtimeChatEventToConversations(
  conversations: readonly DemoConversation[],
  event: ChatRealtimeEvent,
  currentUserId: string,
): DemoConversation[] {
  if (!currentUserId) return [...conversations];

  if (event.table === 'messages') {
    const row = event.record;
    return conversations.map((conv) => {
      if (conv.id !== row.conversation_id) return conv;

      if (event.eventType === 'DELETE') {
        const remaining = conv.messages.filter((m) => m.id !== row.id);
        const latest = remaining[remaining.length - 1];
        return {
          ...conv,
          messages: remaining,
          lastMessage: latest ? summarizeUiMessageForPreview(latest) : '',
          lastTime: latest ? latest.timestamp : conv.lastTime,
          unreadCount: computeUnreadCountFromLastRead(remaining, conv.lastReadAt),
        };
      }

      const existingMsg = conv.messages.find((m) => m.id === row.id);
      const replyTargetMsg = row.reply_to
        ? conv.messages.find((m) => m.id === row.reply_to)
        : undefined;
      const mapped = mapSupabaseMessageToUi({
        row,
        currentUserId,
        otherMemberLastReadAt: conv.otherMemberLastReadAt ?? null,
        attachments: existingMsg?.attachments ?? [],
        peerName: conv.participantName,
      });

      const enriched: ChatMessage =
        !mapped.replyPreview && replyTargetMsg
          ? {
              ...mapped,
              replyPreview: {
                id: replyTargetMsg.id,
                senderLabel:
                  replyTargetMsg.sender === 'me' ? 'Vous' : conv.participantName,
                text: replyTargetMsg.deletedAt
                  ? 'Message supprimé'
                  : replyTargetMsg.text || 'Pièce jointe',
                attachmentKind: replyTargetMsg.attachments?.[0]?.kind,
              },
            }
          : existingMsg?.replyPreview && !mapped.replyPreview
            ? { ...mapped, replyPreview: existingMsg.replyPreview }
            : mapped;

      const nextMessages = mergePaginatedMessages(conv.messages, [enriched]);
      const latest = nextMessages[nextMessages.length - 1];
      const nextUnread = computeUnreadCountFromLastRead(nextMessages, conv.lastReadAt);

      return {
        ...conv,
        messages: nextMessages,
        lastMessage: summarizeUiMessageForPreview(latest),
        lastTime: latest?.timestamp ?? conv.lastTime,
        updatedAt: latest?.createdAt ?? conv.updatedAt,
        unreadCount: nextUnread,
      };
    });
  }

  if (event.table === 'message_attachments') {
    const row = event.record;
    return conversations.map((conv) => {
      if (conv.id !== row.conversation_id) return conv;

      if (event.eventType === 'DELETE') {
        const nextMessages = conv.messages.map((msg) => {
          if (msg.id !== row.message_id || !msg.attachments) return msg;
          return {
            ...msg,
            attachments: msg.attachments.filter((att) => att.id !== row.id),
          };
        });
        return { ...conv, messages: nextMessages };
      }

      if (!isValidChatAttachmentObjectPath(row.object_path, row.conversation_id)) {
        return conv;
      }

      const nextMessages = conv.messages.map((msg) => {
        if (msg.id !== row.message_id) return msg;
        const currentAtts = msg.attachments ?? [];
        const existingAtt = currentAtts.find((a) => a.id === row.id);
        const mappedAtt = mapSupabaseAttachmentToUi(
          row,
          existingAtt?.signedUrl,
          existingAtt?.signedUrlExpiresAt,
        );
        const mergedAtts = existingAtt
          ? currentAtts.map((a) => (a.id === row.id ? mappedAtt : a))
          : [...currentAtts, mappedAtt];
        return { ...msg, attachments: mergedAtts };
      });
      const latest = nextMessages[nextMessages.length - 1];
      return {
        ...conv,
        messages: nextMessages,
        lastMessage: summarizeUiMessageForPreview(latest) || conv.lastMessage,
      };
    });
  }

  if (event.table === 'conversation_members') {
    const row = event.record;
    return conversations.map((conv) => {
      if (conv.id !== row.conversation_id) return conv;
      if (event.eventType === 'DELETE') return conv;

      if (row.user_id === currentUserId) {
        const nextLastReadAt = row.last_read_at ?? conv.lastReadAt ?? null;
        return {
          ...conv,
          muted: Boolean(row.is_muted),
          lastReadAt: nextLastReadAt,
          unreadCount: computeUnreadCountFromLastRead(conv.messages, nextLastReadAt),
        };
      }

      const nextOtherReadAt = row.last_read_at ?? conv.otherMemberLastReadAt ?? null;
      const updatedMessages = conv.messages.map((msg) => {
        if (msg.sender !== 'me' || !msg.createdAt) return msg;
        const nextStatus = resolveMessageStatusFromReadReceipt({
          senderId: currentUserId,
          currentUserId,
          messageCreatedAt: msg.createdAt,
          otherMemberLastReadAt: nextOtherReadAt,
        });
        return nextStatus ? { ...msg, deliveryStatus: nextStatus } : msg;
      });
      return {
        ...conv,
        otherMemberLastReadAt: nextOtherReadAt,
        messages: updatedMessages,
      };
    });
  }

  if (event.table === 'conversations') {
    const row = event.record;
    return conversations.map((conv) => {
      if (conv.id !== row.id || event.eventType === 'DELETE') return conv;
      const nextActivity = row.last_message_at ?? conv.updatedAt ?? row.created_at;
      return {
        ...conv,
        updatedAt: nextActivity,
        lastTime: formatIsoToShortTime(nextActivity) || conv.lastTime,
      };
    });
  }

  return [...conversations];
}
