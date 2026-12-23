import React, { useEffect, useMemo, useState } from 'react';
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
  filterAndSortProviders,
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { fetchActiveProvidersResult } from '../../services/providerService';
import { WebProviderCard } from './WebProviderCard';
import { WebSearchFilters } from './WebSearchFilters';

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
  const [isLoading, setIsLoading] = useState(true);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProviders = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchActiveProvidersResult();
      setProviders(res.providers);
      setIsConfigured(res.isConfigured);
      setLoadError(res.error ?? null);
    } catch {
      setLoadError('Impossible de charger les prestataires.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchActiveProvidersResult()
      .then((res) => {
        if (!active) return;
        setProviders(res.providers);
        setIsConfigured(res.isConfigured);
        setLoadError(res.error ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Impossible de charger les prestataires.');
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const results = useMemo(
    () => filterAndSortProviders(providers, filters),
    [providers, filters],
  );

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

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3.5 pb-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-[1.375rem] font-bold text-[#151515] dark:text-[#FFFFFF] sm:text-[1.5rem]">
          Recherche
        </h1>
        {!isLoading && results.length > 0 ? (
          <span className="text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {results.length}{' '}
            {results.length > 1 ? 'prestataires' : 'prestataire'}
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
            placeholder="Rechercher un prestataire..."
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
        <WebSearchFilters filters={filters} onChangeFilters={onChangeFilters} />
      ) : null}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <RefreshCw className="h-5 w-5 animate-spin text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-2.5 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Chargement...
          </p>
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <AlertCircle className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadProviders()}
            className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : results.length === 0 ? (
        hasActiveCriteria ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <Search
              className="h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Aucun résultat
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Essayez une autre recherche.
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
                : 'Saisissez un métier ou une commune ci-dessus.'}
            </p>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {results.map((provider) => (
            <WebProviderCard
              key={provider.id}
              provider={provider}
              onViewProfile={onSelectProvider}
            />
          ))}
        </div>
      )}
    </div>
  );
};
