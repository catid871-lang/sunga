import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addMediaLike,
  fetchDiscoverVideoFeed,
  getSignedProviderVideoUrl,
  recordUniqueMediaView,
  toggleMediaLike,
} from './videoMediaService';
import { subscribeToEngagementStats } from './videoRealtime';
import { DiscoverFeedItem } from './videoTypes';
import {
  fetchPopularHashtags,
  searchHashtags,
  SungaHashtagRecord,
} from './hashtagService';
import { normalizeHashtag } from './hashtagUtils';
import {
  DEFAULT_FEED_PAGE_SIZE,
  getUtcDateKey,
  shouldRecordUniqueVideoView,
} from './videoValidation';

const VIEWED_HASHTAGS_STORAGE_KEY = 'sunga_viewed_hashtags_v1';
const MAX_STORED_VIEWED_HASHTAGS = 20;

function readStoredViewedHashtags(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VIEWED_HASHTAGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeHashtag(String(item ?? '')))
      .filter((tag, idx, arr) => tag.length > 0 && arr.indexOf(tag) === idx)
      .slice(0, MAX_STORED_VIEWED_HASHTAGS);
  } catch {
    return [];
  }
}

function saveStoredViewedHashtags(tags: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      VIEWED_HASHTAGS_STORAGE_KEY,
      JSON.stringify(tags.slice(0, MAX_STORED_VIEWED_HASHTAGS)),
    );
  } catch {
    // Stockage local indisponible
  }
}

export interface UseVideoFeedOptions {
  currentUserId?: string | null;
  providerIdFilter?: string | null;
  initialHashtag?: string | null;
  searchQuery?: string | null;
  mediaTypes?: readonly ('video' | 'photo')[];
  pageSize?: number;
}

export function useVideoFeed(options: UseVideoFeedOptions = {}) {
  const {
    currentUserId,
    providerIdFilter,
    initialHashtag = null,
    searchQuery = null,
    mediaTypes,
    pageSize = DEFAULT_FEED_PAGE_SIZE,
  } = options;
  const mediaTypesKey = mediaTypes && mediaTypes.length > 0 ? mediaTypes.join(',') : 'video';

  const [items, setItems] = useState<DiscoverFeedItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSlowLoading, setIsSlowLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [likeInFlightIds, setLikeInFlightIds] = useState<ReadonlySet<string>>(new Set());
  const [activeHashtag, setActiveHashtagState] = useState<string | null>(() => {
    const clean = initialHashtag ? normalizeHashtag(initialHashtag) : '';
    return clean || null;
  });
  const [popularHashtags, setPopularHashtags] = useState<SungaHashtagRecord[]>([]);
  const [preferredHashtags, setPreferredHashtags] = useState<string[]>(() =>
    readStoredViewedHashtags(),
  );

  const recordedViewsTodayRef = useRef<Set<string>>(new Set());
  const likeInFlightRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef<Set<string>>(new Set());
  const preferredHashtagsRef = useRef<string[]>(preferredHashtags);

  useEffect(() => {
    preferredHashtagsRef.current = preferredHashtags;
  }, [preferredHashtags]);

  useEffect(() => {
    let active = true;
    void fetchPopularHashtags(12).then((res) => {
      if (active && res.success) {
        setPopularHashtags(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const recordHashtagView = useCallback((rawTags: string | readonly string[]) => {
    const incoming = (Array.isArray(rawTags) ? rawTags : [rawTags])
      .map((t) => normalizeHashtag(t))
      .filter(Boolean);
    if (incoming.length === 0) return;
    setPreferredHashtags((prev) => {
      const next = [...incoming, ...prev]
        .filter((tag, idx, arr) => arr.indexOf(tag) === idx)
        .slice(0, MAX_STORED_VIEWED_HASHTAGS);
      preferredHashtagsRef.current = next;
      saveStoredViewedHashtags(next);
      return next;
    });
  }, []);

  const setActiveHashtag = useCallback(
    (rawTag: string | null) => {
      const clean = rawTag ? normalizeHashtag(rawTag) : '';
      if (clean) {
        recordHashtagView(clean);
        setActiveHashtagState(clean);
      } else {
        setActiveHashtagState(null);
      }
    },
    [recordHashtagView],
  );

  const searchTags = useCallback(async (query: string) => {
    return searchHashtags(query, 12);
  }, []);

  const loadInitial = useCallback(async () => {
    setIsLoading(true);
    setIsSlowLoading(false);
    setError(null);
    const slowTimer = window.setTimeout(() => setIsSlowLoading(true), 4500);
    try {
      const parsedTypes = mediaTypesKey.split(',').filter(
        (v): v is 'video' | 'photo' => v === 'video' || v === 'photo',
      );
      const res = await fetchDiscoverVideoFeed({
        offset: 0,
        limit: pageSize,
        currentUserId,
        providerIdFilter,
        hashtagFilter: activeHashtag,
        searchQuery,
        mediaTypes: parsedTypes.length > 0 ? parsedTypes : ['video'],
        preferredHashtags: preferredHashtagsRef.current,
      });
      if (!res.success || !res.data) {
        setError(res.error || 'Impossible de charger les réalisations.');
        setItems([]);
        setHasMore(false);
        return;
      }
      setItems(res.data.items);
      setHasMore(res.data.hasMore);
      if (res.data.items.length > 0) {
        setActiveMediaId((prev) =>
          prev && res.data!.items.some((i) => i.media.id === prev)
            ? prev
            : res.data!.items[0].media.id,
        );
      } else {
        setActiveMediaId(null);
      }
    } catch {
      setError('Connexion interrompue. Vérifiez votre réseau et réessayez.');
    } finally {
      window.clearTimeout(slowTimer);
      setIsLoading(false);
      setIsSlowLoading(false);
    }
  }, [activeHashtag, currentUserId, mediaTypesKey, pageSize, providerIdFilter, searchQuery]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    setActionError(null);
    try {
      const parsedTypes = mediaTypesKey.split(',').filter(
        (v): v is 'video' | 'photo' => v === 'video' || v === 'photo',
      );
      const res = await fetchDiscoverVideoFeed({
        offset: items.length,
        limit: pageSize,
        currentUserId,
        providerIdFilter,
        hashtagFilter: activeHashtag,
        searchQuery,
        mediaTypes: parsedTypes.length > 0 ? parsedTypes : ['video'],
        preferredHashtags: preferredHashtagsRef.current,
      });
      if (!res.success || !res.data) {
        setActionError(res.error || 'Impossible de charger plus de publications.');
        return;
      }
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.media.id));
        const appended = res.data!.items.filter((i) => !seen.has(i.media.id));
        return [...prev, ...appended];
      });
      setHasMore(res.data.hasMore);
    } finally {
      setIsLoadingMore(false);
    }
  }, [activeHashtag, currentUserId, hasMore, isLoadingMore, items.length, mediaTypesKey, pageSize, providerIdFilter, searchQuery]);

  // Abonnement Realtime aux compteurs d'engagement autoritaires
  const mediaIdsKey = items.map((i) => i.media.id).join(',');
  useEffect(() => {
    if (!mediaIdsKey) return;
    const ids = mediaIdsKey.split(',').filter(Boolean);
    return subscribeToEngagementStats({
      mediaIds: ids,
      onStatsUpdate: (stats) => {
        setItems((prev) =>
          prev.map((item) =>
            item.media.id === stats.mediaId
              ? { ...item, media: { ...item.media, stats } }
              : item,
          ),
        );
      },
    });
  }, [mediaIdsKey]);

  const refreshSignedUrl = useCallback(async (mediaId: string) => {
    if (refreshInFlightRef.current.has(mediaId)) return;
    const target = items.find((i) => i.media.id === mediaId);
    if (!target) return;
    refreshInFlightRef.current.add(mediaId);
    try {
      const signed = await getSignedProviderVideoUrl(target.media.mediaPath, {
        forceRefresh: true,
      });
      if (signed.signedUrl) {
        setItems((prev) =>
          prev.map((item) =>
            item.media.id === mediaId
              ? {
                  ...item,
                  media: {
                    ...item.media,
                    signedUrl: signed.signedUrl,
                    signedUrlExpiresAt: signed.expiresAt,
                  },
                }
              : item,
          ),
        );
      }
    } finally {
      refreshInFlightRef.current.delete(mediaId);
    }
  }, [items]);

  const handleToggleLike = useCallback(
    async (mediaId: string) => {
      if (!currentUserId) {
        setActionError('Connectez-vous pour aimer cette réalisation.');
        return { requiresAuth: true };
      }
      if (likeInFlightRef.current.has(mediaId)) return { busy: true };
      const target = items.find((i) => i.media.id === mediaId);
      if (!target) return { notFound: true };

      likeInFlightRef.current.add(mediaId);
      setLikeInFlightIds(new Set(likeInFlightRef.current));
      setActionError(null);

      const previousLiked = target.likedByCurrentUser;
      // Retour visuel immédiat, toujours réconcilié par la réponse Supabase
      setItems((prev) =>
        prev.map((item) =>
          item.media.id === mediaId
            ? { ...item, likedByCurrentUser: !previousLiked }
            : item,
        ),
      );

      try {
        const res = await toggleMediaLike({
          mediaId,
          userId: currentUserId,
          currentlyLiked: previousLiked,
        });
        if (!res.success || !res.data) {
          // Rollback strict si Supabase refuse
          setItems((prev) =>
            prev.map((item) =>
              item.media.id === mediaId
                ? { ...item, likedByCurrentUser: previousLiked }
                : item,
            ),
          );
          setActionError(res.error || "Impossible d'enregistrer votre J'aime.");
          return { error: res.error };
        }
        setItems((prev) =>
          prev.map((item) =>
            item.media.id === mediaId
              ? {
                  ...item,
                  likedByCurrentUser: res.data!.liked,
                  media: {
                    ...item.media,
                    stats: res.data!.stats ?? item.media.stats,
                  },
                }
              : item,
          ),
        );
        return { success: true };
      } finally {
        likeInFlightRef.current.delete(mediaId);
        setLikeInFlightIds(new Set(likeInFlightRef.current));
      }
    },
    [currentUserId, items],
  );

  const reportWatchProgress = useCallback(
    async (params: {
      mediaId: string;
      watchedSeconds: number;
      durationSeconds?: number | null;
    }) => {
      if (!currentUserId) return;
      const dayKey = `${params.mediaId}:${currentUserId}:${getUtcDateKey()}`;
      const allowed = shouldRecordUniqueVideoView({
        watchedSeconds: params.watchedSeconds,
        durationSeconds: params.durationSeconds,
        alreadyRecordedToday: recordedViewsTodayRef.current.has(dayKey),
      });
      if (!allowed) return;

      recordedViewsTodayRef.current.add(dayKey);
      const res = await recordUniqueMediaView({
        mediaId: params.mediaId,
        userId: currentUserId,
      });
      if (res.success && res.data && res.data.viewsCount !== null) {
        const nextViews = res.data.viewsCount;
        let watchedTags: string[] = [];
        setItems((prev) =>
          prev.map((item) => {
            if (item.media.id === params.mediaId) {
              watchedTags = item.media.hashtags ?? [];
              return {
                ...item,
                media: {
                  ...item.media,
                  stats: { ...item.media.stats, viewsCount: nextViews },
                },
              };
            }
            return item;
          }),
        );
        if (watchedTags.length > 0) {
          recordHashtagView(watchedTags);
        }
      } else if (!res.success) {
        recordedViewsTodayRef.current.delete(dayKey);
      }
    },
    [currentUserId, recordHashtagView],
  );

  const handleAddLike = useCallback(
    async (mediaId: string) => {
      if (!currentUserId) {
        setActionError('Connectez-vous pour aimer cette réalisation.');
        return { requiresAuth: true };
      }
      const target = items.find((i) => i.media.id === mediaId);
      if (!target) return { notFound: true };
      // Double-tap : ne retire jamais un like déjà présent
      if (target.likedByCurrentUser) {
        return { success: true, alreadyLiked: true };
      }
      if (likeInFlightRef.current.has(mediaId)) return { busy: true };

      likeInFlightRef.current.add(mediaId);
      setLikeInFlightIds(new Set(likeInFlightRef.current));
      setActionError(null);

      setItems((prev) =>
        prev.map((item) =>
          item.media.id === mediaId
            ? {
                ...item,
                likedByCurrentUser: true,
                media: {
                  ...item.media,
                  stats: {
                    ...item.media.stats,
                    likesCount: item.media.stats.likesCount + 1,
                  },
                },
              }
            : item,
        ),
      );

      try {
        const res = await addMediaLike({
          mediaId,
          userId: currentUserId,
        });
        if (!res.success || !res.data) {
          setItems((prev) =>
            prev.map((item) =>
              item.media.id === mediaId
                ? {
                    ...item,
                    likedByCurrentUser: false,
                    media: {
                      ...item.media,
                      stats: {
                        ...item.media.stats,
                        likesCount: Math.max(0, item.media.stats.likesCount - 1),
                      },
                    },
                  }
                : item,
            ),
          );
          setActionError(res.error || "Impossible d'enregistrer votre J'aime.");
          return { error: res.error };
        }
        setItems((prev) =>
          prev.map((item) =>
            item.media.id === mediaId
              ? {
                  ...item,
                  likedByCurrentUser: true,
                  media: {
                    ...item.media,
                    stats: res.data!.stats ?? item.media.stats,
                  },
                }
              : item,
          ),
        );
        return { success: true };
      } finally {
        likeInFlightRef.current.delete(mediaId);
        setLikeInFlightIds(new Set(likeInFlightRef.current));
      }
    },
    [currentUserId, items],
  );

  const updateItemCaption = useCallback(
    (mediaId: string, caption: string, hashtags?: readonly string[]) => {
      setItems((prev) =>
        prev.map((item) =>
          item.media.id === mediaId
            ? {
                ...item,
                media: {
                  ...item.media,
                  title: caption,
                  caption,
                  hashtags: hashtags ? [...hashtags] : item.media.hashtags,
                },
              }
            : item,
        ),
      );
    },
    [],
  );

  const removeItem = useCallback((mediaId: string) => {
    setItems((prev) => prev.filter((item) => item.media.id !== mediaId));
  }, []);

  return {
    items,
    hasMore,
    isLoading,
    isLoadingMore,
    isSlowLoading,
    error,
    actionError,
    clearActionError: () => setActionError(null),
    activeMediaId,
    setActiveMediaId,
    isMuted,
    toggleMute: () => setIsMuted((m) => !m),
    likeInFlightIds,
    activeHashtag,
    popularHashtags,
    preferredHashtags,
    setActiveHashtag,
    clearActiveHashtag: () => setActiveHashtagState(null),
    recordHashtagView,
    searchTags,
    reload: loadInitial,
    loadMore,
    refreshSignedUrl,
    toggleLike: handleToggleLike,
    addLike: handleAddLike,
    updateItemCaption,
    removeItem,
    reportWatchProgress,
  };
}
