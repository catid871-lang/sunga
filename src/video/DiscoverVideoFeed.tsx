import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Film,
  Hash,
  Radio,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useVideoFeed } from './useVideoFeed';
import { VideoCommentsSheet } from './VideoCommentsSheet';
import { TikTokVideoPlayer, savePendingVideoReturn } from './TikTokVideoPlayer';
import { deleteProviderVideo, updateProviderVideoCaption } from './videoMediaService';
import { SungaHashtagRecord } from './hashtagService';
import { formatHashtagDisplay } from './hashtagUtils';
import { DiscoverFeedItem } from './videoTypes';
import { SungaLoader } from '../components/SungaLoader';
import { ProviderLiveScreen } from '../live';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import {
  fetchProviderSubscriptionsBatchWithClient,
  ProviderProfileQueryClient,
  toggleProviderSubscription,
} from '../services/providerProfileService';

export interface DiscoverVideoFeedProps {
  currentUserId?: string | null;
  currentUserName?: string;
  currentUserAvatarUrl?: string | null;
  initialMediaId?: string | null;
  initialHashtag?: string | null;
  mediaTypes?: readonly ('video' | 'photo')[];
  onBack?: () => void;
  onOpenTopRated?: () => void;
  onOpenProviderProfile: (providerId: string) => void;
  onContactProvider: (providerId: string) => Promise<void> | void;
  onRequestService?: (providerId: string) => void;
  onRequireLogin?: () => void;
}

const DEFAULT_DISCOVERY_MEDIA_TYPES: readonly ('video' | 'photo')[] = ['video', 'photo'];

export const DiscoverVideoFeed: React.FC<DiscoverVideoFeedProps> = ({
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  initialMediaId = null,
  initialHashtag = null,
  mediaTypes = DEFAULT_DISCOVERY_MEDIA_TYPES,
  onBack,
  onOpenProviderProfile,
  onContactProvider,
  onRequireLogin,
}) => {
  const feed = useVideoFeed({ currentUserId, initialHashtag, mediaTypes, pageSize: 12 });
  const [commentsItem, setCommentsItem] = useState<DiscoverFeedItem | null>(null);
  const [isHashtagSheetOpen, setIsHashtagSheetOpen] = useState(false);
  const [isLiveListOpen, setIsLiveListOpen] = useState(false);
  const [hashtagQuery, setHashtagQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SungaHashtagRecord[]>([]);
  const [isSearchingTags, setIsSearchingTags] = useState(false);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followBusyIds, setFollowBusyIds] = useState<Set<string>>(new Set());
  const [followFeedback, setFollowFeedback] = useState<string | null>(null);

  const providerIdsKey = Array.from(new Set(feed.items.map((i) => i.provider.userId))).join(',');
  useEffect(() => {
    if (!currentUserId || !providerIdsKey || !isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;
    let active = true;
    const ids = providerIdsKey.split(',').filter(Boolean);
    void fetchProviderSubscriptionsBatchWithClient(
      client as unknown as ProviderProfileQueryClient,
      ids,
      currentUserId,
    ).then((map) => {
      if (!active) return;
      const next = new Set<string>();
      for (const [pid, state] of map.entries()) {
        if (state.isFollowing) next.add(pid);
      }
      setFollowingIds(next);
    }).catch(() => {
      // Abonnements indisponibles
    });
    return () => {
      active = false;
    };
  }, [currentUserId, providerIdsKey]);

  const handleToggleFollow = async (item: DiscoverFeedItem) => {
    if (!currentUserId) {
      handleRequireLoginForItem(item);
      return;
    }
    const providerId = item.provider.userId;
    if (followBusyIds.has(providerId)) return;
    const currentlyFollowing = followingIds.has(providerId);

    setFollowBusyIds((prev) => new Set(prev).add(providerId));
    setFollowFeedback(null);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (currentlyFollowing) next.delete(providerId);
      else next.add(providerId);
      return next;
    });

    try {
      const res = await toggleProviderSubscription({
        providerId,
        currentlyFollowing,
      });
      if (!res.success) {
        setFollowingIds((prev) => {
          const next = new Set(prev);
          if (currentlyFollowing) next.add(providerId);
          else next.delete(providerId);
          return next;
        });
        setFollowFeedback(res.error || "Impossible de mettre à jour l'abonnement.");
      } else if (typeof res.isFollowing === 'boolean') {
        setFollowingIds((prev) => {
          const next = new Set(prev);
          if (res.isFollowing) next.add(providerId);
          else next.delete(providerId);
          return next;
        });
      }
    } finally {
      setFollowBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(providerId);
        return next;
      });
    }
  };

  useEffect(() => {
    if (!isHashtagSheetOpen) return;
    let active = true;
    const trimmed = hashtagQuery.trim();
    if (!trimmed) {
      setSearchResults(feed.popularHashtags);
      setIsSearchingTags(false);
      return;
    }
    setIsSearchingTags(true);
    const timer = window.setTimeout(() => {
      void feed.searchTags(trimmed).then((res) => {
        if (!active) return;
        setSearchResults(res.success ? res.data : []);
        setIsSearchingTags(false);
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [feed.popularHashtags, feed.searchTags, hashtagQuery, isHashtagSheetOpen]);

  const handleClose = () => {
    if (onBack) {
      onBack();
    }
  };

  const handleRequireLoginForItem = (item: DiscoverFeedItem) => {
    savePendingVideoReturn({
      mediaId: item.media.id,
      providerId: item.provider.userId,
      source: 'discover',
    });
    onRequireLogin?.();
  };

  const handleSelectHashtag = (tag: string) => {
    feed.setActiveHashtag(tag);
    setIsHashtagSheetOpen(false);
  };

  const topRightControls = (
    <>
      <button
        type="button"
        onClick={() => setIsLiveListOpen(true)}
        aria-label="Voir les lives publics"
        className="flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-[#000000]/45 px-3.5 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
      >
        <Radio className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
        <span>Live</span>
      </button>
      <button
        type="button"
        onClick={() => setIsHashtagSheetOpen(true)}
        aria-label="Rechercher par hashtag"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF] transition-colors hover:bg-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
      >
        <Hash className="h-5 w-5" aria-hidden="true" />
      </button>
    </>
  );

  if (isLiveListOpen) {
    return (
      <ProviderLiveScreen
        currentUserId={currentUserId}
        accountType="client"
        onBack={() => setIsLiveListOpen(false)}
      />
    );
  }

  if (feed.isLoading) {
    return (
      <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-3 bg-[#000000] font-['Manrope',sans-serif] text-[#FFFFFF]">
        {onBack ? (
          <button
            type="button"
            onClick={handleClose}
            aria-label="Retour"
            className="fixed top-[max(14px,env(safe-area-inset-top))] left-4 z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
        <SungaLoader variant="screen" />
        {feed.isSlowLoading ? (
          <p className="text-[0.8125rem] text-[#FFFFFF]/75">
            La connexion semble lente, chargement en cours…
          </p>
        ) : null}
      </div>
    );
  }

  if (feed.error) {
    return (
      <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#000000] px-6 text-center font-['Manrope',sans-serif] text-[#FFFFFF]">
        {onBack ? (
          <button
            type="button"
            onClick={handleClose}
            aria-label="Retour"
            className="fixed top-[max(14px,env(safe-area-inset-top))] left-4 z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
        <AlertCircle className="h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
        <p className="mt-3 text-[0.9375rem] font-bold">{feed.error}</p>
        <button
          type="button"
          onClick={() => void feed.reload()}
          className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Réessayer</span>
        </button>
      </div>
    );
  }

  if (feed.items.length === 0) {
    return (
      <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#000000] px-6 text-center font-['Manrope',sans-serif] text-[#FFFFFF]">
        {onBack ? (
          <button
            type="button"
            onClick={handleClose}
            aria-label="Retour"
            className="fixed top-[max(14px,env(safe-area-inset-top))] left-4 z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
        <div className="fixed top-[max(14px,env(safe-area-inset-top))] right-4 z-40 flex items-center gap-2">
          {topRightControls}
        </div>
        <Film className="h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
        <h2 className="mt-3 text-[1.125rem] font-extrabold">
          {feed.activeHashtag
            ? `Aucune vidéo pour ${formatHashtagDisplay(feed.activeHashtag)}`
            : 'Aucune réalisation vidéo publiée'}
        </h2>
        <p className="mt-1 max-w-xs text-[0.875rem] text-[#FFFFFF]/70">
          {feed.activeHashtag
            ? 'Aucune publication approuvée ne correspond encore à ce hashtag.'
            : 'Les premières vidéos approuvées apparaîtront ici automatiquement.'}
        </p>
        {feed.activeHashtag ? (
          <button
            type="button"
            onClick={feed.clearActiveHashtag}
            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Voir toutes les vidéos</span>
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <TikTokVideoPlayer
        items={feed.items}
        initialMediaId={initialMediaId}
        currentUserId={currentUserId}
        isMuted={feed.isMuted}
        likeInFlightIds={feed.likeInFlightIds}
        onToggleMute={feed.toggleMute}
        onClose={handleClose}
        topRightSlot={topRightControls}
        onSelectHashtag={handleSelectHashtag}
        followingProviderIds={followingIds}
        followInFlightProviderIds={followBusyIds}
        onToggleFollow={(item) => void handleToggleFollow(item)}
        onActiveItemChange={(item) => feed.setActiveMediaId(item.media.id)}
        onLikeToggle={(item) => {
          void feed.toggleLike(item.media.id).then((res) => {
            if (res && 'requiresAuth' in res && res.requiresAuth) {
              handleRequireLoginForItem(item);
            }
          });
        }}
        onLikeAdd={(item) => {
          void feed.addLike(item.media.id).then((res) => {
            if (res && 'requiresAuth' in res && res.requiresAuth) {
              handleRequireLoginForItem(item);
            }
          });
        }}
        onOpenComments={(item) => setCommentsItem(item)}
        onOpenProfile={(item) => onOpenProviderProfile(item.provider.userId)}
        onContactProvider={async (item) => {
          if (!currentUserId) {
            handleRequireLoginForItem(item);
            return;
          }
          await onContactProvider(item.provider.userId);
        }}
        onSaveCaption={async (item, nextCaption, nextHashtags) => {
          const res = await updateProviderVideoCaption({
            mediaId: item.media.id,
            providerId: item.provider.userId,
            caption: nextCaption,
            hashtags: nextHashtags,
          });
          if (!res.success || !res.data) {
            return { success: false, error: res.error };
          }
          feed.updateItemCaption(item.media.id, res.data.caption, res.data.hashtags);
          return { success: true };
        }}
        onDeleteVideo={async (item) => {
          const res = await deleteProviderVideo({
            mediaId: item.media.id,
            providerId: item.provider.userId,
            mediaPath: item.media.mediaPath,
          });
          if (!res.success) {
            return { success: false, error: res.error };
          }
          feed.removeItem(item.media.id);
          return { success: true };
        }}
        onRefreshSignedUrl={(item) => void feed.refreshSignedUrl(item.media.id)}
        onWatchProgress={(item, watchedSeconds, durationSeconds) => {
          void feed.reportWatchProgress({
            mediaId: item.media.id,
            watchedSeconds,
            durationSeconds,
          });
        }}
        onLoadMore={() => void feed.loadMore()}
        onRequireLogin={handleRequireLoginForItem}
      />

      {feed.activeHashtag ? (
        <div className="fixed top-[max(68px,calc(env(safe-area-inset-top)+56px))] left-4 z-[92] inline-flex items-center gap-1.5 rounded-full bg-[#FF7A00] px-3 py-1.5 text-[0.75rem] font-extrabold text-[#FFFFFF] shadow-lg">
          <span>{formatHashtagDisplay(feed.activeHashtag)}</span>
          <button
            type="button"
            onClick={feed.clearActiveHashtag}
            aria-label={`Effacer le filtre ${formatHashtagDisplay(feed.activeHashtag)}`}
            className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-[#000000]/25"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {isHashtagSheetOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rechercher par hashtag"
          onClick={() => setIsHashtagSheetOpen(false)}
          className="fixed inset-0 z-[105] flex items-end justify-center bg-[#000000]/70 sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#151515] px-5 pt-4 pb-[max(24px,env(safe-area-inset-bottom))] text-[#FFFFFF] sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[1rem] font-extrabold">
                <Hash className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Explorer par hashtag</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsHashtagSheetOpen(false)}
                aria-label="Fermer la recherche"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#FFFFFF]/20 bg-[#000000] px-3 py-2.5 focus-within:border-[#FF7A00]">
              <Search className="h-4 w-4 text-[#FFFFFF]/55" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                value={hashtagQuery}
                onChange={(e) => setHashtagQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && hashtagQuery.trim()) {
                    e.preventDefault();
                    handleSelectHashtag(hashtagQuery);
                  }
                }}
                placeholder="plomberie, gombe, electricite…"
                aria-label="Rechercher un hashtag"
                className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[#FFFFFF] placeholder:text-[#FFFFFF]/45 focus:outline-none"
              />
              {hashtagQuery ? (
                <button
                  type="button"
                  onClick={() => setHashtagQuery('')}
                  aria-label="Effacer"
                  className="cursor-pointer text-[#FFFFFF]/65 hover:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
              <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-[#FFFFFF]/55">
                {hashtagQuery.trim() ? 'Résultats' : 'Hashtags populaires'}
              </p>
              {isSearchingTags ? (
                <p className="py-4 text-center text-[0.8125rem] text-[#FFFFFF]/65">
                  Recherche en cours…
                </p>
              ) : searchResults.length === 0 ? (
                <p className="py-4 text-center text-[0.8125rem] text-[#FFFFFF]/65">
                  {hashtagQuery.trim()
                    ? 'Aucun hashtag trouvé.'
                    : 'Aucun hashtag populaire disponible pour le moment.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectHashtag(item.tag)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FFFFFF]/10 px-3 py-1.5 text-[0.8125rem] font-semibold text-[#FFFFFF] hover:bg-[#FF7A00]"
                    >
                      <span>{formatHashtagDisplay(item.tag)}</span>
                      {item.usageCount > 0 ? (
                        <span className="text-[0.6875rem] text-[#FFFFFF]/65">
                          {item.usageCount}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {feed.actionError || followFeedback ? (
        <div
          role="alert"
          className="fixed top-[max(68px,calc(env(safe-area-inset-top)+56px))] left-4 right-4 z-[95] flex items-center justify-between gap-2 rounded-xl bg-[#151515]/95 px-4 py-2.5 text-[0.8125rem] font-semibold text-[#FFFFFF]"
        >
          <span>{feed.actionError || followFeedback}</span>
          <button
            type="button"
            onClick={() => {
              feed.clearActionError();
              setFollowFeedback(null);
            }}
            className="cursor-pointer font-extrabold text-[#FF7A00]"
          >
            OK
          </button>
        </div>
      ) : null}

      <VideoCommentsSheet
        mediaId={commentsItem?.media.id ?? null}
        mediaTitle={commentsItem?.media.caption || commentsItem?.provider.displayName}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        currentUserAvatarUrl={currentUserAvatarUrl}
        onClose={() => setCommentsItem(null)}
        onRequireLogin={
          commentsItem
            ? () => handleRequireLoginForItem(commentsItem)
            : onRequireLogin
        }
      />
    </>
  );
};
