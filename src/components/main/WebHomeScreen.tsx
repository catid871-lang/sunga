import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SungaBrandMark } from '../SungaBrandMark';
import { AlertCircle, CheckCircle2, ImageOff, Play, RefreshCw, Search } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  DemoProvider,
  ProviderPromotion,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import {
  fetchActiveProvidersWithCache,
  fetchActivePromotionsWithCache,
  fetchDiscoverVideoFeedWithCache,
  readCachedDiscoverFeed,
} from '../../offline/offlineReadCache';
import { getActivePromotedShowcase } from '../../utils/sungaLogic';
import {
  getDiscoveryTileAspectClass,
  splitIntoDiscoveryColumns,
} from '../../utils/discoverySearchUtils';
import { DiscoverFeedItem } from '../../video';
import {
  FullscreenVideoTarget,
  WebFullscreenVideoModal,
} from '../media/WebFullscreenVideoModal';
import { WebShowcaseCard } from './WebShowcaseCard';
import { SungaLoadBoundary } from '../SungaLoader';
import { EditorialHomeZone } from '../editorial/EditorialHomeZone';
import { EditorialItem } from '../../services/editorialService';
import { NotificationBellButton } from '../../notifications';

interface WebHomeScreenProps {
  firstName?: string;
  userCommune?: string;
  userQuartier?: string;
  currentUserId?: string | null;
  onSearchSubmit?: (query: string, categoryId?: ServiceCategoryId) => void;
  onExploreSearch?: () => void;
  onOpenDiscoveryMedia?: (mediaId: string) => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  onSelectProvider: (provider: DemoProvider) => void;
  onContactProvider?: (provider: DemoProvider) => void;
  onRequireLogin?: () => void;
}

const DISCOVERY_PAGE_SIZE = 10;

interface DiscoveryTileProps {
  item: DiscoverFeedItem;
  aspectClass: string;
  onOpen: (mediaId: string) => void;
}

const DiscoveryTile: React.FC<DiscoveryTileProps> = ({ item, aspectClass, onOpen }) => {
  const isVideo = item.media.mediaType === 'video';
  const [mediaFailed, setMediaFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onOpen(item.media.id)}
      data-testid="discovery-tile"
      data-media-type={item.media.mediaType}
      aria-label={`${isVideo ? 'Vidéo' : 'Photo'} de ${item.provider.displayName}${
        item.media.caption ? ` : ${item.media.caption}` : ''
      }`}
      className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl bg-[#151515] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${aspectClass}`}
    >
      {!item.media.signedUrl || mediaFailed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#1E1E1E] px-3 text-center text-[#FFFFFF]/70">
          <ImageOff className="h-5 w-5 text-[#FF7A00]" aria-hidden="true" />
          <span className="line-clamp-1 text-[0.6875rem] font-semibold">
            {item.provider.displayName}
          </span>
        </div>
      ) : isVideo ? (
        <video
          src={item.media.signedUrl}
          preload="metadata"
          muted
          playsInline
          onError={() => setMediaFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
        />
      ) : (
        <img
          src={item.media.signedUrl}
          alt={item.media.caption || `Réalisation de ${item.provider.displayName}`}
          loading="lazy"
          decoding="async"
          onError={() => setMediaFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
        />
      )}

      {/* Indicateur discret de lecture pour les vidéos uniquement */}
      {isVideo ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#151515]/65 text-[#FFFFFF]"
        >
          <Play className="ml-0.5 h-3.5 w-3.5 fill-[#FFFFFF]" />
        </span>
      ) : null}

      {/* Voile léger en bas pour nom du prestataire et badge vérifié */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#151515]/85 via-[#151515]/35 to-transparent"
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 p-2.5">
        {item.provider.avatarUrl ? (
          <img
            src={item.provider.avatarUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-5 w-5 shrink-0 rounded-full border border-[#FFFFFF]/80 object-cover"
          />
        ) : (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#FFFFFF]/70 bg-[#FF7A00] text-[0.5625rem] font-extrabold text-[#FFFFFF]">
            {(item.provider.displayName || 'S').slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 truncate text-[0.75rem] font-bold text-[#FFFFFF]">
          {item.provider.displayName}
        </span>
        {item.provider.isVerified ? (
          <CheckCircle2
            className="h-3.5 w-3.5 shrink-0 text-[#FF7A00]"
            aria-label="Vérifié"
          />
        ) : null}
      </div>
    </button>
  );
};

export const WebHomeScreen: React.FC<WebHomeScreenProps> = ({
  currentUserId = null,
  onSearchSubmit,
  onExploreSearch,
  onOpenDiscoveryMedia,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  onSelectProvider,
  onContactProvider,
  onRequireLogin,
}) => {
  const { t } = useSungaI18n();
  const [fullscreenVideo, setFullscreenVideo] = useState<FullscreenVideoTarget | null>(
    null,
  );

  // Publications réelles Discovery (vidéos + photos approuvées)
  const [discoveryItems, setDiscoveryItems] = useState<DiscoverFeedItem[]>([]);
  const [hasMoreDiscovery, setHasMoreDiscovery] = useState(false);
  const [isLoadingDiscovery, setIsLoadingDiscovery] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Mises en avant payées actives (affichées uniquement lorsqu'elles existent)
  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [promotions, setPromotions] = useState<ProviderPromotion[]>([]);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const loadInitialHomeData = useCallback(async () => {
    const cachedFeed = await readCachedDiscoverFeed({
      offset: 0,
      limit: DISCOVERY_PAGE_SIZE,
      currentUserId,
      mediaTypes: ['video', 'photo'],
    });
    if (cachedFeed && cachedFeed.items.length > 0) {
      setDiscoveryItems(cachedFeed.items);
      setHasMoreDiscovery(cachedFeed.hasMore);
      setIsLoadingDiscovery(false);
    } else {
      setIsLoadingDiscovery(true);
    }
    setDiscoveryError(null);
    try {
      const [feedRes, provRes, promoRes] = await Promise.all([
        fetchDiscoverVideoFeedWithCache({
          offset: 0,
          limit: DISCOVERY_PAGE_SIZE,
          currentUserId,
          mediaTypes: ['video', 'photo'],
        }),
        fetchActiveProvidersWithCache(currentUserId).catch(() => ({
          providers: [] as DemoProvider[],
          error: null,
          fromCache: false,
        })),
        fetchActivePromotionsWithCache(currentUserId).catch(() => ({
          promotions: [] as ProviderPromotion[],
          error: null,
          fromCache: false,
        })),
      ]);

      setProviders(provRes.providers);
      setPromotions(promoRes.promotions);

      if (!feedRes.success || !feedRes.data) {
        if (!cachedFeed || cachedFeed.items.length === 0) {
          setDiscoveryItems([]);
          setHasMoreDiscovery(false);
          setDiscoveryError(feedRes.error || t.ui.homeLoadError);
        }
      } else {
        setDiscoveryItems(feedRes.data.items);
        setHasMoreDiscovery(feedRes.data.hasMore);
      }
    } catch {
      if (!cachedFeed || cachedFeed.items.length === 0) {
        setDiscoveryItems([]);
        setHasMoreDiscovery(false);
        setDiscoveryError(t.ui.homeLoadError);
      }
    } finally {
      setIsLoadingDiscovery(false);
    }
  }, [currentUserId, t.ui.homeLoadError]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const cachedFeed = await readCachedDiscoverFeed({
        offset: 0,
        limit: DISCOVERY_PAGE_SIZE,
        currentUserId,
        mediaTypes: ['video', 'photo'],
      });
      if (!active) return;
      if (cachedFeed && cachedFeed.items.length > 0) {
        setDiscoveryItems(cachedFeed.items);
        setHasMoreDiscovery(cachedFeed.hasMore);
        setIsLoadingDiscovery(false);
      } else {
        setIsLoadingDiscovery(true);
      }
      setDiscoveryError(null);
      try {
        const [feedRes, provRes, promoRes] = await Promise.all([
          fetchDiscoverVideoFeedWithCache({
            offset: 0,
            limit: DISCOVERY_PAGE_SIZE,
            currentUserId,
            mediaTypes: ['video', 'photo'],
          }),
          fetchActiveProvidersWithCache(currentUserId).catch(() => ({
            providers: [] as DemoProvider[],
            error: null,
            fromCache: false,
          })),
          fetchActivePromotionsWithCache(currentUserId).catch(() => ({
            promotions: [] as ProviderPromotion[],
            error: null,
            fromCache: false,
          })),
        ]);
        if (!active) return;
        setProviders(provRes.providers);
        setPromotions(promoRes.promotions);
        if (!feedRes.success || !feedRes.data) {
          if (!cachedFeed || cachedFeed.items.length === 0) {
            setDiscoveryItems([]);
            setHasMoreDiscovery(false);
            setDiscoveryError(feedRes.error || t.ui.homeLoadError);
          }
        } else {
          setDiscoveryItems(feedRes.data.items);
          setHasMoreDiscovery(feedRes.data.hasMore);
        }
      } catch {
        if (!active) return;
        if (!cachedFeed || cachedFeed.items.length === 0) {
          setDiscoveryItems([]);
          setHasMoreDiscovery(false);
          setDiscoveryError(t.ui.homeLoadError);
        }
      } finally {
        if (active) setIsLoadingDiscovery(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [currentUserId, t.ui.homeLoadError]);

  const loadMoreDiscovery = useCallback(async () => {
    if (isLoadingMore || !hasMoreDiscovery) return;
    setIsLoadingMore(true);
    try {
      const feedRes = await fetchDiscoverVideoFeedWithCache({
        offset: discoveryItems.length,
        limit: DISCOVERY_PAGE_SIZE,
        currentUserId,
        mediaTypes: ['video', 'photo'],
      });
      if (feedRes.success && feedRes.data) {
        setDiscoveryItems((prev) => {
          const seen = new Set(prev.map((i) => i.media.id));
          const appended = feedRes.data!.items.filter((i) => !seen.has(i.media.id));
          return [...prev, ...appended];
        });
        setHasMoreDiscovery(feedRes.data.hasMore);
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [currentUserId, discoveryItems.length, hasMoreDiscovery, isLoadingMore]);

  // Chargement progressif automatique au défilement continu
  useEffect(() => {
    if (!hasMoreDiscovery) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreDiscovery();
        }
      },
      { rootMargin: '160px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreDiscovery, loadMoreDiscovery]);

  const activePromotedItems = useMemo(
    () => getActivePromotedShowcase(providers, promotions, new Date()),
    [providers, promotions],
  );

  const { left: leftDiscovery, right: rightDiscovery } = useMemo(
    () => splitIntoDiscoveryColumns(discoveryItems),
    [discoveryItems],
  );

  const handleOpenSearch = () => {
    if (onExploreSearch) {
      onExploreSearch();
    } else {
      onSearchSubmit?.('');
    }
  };

  const handleEditorialCta = (url: string, item: EditorialItem) => {
    if (url === '/recherche' || url.startsWith('/recherche?')) {
      const q = item.isBanner ? '' : item.title;
      if (onSearchSubmit) {
        onSearchSubmit(q);
      } else {
        onExploreSearch?.();
      }
      return;
    }
    onExploreSearch?.();
  };

  const handleOpenDiscoveryTile = (mediaId: string) => {
    onOpenDiscoveryMedia?.(mediaId);
  };

  const hasAnyContent = discoveryItems.length > 0 || activePromotedItems.length > 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 pb-6">
      {/* En-tête minimal : identité SUNGA + icône Recherche dédiée */}
      <header className="flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-2.5" aria-label="SUNGA">
          <SungaBrandMark sizePx={32} roundedClass="rounded-lg" />
          <span className="text-[1.0625rem] font-extrabold tracking-[0.14em] text-[#151515] dark:text-[#FFFFFF]">
            SUNGA
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenNotifications ? (
            <NotificationBellButton
              unreadCount={unreadNotificationsCount}
              onClick={onOpenNotifications}
              testId="home-notifications-bell-btn"
            />
          ) : null}
          <button
            type="button"
            onClick={handleOpenSearch}
            aria-label="Rechercher"
            data-testid="home-search-icon-btn"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Carte éditoriale rectangulaire prioritaire + rangée des cercles juste en dessous */}
      <EditorialHomeZone
        audience="client"
        variant="client"
        onNavigateCta={handleEditorialCta}
      />

      {/* Grille visuelle SUNGA Discovery (vidéos & photos réelles approuvées) */}
      <SungaLoadBoundary
        loading={isLoadingDiscovery}
        mode="screen"
        dataTestId="home-state-loading"
      >
        {discoveryError && !hasAnyContent ? (
          <div
            role="alert"
            data-testid="home-state-error"
            className="flex flex-col items-center justify-center px-4 py-12 text-center"
          >
            <AlertCircle className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
            <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {discoveryError}
            </p>
            <button
              type="button"
              onClick={() => void loadInitialHomeData()}
              className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.ui.retry}</span>
            </button>
          </div>
        ) : !hasAnyContent ? (
          <div
            data-testid="home-state-initial"
            className="flex flex-col items-center justify-center px-4 py-12 text-center"
          >
            <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Aucune publication disponible pour le moment
            </p>
            <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Les photos et vidéos approuvées des prestataires apparaîtront ici.
            </p>
            <button
              type="button"
              onClick={handleOpenSearch}
              className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF] transition-opacity hover:opacity-90"
            >
              {t.nav.search}
            </button>
          </div>
        ) : (
          <section
            aria-label="SUNGA Discovery"
            data-testid="discovery-grid"
            className="space-y-3"
          >
            {discoveryItems.length > 0 ? (
              <div className="grid grid-cols-2 items-start gap-2.5 sm:gap-3">
                <div className="flex flex-col gap-2.5 sm:gap-3">
                  {leftDiscovery.map((item, idx) => (
                    <DiscoveryTile
                      key={item.media.id}
                      item={item}
                      aspectClass={getDiscoveryTileAspectClass('left', idx)}
                      onOpen={handleOpenDiscoveryTile}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-2.5 sm:gap-3">
                  {rightDiscovery.map((item, idx) => (
                    <DiscoveryTile
                      key={item.media.id}
                      item={item}
                      aspectClass={getDiscoveryTileAspectClass('right', idx)}
                      onOpen={handleOpenDiscoveryTile}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {activePromotedItems.length > 0 ? (
              <div className="grid grid-cols-2 items-start gap-2.5 sm:gap-3">
                {activePromotedItems.map((item) => (
                  <WebShowcaseCard
                    key={item.provider.id}
                    provider={item.provider}
                    promotion={item.promotion}
                    onOpenVideoFullscreen={() =>
                      setFullscreenVideo({
                        provider: item.provider,
                        videoUrl: item.promotion.mediaUrl,
                        posterUrl:
                          item.promotion.posterUrl ?? item.provider.avatarMediaUrl,
                        title: item.promotion.mediaTitle,
                        isPromoted: true,
                      })
                    }
                    onViewProfile={onSelectProvider}
                  />
                ))}
              </div>
            ) : null}

            {hasMoreDiscovery ? (
              <div
                ref={loadMoreRef}
                className="flex flex-col items-center justify-center pt-2"
              >
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void loadMoreDiscovery()}
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00] disabled:opacity-60"
                >
                  {isLoadingMore ? 'Chargement…' : t.home.loadMore}
                </button>
              </div>
            ) : null}
          </section>
        )}
      </SungaLoadBoundary>

      <WebFullscreenVideoModal
        target={fullscreenVideo}
        currentUserId={currentUserId}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={(prov) => onSelectProvider(prov)}
        onContactProvider={onContactProvider}
        onRequireLogin={onRequireLogin}
      />
    </div>
  );
};
