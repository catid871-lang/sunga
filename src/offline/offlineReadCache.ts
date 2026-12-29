import { DemoProvider, ProviderPromotion } from '../data/sungaMockData';
import {
  DEFAULT_SEARCH_PAGE_SIZE,
  FetchProvidersResult,
  fetchActiveProvidersResult,
  SearchProvidersOptions,
  SearchProvidersResult,
  searchProvidersResult,
} from '../services/providerService';
import {
  FetchPromotionsResult,
  fetchActivePromotionsResult,
} from '../services/promotionService';
import {
  EditorialFeedResult,
  EditorialTargetAudience,
  fetchEditorialFeed,
} from '../services/editorialService';
import {
  FetchCategoriesResult,
  fetchActiveCategories,
} from '../services/registrationService';
import {
  fetchFullProviderProfile,
  ProviderProfileLoadOutcome,
} from '../services/providerProfileService';
import { fetchDiscoverVideoFeed } from '../video/videoMediaService';
import { DiscoverFeedItem } from '../video/videoTypes';
import { fetchPopularHashtags, SungaHashtagRecord } from '../video/hashtagService';
import { ProviderSearchFilters } from '../utils/sungaLogic';
import { normalizeAccountScope } from './offlineSecurity';
import {
  fetchWithOfflineCache,
  readQuerySnapshot,
  sungaQueryClient,
} from './queryClient';

export interface DiscoverFeedPageData {
  items: DiscoverFeedItem[];
  hasMore: boolean;
}

export interface DiscoverFeedCacheParams {
  offset?: number;
  limit?: number;
  currentUserId?: string | null;
  providerIdFilter?: string | null;
  hashtagFilter?: string | null;
  searchQuery?: string | null;
  mediaTypes?: readonly ('video' | 'photo')[];
  preferredHashtags?: readonly string[];
  isOnline?: boolean;
}

export function buildDiscoverFeedQueryKey(params: DiscoverFeedCacheParams): readonly unknown[] {
  const mediaTypesKey =
    params.mediaTypes && params.mediaTypes.length > 0
      ? [...params.mediaTypes].sort().join(',')
      : 'video';
  return [
    'feed',
    normalizeAccountScope(params.currentUserId),
    params.providerIdFilter ?? 'all',
    params.hashtagFilter ?? 'all',
    params.searchQuery ?? 'all',
    mediaTypesKey,
    params.offset ?? 0,
    params.limit ?? 12,
  ];
}

export async function readCachedDiscoverFeed(
  params: DiscoverFeedCacheParams,
): Promise<DiscoverFeedPageData | null> {
  const queryKey = buildDiscoverFeedQueryKey(params);
  const inMem = sungaQueryClient.getQueryData<DiscoverFeedPageData>(queryKey);
  if (inMem) return inMem;
  const snap = await readQuerySnapshot<DiscoverFeedPageData>({
    accountId: params.currentUserId,
    category: 'feed',
    queryKey,
  });
  return snap?.data ?? null;
}

export async function fetchDiscoverVideoFeedWithCache(
  params: DiscoverFeedCacheParams,
): Promise<{
  success: boolean;
  data: DiscoverFeedPageData | null;
  fromCache: boolean;
  error: string | null;
}> {
  const queryKey = buildDiscoverFeedQueryKey(params);
  const res = await fetchWithOfflineCache<DiscoverFeedPageData>({
    accountId: params.currentUserId,
    category: 'feed',
    queryKey,
    isOnline: params.isOnline,
    fetcher: async () => {
      const live = await fetchDiscoverVideoFeed({
        offset: params.offset,
        limit: params.limit,
        currentUserId: params.currentUserId,
        providerIdFilter: params.providerIdFilter,
        hashtagFilter: params.hashtagFilter,
        searchQuery: params.searchQuery,
        mediaTypes: params.mediaTypes,
        preferredHashtags: params.preferredHashtags,
      });
      return {
        ok: Boolean(live.success && live.data),
        data: live.data ?? null,
        error: live.error ?? null,
      };
    },
  });

  return {
    success: Boolean(res.data),
    data: res.data,
    fromCache: res.fromCache,
    error: res.data ? null : (res.error ?? 'Impossible de charger les publications.'),
  };
}

export function buildProviderSearchQueryKey(
  filters: ProviderSearchFilters,
  pagination: SearchProvidersOptions = {},
  accountId?: string | null,
): readonly unknown[] {
  return [
    'providers',
    'search',
    normalizeAccountScope(accountId),
    String(filters.query ?? '').trim().toLowerCase(),
    filters.categoryId ?? 'all',
    String(filters.commune ?? '').trim().toLowerCase(),
    String(filters.quartier ?? '').trim().toLowerCase(),
    String(filters.userCommune ?? '').trim().toLowerCase(),
    Boolean(filters.verifiedOnly),
    Boolean(filters.availableOnly),
    filters.minRating ?? 0,
    filters.minPriceFc ?? '',
    filters.maxPriceFc ?? '',
    pagination.page ?? 1,
    pagination.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE,
  ];
}

export async function readCachedProviderSearch(
  filters: ProviderSearchFilters,
  pagination: SearchProvidersOptions = {},
  accountId?: string | null,
): Promise<SearchProvidersResult | null> {
  const queryKey = buildProviderSearchQueryKey(filters, pagination, accountId);
  const inMem = sungaQueryClient.getQueryData<SearchProvidersResult>(queryKey);
  if (inMem) return inMem;
  const snap = await readQuerySnapshot<SearchProvidersResult>({
    accountId,
    category: 'providers',
    queryKey,
  });
  return snap?.data ?? null;
}

export async function searchProvidersResultWithCache(
  filters: ProviderSearchFilters,
  pagination: SearchProvidersOptions = {},
  options?: { accountId?: string | null; isOnline?: boolean },
): Promise<SearchProvidersResult & { fromCache: boolean }> {
  const accountId = options?.accountId ?? null;
  const queryKey = buildProviderSearchQueryKey(filters, pagination, accountId);

  const cachedRes = await fetchWithOfflineCache<SearchProvidersResult>({
    accountId,
    category: 'providers',
    queryKey,
    isOnline: options?.isOnline,
    fetcher: async () => {
      const live = await searchProvidersResult(filters, pagination);
      return {
        ok: !live.error,
        data: live.error ? null : live,
        error: live.error ?? null,
      };
    },
  });

  if (cachedRes.data) {
    return {
      ...cachedRes.data,
      fromCache: cachedRes.fromCache,
    };
  }

  return {
    providers: [],
    categories: [],
    warnings: [],
    isConfigured: true,
    page: pagination.page ?? 1,
    pageSize: pagination.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE,
    totalCount: 0,
    hasMore: false,
    error: cachedRes.error ?? 'Impossible de charger les prestataires.',
    fromCache: false,
  };
}

export async function fetchActiveProvidersWithCache(
  accountId?: string | null,
  isOnline?: boolean,
): Promise<FetchProvidersResult & { fromCache: boolean }> {
  const queryKey = ['providers', 'active', normalizeAccountScope(accountId)];
  const res = await fetchWithOfflineCache<FetchProvidersResult>({
    accountId,
    category: 'providers',
    queryKey,
    isOnline,
    fetcher: async () => {
      const live = await fetchActiveProvidersResult();
      return {
        ok: !live.error,
        data: live.error ? null : live,
        error: live.error ?? null,
      };
    },
  });
  if (res.data) {
    return { ...res.data, fromCache: res.fromCache };
  }
  return {
    providers: [] as DemoProvider[],
    warnings: [],
    isConfigured: true,
    error: res.error ?? undefined,
    fromCache: false,
  };
}

export async function fetchActivePromotionsWithCache(
  accountId?: string | null,
  isOnline?: boolean,
): Promise<FetchPromotionsResult & { fromCache: boolean }> {
  const queryKey = ['promotions', 'active', normalizeAccountScope(accountId)];
  const res = await fetchWithOfflineCache<FetchPromotionsResult>({
    accountId,
    category: 'promotions',
    queryKey,
    isOnline,
    fetcher: async () => {
      const live = await fetchActivePromotionsResult();
      return {
        ok: !live.error,
        data: live.error ? null : live,
        error: live.error ?? null,
      };
    },
  });
  if (res.data) {
    return { ...res.data, fromCache: res.fromCache };
  }
  return {
    promotions: [] as ProviderPromotion[],
    isConfigured: true,
    error: res.error ?? undefined,
    fromCache: false,
  };
}

export async function readCachedEditorialFeed(
  audience: EditorialTargetAudience,
  accountId?: string | null,
): Promise<EditorialFeedResult | null> {
  const queryKey = ['editorial', audience, normalizeAccountScope(accountId)];
  const inMem = sungaQueryClient.getQueryData<EditorialFeedResult>(queryKey);
  if (inMem) return inMem;
  const snap = await readQuerySnapshot<EditorialFeedResult>({
    accountId,
    category: 'editorial',
    queryKey,
  });
  return snap?.data ?? null;
}

export async function fetchEditorialFeedWithCache(
  audience: EditorialTargetAudience,
  accountId?: string | null,
  isOnline?: boolean,
): Promise<EditorialFeedResult & { fromCache: boolean }> {
  const queryKey = ['editorial', audience, normalizeAccountScope(accountId)];
  const res = await fetchWithOfflineCache<EditorialFeedResult>({
    accountId,
    category: 'editorial',
    queryKey,
    isOnline,
    fetcher: async () => {
      const live = await fetchEditorialFeed(audience);
      return {
        ok: !live.error,
        data: live.error ? null : live,
        error: live.error ?? null,
      };
    },
  });
  if (res.data) {
    return { ...res.data, fromCache: res.fromCache };
  }
  return {
    banner: null,
    circles: [],
    error: res.error ?? null,
    fromCache: false,
  };
}

export async function fetchActiveCategoriesWithCache(
  lang: string,
  accountId?: string | null,
  isOnline?: boolean,
): Promise<FetchCategoriesResult & { fromCache: boolean }> {
  const queryKey = ['categories', 'active', lang, normalizeAccountScope(accountId)];
  const res = await fetchWithOfflineCache<FetchCategoriesResult>({
    accountId,
    category: 'categories',
    queryKey,
    isOnline,
    fetcher: async () => {
      const live = await fetchActiveCategories();
      return {
        ok: live.isAvailable && live.categories.length > 0,
        data: live.isAvailable ? live : null,
        error: live.errorMessage ?? null,
      };
    },
  });
  if (res.data) {
    return { ...res.data, fromCache: res.fromCache };
  }
  return {
    categories: [],
    isAvailable: false,
    errorMessage: res.error ?? undefined,
    fromCache: false,
  };
}

export interface CachedHashtagsResult {
  success: boolean;
  data: SungaHashtagRecord[];
  error?: string;
  tableMissing?: boolean;
  fromCache: boolean;
}

export async function fetchPopularHashtagsWithCache(
  limit: number = 12,
  accountId?: string | null,
  isOnline?: boolean,
): Promise<CachedHashtagsResult> {
  const queryKey = ['feed', 'hashtags', 'popular', limit, normalizeAccountScope(accountId)];
  const res = await fetchWithOfflineCache<SungaHashtagRecord[]>({
    accountId,
    category: 'feed',
    queryKey,
    isOnline,
    fetcher: async () => {
      const live = await fetchPopularHashtags(limit);
      return {
        ok: live.success,
        data: live.success ? live.data : null,
        error: live.error ?? null,
      };
    },
  });
  if (res.data) {
    return {
      success: true,
      data: res.data,
      fromCache: res.fromCache,
    };
  }
  return {
    success: false,
    data: [],
    error: res.error ?? undefined,
    fromCache: false,
  };
}

export function extractUniqueDiscoveryIds(items: readonly DiscoverFeedItem[]): string[] {
  return items.map((i) => i.media.id);
}

export function buildProviderProfileQueryKey(params: {
  providerId: string;
  viewerUserId?: string | null;
  isOwner?: boolean;
}): readonly unknown[] {
  return [
    'provider',
    'profile',
    params.providerId.trim(),
    normalizeAccountScope(params.viewerUserId),
    params.isOwner ? 'owner' : 'visitor',
  ];
}

export async function readCachedProviderProfile(params: {
  providerId: string;
  viewerUserId?: string | null;
  isOwner?: boolean;
}): Promise<ProviderProfileLoadOutcome | null> {
  const queryKey = buildProviderProfileQueryKey(params);
  const inMem = sungaQueryClient.getQueryData<ProviderProfileLoadOutcome>(queryKey);
  if (inMem && inMem.status === 'loaded') return inMem;
  const snap = await readQuerySnapshot<ProviderProfileLoadOutcome>({
    accountId: params.viewerUserId,
    category: 'provider_profile',
    queryKey,
  });
  return snap?.data?.status === 'loaded' ? snap.data : null;
}

export async function fetchFullProviderProfileWithCache(params: {
  providerId: string;
  viewerUserId?: string | null;
  isOwner?: boolean;
  isOnline?: boolean;
}): Promise<ProviderProfileLoadOutcome & { fromCache?: boolean }> {
  const queryKey = buildProviderProfileQueryKey(params);
  const res = await fetchWithOfflineCache<ProviderProfileLoadOutcome>({
    accountId: params.viewerUserId,
    category: 'provider_profile',
    queryKey,
    isOnline: params.isOnline,
    fetcher: async () => {
      const live = await fetchFullProviderProfile({
        providerId: params.providerId,
        viewerUserId: params.viewerUserId,
        isOwner: params.isOwner,
      });
      if (live.status === 'loaded') {
        return { ok: true, data: live, error: null };
      }
      return {
        ok: false,
        data: null,
        error: 'message' in live ? live.message : 'Profil prestataire indisponible.',
      };
    },
  });

  if (res.data && res.data.status === 'loaded') {
    return { ...res.data, fromCache: res.fromCache };
  }

  // En cas de échec réseau sans cache, conserver les statuts réels (ex. unconfigured / error / not_found)
  if (!res.fromCache && params.isOnline !== false) {
    const direct = await fetchFullProviderProfile({
      providerId: params.providerId,
      viewerUserId: params.viewerUserId,
      isOwner: params.isOwner,
    }).catch(() => null);
    if (direct) return direct;
  }

  return {
    status: 'error',
    message: res.error ?? 'Connexion interrompue et aucune version enregistrée de ce profil.',
  };
}
