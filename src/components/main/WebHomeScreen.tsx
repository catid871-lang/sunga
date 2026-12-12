import React, { useMemo, useState } from 'react';
import { ArrowRight, Bell, Info, Search } from 'lucide-react';
import {
  DEMO_PROVIDERS,
  DemoProvider,
  SERVICE_CATEGORIES,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import { WebProviderCard } from './WebProviderCard';
import { WebServiceCategoryCard } from './WebServiceCategoryCard';

interface WebHomeScreenProps {
  firstName: string;
  onSearchSubmit: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

export const WebHomeScreen: React.FC<WebHomeScreenProps> = ({
  firstName,
  onSearchSubmit,
  onSelectProvider,
}) => {
  const [searchDraft, setSearchDraft] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategoryId | null>(null);
  const [showNotificationBanner, setShowNotificationBanner] = useState(false);

  const recommendedProviders = useMemo(
    () =>
      DEMO_PROVIDERS.filter(
        (p) =>
          p.isRecommended &&
          (selectedCategory === null || p.categoryId === selectedCategory),
      ),
    [selectedCategory],
  );

  const topRatedProviders = useMemo(
    () =>
      [...DEMO_PROVIDERS]
        .filter((p) => selectedCategory === null || p.categoryId === selectedCategory)
        .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
        .slice(0, 4),
    [selectedCategory],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit(searchDraft, selectedCategory ?? undefined);
  };

  return (
    <div className="space-y-6 pb-4">
      {/* En-tête Accueil */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-bold tracking-[0.22em] text-[#087FF5]">SUNGA</p>
          <h1 className="mt-1 text-[24px] font-bold leading-tight text-[#F5F7FF] sm:text-[28px]">
            Bonjour{firstName ? ` ${firstName}` : ''} !
          </h1>
          <p className="mt-1 text-[14px] text-[#F5F7FF]/75">
            De quoi avez-vous besoin aujourd&apos;hui ?
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNotificationBanner((prev) => !prev)}
          aria-label="Notifications"
          aria-expanded={showNotificationBanner}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-[#343B5C] bg-[#05091F]/80 text-[#F5F7FF] backdrop-blur-xl transition-colors hover:border-[#087FF5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {showNotificationBanner ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[#087FF5]/40 bg-[#087FF5]/[0.12] px-3.5 py-3 text-[13px] leading-5 text-[#F5F7FF]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#087FF5]" aria-hidden="true" />
          <span>
            Aucune alerte serveur pour le moment. Les notifications en temps réel seront
            connectées ultérieurement.
          </span>
        </div>
      ) : null}

      {/* Barre de recherche rapide */}
      <form
        onSubmit={handleSubmit}
        className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-[#343B5C] bg-[#05091F]/80 pl-3.5 pr-1.5 backdrop-blur-xl focus-within:border-[#087FF5] focus-within:shadow-[0_0_20px_rgba(8,127,245,0.2)]"
      >
        <Search className="h-5 w-5 shrink-0 text-[#F5F7FF]/55" aria-hidden="true" />
        <input
          type="text"
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Quel service recherchez-vous ?"
          aria-label="Quel service recherchez-vous ?"
          className="min-h-[44px] w-full flex-1 bg-transparent text-[14.5px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/45 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Rechercher ce service"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#087FF5] text-[#F5F7FF] transition-colors hover:bg-[#087FF5]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>

      {/* Catégories */}
      <section aria-labelledby="home-categories-title">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="home-categories-title" className="text-[17px] font-bold text-[#F5F7FF]">
            Catégories
          </h2>
          {selectedCategory ? (
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="min-h-[36px] cursor-pointer px-2 text-[13px] font-medium text-[#087FF5] hover:opacity-85"
            >
              Tout afficher
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {SERVICE_CATEGORIES.map((category) => (
            <WebServiceCategoryCard
              key={category.id}
              category={category}
              selected={selectedCategory === category.id}
              onPress={() =>
                setSelectedCategory((prev) =>
                  prev === category.id ? null : category.id,
                )
              }
            />
          ))}
        </div>
      </section>

      {/* Prestataires recommandés */}
      <section aria-labelledby="home-recommended-title">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="home-recommended-title" className="text-[17px] font-bold text-[#F5F7FF]">
            Prestataires recommandés
          </h2>
          <span className="text-[12px] text-[#F5F7FF]/55">Démo Kinshasa</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {recommendedProviders.map((provider) => (
            <WebProviderCard
              key={provider.id}
              provider={provider}
              onViewProfile={onSelectProvider}
            />
          ))}
        </div>
      </section>

      {/* Les mieux notés */}
      <section aria-labelledby="home-top-rated-title">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="home-top-rated-title" className="text-[17px] font-bold text-[#F5F7FF]">
            Les mieux notés
          </h2>
          <span className="text-[12px] text-[#F5F7FF]/55">Notes fictives</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {topRatedProviders.map((provider) => (
            <WebProviderCard
              key={`top-${provider.id}`}
              provider={provider}
              onViewProfile={onSelectProvider}
            />
          ))}
        </div>
      </section>
    </div>
  );
};
