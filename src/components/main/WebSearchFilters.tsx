import React, { useMemo } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { SERVICE_CATEGORIES } from '../../data/sungaMockData';
import type { RemoteCategoryOption } from '../../services/providerService';
import {
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
  ProviderSortBy,
} from '../../utils/sungaLogic';

interface WebSearchFiltersProps {
  filters: ProviderSearchFilters;
  onChangeFilters: (next: ProviderSearchFilters) => void;
  categories?: readonly RemoteCategoryOption[];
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
  categories,
}) => {
  const categoryOptions = useMemo(() => {
    if (!categories || categories.length === 0) {
      return SERVICE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }));
    }
    const seen = new Set<string>();
    const merged: Array<{ value: string; label: string }> = [];
    for (const cat of categories) {
      const value = (cat.slug || cat.id).trim();
      if (!value || seen.has(value)) continue;
      seen.add(value);
      merged.push({ value, label: cat.label });
    }
    return merged.length > 0
      ? merged
      : SERVICE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }));
  }, [categories]);

  return (
    <section
      aria-label="Filtres de recherche avancés"
      className="mb-4 rounded-2xl border-[1.5px] border-[#E5E5E5] bg-[#F6F6F6] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[1.125rem] font-bold text-[#151515]">Filtres & Tri</h3>
        <button
          type="button"
          onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[0.9375rem] font-bold text-[#FF7A00] hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Réinitialiser</span>
        </button>
      </div>

      {/* Tri */}
      <div className="mb-4">
        <p className="mb-2 text-[0.9375rem] font-medium text-[#151515]">Trier par</p>
        <div className="flex flex-wrap gap-2">
          {SORT_OPTIONS.map((opt) => {
            const active = filters.sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeFilters({ ...filters, sortBy: opt.id })}
                className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] px-3.5 py-2 text-[0.9375rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                  active
                    ? 'border-[#FF7A00] bg-[#FF7A00] font-bold text-[#FFFFFF]'
                    : 'border-[#E5E5E5] bg-[#FFFFFF] font-medium text-[#151515] hover:border-[#FF7A00]'
                }`}
              >
                {active ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Catégorie */}
      <div className="mb-4">
        <label
          htmlFor="filter-category"
          className="mb-2 block text-[0.9375rem] font-medium text-[#151515]"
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
          className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[1rem] text-[#151515] focus:border-[#FF7A00] focus:outline-none"
        >
          <option value="all" className="bg-[#FFFFFF] text-[#151515]">
            Toutes les catégories
          </option>
          {categoryOptions.map((cat) => (
            <option key={cat.value} value={cat.value} className="bg-[#FFFFFF] text-[#151515]">
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      {/* Commune & Quartier */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-commune"
            className="mb-2 block text-[0.9375rem] font-medium text-[#151515]"
          >
            Commune (Kinshasa)
          </label>
          <select
            id="filter-commune"
            value={filters.commune}
            onChange={(e) => onChangeFilters({ ...filters, commune: e.target.value })}
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[1rem] text-[#151515] focus:border-[#FF7A00] focus:outline-none"
          >
            <option value="" className="bg-[#FFFFFF] text-[#151515]">
              Toutes les communes
            </option>
            {KINSHASA_COMMUNES.map((c) => (
              <option key={c.id} value={c.name} className="bg-[#FFFFFF] text-[#151515]">
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-quartier"
            className="mb-2 block text-[0.9375rem] font-medium text-[#151515]"
          >
            Quartier
          </label>
          <input
            id="filter-quartier"
            type="text"
            value={filters.quartier}
            onChange={(e) => onChangeFilters({ ...filters, quartier: e.target.value })}
            placeholder="Ex. Socimat, Salongo..."
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[1rem] text-[#151515] placeholder:text-[#6E6E6E] focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
      </div>

      {/* Budget min / max */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-min-price"
            className="mb-2 block text-[0.9375rem] font-medium text-[#151515]"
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
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[1rem] text-[#151515] placeholder:text-[#6E6E6E] focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="filter-max-price"
            className="mb-2 block text-[0.9375rem] font-medium text-[#151515]"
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
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[1rem] text-[#151515] placeholder:text-[#6E6E6E] focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
      </div>

      {/* Note minimale + toggles */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-[0.9375rem] font-medium text-[#151515]">
            Note minimale
          </p>
          <div className="flex flex-wrap gap-2">
            {RATING_OPTIONS.map((opt) => {
              const active = filters.minRating === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeFilters({ ...filters, minRating: opt.value })}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] px-3.5 py-2 text-[0.9375rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                    active
                      ? 'border-[#FF7A00] bg-[#FF7A00] font-bold text-[#FFFFFF]'
                      : 'border-[#E5E5E5] bg-[#FFFFFF] font-medium text-[#151515] hover:border-[#FF7A00]'
                  }`}
                >
                  {active ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 py-2 text-[0.9375rem] font-medium text-[#151515]">
            <input
              type="checkbox"
              checked={filters.verifiedOnly}
              onChange={(e) =>
                onChangeFilters({ ...filters, verifiedOnly: e.target.checked })
              }
              className="h-5 w-5 accent-[#FF7A00]"
            />
            <span>Vérifiés</span>
          </label>

          <label className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] px-3.5 py-2 text-[0.9375rem] font-medium text-[#151515]">
            <input
              type="checkbox"
              checked={filters.availableOnly}
              onChange={(e) =>
                onChangeFilters({ ...filters, availableOnly: e.target.checked })
              }
              className="h-5 w-5 accent-[#FF7A00]"
            />
            <span>Disponibles</span>
          </label>
        </div>
      </div>
    </section>
  );
};
