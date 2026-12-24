import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Compass,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';
import {
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import {
  DEFAULT_SEARCH_PAGE_SIZE,
  RemoteCategoryOption,
  searchProvidersResult,
} from '../../services/providerService';
import { WebProviderCard } from './WebProviderCard';
import { WebSearchFilters } from './WebSearchFilters';
import { SungaLoadBoundary, SungaLoader } from '../SungaLoader';

interface WebSearchScreenProps {
  filters: ProviderSearchFilters;
  onChangeFilters: (next: ProviderSearchFilters) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

export const WebSearchScreen: React.FC<WebSearchScreenProps> = ({
  filters,
  onChangeFilters,
  onSelectProvider,
}) => {
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [remoteCategories, setRemoteCategories] = useState<RemoteCategoryOption[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [debouncedFilters, setDebouncedFilters] = useState<ProviderSearchFilters>(filters);
  const requestIdRef = useRef(0);

  // Débounce léger sur les champs texte/numériques, immédiat sur sélecteurs et cases à cocher
  useEffect(() => {
    const textOrPriceChanged =
      filters.query !== debouncedFilters.query ||
      filters.quartier !== debouncedFilters.quartier ||
      filters.minPriceFc !== debouncedFilters.minPriceFc ||
      filters.maxPriceFc !== debouncedFilters.maxPriceFc;

    if (!textOrPriceChanged) {
      setDebouncedFilters(filters);
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedFilters(filters);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [filters, debouncedFilters.query, debouncedFilters.quartier, debouncedFilters.minPriceFc, debouncedFilters.maxPriceFc]);

  const executeSearch = useCallback(
    async (targetFilters: ProviderSearchFilters, targetPage: number, append: boolean) => {
      const reqId = ++requestIdRef.current;
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setLoadError(null);

      try {
        const res = await searchProvidersResult(targetFilters, {
          page: targetPage,
          pageSize: DEFAULT_SEARCH_PAGE_SIZE,
        });
        if (reqId !== requestIdRef.current) return;

        setIsConfigured(res.isConfigured);
        if (res.categories.length > 0) {
          setRemoteCategories(res.categories);
        }

        if (res.error) {
          setLoadError(res.error);
          if (!append) {
            setProviders([]);
            setTotalCount(0);
            setHasMore(false);
          }
          return;
        }

        setProviders((prev) => {
          if (!append) return res.providers;
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const item of res.providers) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setPage(res.page);
        setTotalCount(res.totalCount);
        setHasMore(res.hasMore);
      } catch {
        if (reqId !== requestIdRef.current) return;
        setLoadError('Impossible de charger les prestataires.');
        if (!append) {
          setProviders([]);
          setTotalCount(0);
          setHasMore(false);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void executeSearch(debouncedFilters, 1, false);
  }, [debouncedFilters, executeSearch]);

  const hasActiveCriteria = Boolean(
    filters.query.trim() ||
      filters.categoryId !== 'all' ||
      filters.commune.trim() ||
      filters.quartier.trim() ||
      filters.minPriceFc.trim() ||
      filters.maxPriceFc.trim() ||
      filters.minRating > 0 ||
      filters.verifiedOnly ||
      filters.availableOnly,
  );

  const displayedTotal = totalCount > 0 ? totalCount : providers.length;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3.5 pb-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-[1.375rem] font-bold text-[#151515] dark:text-[#FFFFFF] sm:text-[1.5rem]">
          Recherche
        </h1>
        {!isLoading && providers.length > 0 ? (
          <span className="text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {displayedTotal}{' '}
            {displayedTotal > 1 ? 'prestataires' : 'prestataire'}
          </span>
        ) : null}
      </header>

      <div className="flex min-w-0 items-center gap-2">
        <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#1E1E1E] pl-3.5 pr-1.5 transition-colors focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#242424]">
          <Search
            className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
            placeholder="Nom, prénom, métier ou commune..."
            aria-label="Rechercher un prestataire"
            className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#6E6E6E] dark:placeholder:text-[#A3A3A3] focus:outline-none"
          />
          {filters.query.length > 0 ? (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, query: '' })}
              aria-label="Effacer la recherche"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#E5E5E5] dark:hover:bg-[#2E2E2E]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setFiltersVisible((prev) => !prev)}
          aria-expanded={filtersVisible}
          aria-label="Afficher ou masquer les filtres"
          className={`flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
            filtersVisible
              ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
              : 'border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {filtersVisible ? (
        <WebSearchFilters
          filters={filters}
          onChangeFilters={onChangeFilters}
          categories={remoteCategories}
        />
      ) : null}

      <SungaLoadBoundary loading={isLoading} mode="screen">
        {loadError && providers.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <AlertCircle className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void executeSearch(debouncedFilters, 1, false)}
            className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : providers.length === 0 ? (
        hasActiveCriteria ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <Search
              className="h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Aucun prestataire trouvé
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Essayez un autre nom, métier ou modifiez vos filtres.
            </p>
            <button
              type="button"
              onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
              className="mt-3.5 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
            >
              Effacer la recherche
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <Compass className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
            <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Annuaire des prestataires
            </p>
            <p className="mt-1 max-w-xs text-[0.8125rem] leading-5 text-[#6E6E6E] dark:text-[#A3A3A3]">
              {!isConfigured
                ? 'Le répertoire distant n’est pas encore connecté.'
                : 'Aucun prestataire actif et visible n’est disponible pour le moment.'}
            </p>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {loadError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FF7A00]/40 bg-[#FFF4EB] px-4 py-2.5 text-[0.8125rem] text-[#151515]">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void executeSearch(debouncedFilters, page + 1, true)}
                className="cursor-pointer font-bold text-[#FF7A00] underline"
              >
                Réessayer
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {providers.map((provider) => (
              <WebProviderCard
                key={provider.id}
                provider={provider}
                onViewProfile={onSelectProvider}
              />
            ))}
          </div>

          {hasMore ? (
            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void executeSearch(debouncedFilters, page + 1, true)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#151515] bg-[#151515] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#2E2E2E] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoadingMore ? (
                  <SungaLoader variant="button" />
                ) : (
                  <span>Charger plus</span>
                )}
              </button>
              <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {providers.length} sur {displayedTotal} affichés
              </span>
            </div>
          ) : null}
        </div>
      )}
      </SungaLoadBoundary>
    </div>
  );
};
