import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  DemoProvider,
  ProviderPromotion,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import { fetchActiveProviders } from '../../services/providerService';
import { fetchActivePromotions } from '../../services/promotionService';
import {
  filterPromotedShowcase,
  getActivePromotedShowcase,
  paginateShowcaseItems,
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

  useEffect(() => {
    let active = true;
    Promise.all([fetchActiveProviders(), fetchActivePromotions()]).then(([provs, promos]) => {
      if (!active) return;
      setProviders(provs);
      setPromotions(promos);
      setIsLoading(false);
    }).catch(() => {
      if (!active) return;
      setIsLoading(false);
    });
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

  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 pb-4">
      {/* En-tête épuré : marque SUNGA + barre de recherche + 3 filtres */}
      <header className="-mx-2 border-b border-[#D9D9D9] dark:border-[#1F293D] bg-[#FFFFFF]/90 dark:bg-[#0A0E1A]/90 px-2 sm:mx-0 sm:px-0 transition-colors">
        <div className="flex items-center gap-2 pb-2.5">
          {/* Logo compact SUNGA */}
          <div
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#000000] px-2.5"
            aria-label="SUNGA"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 rounded-full border-2 border-[#FF7900]"
            />
            <span className="text-[0.75rem] font-bold tracking-[0.16em] text-[#FFFFFF]">
              SUNGA
            </span>
          </div>

          {/* Barre de recherche avec icône et bouton effacer */}
          <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-full border border-[#D9D9D9] dark:border-[#2A374F] bg-[#F2F2F2] dark:bg-[#121A2C] pl-3.5 pr-1.5 focus-within:border-[#FF7900] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#18233C]">
            <Search className="h-4 w-4 shrink-0 text-[#737373] dark:text-[#8C9AA8]" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              aria-label={t.home.searchPlaceholder}
              className="min-h-[40px] w-full flex-1 bg-transparent text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] placeholder:text-[#737373] dark:placeholder:text-[#8C9AA8] focus:outline-none"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.home.clearSearch}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#D9D9D9]/70 dark:bg-[#2A374F] text-[#000000] dark:text-[#FFFFFF] transition-colors hover:bg-[#FF7900] hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#FF7900]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Trois filtres : Tous, Photos, Vidéos */}
        <nav
          aria-label="Filtrer la galerie par format"
          className="grid grid-cols-3 items-center"
        >
          {mediaFilterTabs.map((tab) => {
            const isActive = mediaFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaFilter(tab.id)}
                aria-pressed={isActive}
                className={`relative flex min-h-[44px] cursor-pointer items-center justify-center text-[0.9375rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7900] ${
                  isActive
                    ? 'font-bold text-[#000000] dark:text-[#FFFFFF]'
                    : 'font-medium text-[#737373] dark:text-[#8C9AA8] hover:text-[#000000] dark:hover:text-[#FFFFFF]'
                }`}
              >
                <span>{tab.label}</span>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 h-[3px] w-12 rounded-full bg-[#FF7900]"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Grille 2 colonnes à défilement continu (exclusivement prestataires mis en avant actifs) */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-[#D9D9D9] dark:border-[#1F293D] bg-[#F2F2F2] dark:bg-[#121829] px-5 py-10 text-center">
          <p className="text-[1rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
            {t.home.noResults}
          </p>
          <p className="mt-1 text-[0.9375rem] text-[#737373] dark:text-[#A6B2C8]">
            {t.search.noProvidersFound}
          </p>
          {searchQuery || mediaFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setMediaFilter('all');
              }}
              className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-[#FF7900] px-5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF922E]"
            >
              {t.common.reset}
            </button>
          ) : null}
        </div>
      ) : (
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
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-[#D9D9D9] dark:border-[#1F293D] bg-[#FFFFFF] dark:bg-[#121829] px-5 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900] hover:text-[#FF7900]"
              >
                {t.home.loadMore} ({remainingCount})
              </button>
            </div>
          ) : null}
        </section>
      )}

      {/* Lecteur vidéo vertical plein écran */}
      <WebFullscreenVideoModal
        target={fullscreenVideo}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={(prov) => onSelectProvider(prov)}
      />
    </div>
  );
};
