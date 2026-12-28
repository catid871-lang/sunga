import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Film,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DiscoverFeedItem } from './videoTypes';
import { formatCompactCount } from './videoValidation';
import { getSlideVideoPreloadMode } from '../utils/discoverySearchUtils';
import { HashtagChips, HashtagInput } from '../components/media/HashtagInput';

export const DOUBLE_TAP_DELAY_MS = 250;
export const PENDING_VIDEO_RETURN_KEY = 'sunga_pending_video_return';

export interface PendingVideoReturnPayload {
  mediaId: string;
  providerId: string;
  source: 'discover' | 'profile' | 'home';
  savedAt: number;
}

/**
 * Enregistre la vidéo consultée par un visiteur avant redirection vers la connexion.
 */
export function savePendingVideoReturn(payload: Omit<PendingVideoReturnPayload, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: PendingVideoReturnPayload = { ...payload, savedAt: Date.now() };
    window.sessionStorage.setItem(PENDING_VIDEO_RETURN_KEY, JSON.stringify(entry));
  } catch {
    // Stockage de session indisponible
  }
}

/**
 * Lit et efface le retour vidéo en attente (expire après 15 minutes).
 */
export function consumePendingVideoReturn(): PendingVideoReturnPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_VIDEO_RETURN_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_VIDEO_RETURN_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingVideoReturnPayload>;
    if (!parsed || typeof parsed.mediaId !== 'string' || typeof parsed.savedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.savedAt > 15 * 60 * 1000) {
      return null;
    }
    return {
      mediaId: parsed.mediaId,
      providerId: typeof parsed.providerId === 'string' ? parsed.providerId : '',
      source:
        parsed.source === 'profile' || parsed.source === 'home' ? parsed.source : 'discover',
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

/**
 * Vidéo verticale -> 'cover', vidéo horizontale -> 'contain'.
 */
export function classifyVideoFitMode(
  videoWidth: number,
  videoHeight: number,
): 'cover' | 'contain' {
  if (videoWidth > 0 && videoHeight > 0 && videoWidth > videoHeight) {
    return 'contain';
  }
  return 'cover';
}

export interface TikTokVideoPlayerProps {
  items: DiscoverFeedItem[];
  initialIndex?: number;
  initialMediaId?: string | null;
  currentUserId?: string | null;
  isMuted?: boolean;
  likeInFlightIds?: ReadonlySet<string>;
  onToggleMute?: () => void;
  onClose: () => void;
  onLikeToggle?: (item: DiscoverFeedItem) => void;
  onLikeAdd?: (item: DiscoverFeedItem) => void;
  onOpenComments?: (item: DiscoverFeedItem) => void;
  onOpenProfile?: (item: DiscoverFeedItem) => void;
  onContactProvider?: (item: DiscoverFeedItem) => Promise<void> | void;
  onSaveCaption?: (
    item: DiscoverFeedItem,
    nextCaption: string,
    nextHashtags?: readonly string[],
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteVideo?: (item: DiscoverFeedItem) => Promise<{ success: boolean; error?: string }>;
  onRefreshSignedUrl?: (item: DiscoverFeedItem) => void;
  onWatchProgress?: (item: DiscoverFeedItem, watchedSeconds: number, durationSeconds: number | null) => void;
  onActiveItemChange?: (item: DiscoverFeedItem, index: number) => void;
  onSelectHashtag?: (tag: string) => void;
  followingProviderIds?: ReadonlySet<string>;
  followInFlightProviderIds?: ReadonlySet<string>;
  onToggleFollow?: (item: DiscoverFeedItem) => void;
  topRightSlot?: React.ReactNode;
  onLoadMore?: () => void;
  onRequireLogin?: (item: DiscoverFeedItem) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

interface HeartBurst {
  id: number;
  x: number;
  y: number;
  active: boolean;
}

const TikTokVideoSlide: React.FC<{
  item: DiscoverFeedItem;
  isActive: boolean;
  preloadMode: 'auto' | 'metadata' | 'none';
  isOwner: boolean;
  isMuted: boolean;
  isLikeBusy: boolean;
  isContactBusy: boolean;
  isFollowing: boolean;
  isFollowBusy: boolean;
  onToggleMute: () => void;
  onLikeToggle?: () => void;
  onLikeAdd?: () => void;
  onOpenComments?: () => void;
  onOpenProfile?: () => void;
  onToggleFollow?: () => void;
  onContactProvider?: () => void;
  onOpenOwnerMenu?: () => void;
  onRefreshSignedUrl?: () => void;
  onWatchProgress?: (watchedSeconds: number, durationSeconds: number | null) => void;
  onSelectHashtag?: (tag: string) => void;
  onShare: () => void;
}> = ({
  item,
  isActive,
  preloadMode,
  isOwner,
  isMuted,
  isLikeBusy,
  isContactBusy,
  isFollowing,
  isFollowBusy,
  onToggleMute,
  onLikeToggle,
  onLikeAdd,
  onOpenComments,
  onOpenProfile,
  onToggleFollow,
  onContactProvider,
  onOpenOwnerMenu,
  onRefreshSignedUrl,
  onWatchProgress,
  onSelectHashtag,
  onShare,
}) => {
  const isPhoto = item.media.mediaType === 'photo';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const retriedRef = useRef(false);
  const burstSeqRef = useRef(0);

  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [heartBursts, setHeartBursts] = useState<HeartBurst[]>([]);

  // Lecture automatique en boucle lorsque la diapositive vidéo est active
  useEffect(() => {
    if (isPhoto) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted;
    if (isActive && !videoError && item.media.signedUrl) {
      setIsPaused(false);
      void vid.play().catch(() => {
        setIsPaused(true);
      });
    } else {
      vid.pause();
    }
  }, [isActive, isMuted, isPhoto, item.media.signedUrl, videoError]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const togglePlayPause = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid
        .play()
        .then(() => setIsPaused(false))
        .catch(() => setIsPaused(true));
    } else {
      vid.pause();
      setIsPaused(true);
    }
  }, []);

  const triggerHeartBurst = useCallback((clientX: number, clientY: number, rect: DOMRect) => {
    const id = ++burstSeqRef.current;
    const x = Math.max(48, Math.min(rect.width - 48, clientX - rect.left));
    const y = Math.max(64, Math.min(rect.height - 96, clientY - rect.top));
    setHeartBursts((prev) => [...prev.slice(-3), { id, x, y, active: false }]);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        setHeartBursts((prev) =>
          prev.map((b) => (b.id === id ? { ...b, active: true } : b)),
        );
      });
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== id));
      }, 720);
    }
  }, []);

  const handleSurfaceClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const delta = now - lastTapRef.current;
    const rect = event.currentTarget.getBoundingClientRect();

    if (delta > 0 && delta < DOUBLE_TAP_DELAY_MS) {
      // Double toucher : annule la pause différée et ajoute le like sans jamais le retirer
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      triggerHeartBurst(event.clientX, event.clientY, rect);
      onLikeAdd?.();
      return;
    }

    lastTapRef.current = now;
    if (isPhoto) return;
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      lastTapRef.current = 0;
      togglePlayPause();
    }, DOUBLE_TAP_DELAY_MS);
  };

  const handleVideoError = () => {
    if (!retriedRef.current && onRefreshSignedUrl) {
      retriedRef.current = true;
      onRefreshSignedUrl();
      return;
    }
    setVideoError(true);
  };

  const initials =
    item.provider.displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase() || 'S';

  return (
    <section
      data-media-id={item.media.id}
      data-media-type={item.media.mediaType}
      aria-label={`${isPhoto ? 'Photo' : 'Vidéo'} de ${item.provider.displayName}`}
      className="relative h-[100dvh] w-full shrink-0 snap-start snap-always overflow-hidden bg-[#000000] select-none"
    >
      {/* Surface tactile plein écran (simple tap = pause/play sur vidéo, double tap = like) */}
      <div
        onClick={handleSurfaceClick}
        className="relative flex h-full w-full cursor-pointer items-center justify-center bg-[#000000]"
      >
        {!item.media.signedUrl || videoError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-[#FFFFFF]/85">
            <Film className="h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[1rem] font-bold">
              {isPhoto ? 'Photo indisponible' : 'Vidéo indisponible'}
            </p>
            {onRefreshSignedUrl ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setVideoError(false);
                  retriedRef.current = false;
                  onRefreshSignedUrl();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Recharger</span>
              </button>
            ) : null}
          </div>
        ) : isPhoto ? (
          <img
            src={item.media.signedUrl}
            alt={item.media.caption || `Réalisation de ${item.provider.displayName}`}
            loading={isActive || preloadMode === 'metadata' ? 'eager' : 'lazy'}
            decoding="async"
            onError={handleVideoError}
            className="h-full w-full object-contain"
          />
        ) : (
          <video
            ref={videoRef}
            src={item.media.signedUrl}
            loop
            playsInline
            autoPlay={isActive}
            muted={isMuted}
            preload={preloadMode}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setFitMode(classifyVideoFitMode(v.videoWidth, v.videoHeight));
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (Number.isFinite(v.duration) && v.duration > 0) {
                setProgress(Math.max(0, Math.min(100, (v.currentTime / v.duration) * 100)));
              }
              onWatchProgress?.(
                v.currentTime,
                Number.isFinite(v.duration) ? v.duration : null,
              );
            }}
            onPlay={() => setIsPaused(false)}
            onPause={() => setIsPaused(true)}
            onError={handleVideoError}
            className={`h-full w-full ${
              fitMode === 'contain' ? 'object-contain' : 'object-cover'
            }`}
          />
        )}

        {/* Voile dégradé discret pour la lisibilité du texte en bas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#000000]/85 via-[#000000]/35 to-transparent"
        />

        {/* Indicateur de pause central (vidéo uniquement) */}
        {!isPhoto && isPaused && !videoError && item.media.signedUrl ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute flex h-20 w-20 items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF]"
          >
            <Play className="ml-1 h-9 w-9 fill-[#FFFFFF]" />
          </span>
        ) : null}

        {/* Grand cœur animé au double toucher */}
        {heartBursts.map((burst) => (
          <span
            key={burst.id}
            aria-hidden="true"
            style={{
              left: `${burst.x}px`,
              top: `${burst.y}px`,
              transform: burst.active
                ? 'translate(-50%, -70%) scale(1.35)'
                : 'translate(-50%, -50%) scale(0.55)',
              opacity: burst.active ? 0 : 1,
              transition: 'transform 620ms cubic-bezier(0.16, 1, 0.3, 1), opacity 620ms ease-out',
            }}
            className="pointer-events-none absolute z-20"
          >
            <Heart className="h-24 w-24 fill-[#FF7A00] text-[#FF7A00]" strokeWidth={1.5} />
          </span>
        ))}
      </div>

      {/* Colonne d'actions à droite */}
      <aside
        aria-label="Actions sur la vidéo"
        className="absolute right-3 bottom-[max(116px,calc(env(safe-area-inset-bottom)+104px))] z-20 flex flex-col items-center gap-4"
      >
        {/* Photo du prestataire */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile?.();
          }}
          aria-label={`Voir le profil de ${item.provider.displayName}`}
          className="relative flex h-12 w-12 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-[#FFFFFF] bg-[#151515] transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          {item.provider.avatarUrl ? (
            <img
              src={item.provider.avatarUrl}
              alt={item.provider.displayName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-[0.875rem] font-extrabold text-[#FFFFFF]">{initials}</span>
          )}
        </button>

        {/* Like */}
        <button
          type="button"
          disabled={isLikeBusy}
          onClick={(e) => {
            e.stopPropagation();
            onLikeToggle?.();
          }}
          aria-pressed={item.likedByCurrentUser}
          aria-label={item.likedByCurrentUser ? 'Retirer le J’aime' : 'Aimer cette vidéo'}
          className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-1 text-[#FFFFFF] transition-transform active:scale-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          <Heart
            className={`h-7 w-7 ${
              item.likedByCurrentUser ? 'fill-[#FF7A00] text-[#FF7A00]' : 'text-[#FFFFFF]'
            }`}
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="text-[0.75rem] font-bold tabular-nums leading-none">
            {formatCompactCount(item.media.stats.likesCount)}
          </span>
        </button>

        {/* Commentaires */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments?.();
          }}
          aria-label="Ouvrir les commentaires"
          className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-1 text-[#FFFFFF] transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          <MessageCircle className="h-7 w-7" strokeWidth={2} aria-hidden="true" />
          <span className="text-[0.75rem] font-bold tabular-nums leading-none">
            {formatCompactCount(item.media.stats.commentsCount)}
          </span>
        </button>

        {/* Partage */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShare();
          }}
          aria-label="Partager cette vidéo"
          className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-1 text-[#FFFFFF] transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          <Share2 className="h-[26px] w-[26px]" strokeWidth={2} aria-hidden="true" />
          <span className="text-[0.6875rem] font-semibold leading-none">Partager</span>
        </button>

        {/* Son (vidéo uniquement) */}
        {!isPhoto ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-1 text-[#FFFFFF] transition-transform active:scale-90 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            {isMuted ? (
              <VolumeX className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Volume2 className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            )}
            <span className="text-[0.6875rem] font-semibold leading-none">
              {isMuted ? 'Muet' : 'Son'}
            </span>
          </button>
        ) : null}

        {/* Menu propriétaire (⋯) : Légende & Supprimer */}
        {isOwner ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOwnerMenu?.();
            }}
            aria-label="Options de la vidéo"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF] transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <MoreHorizontal className="h-6 w-6" aria-hidden="true" />
          </button>
        ) : null}
      </aside>

      {/* Zone inférieure : nom, métier, légende (2 lignes) + grand bouton orange */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] z-20 px-4 pr-20">
        <div className="pointer-events-auto max-w-md space-y-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenProfile?.();
              }}
              className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[1rem] font-extrabold leading-tight text-[#FFFFFF]">
                  {item.provider.displayName}
                </span>
                {item.provider.isVerified ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[#FF7A00]"
                    aria-label="Vérifié"
                  />
                ) : null}
              </div>
              {item.provider.profession ? (
                <p className="mt-0.5 truncate text-[0.8125rem] font-semibold text-[#FFFFFF]/80">
                  {item.provider.profession}
                </p>
              ) : null}
            </button>

            {!isOwner && onToggleFollow ? (
              <button
                type="button"
                disabled={isFollowBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFollow();
                }}
                aria-pressed={isFollowing}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[0.75rem] font-bold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                  isFollowing
                    ? 'border border-[#FFFFFF]/40 bg-[#FFFFFF]/15 text-[#FFFFFF]'
                    : 'bg-[#FFFFFF] text-[#151515] hover:bg-[#FF7A00] hover:text-[#FFFFFF]'
                }`}
              >
                {isFollowing ? 'Abonné' : "S'abonner"}
              </button>
            ) : null}
          </div>

          {item.media.caption ? (
            <p className="line-clamp-2 text-[0.875rem] font-medium leading-snug text-[#FFFFFF]/95">
              {item.media.caption}
            </p>
          ) : null}

          {item.media.hashtags && item.media.hashtags.length > 0 ? (
            <HashtagChips
              hashtags={item.media.hashtags}
              onSelectHashtag={onSelectHashtag}
              tone="overlay"
              maxVisible={6}
            />
          ) : null}

          {!isOwner && onContactProvider ? (
            <button
              type="button"
              disabled={isContactBusy}
              onClick={(e) => {
                e.stopPropagation();
                onContactProvider();
              }}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-5 text-[0.9375rem] font-extrabold text-[#FFFFFF] transition-opacity hover:opacity-95 active:scale-[0.98] disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFFFF]"
            >
              {isContactBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Écrire au prestataire</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Fine barre de progression tout en bas (vidéo uniquement) */}
      {!isPhoto ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[2.5px] bg-[#FFFFFF]/25"
        >
          <div
            className="h-full bg-[#FF7A00]"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}
    </section>
  );
};

export const TikTokVideoPlayer: React.FC<TikTokVideoPlayerProps> = ({
  items,
  initialIndex = 0,
  initialMediaId = null,
  currentUserId = null,
  isMuted: controlledMuted,
  likeInFlightIds,
  onToggleMute,
  onClose,
  onLikeToggle,
  onLikeAdd,
  onOpenComments,
  onOpenProfile,
  onContactProvider,
  onSaveCaption,
  onDeleteVideo,
  onRefreshSignedUrl,
  onWatchProgress,
  onActiveItemChange,
  onSelectHashtag,
  followingProviderIds,
  followInFlightProviderIds,
  onToggleFollow,
  topRightSlot,
  onLoadMore,
  onRequireLogin,
  emptyTitle = 'Aucune publication disponible',
  emptyDescription = 'Revenez plus tard pour découvrir de nouvelles réalisations.',
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const contactInFlightRef = useRef(false);

  const resolvedStartIndex = Math.max(
    0,
    initialMediaId
      ? Math.max(0, items.findIndex((i) => i.media.id === initialMediaId))
      : Math.min(initialIndex, Math.max(0, items.length - 1)),
  );

  const [activeIndex, setActiveIndex] = useState(resolvedStartIndex);
  const [localMuted, setLocalMuted] = useState(false);
  const [isContactBusy, setIsContactBusy] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Menu propriétaire ⋯
  const [ownerMenuItem, setOwnerMenuItem] = useState<DiscoverFeedItem | null>(null);
  const [editingItem, setEditingItem] = useState<DiscoverFeedItem | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [hashtagsDraft, setHashtagsDraft] = useState<string[]>([]);
  const [isSavingCaption, setIsSavingCaption] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DiscoverFeedItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [ownerError, setOwnerError] = useState<string | null>(null);

  const isMuted = controlledMuted ?? localMuted;
  const handleToggleMute = useCallback(() => {
    if (onToggleMute) {
      onToggleMute();
    } else {
      setLocalMuted((prev) => !prev);
    }
  }, [onToggleMute]);

  const showToast = useCallback((message: string) => {
    setFeedbackToast(message);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        setFeedbackToast((curr) => (curr === message ? null : curr));
      }, 2200);
    }
  }, []);

  // Positionne le conteneur sur la vidéo demandée à l'ouverture
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || resolvedStartIndex === 0) return;
    const height = scroller.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 0);
    if (height > 0) {
      scroller.scrollTop = resolvedStartIndex * height;
    }
    setActiveIndex(resolvedStartIndex);
  }, [resolvedStartIndex]);

  // Empêche le scroll de l'arrière-plan tant que le lecteur plein écran est ouvert
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIndex));
      const scroller = scrollerRef.current;
      if (scroller) {
        const height = scroller.clientHeight || window.innerHeight;
        scroller.scrollTo({ top: clamped * height, behavior: 'smooth' });
      }
      setActiveIndex(clamped);
    },
    [items.length],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editingItem || deleteTarget || ownerMenuItem) {
        if (event.key === 'Escape') {
          setOwnerMenuItem(null);
          setEditingItem(null);
          setDeleteTarget(null);
        }
        return;
      }
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, deleteTarget, editingItem, onClose, ownerMenuItem, scrollToIndex]);

  useEffect(() => {
    const active = items[activeIndex];
    if (!active) return;
    onActiveItemChange?.(active, activeIndex);
    if (onLoadMore && activeIndex >= items.length - 2) {
      onLoadMore();
    }
  }, [activeIndex, items, onActiveItemChange, onLoadMore]);

  const handleScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientHeight === 0) return;
    const idx = Math.round(scroller.scrollTop / scroller.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < items.length) {
      setActiveIndex(idx);
    }
  };

  const handleShare = async (item: DiscoverFeedItem) => {
    const shareTitle = `${item.provider.displayName} — SUNGA`;
    const shareText = item.media.caption || `Découvrez la réalisation de ${item.provider.displayName} sur SUNGA.`;
    const shareUrl =
      typeof window !== 'undefined' ? window.location.href : '';

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl || shareText);
        showToast('Lien copié');
        return;
      }
    } catch {
      // L'utilisateur a annulé le partage ou le presse-papiers est refusé
      return;
    }
    showToast('Lien prêt à partager');
  };

  const handleContact = async (item: DiscoverFeedItem) => {
    if (!currentUserId) {
      savePendingVideoReturn({
        mediaId: item.media.id,
        providerId: item.provider.userId,
        source: 'discover',
      });
      onRequireLogin?.(item);
      return;
    }
    if (contactInFlightRef.current || !onContactProvider) return;
    contactInFlightRef.current = true;
    setIsContactBusy(true);
    try {
      await onContactProvider(item);
    } finally {
      contactInFlightRef.current = false;
      setIsContactBusy(false);
    }
  };

  const handleConfirmSaveCaption = async () => {
    if (!editingItem || !onSaveCaption || isSavingCaption) return;
    setIsSavingCaption(true);
    setOwnerError(null);
    const res = await onSaveCaption(editingItem, captionDraft.trim(), hashtagsDraft);
    setIsSavingCaption(false);
    if (!res.success) {
      setOwnerError(res.error || 'Impossible de modifier la légende.');
      return;
    }
    setEditingItem(null);
    showToast('Légende mise à jour');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !onDeleteVideo || isDeleting) return;
    setIsDeleting(true);
    setOwnerError(null);
    const res = await onDeleteVideo(deleteTarget);
    setIsDeleting(false);
    if (!res.success) {
      setOwnerError(res.error || 'Impossible de supprimer cette vidéo.');
      return;
    }
    setDeleteTarget(null);
    if (items.length <= 1) {
      onClose();
    } else if (activeIndex >= items.length - 1) {
      setActiveIndex(Math.max(0, items.length - 2));
    }
    showToast('Vidéo supprimée');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lecteur vidéo plein écran SUNGA"
      className="fixed inset-0 z-[90] h-[100dvh] w-screen overflow-hidden bg-[#000000] font-['Manrope',sans-serif] text-[#FFFFFF]"
    >
      {/* Flèche retour flottante en haut à gauche (aucune barre du haut) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Retour"
        className="fixed top-[max(14px,env(safe-area-inset-top))] left-4 z-40 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#000000]/45 text-[#FFFFFF] transition-opacity hover:bg-[#000000]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
      >
        <ArrowLeft className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
      </button>

      {topRightSlot ? (
        <div className="fixed top-[max(14px,env(safe-area-inset-top))] right-4 z-40 flex items-center gap-2">
          {topRightSlot}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <Film className="h-10 w-10 text-[#FF7A00]" aria-hidden="true" />
          <h2 className="text-[1.125rem] font-extrabold text-[#FFFFFF]">{emptyTitle}</h2>
          <p className="max-w-xs text-[0.875rem] text-[#FFFFFF]/75">{emptyDescription}</p>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="h-[100dvh] w-full snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, idx) => {
            const isOwner = Boolean(
              currentUserId &&
                item.provider.userId &&
                currentUserId.toLowerCase() === item.provider.userId.toLowerCase(),
            );
            return (
              <TikTokVideoSlide
                key={item.media.id}
                item={item}
                isActive={idx === activeIndex}
                preloadMode={getSlideVideoPreloadMode(idx, activeIndex)}
                isOwner={isOwner}
                isMuted={isMuted}
                isLikeBusy={Boolean(likeInFlightIds?.has(item.media.id))}
                isContactBusy={isContactBusy && idx === activeIndex}
                isFollowing={Boolean(followingProviderIds?.has(item.provider.userId))}
                isFollowBusy={Boolean(followInFlightProviderIds?.has(item.provider.userId))}
                onToggleMute={handleToggleMute}
                onLikeToggle={onLikeToggle ? () => onLikeToggle(item) : undefined}
                onLikeAdd={onLikeAdd ? () => onLikeAdd(item) : undefined}
                onOpenComments={onOpenComments ? () => onOpenComments(item) : undefined}
                onOpenProfile={onOpenProfile ? () => onOpenProfile(item) : undefined}
                onToggleFollow={
                  !isOwner && onToggleFollow ? () => onToggleFollow(item) : undefined
                }
                onContactProvider={
                  !isOwner && onContactProvider ? () => void handleContact(item) : undefined
                }
                onOpenOwnerMenu={
                  isOwner
                    ? () => {
                        setOwnerError(null);
                        setOwnerMenuItem(item);
                      }
                    : undefined
                }
                onRefreshSignedUrl={
                  onRefreshSignedUrl ? () => onRefreshSignedUrl(item) : undefined
                }
                onWatchProgress={
                  onWatchProgress
                    ? (watched, duration) => onWatchProgress(item, watched, duration)
                    : undefined
                }
                onSelectHashtag={onSelectHashtag}
                onShare={() => void handleShare(item)}
              />
            );
          })}
        </div>
      )}

      {/* Toast discret */}
      {feedbackToast ? (
        <div
          role="status"
          className="pointer-events-none fixed top-[max(18px,env(safe-area-inset-top))] left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#151515]/90 px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF]"
        >
          {feedbackToast}
        </div>
      ) : null}

      {/* Menu propriétaire ⋯ : Légende & Supprimer */}
      {ownerMenuItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Options de la vidéo"
          onClick={() => setOwnerMenuItem(null)}
          className="fixed inset-0 z-[100] flex items-end justify-center bg-[#000000]/65"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#151515] px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] text-[#FFFFFF]"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#FFFFFF]/25" aria-hidden="true" />
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setCaptionDraft(ownerMenuItem.media.caption);
                  setHashtagsDraft(ownerMenuItem.media.hashtags ?? []);
                  setOwnerError(null);
                  setEditingItem(ownerMenuItem);
                  setOwnerMenuItem(null);
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FFFFFF]/10"
              >
                <Pencil className="h-5 w-5 text-[#FF7A00]" aria-hidden="true" />
                <span>Légende</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOwnerError(null);
                  setDeleteTarget(ownerMenuItem);
                  setOwnerMenuItem(null);
                }}
                className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] font-bold text-[#FF7A00] hover:bg-[#FFFFFF]/10"
              >
                <Trash2 className="h-5 w-5" aria-hidden="true" />
                <span>Supprimer</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modale d'édition de la légende */}
      {editingItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modifier la légende"
          onClick={() => setEditingItem(null)}
          className="fixed inset-0 z-[105] flex items-center justify-center bg-[#000000]/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#151515] p-5 text-[#FFFFFF]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[1rem] font-extrabold">Légende</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#FFFFFF]/10 text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <textarea
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Décrivez votre réalisation..."
              className="w-full resize-none rounded-xl border border-[#FFFFFF]/20 bg-[#000000] p-3 text-[0.9375rem] text-[#FFFFFF] placeholder:text-[#FFFFFF]/45 focus:border-[#FF7A00] focus:outline-none"
            />
            <div className="mt-3">
              <HashtagInput
                value={hashtagsDraft}
                onChange={setHashtagsDraft}
                disabled={isSavingCaption}
                tone="dark"
              />
            </div>
            {ownerError ? (
              <p role="alert" className="mt-2 text-[0.8125rem] font-medium text-[#FF7A00]">
                {ownerError}
              </p>
            ) : null}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[46px] flex-1 cursor-pointer rounded-xl bg-[#FFFFFF]/10 text-[0.875rem] font-bold text-[#FFFFFF]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSavingCaption}
                onClick={() => void handleConfirmSaveCaption()}
                className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FF7A00] text-[0.875rem] font-extrabold text-[#FFFFFF] disabled:opacity-60"
              >
                {isSavingCaption ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Enregistrer</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Confirmation de suppression */}
      {deleteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression"
          onClick={() => setDeleteTarget(null)}
          className="fixed inset-0 z-[105] flex items-center justify-center bg-[#000000]/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#151515] p-5 text-[#FFFFFF]"
          >
            <h3 className="text-[1.0625rem] font-extrabold">Supprimer cette vidéo ?</h3>
            <p className="mt-2 text-[0.875rem] text-[#FFFFFF]/75">
              Cette action retirera définitivement cette réalisation de votre portfolio.
            </p>
            {ownerError ? (
              <p role="alert" className="mt-2 text-[0.8125rem] font-medium text-[#FF7A00]">
                {ownerError}
              </p>
            ) : null}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[46px] flex-1 cursor-pointer rounded-xl bg-[#FFFFFF]/10 text-[0.875rem] font-bold text-[#FFFFFF]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FF7A00] text-[0.875rem] font-extrabold text-[#FFFFFF] disabled:opacity-60"
              >
                {isDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Supprimer</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
