import React from 'react';
import { ArrowLeft, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import {
  formatS1DualPrice,
  S1_FIXED_USD_TO_FC_RATE,
  S1CatalogOffer,
} from '../../utils/sungaOneRules';
import { S1Logo } from '../S1Logo';
import { S1OfferCard } from './S1OfferCard';

/**
 * Écran 1 — Découverte SUNGA ONE
 */
export const S1DiscoveryScreen: React.FC<{
  catalog: readonly S1CatalogOffer[];
  onDiscoverOffer: (offer: S1CatalogOffer) => void;
  onChooseOffer: (offer: S1CatalogOffer) => void;
  onOpenCatalog: () => void;
}> = ({ catalog, onDiscoverOffer, onChooseOffer, onOpenCatalog }) => {
  return (
    <div className="space-y-5">
      {/* Bannière commerciale haute lisibilité (Orange + Noir + Blanc) */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <S1Logo size="md" variant="full" />
            <h2 className="text-[1.5rem] sm:text-[1.75rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF] text-balance">
              Développez votre activité avec SUNGA ONE
            </h2>
            <p className="text-[1rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              Plus de visibilité, plus de confiance, plus d&apos;opportunités.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCatalog}
            className="min-h-[44px] cursor-pointer rounded-xl bg-[#000000] dark:bg-[#FF7900] px-4 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF7900]"
          >
            Voir le catalogue complet
          </button>
        </div>

        <p className="mt-4 border-t border-[#D9D9D9] dark:border-[#2D3748] pt-3 text-[0.8125rem] font-medium text-[#737373] dark:text-[#94A3B8] tabular-nums">
          Taux commercial officiel fixe : 1 USD = {S1_FIXED_USD_TO_FC_RATE.toLocaleString('fr-FR')} FC · Aucun renouvellement automatique mensuel.
        </p>
      </section>

      {/* Aperçu des 3 offres */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {catalog.map((offer) => (
          <S1OfferCard
            key={offer.code}
            offer={offer}
            compact
            onDiscover={onDiscoverOffer}
            onChoose={onChooseOffer}
          />
        ))}
      </div>
    </div>
  );
};

/**
 * Écran 2 — Catalogue des offres (3 cartes complètes)
 */
export const S1CatalogScreen: React.FC<{
  catalog: readonly S1CatalogOffer[];
  onDiscoverOffer: (offer: S1CatalogOffer) => void;
  onChooseOffer: (offer: S1CatalogOffer) => void;
}> = ({ catalog, onDiscoverOffer, onChooseOffer }) => {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#121829] p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[1.125rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
            Catalogue officiel des offres SUNGA ONE
          </h2>
          <p className="text-[0.875rem] text-[#737373] dark:text-[#94A3B8]">
            Tarifs officiels en USD et Francs Congolais (1 USD = 3 000 FC).
          </p>
        </div>
        <span className="text-[0.8125rem] font-bold text-[#FF7900]">
          {catalog.length} offres officielles
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {catalog.map((offer) => (
          <S1OfferCard
            key={offer.code}
            offer={offer}
            onDiscover={onDiscoverOffer}
            onChoose={onChooseOffer}
          />
        ))}
      </div>
    </div>
  );
};

/**
 * Écran 3 — Détails d'une offre
 */
export const S1OfferDetailScreen: React.FC<{
  offer: S1CatalogOffer;
  onBack: () => void;
  onSubscribe: (offer: S1CatalogOffer) => void;
}> = ({ offer, onBack, onSubscribe }) => {
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-4 py-2 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Retour au catalogue</span>
      </button>

      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D9D9D9] dark:border-[#2D3748] pb-4">
          <div>
            <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
              Détails de l&apos;offre SUNGA ONE
            </p>
            <h2 className="mt-1 text-[1.5rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              {offer.name}
            </h2>
            <p className="mt-1 text-[0.9375rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              {offer.description}
            </p>
          </div>

          <div className="rounded-xl border border-[#FF7900] bg-[#FFF4EA] dark:bg-[#FF7900]/15 px-4 py-3 text-right tabular-nums">
            <p className="text-[1.25rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              {formatS1DualPrice(offer)}
            </p>
            <p className="text-[0.8125rem] font-bold text-[#FF7900]">
              Durée : {offer.durationLabel}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="space-y-2">
            <h3 className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
              <span>Avantages inclus</span>
            </h3>
            <ul className="space-y-2 text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              {offer.advantages.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <Info className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
              <span>Conditions d&apos;activation</span>
            </h3>
            <ul className="space-y-2 text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
              {offer.conditions.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
              <span>Limitations</span>
            </h3>
            <ul className="space-y-2 text-[0.875rem] text-[#737373] dark:text-[#94A3B8]">
              {offer.limitations.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onSubscribe(offer)}
            className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#FF7900] px-5 py-3 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF922E]"
          >
            Créer une commande pour {offer.name} ({formatS1DualPrice(offer)})
          </button>
        </div>
      </section>
    </div>
  );
};
