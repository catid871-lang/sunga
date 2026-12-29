import {
  MediaMetaRecord,
  OFFLINE_CACHE_TTL_MS,
  OFFLINE_MEDIA_CACHE_NAME,
  OFFLINE_MEDIA_QUOTA_BYTES,
} from './offlineTypes';
import {
  isSignedUrlUsable,
  normalizeAccountScope,
} from './offlineSecurity';
import { getOfflineStorageBackend } from './sungaIndexedDb';

export const MAX_SINGLE_CACHED_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo par image/miniature
export const MAX_PREFETCH_BATCH = 6;

export interface MediaBlobStore {
  putBlob: (cacheUrl: string, blob: Blob, mimeType: string) => Promise<void>;
  getBlob: (cacheUrl: string) => Promise<Blob | null>;
  deleteBlob: (cacheUrl: string) => Promise<void>;
}

function createMemoryBlobStore(): MediaBlobStore {
  const store = new Map<string, Blob>();
  return {
    async putBlob(cacheUrl, blob) {
      store.set(cacheUrl, blob);
    },
    async getBlob(cacheUrl) {
      return store.get(cacheUrl) ?? null;
    },
    async deleteBlob(cacheUrl) {
      store.delete(cacheUrl);
    },
  };
}

function hasBrowserCacheStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.caches !== 'undefined';
  } catch {
    return false;
  }
}

const memoryBlobFallback = createMemoryBlobStore();
let customBlobStoreOverride: MediaBlobStore | null = null;
const objectUrlSessionPool = new Map<string, string>();

const browserCacheStorageBlobStore: MediaBlobStore = {
  async putBlob(cacheUrl, blob, mimeType) {
    if (!hasBrowserCacheStorage()) {
      await memoryBlobFallback.putBlob(cacheUrl, blob, mimeType);
      return;
    }
    try {
      const cache = await window.caches.open(OFFLINE_MEDIA_CACHE_NAME);
      const response = new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': mimeType || 'image/jpeg',
          'Cache-Control': 'private, max-age=604800',
        },
      });
      await cache.put(cacheUrl, response);
    } catch {
      await memoryBlobFallback.putBlob(cacheUrl, blob, mimeType);
    }
  },
  async getBlob(cacheUrl) {
    if (!hasBrowserCacheStorage()) {
      return memoryBlobFallback.getBlob(cacheUrl);
    }
    try {
      const cache = await window.caches.open(OFFLINE_MEDIA_CACHE_NAME);
      const match = await cache.match(cacheUrl);
      if (!match) return memoryBlobFallback.getBlob(cacheUrl);
      return await match.blob();
    } catch {
      return memoryBlobFallback.getBlob(cacheUrl);
    }
  },
  async deleteBlob(cacheUrl) {
    if (!hasBrowserCacheStorage()) {
      await memoryBlobFallback.deleteBlob(cacheUrl);
      return;
    }
    try {
      const cache = await window.caches.open(OFFLINE_MEDIA_CACHE_NAME);
      await cache.delete(cacheUrl);
    } catch {
      // Ignorer
    }
    await memoryBlobFallback.deleteBlob(cacheUrl);
  },
};

export function setMediaBlobStoreForTests(store: MediaBlobStore | null): void {
  customBlobStoreOverride = store;
}

function getBlobStore(): MediaBlobStore {
  return customBlobStoreOverride ?? browserCacheStorageBlobStore;
}

export function buildMediaStorageKey(accountId: string, stableKey: string): string {
  return `${normalizeAccountScope(accountId)}::${stableKey.trim()}`;
}

export function buildInternalCacheRequestUrl(mediaKey: string): string {
  return `https://sunga-offline-media.local/v1/${encodeURIComponent(mediaKey)}`;
}

export function isImageMimeTypeAllowedForOfflineCache(mimeType: string): boolean {
  const lower = mimeType.trim().toLowerCase();
  if (!lower) return false;
  if (lower.startsWith('video/')) return false;
  return lower.startsWith('image/');
}

export async function getTotalMediaCacheBytes(): Promise<number> {
  const all = await getOfflineStorageBackend().listAllMediaMeta();
  return all.reduce((sum, item) => sum + (Number.isFinite(item.bytes) ? item.bytes : 0), 0);
}

/**
 * Applique le budget maximal local (200 Mo par défaut) par éviction LRU.
 * Ne supprime JAMAIS aucun fichier distant Supabase — uniquement le cache local navigateur.
 */
export async function enforceMediaCacheQuotaLru(
  incomingBytes: number,
  quotaBytes: number = OFFLINE_MEDIA_QUOTA_BYTES,
): Promise<{ evictedCount: number; freedBytes: number }> {
  const backend = getOfflineStorageBackend();
  const blobStore = getBlobStore();
  const all = await backend.listAllMediaMeta();
  let total = all.reduce((sum, m) => sum + (Number.isFinite(m.bytes) ? m.bytes : 0), 0);

  if (total + incomingBytes <= quotaBytes) {
    return { evictedCount: 0, freedBytes: 0 };
  }

  // Trier par plus ancien accès d'abord (LRU)
  const sorted = all.slice().sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  let evictedCount = 0;
  let freedBytes = 0;

  for (const candidate of sorted) {
    if (total + incomingBytes <= quotaBytes) break;
    await blobStore.deleteBlob(candidate.cacheUrl);
    await backend.deleteMediaMeta(candidate.mediaKey);
    const revoked = objectUrlSessionPool.get(candidate.mediaKey);
    if (revoked && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(revoked);
      objectUrlSessionPool.delete(candidate.mediaKey);
    }
    total = Math.max(0, total - candidate.bytes);
    freedBytes += candidate.bytes;
    evictedCount += 1;
  }

  return { evictedCount, freedBytes };
}

export async function storeOfflineImageBlob(params: {
  accountId?: string | null;
  stableKey: string;
  urlOrPath: string;
  blob: Blob;
  mimeType: string;
  isPublic: boolean;
  signedExpiresAt?: number | null;
  quotaBytes?: number;
  nowMs?: number;
}): Promise<{ stored: boolean; evictedCount: number; reason?: string }> {
  if (!isImageMimeTypeAllowedForOfflineCache(params.mimeType)) {
    return {
      stored: false,
      evictedCount: 0,
      reason: 'non_image_media_not_cached',
    };
  }
  const bytes = params.blob.size;
  if (bytes <= 0 || bytes > MAX_SINGLE_CACHED_IMAGE_BYTES) {
    return {
      stored: false,
      evictedCount: 0,
      reason: 'image_size_out_of_bounds',
    };
  }

  const quota = params.quotaBytes ?? OFFLINE_MEDIA_QUOTA_BYTES;
  if (bytes > quota) {
    return {
      stored: false,
      evictedCount: 0,
      reason: 'exceeds_total_quota',
    };
  }

  const accountId = normalizeAccountScope(params.accountId);
  const mediaKey = buildMediaStorageKey(accountId, params.stableKey);
  const cacheUrl = buildInternalCacheRequestUrl(mediaKey);
  const nowMs = params.nowMs ?? Date.now();

  const eviction = await enforceMediaCacheQuotaLru(bytes, quota);
  const blobStore = getBlobStore();
  await blobStore.putBlob(cacheUrl, params.blob, params.mimeType);

  const meta: MediaMetaRecord = {
    mediaKey,
    accountId,
    urlOrPath: params.urlOrPath,
    cacheUrl,
    mimeType: params.mimeType,
    bytes,
    isPublic: params.isPublic,
    signedExpiresAt: params.signedExpiresAt ?? null,
    lastAccessedAt: nowMs,
    createdAt: nowMs,
  };
  await getOfflineStorageBackend().putMediaMeta(meta);

  return { stored: true, evictedCount: eviction.evictedCount };
}

export async function getOfflineCachedImageBlob(params: {
  accountId?: string | null;
  stableKey: string;
  nowMs?: number;
}): Promise<{ blob: Blob; meta: MediaMetaRecord } | null> {
  const accountId = normalizeAccountScope(params.accountId);
  const mediaKey = buildMediaStorageKey(accountId, params.stableKey);
  const backend = getOfflineStorageBackend();
  const meta = await backend.getMediaMeta(mediaKey);
  if (!meta) return null;

  const nowMs = params.nowMs ?? Date.now();
  // Expiration locale stricte après 7 jours max ou dépassement significatif d'URL signée
  if (nowMs - meta.createdAt > OFFLINE_CACHE_TTL_MS) {
    await getBlobStore().deleteBlob(meta.cacheUrl);
    await backend.deleteMediaMeta(mediaKey);
    return null;
  }

  const blob = await getBlobStore().getBlob(meta.cacheUrl);
  if (!blob) {
    await backend.deleteMediaMeta(mediaKey);
    return null;
  }

  // Mise à jour LRU
  await backend.putMediaMeta({
    ...meta,
    lastAccessedAt: nowMs,
  });

  return { blob, meta };
}

export async function resolveOfflineOrSignedImageUrl(params: {
  accountId?: string | null;
  stableKey: string;
  liveSignedOrPublicUrl: string | null | undefined;
  signedExpiresAt?: number | string | null;
  isPublic: boolean;
  isOnline?: boolean;
  nowMs?: number;
}): Promise<{ url: string | null; fromCache: boolean; isExpiredRemote: boolean }> {
  const cached = await getOfflineCachedImageBlob({
    accountId: params.accountId,
    stableKey: params.stableKey,
    nowMs: params.nowMs,
  });

  if (cached) {
    const existing = objectUrlSessionPool.get(cached.meta.mediaKey);
    if (existing) {
      return { url: existing, fromCache: true, isExpiredRemote: false };
    }
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objUrl = URL.createObjectURL(cached.blob);
      objectUrlSessionPool.set(cached.meta.mediaKey, objUrl);
      return { url: objUrl, fromCache: true, isExpiredRemote: false };
    }
    return { url: params.liveSignedOrPublicUrl ?? null, fromCache: true, isExpiredRemote: false };
  }

  const onlineNow =
    typeof params.isOnline === 'boolean'
      ? params.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

  if (!onlineNow) {
    return { url: null, fromCache: false, isExpiredRemote: false };
  }

  if (!params.isPublic && !isSignedUrlUsable(params.signedExpiresAt, params.nowMs)) {
    return { url: null, fromCache: false, isExpiredRemote: true };
  }

  return {
    url: params.liveSignedOrPublicUrl ?? null,
    fromCache: false,
    isExpiredRemote: false,
  };
}

export interface ImagePrefetchCandidate {
  stableKey: string;
  url: string;
  mediaType: 'image' | 'photo' | 'video';
  isPublic: boolean;
  signedExpiresAt?: number | null;
}

/**
 * Précharge doucement jusqu'à 6 images/avatars/miniatures visibles.
 * Ne télécharge JAMAIS les vidéos automatiquement pour économiser le forfait mobile à Kinshasa.
 */
export async function prefetchApprovedImageThumbnails(params: {
  accountId?: string | null;
  candidates: readonly ImagePrefetchCandidate[];
  isOnline?: boolean;
  fetcher?: typeof fetch;
}): Promise<{ cachedCount: number; skippedVideos: number }> {
  const onlineNow =
    typeof params.isOnline === 'boolean'
      ? params.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

  if (!onlineNow) {
    return { cachedCount: 0, skippedVideos: 0 };
  }

  const fetchImpl = params.fetcher ?? (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) {
    return { cachedCount: 0, skippedVideos: 0 };
  }

  let skippedVideos = 0;
  let cachedCount = 0;
  const imageCandidates: ImagePrefetchCandidate[] = [];

  for (const cand of params.candidates) {
    if (cand.mediaType === 'video') {
      skippedVideos += 1;
      continue;
    }
    if (!cand.url || !cand.stableKey) continue;
    if (!cand.isPublic && !isSignedUrlUsable(cand.signedExpiresAt)) continue;
    imageCandidates.push(cand);
    if (imageCandidates.length >= MAX_PREFETCH_BATCH) break;
  }

  const accountId = normalizeAccountScope(params.accountId);
  const backend = getOfflineStorageBackend();

  for (const img of imageCandidates) {
    try {
      const mediaKey = buildMediaStorageKey(accountId, img.stableKey);
      const already = await backend.getMediaMeta(mediaKey);
      if (already) continue;

      const response = await fetchImpl(img.url, { mode: 'cors' });
      if (!response.ok) continue;
      const mimeType = response.headers.get('content-type') || 'image/jpeg';
      if (!isImageMimeTypeAllowedForOfflineCache(mimeType)) continue;
      const blob = await response.blob();
      const stored = await storeOfflineImageBlob({
        accountId,
        stableKey: img.stableKey,
        urlOrPath: img.url,
        blob,
        mimeType,
        isPublic: img.isPublic,
        signedExpiresAt: img.signedExpiresAt ?? null,
      });
      if (stored.stored) {
        cachedCount += 1;
      }
    } catch {
      // Préchargement silencieux, jamais bloquant
    }
  }

  return { cachedCount, skippedVideos };
}

export async function clearAccountMediaBlobs(userId?: string | null): Promise<void> {
  const accountId = normalizeAccountScope(userId);
  const backend = getOfflineStorageBackend();
  const blobStore = getBlobStore();
  const items = await backend.listMediaMetaByAccount(accountId);
  for (const item of items) {
    await blobStore.deleteBlob(item.cacheUrl);
    await backend.deleteMediaMeta(item.mediaKey);
    const objUrl = objectUrlSessionPool.get(item.mediaKey);
    if (objUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objUrl);
      objectUrlSessionPool.delete(item.mediaKey);
    }
  }
}
