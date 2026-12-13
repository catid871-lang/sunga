import React, { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, XCircle } from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';
import {
  filterAndSortProviders,
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { fetchActiveProviders } from '../../services/providerService';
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

  useEffect(() => {
    let active = true;
    fetchActiveProviders().then((provs) => {
      if (!active) return;
      setProviders(provs);
      setIsLoading(false);
    }).catch(() => {
      if (!active) return;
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

  return (
    <div className="space-y-4 pb-4">
      <header>
        <h1 className="text-[1.75rem] font-bold text-[#000000] sm:text-[2rem]">
          Trouver un prestataire
        </h1>
        <p className="mt-1.5 text-[1rem] leading-6 text-[#4D4D4D]">
          Résultats de démonstration à Kinshasa — filtres interactifs locaux.
        </p>
      </header>

      {/* Barre recherche + bouton filtres */}
      <div className="flex items-center gap-2.5">
        <div className="flex min-h-[54px] flex-1 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-3.5 focus-within:border-[#FF7900]">
          <Search className="h-5 w-5 shrink-0 text-[#4D4D4D]" aria-hidden="true" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
            placeholder="Métier, nom, commune, compétence..."
            aria-label="Rechercher un prestataire"
            className="min-h-[46px] w-full flex-1 bg-transparent text-[1rem] text-[#000000] placeholder:text-[#737373] focus:outline-none"
          />
          {filters.query.length > 0 ? (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, query: '' })}
              aria-label="Effacer la recherche"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[#4D4D4D] hover:text-[#000000]"
            >
              <XCircle className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setFiltersVisible((prev) => !prev)}
          aria-expanded={filtersVisible}
          aria-label="Afficher ou masquer les filtres"
          className={`flex h-[54px] w-[54px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border-[1.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
            filtersVisible
              ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
              : 'border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] hover:border-[#FF7900]'
          }`}
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {filtersVisible ? (
        <WebSearchFilters filters={filters} onChangeFilters={onChangeFilters} />
      ) : null}

      <p className="text-[0.9375rem] font-medium text-[#4D4D4D]">
        {results.length}{' '}
        {results.length > 1 ? 'prestataires trouvés' : 'prestataire trouvé'}
      </p>

      {results.length === 0 ? (
        <div className="flex flex-col items-center rounded-[22px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-6 py-10 text-center">
          <Search className="h-9 w-9 text-[#FF7900]" aria-hidden="true" />
          <h2 className="mt-3 text-[1.25rem] font-bold text-[#000000]">
            Aucun prestataire trouvé
          </h2>
          <p className="mt-2 max-w-sm text-[1rem] leading-6 text-[#4D4D4D]">
            Essayez d&apos;élargir votre commune, de modifier le budget ou de réinitialiser
            les filtres.
          </p>
          <button
            type="button"
            onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
            className="mt-5 min-h-[48px] cursor-pointer rounded-xl border border-[#FF7900] bg-[#FF7900] px-5 py-2.5 text-[1rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
          >
            Réinitialiser la recherche
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
