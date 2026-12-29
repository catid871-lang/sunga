import { QueryClient } from '@tanstack/react-query';
import {
  OFFLINE_CACHE_TTL_MS,
  OfflineCacheCategory,
  OfflineCachedResult,
  OfflineQueryCacheRecord,
} from './offlineTypes';
import {
  isExpiredRecord,
  isSafeToPersistKey,
  normalizeAccountScope,
  redactSensitiveFields,
} from './offlineSecurity';
import {
  clearAccountOfflineData,
  getOfflineStorageBackend,
  purgeExpiredOfflineRecords,
} from './sungaIndexedDb';

export function createSungaQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 2 * 60 * 1000, // 2 minutes
        gcTime: OFFLINE_CACHE_TTL_MS, // 7 jours
        networkMode: 'offlineFirst',
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: (failureCount) => {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        networkMode: 'online',
      },
    },
  });
}

export const sungaQueryClient = createSungaQueryClient();

export function buildScopedCacheKey(
  accountId: string,
  category: OfflineCacheCategory,
  queryKey: readonly unknown[],
): string {
  const cleanAccount = normalizeAccountScope(accountId);
  return `${cleanAccount}::${category}::${JSON.stringify(queryKey)}`;
}

export async function readQuerySnapshot<T>(params: {
  accountId?: string | null;
  category: OfflineCacheCategory;
  queryKey: readonly unknown[];
  nowMs?: number;
}): Promise<OfflineQueryCacheRecord<T> | null> {
  const accountId = normalizeAccountScope(params.accountId);
  if (!isSafeToPersistKey(params.queryKey)) return null;

  const cacheKey = buildScopedCacheKey(accountId, params.category, params.queryKey);
  const backend = getOfflineStorageBackend();
  try {
    const record = (await backend.getQuery(cacheKey)) as
      | OfflineQueryCacheRecord<T>
      | undefined;
    if (!record) return null;
    if (record.accountId !== accountId) return null;
    if (isExpiredRecord(record.expiresAt, params.nowMs)) {
      await backend.deleteQuery(cacheKey);
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

export async function persistQuerySnapshot<T>(params: {
  accountId?: string | null;
  category: OfflineCacheCategory;
  queryKey: readonly unknown[];
  data: T;
  ttlMs?: number;
  nowMs?: number;
  isStaleSensitive?: boolean;
  queryClient?: QueryClient;
}): Promise<boolean> {
  const accountId = normalizeAccountScope(params.accountId);
  if (!isSafeToPersistKey(params.queryKey)) return false;

  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = params.ttlMs ?? OFFLINE_CACHE_TTL_MS;
  const sanitized = redactSensitiveFields(params.data);
  const cacheKey = buildScopedCacheKey(accountId, params.category, params.queryKey);

  const record: OfflineQueryCacheRecord<T> = {
    cacheKey,
    accountId,
    category: params.category,
    queryKey: params.queryKey,
    data: sanitized,
    updatedAt: nowMs,
    expiresAt: nowMs + ttlMs,
    lastSyncedAt: nowMs,
    isStaleSensitive: params.isStaleSensitive,
  };

  const backend = getOfflineStorageBackend();
  try {
    await backend.putQuery(record);
  } catch {
    return false;
  }

  if (params.queryClient) {
    params.queryClient.setQueryData(params.queryKey, sanitized, {
      updatedAt: nowMs,
    });
  }
  return true;
}

export async function hydrateQueryClientFromIndexedDb(
  queryClient: QueryClient,
  userId?: string | null,
  nowMs: number = Date.now(),
): Promise<number> {
  await purgeExpiredOfflineRecords(nowMs);
  const accountId = normalizeAccountScope(userId);
  const backend = getOfflineStorageBackend();

  let records: OfflineQueryCacheRecord[] = [];
  try {
    records = await backend.listQueriesByAccount(accountId);
  } catch {
    return 0;
  }

  let hydratedCount = 0;
  for (const record of records) {
    if (record.accountId !== accountId) continue;
    if (!isSafeToPersistKey(record.queryKey)) continue;
    if (isExpiredRecord(record.expiresAt, nowMs)) {
      await backend.deleteQuery(record.cacheKey);
      continue;
    }
    queryClient.setQueryData(record.queryKey, record.data, {
      updatedAt: record.updatedAt,
    });
    hydratedCount += 1;
  }
  return hydratedCount;
}

export async function switchOfflineAccountScope(params: {
  queryClient: QueryClient;
  previousUserId?: string | null;
  nextUserId?: string | null;
  wipePreviousAccountData?: boolean;
}): Promise<number> {
  const prevScope = normalizeAccountScope(params.previousUserId);
  const nextScope = normalizeAccountScope(params.nextUserId);

  params.queryClient.clear();

  if (params.wipePreviousAccountData && prevScope !== 'anon') {
    await clearAccountOfflineData(prevScope);
  }

  return hydrateQueryClientFromIndexedDb(params.queryClient, nextScope);
}

/**
 * Exécute une lecture réseau avec fallback automatique vers IndexedDB en cas
 * de perte de connexion ou d'erreur réseau transitoire (stale-while-revalidate).
 */
export async function fetchWithOfflineCache<T>(params: {
  accountId?: string | null;
  category: OfflineCacheCategory;
  queryKey: readonly unknown[];
  fetcher: () => Promise<{ ok: boolean; data: T | null; error?: string | null }>;
  isOnline?: boolean;
  ttlMs?: number;
  isStaleSensitive?: boolean;
  queryClient?: QueryClient;
}): Promise<OfflineCachedResult<T>> {
  const qc = params.queryClient ?? sungaQueryClient;
  const cached = await readQuerySnapshot<T>({
    accountId: params.accountId,
    category: params.category,
    queryKey: params.queryKey,
  });

  const onlineNow =
    typeof params.isOnline === 'boolean'
      ? params.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;

  if (!onlineNow) {
    if (cached) {
      return {
        data: cached.data,
        fromCache: true,
        isStale: true,
        cachedAt: cached.updatedAt,
        error: null,
      };
    }
    return {
      data: null,
      fromCache: false,
      isStale: false,
      cachedAt: null,
      error: 'Connexion Internet indisponible et aucune donnée enregistrée.',
    };
  }

  try {
    const res = await params.fetcher();
    if (res.ok && res.data !== null) {
      await persistQuerySnapshot({
        accountId: params.accountId,
        category: params.category,
        queryKey: params.queryKey,
        data: res.data,
        ttlMs: params.ttlMs,
        isStaleSensitive: params.isStaleSensitive,
        queryClient: qc,
      });
      return {
        data: res.data,
        fromCache: false,
        isStale: false,
        cachedAt: Date.now(),
        error: null,
      };
    }
    if (cached) {
      return {
        data: cached.data,
        fromCache: true,
        isStale: true,
        cachedAt: cached.updatedAt,
        error: res.error ?? null,
      };
    }
    return {
      data: null,
      fromCache: false,
      isStale: false,
      cachedAt: null,
      error: res.error ?? 'Données indisponibles.',
    };
  } catch (err) {
    if (cached) {
      return {
        data: cached.data,
        fromCache: true,
        isStale: true,
        cachedAt: cached.updatedAt,
        error: err instanceof Error ? err.message : null,
      };
    }
    return {
      data: null,
      fromCache: false,
      isStale: false,
      cachedAt: null,
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}
