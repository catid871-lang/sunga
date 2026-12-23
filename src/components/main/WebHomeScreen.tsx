import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Compass, RefreshCw, Search, X } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  DemoProvider,
  ProviderPromotion,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import { fetchActiveProvidersResult } from '../../services/providerService';
import { fetchActivePromotionsResult } from '../../services/promotionService';
import {
  filterPromotedShowcase,
  getActivePromotedShowcase,
  paginateShowcaseItems,
  resolveHomeFeedState,
  ShowcaseMediaFilter,
} from '../../utils/sungaLogic';
import {
  FullscreenVideoTarget,
  WebFullscreenVideoModal,
} from '../media/WebFullscreenVideoModal';
import { WebShowcaseCard } from './WebShowcaseCard';

interface WebHomeScreenProps {
  firstName?: string;
  userCommune?: string;
  userQuartier?: string;
  onSearchSubmit?: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

const INITIAL_BATCH_SIZE = 4;
const BATCH_INCREMENT = 2;

export const WebHomeScreen: React.FC<WebHomeScreenProps> = ({
  onSelectProvider,
}) => {
  const { t } = useSungaI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<ShowcaseMediaFilter>('all');
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const [fullscreenVideo, setFullscreenVideo] = useState<FullscreenVideoTarget | null>(
    null,
  );

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [promotions, setPromotions] = useState<ProviderPromotion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadHomeData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [provRes, promoRes] = await Promise.all([
        fetchActiveProvidersResult(),
        fetchActivePromotionsResult(),
      ]);
      setProviders(provRes.providers);
      setPromotions(promoRes.promotions);
      const errMsg = provRes.error ?? promoRes.error ?? null;
      setLoadError(errMsg);
    } catch {
      setLoadError('Impossible de charger le fil pour le moment.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [provRes, promoRes] = await Promise.all([
          fetchActiveProvidersResult(),
          fetchActivePromotionsResult(),
        ]);
        if (!active) return;
        setProviders(provRes.providers);
        setPromotions(promoRes.promotions);
        setLoadError(provRes.error ?? promoRes.error ?? null);
      } catch {
        if (!active) return;
        setLoadError('Impossible de charger le fil pour le moment.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  // Règle commerciale absolue : uniquement les prestataires avec mise en avant payée, active et dans la période valide
  const activePromotedItems = useMemo(
    () => getActivePromotedShowcase(providers, promotions, new Date()),
    [providers, promotions],
  );

  const filteredItems = useMemo(
    () => filterPromotedShowcase(activePromotedItems, mediaFilter, searchQuery),
    [activePromotedItems, mediaFilter, searchQuery],
  );

  const homeState = useMemo(
    () =>
      resolveHomeFeedState({
        isLoading,
        loadError,
        searchQuery,
        mediaFilter,
        filteredItemsCount: filteredItems.length,
      }),
    [isLoading, loadError, searchQuery, mediaFilter, filteredItems.length],
  );

  // Réinitialise la pagination progressive lors d'un changement de filtre ou de recherche
  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [mediaFilter, searchQuery]);

  const { visibleItems, hasMore, remainingCount } = useMemo(
    () => paginateShowcaseItems(filteredItems, visibleCount),
    [filteredItems, visibleCount],
  );

  // Chargement progressif automatique au défilement continu
  useEffect(() => {
    if (!hasMore) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => prev + BATCH_INCREMENT);
        }
      },
      { rootMargin: '80px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, visibleItems.length]);

  // Répartition en 2 colonnes verticales sans saut de cartes lors du chargement progressif
  const { leftColumnItems, rightColumnItems } = useMemo(() => {
    const left: typeof visibleItems = [];
    const right: typeof visibleItems = [];
    visibleItems.forEach((item, index) => {
      if (index % 2 === 0) {
        left.push(item);
      } else {
        right.push(item);
      }
    });
    return { leftColumnItems: left, rightColumnItems: right };
  }, [visibleItems]);

  const renderCard = (item: (typeof visibleItems)[number]) => (
    <WebShowcaseCard
      key={item.provider.id}
      provider={item.provider}
      promotion={item.promotion}
      onOpenVideoFullscreen={() =>
        setFullscreenVideo({
          provider: item.provider,
          videoUrl: item.promotion.mediaUrl,
          posterUrl: item.promotion.posterUrl ?? item.provider.avatarMediaUrl,
          title: item.promotion.mediaTitle,
          isPromoted: true,
        })
      }
      onViewProfile={onSelectProvider}
    />
  );

  const mediaFilterTabs: readonly { id: ShowcaseMediaFilter; label: string }[] = [
    { id: 'all', label: t.home.filterAll },
    { id: 'photos', label: t.home.filterPhotos },
    { id: 'videos', label: t.home.filterVideos },
  ];

  const handleClearSearch = () => {
    setSearchQuery('');
    setMediaFilter('all');
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 pb-4">
      <header className="bg-[#FFFFFF] dark:bg-[#151515] transition-colors">
        {/* Identité SUNGA unique et sobre */}
        <div className="flex items-center justify-between pb-2">
          <div className="flex items-center gap-2" aria-label="SUNGA">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#FF7A00]"
            />
            <span className="text-[1.0625rem] font-bold tracking-[0.14em] text-[#151515] dark:text-[#FFFFFF]">
              SUNGA
            </span>
          </div>
        </div>

        {/* Barre de recherche pleine largeur sans troncature */}
        <div className="flex min-h-[44px] w-full min-w-0 items-center gap-2.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#1E1E1E] pl-3.5 pr-1.5 transition-colors focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#242424]">
          <Search
            className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.home.searchPlaceholder}
            aria-label={t.home.searchPlaceholder}
            className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#6E6E6E] dark:placeholder:text-[#A3A3A3] focus:outline-none"
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t.home.clearSearch}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#E5E5E5] dark:hover:bg-[#2E2E2E] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#FF7A00]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Onglets Tous / Photos / Vidéos épurés */}
        <nav
          aria-label="Filtrer la galerie par format"
          className="mt-1.5 grid grid-cols-3 items-center border-b border-[#E5E5E5]/70 dark:border-[#2E2E2E]"
        >
          {mediaFilterTabs.map((tab) => {
            const isActive = mediaFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaFilter(tab.id)}
                aria-pressed={isActive}
                className={`relative flex min-h-[38px] cursor-pointer items-center justify-center text-[0.875rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
                  isActive
                    ? 'font-bold text-[#FF7A00]'
                    : 'font-medium text-[#151515] dark:text-[#FFFFFF] hover:text-[#FF7A00]'
                }`}
              >
                <span>{tab.label}</span>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 h-[2px] w-10 rounded-full bg-[#FF7A00]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      {homeState === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="home-state-loading"
          className="flex flex-col items-center justify-center px-4 py-16 text-center"
        >
          <RefreshCw
            className="h-5 w-5 animate-spin text-[#FF7A00]"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-[0.875rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.common.loading}
          </p>
        </div>
      ) : null}

      {homeState === 'error' ? (
        <div
          role="alert"
          data-testid="home-state-error"
          className="flex flex-col items-center justify-center px-4 py-16 text-center"
        >
          <AlertCircle className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadHomeData()}
            className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : null}

      {homeState === 'initial_empty' ? (
        <div
          data-testid="home-state-initial"
          className="flex flex-col items-center justify-center px-4 py-16 text-center"
        >
          <Compass
            className="h-6 w-6 text-[#FF7A00]"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {t.home.title}
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] leading-5 text-[#6E6E6E] dark:text-[#A3A3A3]">
            Les publications à la une apparaîtront ici dès que le service est actif.
          </p>
        </div>
      ) : null}

      {homeState === 'empty_search' ? (
        <div
          data-testid="home-state-empty-search"
          className="flex flex-col items-center justify-center px-4 py-14 text-center"
        >
          <Search
            className="h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {t.home.noResults}
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Essayez une autre recherche.
          </p>
          <button
            type="button"
            onClick={handleClearSearch}
            className="mt-3.5 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00]"
          >
            {t.home.clearSearch}
          </button>
        </div>
      ) : null}

      {homeState === 'results' ? (
        <section
          aria-label="Galerie des prestataires mis en avant"
          data-testid="discovery-grid"
        >
          <div className="grid grid-cols-2 items-start gap-2.5 sm:gap-3">
            <div className="flex flex-col">{leftColumnItems.map(renderCard)}</div>
            <div className="flex flex-col">{rightColumnItems.map(renderCard)}</div>
          </div>

          {hasMore ? (
            <div
              ref={loadMoreRef}
              className="flex flex-col items-center justify-center pt-3"
            >
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + BATCH_INCREMENT)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00]"
              >
                {t.home.loadMore} ({remainingCount})
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <WebFullscreenVideoModal
        target={fullscreenVideo}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={(prov) => onSelectProvider(prov)}
      />
    </div>
  );
};
