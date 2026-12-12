import React from 'react';
import { RotateCcw } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { SERVICE_CATEGORIES } from '../../data/sungaMockData';
import {
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
  ProviderSortBy,
} from '../../utils/sungaLogic';

interface WebSearchFiltersProps {
  filters: ProviderSearchFilters;
  onChangeFilters: (next: ProviderSearchFilters) => void;
}

const SORT_OPTIONS: ReadonlyArray<{ id: ProviderSortBy; label: string }> = [
  { id: 'relevance', label: 'Pertinence' },
  { id: 'nearest', label: 'Plus proches' },
  { id: 'rating', label: 'Mieux notés' },
  { id: 'price_asc', label: 'Prix croissant' },
];

const RATING_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Toutes' },
  { value: 4.5, label: '4.5+' },
  { value: 4.8, label: '4.8+' },
];

export const WebSearchFilters: React.FC<WebSearchFiltersProps> = ({
  filters,
  onChangeFilters,
}) => {
  return (
    <section
      aria-label="Filtres de recherche avancés"
      className="mb-4 rounded-2xl border border-[#343B5C] bg-[#05091F]/90 p-4 backdrop-blur-xl"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[14.5px] font-bold text-[#F5F7FF]">Filtres & Tri</h3>
        <button
          type="button"
          onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-[#087FF5] hover:bg-[#087FF5]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Réinitialiser</span>
        </button>
      </div>

      {/* Tri */}
      <div className="mb-3.5">
        <p className="mb-1.5 text-[12px] font-medium text-[#F5F7FF]/70">Trier par</p>
        <div className="flex flex-wrap gap-2">
          {SORT_OPTIONS.map((opt) => {
            const active = filters.sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFilters({ ...filters, sortBy: opt.id })}
                className={`min-h-[38px] cursor-pointer rounded-xl border px-3 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
                  active
                    ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
                    : 'border-[#343B5C] bg-black/35 text-[#F5F7FF]/80 hover:border-[#087FF5]/60'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Catégorie */}
      <div className="mb-3.5">
        <label
          htmlFor="filter-category"
          className="mb-1.5 block text-[12px] font-medium text-[#F5F7FF]/70"
        >
          Catégorie de service
        </label>
        <select
          id="filter-category"
          value={filters.categoryId}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              categoryId: e.target.value as ProviderSearchFilters['categoryId'],
            })
          }
          className="min-h-[44px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[13.5px] text-[#F5F7FF] focus:border-[#087FF5] focus:outline-none"
        >
          <option value="all" className="bg-[#05091F] text-[#F5F7FF]">
            Toutes les catégories
          </option>
          {SERVICE_CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id} className="bg-[#05091F] text-[#F5F7FF]">
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      {/* Commune & Quartier */}
      <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-commune"
            className="mb-1.5 block text-[12px] font-medium text-[#F5F7FF]/70"
          >
            Commune (Kinshasa)
          </label>
          <select
            id="filter-commune"
            value={filters.commune}
            onChange={(e) => onChangeFilters({ ...filters, commune: e.target.value })}
            className="min-h-[44px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[13.5px] text-[#F5F7FF] focus:border-[#087FF5] focus:outline-none"
          >
            <option value="" className="bg-[#05091F] text-[#F5F7FF]">
              Toutes les communes
            </option>
            {KINSHASA_COMMUNES.map((c) => (
              <option key={c.id} value={c.name} className="bg-[#05091F] text-[#F5F7FF]">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-quartier"
            className="mb-1.5 block text-[12px] font-medium text-[#F5F7FF]/70"
          >
            Quartier
          </label>
          <input
            id="filter-quartier"
            type="text"
            value={filters.quartier}
            onChange={(e) => onChangeFilters({ ...filters, quartier: e.target.value })}
            placeholder="Ex. Socimat, Salongo..."
            className="min-h-[44px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[13.5px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/40 focus:border-[#087FF5] focus:outline-none"
          />
        </div>
      </div>

      {/* Budget min / max */}
      <div className="mb-3.5 grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="filter-min-price"
            className="mb-1.5 block text-[12px] font-medium text-[#F5F7FF]/70"
          >
            Budget min (FC)
          </label>
          <input
            id="filter-min-price"
            type="number"
            min={0}
            value={filters.minPriceFc}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                minPriceFc: e.target.value.replace(/\D/g, ''),
              })
            }
            placeholder="Ex. 10000"
            className="min-h-[44px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[13.5px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/40 focus:border-[#087FF5] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="filter-max-price"
            className="mb-1.5 block text-[12px] font-medium text-[#F5F7FF]/70"
          >
            Budget max (FC)
          </label>
          <input
            id="filter-max-price"
            type="number"
            min={0}
            value={filters.maxPriceFc}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                maxPriceFc: e.target.value.replace(/\D/g, ''),
              })
            }
            placeholder="Ex. 30000"
            className="min-h-[44px] w-full rounded-xl border border-[#343B5C] bg-black/45 px-3 text-[13.5px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/40 focus:border-[#087FF5] focus:outline-none"
          />
        </div>
      </div>

      {/* Note minimale + toggles */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1.5 text-[12px] font-medium text-[#F5F7FF]/70">
            Note minimale (démo)
          </p>
          <div className="flex flex-wrap gap-2">
            {RATING_OPTIONS.map((opt) => {
              const active = filters.minRating === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, minRating: opt.value })}
                  className={`min-h-[38px] cursor-pointer rounded-xl border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                    active
                      ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
                      : 'border-[#343B5C] bg-black/35 text-[#F5F7FF]/80 hover:border-[#087FF5]/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#343B5C] bg-black/35 px-3 py-1.5 text-[12.5px] text-[#F5F7FF]">
            <input
              type="checkbox"
              checked={filters.verifiedOnly}
              onChange={(e) =>
                onChangeFilters({ ...filters, verifiedOnly: e.target.checked })
              }
              className="h-4 w-4 accent-[#087FF5]"
            />
            <span>Vérifiés (démo)</span>
          </label>

          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#343B5C] bg-black/35 px-3 py-1.5 text-[12.5px] text-[#F5F7FF]">
            <input
              type="checkbox"
              checked={filters.availableOnly}
              onChange={(e) =>
                onChangeFilters({ ...filters, availableOnly: e.target.checked })
              }
              className="h-4 w-4 accent-[#087FF5]"
            />
            <span>Disponibles</span>
          </label>
        </div>
      </div>
    </section>
  );
};
