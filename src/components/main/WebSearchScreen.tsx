import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, XCircle } from 'lucide-react';
import { DEMO_PROVIDERS, DemoProvider } from '../../data/sungaMockData';
import {
  filterAndSortProviders,
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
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

  const results = useMemo(
    () => filterAndSortProviders(DEMO_PROVIDERS, filters),
    [filters],
  );

  return (
    <div className="space-y-4 pb-4">
      <header>
        <h1 className="text-[23px] font-bold text-[#F5F7FF] sm:text-[26px]">
          Trouver un prestataire
        </h1>
        <p className="mt-1 text-[13.5px] text-[#F5F7FF]/70">
          Résultats de démonstration à Kinshasa — filtres interactifs locaux.
        </p>
      </header>

      {/* Barre recherche + bouton filtres */}
      <div className="flex items-center gap-2.5">
        <div className="flex min-h-[50px] flex-1 items-center gap-2.5 rounded-2xl border border-[#343B5C] bg-[#05091F]/80 px-3.5 backdrop-blur-xl focus-within:border-[#087FF5]">
          <Search className="h-[18px] w-[18px] shrink-0 text-[#F5F7FF]/55" aria-hidden="true" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
            placeholder="Métier, nom, commune, compétence..."
            aria-label="Rechercher un prestataire"
            className="min-h-[44px] w-full flex-1 bg-transparent text-[14.5px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/45 focus:outline-none"
          />
          {filters.query.length > 0 ? (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, query: '' })}
              aria-label="Effacer la recherche"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#F5F7FF]/60 hover:text-[#F5F7FF]"
            >
              <XCircle className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setFiltersVisible((prev) => !prev)}
          aria-expanded={filtersVisible}
          aria-label="Afficher ou masquer les filtres"
          className={`flex h-[50px] w-[50px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
            filtersVisible
              ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
              : 'border-[#343B5C] bg-[#05091F]/80 text-[#F5F7FF] hover:border-[#087FF5]'
          }`}
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {filtersVisible ? (
        <WebSearchFilters filters={filters} onChangeFilters={onChangeFilters} />
      ) : null}

      <p className="text-[13px] font-medium text-[#F5F7FF]/75">
        {results.length}{' '}
        {results.length > 1 ? 'prestataires trouvés' : 'prestataire trouvé'}
      </p>

      {results.length === 0 ? (
        <div className="flex flex-col items-center rounded-[22px] border border-[#343B5C] bg-[#05091F]/80 px-6 py-10 text-center backdrop-blur-xl">
          <Search className="h-8 w-8 text-[#087FF5]" aria-hidden="true" />
          <h2 className="mt-3 text-[17px] font-bold text-[#F5F7FF]">
            Aucun prestataire trouvé
          </h2>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-5 text-[#F5F7FF]/70">
            Essayez d&apos;élargir votre commune, de modifier le budget ou de réinitialiser
            les filtres.
          </p>
          <button
            type="button"
            onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
            className="mt-4 min-h-[44px] cursor-pointer rounded-xl bg-[#087FF5] px-4 py-2 text-[13.5px] font-medium text-[#F5F7FF] hover:bg-[#087FF5]/90"
          >
            Réinitialiser la recherche
          </button>
        </div>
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
