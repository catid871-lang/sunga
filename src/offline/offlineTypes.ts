export const OFFLINE_DB_NAME = 'sunga_offline_v1';
export const OFFLINE_DB_VERSION = 1;
export const OFFLINE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
export const OFFLINE_MEDIA_QUOTA_BYTES = 200 * 1024 * 1024; // 200 MB
export const OFFLINE_MEDIA_CACHE_NAME = 'sunga-media-v1';

export type OfflineCacheCategory =
  | 'feed'
  | 'providers'
  | 'categories'
  | 'editorial'
  | 'promotions'
  | 'provider_profile'
  | 'chat_conversations'
  | 'chat_messages'
  | 'notifications'
  | 's1_catalog'
  | 'provider_availability';

export interface OfflineQueryCacheRecord<T = unknown> {
  cacheKey: string;
  accountId: string;
  category: OfflineCacheCategory;
  queryKey: readonly unknown[];
  data: T;
  updatedAt: number;
  expiresAt: number;
  lastSyncedAt: number;
  isStaleSensitive?: boolean;
}

export type OutboxActionType =
  | 'chat_send_text'
  | 'media_like'
  | 'provider_subscription'
  | 'provider_availability';

export type OutboxStatus =
  | 'pending_offline'
  | 'syncing'
  | 'synced'
  | 'failed_retryable'
  | 'failed_permanent';

export interface ChatSendTextOutboxPayload {
  conversationId: string;
  senderId: string;
  body: string;
  replyToId?: string | null;
  replyPreview?: {
    id: string;
    sender: 'user' | 'provider';
    senderName: string;
    text: string;
  } | null;
  tempMessageId: string;
}

export interface MediaLikeOutboxPayload {
  mediaId: string;
  userId: string;
  desiredLiked: boolean;
}

export interface ProviderSubscriptionOutboxPayload {
  providerId: string;
  subscriberId: string;
  desiredFollowing: boolean;
}

export interface ProviderAvailabilityOutboxPayload {
  userId: string;
  enabled: boolean;
  message: string;
  scheduleStart: string | null;
  scheduleEnd: string | null;
}

export type OutboxPayload =
  | ChatSendTextOutboxPayload
  | MediaLikeOutboxPayload
  | ProviderSubscriptionOutboxPayload
  | ProviderAvailabilityOutboxPayload;

export interface OutboxItemRecord {
  id: string;
  clientRequestId: string;
  accountId: string;
  actionType: OutboxActionType;
  priority: number;
  status: OutboxStatus;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: number;
  createdAt: number;
  updatedAt: number;
  errorMessage?: string | null;
  guardBlocked?: boolean;
  payload: OutboxPayload;
}

export interface SyncCursorRecord {
  cursorKey: string;
  accountId: string;
  category: OfflineCacheCategory;
  cursorIso: string | null;
  knownIds: string[];
  lastSyncAt: number;
  lastFullSweepAt: number;
}

export interface MediaMetaRecord {
  mediaKey: string;
  accountId: string;
  urlOrPath: string;
  cacheUrl: string;
  mimeType: string;
  bytes: number;
  isPublic: boolean;
  signedExpiresAt: number | null;
  lastAccessedAt: number;
  createdAt: number;
}

export type NetworkSyncBannerState =
  | 'online_idle'
  | 'offline_cached'
  | 'reconnecting_syncing'
  | 'sync_completed';

export interface OfflineCachedResult<T> {
  data: T | null;
  fromCache: boolean;
  isStale: boolean;
  cachedAt: number | null;
  error?: string | null;
}
