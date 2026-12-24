import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  Eye,
  Film,
  Heart,
  MapPin,
  MessageCircle,
  RefreshCw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVideoFeed } from './useVideoFeed';
import { VideoCommentsSheet } from './VideoCommentsSheet';
import { DiscoverFeedItem } from './videoTypes';
import { formatCompactCount } from './videoValidation';
import { SungaLoader } from '../components/SungaLoader';

export interface DiscoverVideoFeedProps {
  currentUserId?: string | null;
  currentUserName?: string;
  currentUserAvatarUrl?: string | null;
  onBack?: () => void;
  onOpenTopRated?: () => void;
  onOpenProviderProfile: (providerId: string) => void;
  onContactProvider: (providerId: string) => void;
  onRequestService?: (providerId: string) => void;
  onRequireLogin?: () => void;
}

const DiscoverVideoCard: React.FC<{
  item: DiscoverFeedItem;
  isActive: boolean;
  isMuted: boolean;
  isLikeBusy: boolean;
  onVisible: () => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onOpenProfile: () => void;
  onContact: () => void;
  onRequestService?: () => void;
  onRefreshSignedUrl: () => void;
  onWatchProgress: (watchedSeconds: number, durationSeconds: number | null) => void;
}> = ({
  item,
  isActive,
  isMuted,
  isLikeBusy,
  onVisible,
  onToggleMute,
  onToggleLike,
  onOpenComments,
  onOpenProfile,
  onContact,
  onRequestService,
  onRefreshSignedUrl,
  onWatchProgress,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoError, setVideoError] = useState(false);
  const retriedRef = useRef(false);

  // Lecture uniquement lorsque visible (IntersectionObserver)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          onVisible();
        }
      },
      { threshold: [0.6] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isActive && !videoError && item.media.signedUrl) {
      vid.muted = isMuted;
      void vid.play().catch(() => {
        // Auto-play peut être bloqué par le navigateur tant qu'il n'y a pas d'interaction
      });
    } else {
      vid.pause();
    }
  }, [isActive, isMuted, item.media.signedUrl, videoError]);

  const handleVideoError = () => {
    if (!retriedRef.current) {
      retriedRef.current = true;
      onRefreshSignedUrl();
      return;
    }
    setVideoError(true);
  };

  const initials = item.provider.displayName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase() || 'S';

  return (
    <article
      ref={containerRef}
      data-media-id={item.media.id}
      className="overflow-hidden rounded-3xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1A1A19]"
    >
      {/* En-tête identité prestataire éditorial (style SUNGA distinctif) */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        >
          {item.provider.avatarUrl ? (
            <img
              src={item.provider.avatarUrl}
              alt={item.provider.displayName}
              referrerPolicy="no-referrer"
              className="h-11 w-11 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#151515] text-[0.875rem] font-bold text-[#FFFFFF]">
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {item.provider.displayName}
              </span>
              {item.provider.isVerified ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[#FF7A00]"
                  aria-label="Prestataire vérifié"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3 text-[#FF7A00]" aria-hidden="true" />
                {item.provider.commune}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 tabular-nums">
                <Star className="h-3 w-3 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
                {item.provider.ratingAverage !== null
                  ? `${item.provider.ratingAverage.toFixed(1)} (${item.provider.ratingCount})`
                  : 'Nouveau'}
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="min-h-[36px] shrink-0 cursor-pointer rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-3.5 text-[0.75rem] font-semibold hover:border-[#FF7A00]"
        >
          Profil
        </button>
      </div>

      {/* Lecteur vidéo vertical sobre optimisé RDC 3G/4G */}
      <div className="relative aspect-[4/5] max-h-[68dvh] w-full bg-[#151515]">
        {!item.media.signedUrl || videoError ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center text-[#FFFFFF]/85">
            <Film className="h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[0.9rem] font-semibold">Vidéo indisponible</p>
            <button
              type="button"
              onClick={() => {
                setVideoError(false);
                retriedRef.current = false;
                onRefreshSignedUrl();
              }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#151515]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recharger</span>
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              src={item.media.signedUrl}
              loop
              playsInline
              muted={isMuted}
              preload={isActive ? 'metadata' : 'none'}
              onError={handleVideoError}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                onWatchProgress(
                  v.currentTime,
                  Number.isFinite(v.duration) ? v.duration : null,
                );
              }}
              onClick={() => {
                const vid = videoRef.current;
                if (!vid) return;
                if (vid.paused) {
                  void vid.play().catch(() => {});
                } else {
                  vid.pause();
                }
              }}
              className="h-full w-full cursor-pointer object-cover"
            />

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
              className="absolute right-3 bottom-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#151515]/70 text-[#FFFFFF] backdrop-blur-sm hover:bg-[#151515]"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </>
        )}
      </div>

      {/* Légende + compteurs autoritaires backend + actions */}
      <div className="space-y-3 p-4">
        {item.media.caption ? (
          <p className="text-[0.875rem] leading-relaxed text-[#2A2A28] dark:text-[#E5E5E1]">
            {item.media.caption}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEFED] dark:border-[#282826] pt-3">
          <div className="flex items-center gap-4 tabular-nums">
            <button
              type="button"
              disabled={isLikeBusy}
              onClick={onToggleLike}
              aria-pressed={item.likedByCurrentUser}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold transition-colors disabled:opacity-60 ${
                item.likedByCurrentUser
                  ? 'text-[#FF7A00]'
                  : 'text-[#151515] dark:text-[#FFFFFF] hover:text-[#FF7A00]'
              }`}
            >
              <Heart
                className={`h-5 w-5 ${item.likedByCurrentUser ? 'fill-[#FF7A00]' : ''}`}
                aria-hidden="true"
              />
              <span>{formatCompactCount(item.media.stats.likesCount)}</span>
            </button>

            <button
              type="button"
              onClick={onOpenComments}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold hover:text-[#FF7A00]"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span>{formatCompactCount(item.media.stats.commentsCount)}</span>
            </button>

            <span className="inline-flex items-center gap-1 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>{formatCompactCount(item.media.stats.viewsCount)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onContact}
              className="min-h-[40px] cursor-pointer rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-3.5 text-[0.8125rem] font-semibold hover:border-[#FF7A00]"
            >
              Contacter
            </button>
            {onRequestService ? (
              <button
                type="button"
                onClick={onRequestService}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#151515] hover:bg-[#E86E00]"
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Demander</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
};

export const DiscoverVideoFeed: React.FC<DiscoverVideoFeedProps> = ({
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  onBack,
  onOpenTopRated,
  onOpenProviderProfile,
  onContactProvider,
  onRequestService,
  onRequireLogin,
}) => {
  const feed = useVideoFeed({ currentUserId });
  const [commentsItem, setCommentsItem] = useState<DiscoverFeedItem | null>(null);

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEAE8] dark:border-[#282826] pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EAEAE8] dark:border-[#282826] hover:border-[#FF7A00]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <div>
            <h1 className="text-[1.25rem] font-extrabold tracking-[-0.02em]">
              DÉCOUVRIR
            </h1>
            <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              Réalisations vidéo de professionnels vérifiés
            </p>
          </div>
        </div>

        {onOpenTopRated ? (
          <button
            type="button"
            onClick={onOpenTopRated}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-3.5 text-[0.8125rem] font-semibold hover:border-[#FF7A00]"
          >
            <Award className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>Mieux notés</span>
          </button>
        ) : null}
      </header>

      {feed.actionError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3.5 py-2.5 text-[0.8125rem] text-[#842029]"
        >
          <span>{feed.actionError}</span>
          <button
            type="button"
            onClick={feed.clearActionError}
            className="cursor-pointer font-bold"
          >
            OK
          </button>
        </div>
      ) : null}

      {feed.isLoading ? (
        <div className="space-y-3 py-16 text-center">
          <SungaLoader variant="screen" />
          {feed.isSlowLoading ? (
            <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              La connexion semble lente, chargement en cours…
            </p>
          ) : null}
        </div>
      ) : feed.error ? (
        <div className="rounded-3xl border border-[#EAEAE8] dark:border-[#282826] p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-3 text-[0.9375rem] font-bold">{feed.error}</p>
          <button
            type="button"
            onClick={() => void feed.reload()}
            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : feed.items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#DADAD6] dark:border-[#2E2E2B] px-6 py-14 text-center">
          <Film className="mx-auto h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
          <h2 className="mt-3 text-[1.05rem] font-bold">
            Aucune réalisation vidéo publiée
          </h2>
          <p className="mt-1 text-[0.875rem] text-[#666664] dark:text-[#A3A3A0]">
            Les premières vidéos approuvées apparaîtront ici automatiquement.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-6">
            {feed.items.map((item) => (
              <DiscoverVideoCard
                key={item.media.id}
                item={item}
                isActive={feed.activeMediaId === item.media.id}
                isMuted={feed.isMuted}
                isLikeBusy={feed.likeInFlightIds.has(item.media.id)}
                onVisible={() => feed.setActiveMediaId(item.media.id)}
                onToggleMute={feed.toggleMute}
                onToggleLike={() => {
                  void feed.toggleLike(item.media.id).then((res) => {
                    if (res && 'requiresAuth' in res && res.requiresAuth) {
                      onRequireLogin?.();
                    }
                  });
                }}
                onOpenComments={() => setCommentsItem(item)}
                onOpenProfile={() => onOpenProviderProfile(item.provider.userId)}
                onContact={() => onContactProvider(item.provider.userId)}
                onRequestService={
                  onRequestService
                    ? () => onRequestService(item.provider.userId)
                    : undefined
                }
                onRefreshSignedUrl={() => void feed.refreshSignedUrl(item.media.id)}
                onWatchProgress={(watchedSeconds, durationSeconds) => {
                  void feed.reportWatchProgress({
                    mediaId: item.media.id,
                    watchedSeconds,
                    durationSeconds,
                  });
                }}
              />
            ))}
          </div>

          {feed.hasMore ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={feed.isLoadingMore}
                onClick={() => void feed.loadMore()}
                className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-6 text-[0.875rem] font-bold hover:border-[#FF7A00] disabled:opacity-60"
              >
                {feed.isLoadingMore ? <SungaLoader variant="inline" /> : null}
                <span>Charger plus de réalisations</span>
              </button>
            </div>
          ) : null}
        </>
      )}

      <VideoCommentsSheet
        mediaId={commentsItem?.media.id ?? null}
        mediaTitle={commentsItem?.media.caption || commentsItem?.provider.displayName}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        currentUserAvatarUrl={currentUserAvatarUrl}
        onClose={() => setCommentsItem(null)}
        onRequireLogin={onRequireLogin}
      />
    </div>
  );
};
