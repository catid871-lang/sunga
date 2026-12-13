import React from 'react';
import { Check, Clock, ArrowRight } from 'lucide-react';
import { S1CatalogOffer } from '../../utils/sungaOneRules';

interface S1OfferCardProps {
  offer: S1CatalogOffer;
  onDiscover: (offer: S1CatalogOffer) => void;
  onChoose: (offer: S1CatalogOffer) => void;
  compact?: boolean;
}

export const S1OfferCard: React.FC<S1OfferCardProps> = ({
  offer,
  onDiscover,
  onChoose,
  compact = false,
}) => {
  const isZralala = offer.isFeaturedComplete;

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border-[1.5px] p-5 transition-colors ${
        isZralala
          ? 'border-[#FF7900] bg-[#FFF4EA]/45 dark:bg-[#191A24]'
          : 'border-[#D9D9D9] dark:border-[#2D3748] bg-[#FFFFFF] dark:bg-[#121829]'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
            {isZralala ? 'Formule complète · SUNGA ONE' : 'Offre SUNGA ONE'}
          </span>
          <span className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-[#737373] dark:text-[#CBD5E1]">
            <Clock className="h-3.5 w-3.5 text-[#FF7900]" aria-hidden="true" />
            <span>{offer.durationLabel}</span>
          </span>
        </div>

        <h3 className="mt-1.5 text-[1.25rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
          {offer.name}
        </h3>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums">
          <span className="text-[1.625rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
            {offer.priceUsd} USD
          </span>
          <span className="text-[1rem] font-bold text-[#FF7900]">
            / {offer.priceFc.toLocaleString('fr-FR')} FC
          </span>
        </div>

        <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-[#4D4D4D] dark:text-[#CBD5E1]">
          {offer.description}
        </p>

        {!compact ? (
          <>
            <div className="mt-4 space-y-1.5 border-t border-[#D9D9D9] dark:border-[#2D3748] pt-3">
              <p className="text-[0.8125rem] font-bold uppercase tracking-wide text-[#000000] dark:text-[#FFFFFF]">
                Avantages
              </p>
              <ul className="space-y-1.5">
                {offer.advantages.map((adv) => (
                  <li
                    key={adv}
                    className="flex items-start gap-2 text-[0.875rem] leading-snug text-[#000000] dark:text-[#E2E8F0]"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                    <span>{adv}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3.5 space-y-1 border-t border-[#D9D9D9] dark:border-[#2D3748] pt-3">
              <p className="text-[0.8125rem] font-bold uppercase tracking-wide text-[#737373] dark:text-[#94A3B8]">
                Conditions
              </p>
              <ul className="space-y-1 text-[0.8125rem] text-[#737373] dark:text-[#94A3B8]">
                {offer.conditions.map((cond) => (
                  <li key={cond}>• {cond}</li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => onDiscover(offer)}
          className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] px-3.5 py-2.5 text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900]"
        >
          Découvrir l&apos;offre
        </button>
        <button
          type="button"
          onClick={() => onChoose(offer)}
          className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FF7900] px-3.5 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF922E]"
        >
          <span>Choisir cette offre</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
