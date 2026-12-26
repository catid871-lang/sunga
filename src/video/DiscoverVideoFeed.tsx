import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Film, RefreshCw } from 'lucide-react';
import { useVideoFeed } from './useVideoFeed';
import { VideoCommentsSheet } from './VideoCommentsSheet';
import { TikTokVideoPlayer, savePendingVideoReturn } from './TikTokVideoPlayer';
import { deleteProviderVideo, updateProviderVideoCaption } from './videoMediaService';
import { DiscoverFeedItem } from './videoTypes';
import { SungaLoader } from '../components/SungaLoader';

export interface DiscoverVideoFeedProps {
  currentUserId?: string | null;
  currentUserName?: string;
  currentUserAvatarUrl?: string | null;
  initialMediaId?: string | null;
  onBack?: () => void;
  onOpenTopRated?: () => void;
  onOpenProviderProfile: (providerId: string) => void;
  onContactProvider: (providerId: string) => Promise<void> | void;
  onRequestService?: (providerId: string) => void;
  onRequireLogin?: () => void;
}

export const DiscoverVideoFeed: React.FC<DiscoverVideoFeedProps> = ({
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  initialMediaId = null,
  onBack,
  onOpenProviderProfile,
  onContactProvider,
  onRequireLogin,
}) => {
  const feed = useVideoFeed({ currentUserId });
  const [commentsItem, setCommentsItem] = useState<DiscoverFeedItem | null>(null);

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
        <Film className="h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
        <h2 className="mt-3 text-[1.125rem] font-extrabold">
          Aucune réalisation vidéo publiée
        </h2>
        <p className="mt-1 max-w-xs text-[0.875rem] text-[#FFFFFF]/70">
          Les premières vidéos approuvées apparaîtront ici automatiquement.
        </p>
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
        onSaveCaption={async (item, nextCaption) => {
          const res = await updateProviderVideoCaption({
            mediaId: item.media.id,
            providerId: item.provider.userId,
            caption: nextCaption,
          });
          if (!res.success || !res.data) {
            return { success: false, error: res.error };
          }
          feed.updateItemCaption(item.media.id, res.data.caption);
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

      {feed.actionError ? (
        <div
          role="alert"
          className="fixed top-[max(68px,calc(env(safe-area-inset-top)+56px))] left-4 right-4 z-[95] flex items-center justify-between gap-2 rounded-xl bg-[#151515]/95 px-4 py-2.5 text-[0.8125rem] font-semibold text-[#FFFFFF]"
        >
          <span>{feed.actionError}</span>
          <button
            type="button"
            onClick={feed.clearActionError}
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
