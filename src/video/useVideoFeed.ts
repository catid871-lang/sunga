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
  DEFAULT_FEED_PAGE_SIZE,
  getUtcDateKey,
  shouldRecordUniqueVideoView,
} from './videoValidation';

export interface UseVideoFeedOptions {
  currentUserId?: string | null;
  providerIdFilter?: string | null;
  pageSize?: number;
}

export function useVideoFeed(options: UseVideoFeedOptions = {}) {
  const { currentUserId, providerIdFilter, pageSize = DEFAULT_FEED_PAGE_SIZE } = options;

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

  const recordedViewsTodayRef = useRef<Set<string>>(new Set());
  const likeInFlightRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef<Set<string>>(new Set());

  const loadInitial = useCallback(async () => {
    setIsLoading(true);
    setIsSlowLoading(false);
    setError(null);
    const slowTimer = window.setTimeout(() => setIsSlowLoading(true), 4500);
    try {
      const res = await fetchDiscoverVideoFeed({
        offset: 0,
        limit: pageSize,
        currentUserId,
        providerIdFilter,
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
      }
    } catch {
      setError('Connexion interrompue. Vérifiez votre réseau et réessayez.');
    } finally {
      window.clearTimeout(slowTimer);
      setIsLoading(false);
      setIsSlowLoading(false);
    }
  }, [currentUserId, pageSize, providerIdFilter]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    setActionError(null);
    try {
      const res = await fetchDiscoverVideoFeed({
        offset: items.length,
        limit: pageSize,
        currentUserId,
        providerIdFilter,
      });
      if (!res.success || !res.data) {
        setActionError(res.error || 'Impossible de charger plus de vidéos.');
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
  }, [currentUserId, hasMore, isLoadingMore, items.length, pageSize, providerIdFilter]);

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
        setItems((prev) =>
          prev.map((item) =>
            item.media.id === params.mediaId
              ? {
                  ...item,
                  media: {
                    ...item.media,
                    stats: { ...item.media.stats, viewsCount: nextViews },
                  },
                }
              : item,
          ),
        );
      } else if (!res.success) {
        recordedViewsTodayRef.current.delete(dayKey);
      }
    },
    [currentUserId],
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

  const updateItemCaption = useCallback((mediaId: string, caption: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.media.id === mediaId
          ? { ...item, media: { ...item.media, title: caption, caption } }
          : item,
      ),
    );
  }, []);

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
