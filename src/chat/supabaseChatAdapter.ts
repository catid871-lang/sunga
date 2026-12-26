import { ChatMessage, DemoConversation } from '../data/sungaMockData';
import { getSungaAvatarPublicUrl } from '../services/supabaseClient';
import { PUBLIC_PROFILE_SELECT_COLUMNS } from '../services/providerService';
import { isVerificationBadgeValid } from '../utils/sungaLogic';
import {
  CHAT_SIGNED_URL_TTL_SECONDS,
  CHAT_STORAGE_BUCKET,
  classifyAttachmentKind,
  isForbiddenChatPublicUrl,
  isValidChatAttachmentObjectPath,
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
  CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE,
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
 *
 * État distant vérifié (Phase 2.3.3) :
 * - Les 4 tables messagerie sont dans `supabase_realtime` avec `REPLICA IDENTITY FULL`.
 * - Privilèges `anon` et `TRUNCATE` pour `authenticated` révoqués.
 * - `public.create_direct_conversation(uuid)` appelle `app_private.create_direct_conversation(uuid)` (EXECUTE `authenticated`).
 * - Politique de mise à jour personnelle sur `conversation_members` active.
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
    getConversationParticipants: 'get_conversation_participants',
  },
  storageBucket: CHAT_STORAGE_BUCKET,
  maxFileSizeBytes: 50 * 1024 * 1024,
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
  // Colonne delivered_at absente du schéma distant confirmé.
  supportsDeliveryReceipts: false,
  // Envoi direct de fichiers désactivé côté frontend en attente du pipeline OCR/sécurité backend.
  supportsAttachments: false,
  // Lecture des pièces jointes autorisées existantes via URL signées conservée.
  supportsSignedUrls: true,
  supportsMutePersistence: true,
  // Colonnes is_archived / deleted_at par membre absentes du schéma distant confirmé.
  supportsArchivePersistence: false,
  supportsDeletePersistence: false,
  supportsRealtime: CHAT_REALTIME_PUBLICATION_CONFIRMED,
};

export interface SupabaseQueryError {
  message: string;
  code?: string;
}

/**
 * Interface minimale et injectable compatible avec @supabase/supabase-js.
 * Permet d'exécuter de vrais tests unitaires sans prétendre interroger la base distante.
 */
export interface SupabaseChatClientLike {
  auth: {
    getSession: () => Promise<{
      data: { session: { user: { id: string } } | null };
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

  return {
    id: row.id,
    name: row.file_name,
    size: Number(row.size_bytes) || 0,
    mimeType: row.mime_type || 'application/octet-stream',
    kind,
    previewUrl: safeSignedUrl,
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
}): DemoConversation {
  const {
    conversation,
    members,
    currentUserId,
    lastMessage = null,
    unreadMessages = [],
    userSummaries,
  } = params;

  const myMember = members.find((m) => m.user_id === currentUserId);
  const otherMember = members.find((m) => m.user_id !== currentUserId);
  const otherUserId = otherMember?.user_id;
  const summary = otherUserId ? userSummaries?.get(otherUserId) : undefined;

  // Aucun nom fictif ni badge bleu inventé si la fiche utilisateur n'est pas résolue.
  const participantName =
    summary?.fullName?.trim() ||
    conversation.title?.trim() ||
    'Utilisateur SUNGA';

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
    providerId: otherUserId,
    participantUserId: otherUserId,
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
  user_id?: string | null;
  account_type?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  avatar_path?: string | null;
  commune?: string | null;
  neighborhood?: string | null;
  is_verified?: boolean | null;
}

function buildSummaryFromIdentityFields(input: {
  userId: string;
  accountType?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  avatarPath?: string | null;
  commune?: string | null;
  neighborhood?: string | null;
  isVerified: boolean;
}): SupabaseChatUserSummary {
  const personName = [input.firstName, input.lastName]
    .filter((p): p is string => Boolean(p && p.trim()))
    .map((p) => p.trim())
    .join(' ');
  const publicDisplay = input.displayName?.trim() || '';
  const acct = (input.accountType ?? '').trim().toLowerCase();
  const isProvider = acct === 'provider' || Boolean(publicDisplay);

  const fullName = isProvider
    ? publicDisplay || personName || 'Prestataire SUNGA'
    : personName || publicDisplay || 'Utilisateur SUNGA';

  const locationLabel = [input.commune, input.neighborhood]
    .filter((p): p is string => Boolean(p && p.trim()))
    .map((p) => p.trim())
    .join(', ');

  const roleLabel = isProvider ? 'Prestataire SUNGA' : 'Client SUNGA';

  return {
    id: input.userId,
    fullName,
    initials: buildInitialsFromName(fullName || 'US'),
    roleLabel,
    avatarUrl: getSungaAvatarPublicUrl(input.avatarPath ?? null) ?? undefined,
    locationLabel: locationLabel || undefined,
    isVerified: isProvider ? input.isVerified : false,
  };
}

async function resolveParticipantsViaRpc(
  client: SupabaseChatClientLike,
  conversationIds: readonly string[],
  currentUserId: string,
): Promise<Map<string, SupabaseChatUserSummary>> {
  const result = new Map<string, SupabaseChatUserSummary>();
  if (conversationIds.length === 0 || typeof client.rpc !== 'function') {
    return result;
  }

  const allowedConvSet = new Set(conversationIds);
  try {
    const rpcRes = await client.rpc(
      CHAT_SCHEMA_CONTRACT.rpcs.getConversationParticipants,
      { p_conversation_ids: conversationIds },
    );
    if (rpcRes.error || !Array.isArray(rpcRes.data)) {
      return result;
    }

    for (const rawRow of rpcRes.data) {
      if (!rawRow || typeof rawRow !== 'object') continue;
      const row = rawRow as ParticipantIdentityRow & { conversation_id?: string | null };
      const uid = typeof row.user_id === 'string' ? row.user_id.trim() : '';
      const cid = typeof row.conversation_id === 'string' ? row.conversation_id.trim() : '';
      if (!uid || uid === currentUserId) continue;
      if (cid && !allowedConvSet.has(cid)) continue;

      result.set(
        uid,
        buildSummaryFromIdentityFields({
          userId: uid,
          accountType: row.account_type,
          firstName: row.first_name,
          lastName: row.last_name,
          displayName: row.display_name,
          avatarPath: row.avatar_path,
          commune: row.commune,
          neighborhood: row.neighborhood,
          isVerified: row.is_verified === true,
        }),
      );
    }
  } catch {
    // Repli automatique vers public_profiles + provider_profiles si la RPC n'est pas encore déployée.
  }

  return result;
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
    if (!pubRes.error && Array.isArray(pubRes.data)) {
      for (const row of pubRes.data) {
        if (row?.id) pubByUser.set(row.id, row);
      }
    }

    const ppByUser = new Map<string, ProviderProfileRow>();
    if (!ppRes.error && Array.isArray(ppRes.data)) {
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

/**
 * Adaptateur Supabase réel de messagerie SUNGA.
 * - Zéro fallback silencieux vers localStorage ou DEMO_CONVERSATIONS.
 * - Zéro URL publique sur le bucket privé `sunga-chat-files`.
 * - Zéro supposition sur la présence de `delivered_at`.
 */
export function createSupabaseChatAdapter(
  getClient: () => SupabaseChatClientLike | null,
  options: SupabaseChatAdapterOptions = {},
): ChatServiceAdapter {
  const signedUrlTtl = options.signedUrlTtlSeconds ?? CHAT_SIGNED_URL_TTL_SECONDS;
  const defaultPageSize = normalizeChatPageLimit(options.pageSize ?? DEFAULT_CHAT_PAGE_SIZE);
  const resolveSummaries = options.resolveUserSummaries ?? defaultResolveUserSummaries;

  async function requireClientAndUser(
    explicitUserId?: string,
  ): Promise<
    | { ok: true; client: SupabaseChatClientLike; userId: string }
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
    return { ok: true, client, userId: sessionUserId };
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
        if (options.resolveUserSummaries) {
          userSummaries = await resolveSummaries(client, otherUserIds);
        } else {
          userSummaries = await resolveParticipantsViaRpc(client, convIds, userId);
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
            for (const attRow of attRes.data) {
              if (!isValidChatAttachmentObjectPath(attRow.object_path, input.conversationId)) {
                continue;
              }
              const signed = await getAttachmentSignedUrlInternal(client, {
                objectPath: attRow.object_path,
                conversationId: input.conversationId,
              });
              const list = attMap.get(attRow.message_id) ?? [];
              list.push(
                mapSupabaseAttachmentToUi(
                  attRow,
                  signed.success ? signed.data?.signedUrl : undefined,
                  signed.success ? signed.data?.expiresAt : undefined,
                ),
              );
              attMap.set(attRow.message_id, list);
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
      if (files.length > 0) {
        return {
          success: false,
          errorCode: 'ATTACHMENTS_TEMPORARILY_DISABLED',
          error: CHAT_DIRECT_UPLOAD_DISABLED_MESSAGE,
          clientRequestId,
        };
      }

      const check = validateSendMessageInput({ ...input, files: [] });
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

      const authCtx = await requireClientAndUser(input.senderId);
      if (!authCtx.ok) {
        return { ...authCtx.result, clientRequestId };
      }
      const { client, userId } = authCtx;

      try {
        // Passage OBLIGATOIRE et UNIQUE par la RPC serveur SUNGA GUARD `submit_guarded_message`.
        // Aucun INSERT direct dans `messages`/`message_attachments` et aucun upload `sunga-chat-files`.
        const rpcRes = await client.rpc(CHAT_SCHEMA_CONTRACT.rpcs.submitGuardedMessage, {
          p_conversation_id: input.conversationId,
          p_body: check.trimmedBody,
          p_client_request_id: clientRequestId,
          p_reply_to: input.replyTo ?? null,
        });

        if (rpcRes.error) {
          const classified = classifySupabaseError(rpcRes.error);
          return {
            success: false,
            errorCode: classified.code,
            error: classified.message,
            clientRequestId,
          };
        }

        const parsed = parseSubmitGuardedMessageResponse(rpcRes.data);
        if (!parsed) {
          return {
            success: false,
            errorCode: 'UNKNOWN_ERROR',
            error: 'Réponse inattendue du serveur de messagerie. Aucun message envoyé.',
            clientRequestId,
          };
        }

        if (parsed.status === 'blocked_by_guard') {
          // Conserver ruleCodes et violations30d uniquement en interne ;
          // afficher un message humain sans code technique ni compteur.
          const userMessage = getGuardBlockedUserMessage('fr', parsed.violations30d);
          return {
            success: false,
            errorCode: 'GUARD_BLOCKED',
            error: userMessage,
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
          const suspendedUntil = parsed.suspendedUntil ?? '';
          const userMessage = getGuardSuspendedUserMessage(suspendedUntil, 'fr');
          return {
            success: false,
            errorCode: 'MESSAGING_SUSPENDED',
            error: userMessage,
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

        // Statut 'sent' confirmé par le backend.
        let createdRow: SupabaseMessageRow | null = null;
        if (parsed.messageId) {
          if (parsed.createdAt) {
            createdRow = {
              id: parsed.messageId,
              conversation_id: parsed.conversationId ?? input.conversationId,
              sender_id: parsed.senderId ?? userId,
              message_type: parsed.messageType ?? 'text',
              body: parsed.body !== undefined ? parsed.body : check.trimmedBody,
              reply_to: parsed.replyTo !== undefined ? parsed.replyTo : (input.replyTo ?? null),
              created_at: parsed.createdAt,
              edited_at: parsed.editedAt ?? null,
              deleted_at: parsed.deletedAt ?? null,
            };
          } else {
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
                createdRow = fetched.data[0];
              }
            } catch {
              // Fallback ci-dessous utilisant strictement la réponse positive confirmée du RPC
            }
          }
        }

        const effectiveRow: SupabaseMessageRow = createdRow ?? {
          id: parsed.messageId ?? clientRequestId,
          conversation_id: parsed.conversationId ?? input.conversationId,
          sender_id: parsed.senderId ?? userId,
          message_type: parsed.messageType ?? 'text',
          body: parsed.body !== undefined ? parsed.body : check.trimmedBody,
          reply_to: parsed.replyTo !== undefined ? parsed.replyTo : (input.replyTo ?? null),
          created_at: parsed.createdAt ?? new Date().toISOString(),
          edited_at: parsed.editedAt ?? null,
          deleted_at: parsed.deletedAt ?? null,
        };

        const mappedMessage = mapSupabaseMessageToUi({
          row: effectiveRow,
          currentUserId: userId,
          attachments: [],
        });

        return {
          success: true,
          clientRequestId,
          data:
            input.replyPreview && effectiveRow.reply_to
              ? { ...mappedMessage, replyPreview: input.replyPreview }
              : mappedMessage,
        };
      } catch {
        return {
          success: false,
          errorCode: 'NETWORK_ERROR',
          error: getGuardNetworkErrorMessage('fr'),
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
