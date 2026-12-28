export type ChatAttachmentKind =
  | 'image'
  | 'video'
  | 'pdf'
  | 'word'
  | 'audio'
  | 'archive'
  | 'code'
  | 'file';

export type ChatAttachmentUploadStatus =
  | 'local_only'
  | 'pending_upload'
  | 'uploading'
  | 'uploaded'
  | 'failed'
  | 'cancelled';

export type ChatAttachmentValidationStatus =
  | 'pending_scan'
  | 'approved'
  | 'rejected';

export interface ChatAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  kind: ChatAttachmentKind;
  previewUrl?: string;
  persistedLocally: boolean;
  // Champs alignés sur public.message_attachments (bucket privé sunga-chat-files)
  messageId?: string;
  conversationId?: string;
  uploaderId?: string;
  bucket?: 'sunga-chat-files';
  objectPath?: string;
  signedUrl?: string;
  signedUrlExpiresAt?: string;
  uploadStatus?: ChatAttachmentUploadStatus;
  uploadProgress?: number;
  uploadedBytes?: number;
  errorMessage?: string;
  tusUploadUrl?: string | null;
  /** Préparation future pour le pipeline OCR/modération backend (non actif côté client). */
  validationStatus?: ChatAttachmentValidationStatus;
  createdAt?: string;
}

/**
 * Statuts de message honnêtes et vérifiables vis-à-vis du schéma SQL confirmé.
 * IMPORTANT : la colonne `delivered_at` n'existe PAS dans `public.messages`.
 * Aucun message ne doit donc être affiché comme « livré sur l'appareil » tant
 * qu'aucun accusé de réception dédié n'est implémenté côté serveur.
 */
export type ChatDeliveryStatus =
  | 'sent_local'
  | 'read_local'
  | 'sending'
  | 'sent_server'
  | 'read_by_peer'
  | 'failed';

export type ChatDataSource = 'local_demo' | 'local_session' | 'supabase_remote';

export type ChatMessageType = 'text' | 'image' | 'file' | 'audio' | 'video' | 'system';

export interface ChatReplyPreview {
  id: string;
  senderLabel: string;
  text: string;
  attachmentKind?: ChatAttachmentKind;
}

export interface PersistedDemoConversationOverride {
  unreadCount?: number;
  isArchived?: boolean;
  isDeleted?: boolean;
  muted?: boolean;
  addedMessages?: readonly import('../data/sungaMockData').ChatMessage[];
  lastMessage?: string;
  lastTime?: string;
  updatedAt?: string;
}

export interface PersistedChatState {
  version: 1;
  sessionConversations: readonly import('../data/sungaMockData').DemoConversation[];
  demoOverrides: Record<string, PersistedDemoConversationOverride>;
}

/**
 * Schéma SQL distant confirmé (PostgreSQL 17.12 — projet esmgbldyqkyqusyvdpdt).
 * Aucune colonne non confirmée n'est supposée (pas de `delivered_at`).
 */
export interface SupabaseConversationRow {
  id: string;
  created_by: string;
  conversation_type: string;
  title: string | null;
  created_at: string;
  last_message_at: string | null;
}

export interface SupabaseConversationMemberRow {
  conversation_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string | null;
  is_muted: boolean;
}

export interface SupabaseMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  message_type: string;
  body: string | null;
  reply_to: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export interface SupabaseMessageAttachmentRow {
  id: string;
  message_id: string;
  conversation_id: string;
  uploader_id: string;
  object_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

/**
 * Ligne `public.message_translations` (SUNGA LINGUA — lecture seule par destinataire).
 * `target_language` correspond à la langue préférée du destinataire (pas de l'expéditeur).
 */
export interface SupabaseMessageTranslationRow {
  message_id: string;
  recipient_id: string;
  target_language: string;
  translated_body: string;
  provider: string | null;
  created_at: string;
}

/**
 * Résumé non sensible d'un participant résolu depuis les vues/tables autorisées.
 */
export interface SupabaseChatUserSummary {
  id: string;
  fullName: string;
  initials: string;
  roleLabel: string;
  accountType?: 'client' | 'provider' | null;
  locationLabel?: string;
  avatarUrl?: string;
  isVerified: boolean;
}

export type ChatOperationErrorCode =
  | 'NOT_CONFIGURED'
  | 'UNAUTHENTICATED'
  | 'INVALID_INPUT'
  | 'PERMISSION_DENIED'
  | 'SELF_CONVERSATION_FORBIDDEN'
  | 'NOT_FOUND'
  | 'MODE_MISMATCH'
  | 'UPLOAD_FAILED'
  | 'CANCELLED'
  | 'ATTACHMENT_METADATA_FAILED'
  | 'ATTACHMENTS_TEMPORARILY_DISABLED'
  | 'GUARD_BLOCKED'
  | 'MESSAGING_SUSPENDED'
  | 'INVALID_OBJECT_PATH'
  | 'PUBLIC_URL_FORBIDDEN'
  | 'SIGNING_FAILED'
  | 'REALTIME_NOT_ENABLED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export interface ChatOperationResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: ChatOperationErrorCode;
  requiresConfiguration?: boolean;
  cleanupPerformed?: boolean;
  clientRequestId?: string;
  guardBlock?: import('./sungaGuard').SungaGuardBlockInfo;
  guardSuspension?: import('./sungaGuard').SungaGuardSuspensionInfo;
}

export interface ChatPaginatedMessagesResult {
  messages: readonly import('../data/sungaMockData').ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface ChatAdapterCapabilities {
  readonly mode: ChatDataSource | 'supabase_remote';
  readonly supportsRemotePersistence: boolean;
  readonly supportsDirectConversationRpc: boolean;
  readonly supportsGuardedSendRpc?: boolean;
  readonly supportsTranslationsRead?: boolean;
  readonly supportsPagination: boolean;
  readonly supportsReplies: boolean;
  readonly supportsReadReceipts: boolean;
  /** Toujours false tant que `delivered_at` n'existe pas dans `public.messages`. */
  readonly supportsDeliveryReceipts: boolean;
  readonly supportsAttachments: boolean;
  readonly supportsSignedUrls: boolean;
  readonly supportsMutePersistence: boolean;
  readonly supportsArchivePersistence: boolean;
  readonly supportsDeletePersistence: boolean;
  /** False tant que la publication `supabase_realtime` n'est pas activée et testée. */
  readonly supportsRealtime: boolean;
}

export interface CreateDirectConversationInput {
  currentUserId: string;
  otherUserId: string;
}

export interface ChatAttachmentUploadProgress {
  clientRequestId: string;
  fileIndex: number;
  fileName: string;
  totalFiles: number;
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  status: 'uploading' | 'uploaded' | 'failed' | 'cancelled';
  objectPath?: string;
  tusUploadUrl?: string | null;
  errorMessage?: string;
}

export interface ChatStagedUploadResumeEntry {
  objectPath: string;
  tusUploadUrl?: string | null;
  uploaded: boolean;
  fileName: string;
  mimeType: string;
  uploadContentType?: string;
  sizeBytes: number;
}

export interface SendMessageInput {
  conversationId: string;
  senderId: string;
  body: string;
  clientRequestId?: string;
  messageType?: ChatMessageType;
  replyTo?: string | null;
  replyPreview?: ChatReplyPreview | null;
  files?: readonly File[];
  localAttachments?: readonly ChatAttachment[];
  signal?: AbortSignal;
  onUploadProgress?: (progress: ChatAttachmentUploadProgress) => void;
  resumeUploads?: Record<number, ChatStagedUploadResumeEntry>;
  onUploadCheckpoint?: (fileIndex: number, entry: ChatStagedUploadResumeEntry) => void;
}

export interface LoadMessageTranslationsInput {
  messageIds: readonly string[];
  currentUserId: string;
  targetLanguage: string;
}

export interface LoadMessagesInput {
  conversationId: string;
  currentUserId: string;
  otherMemberLastReadAt?: string | null;
  beforeCreatedAt?: string | null;
  limit?: number;
}

export interface ChatServiceAdapter {
  readonly mode: 'local' | 'supabase_remote';
  readonly isSynchronized: boolean;
  readonly capabilities: ChatAdapterCapabilities;
  loadConversations: (params?: {
    currentUserId?: string;
  }) => Promise<ChatOperationResult<readonly import('../data/sungaMockData').DemoConversation[]>>;
  openOrCreateDirectConversation: (
    input: CreateDirectConversationInput,
  ) => Promise<ChatOperationResult<{ conversationId: string; created?: boolean }>>;
  loadMessagesPage: (
    input: LoadMessagesInput,
  ) => Promise<ChatOperationResult<ChatPaginatedMessagesResult>>;
  sendMessage: (
    input: SendMessageInput,
  ) => Promise<ChatOperationResult<import('../data/sungaMockData').ChatMessage>>;
  markConversationAsRead: (params: {
    conversationId: string;
    userId: string;
    readAt?: string;
  }) => Promise<ChatOperationResult<{ lastReadAt: string }>>;
  setConversationMuted: (params: {
    conversationId: string;
    userId: string;
    isMuted: boolean;
  }) => Promise<ChatOperationResult<{ isMuted: boolean }>>;
  getAttachmentSignedUrl: (params: {
    objectPath: string;
    conversationId?: string;
    expiresInSeconds?: number;
  }) => Promise<ChatOperationResult<{ signedUrl: string; expiresAt: string }>>;
  loadMessageTranslations?: (
    input: LoadMessageTranslationsInput,
  ) => Promise<ChatOperationResult<import('./sungaLingua').MessageTranslationMap>>;
}

/**
 * Limites explicites des statuts de messages sur le schéma SQL actuel.
 */
export const CHAT_DELIVERY_STATUS_LIMITATIONS = {
  sent:
    'Création locale ou envoi initié côté client avant confirmation serveur.',
  receivedByServer:
    'Confirmé uniquement par l’insertion réussie dans public.messages (présence de id et created_at).',
  deliveredToPeerDevice:
    'Non vérifiable actuellement : la colonne public.messages.delivered_at n’existe pas dans la base distante.',
  readByPeer:
    'Déduit de public.conversation_members.last_read_at de l’interlocuteur (>= message.created_at).',
  proposedDeliverySolution:
    'Phase future uniquement (non appliquée) : ajouter un mécanisme d’accusé de réception par membre (ex. conversation_members.last_delivered_at ou table dédiée message_receipts) mis à jour par RPC sécurisée lors de la réception client.',
} as const;
