import React from 'react';
import { CheckCircle2, Clock, MapPin, Star } from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';

interface WebProviderCardProps {
  provider: DemoProvider;
  onViewProfile: (provider: DemoProvider) => void;
}

export const WebProviderCard: React.FC<WebProviderCardProps> = ({
  provider,
  onViewProfile,
}) => {
  return (
    <article className="flex flex-col justify-between rounded-[20px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-4 shadow-[0_6px_18px_rgba(0,0,0,0.06)] transition-colors hover:border-[#FF7900]">
      <div>
        <div className="flex items-start gap-3.5">
          {/* Avatar initiales */}
          <div
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] text-[1.125rem] font-bold text-[#FFFFFF]"
            style={{ backgroundColor: provider.accentShade }}
          >
            {provider.initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[1.125rem] font-bold leading-6 text-[#000000]">
                {provider.fullName}
              </h3>
              {provider.isVerified ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#FF7900] bg-[#FF7900]/[0.08] px-2 py-0.5 text-[0.8125rem] font-medium text-[#000000]">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-[#FF7900]"
                    aria-hidden="true"
                  />
                  <span>Vérifié (démo)</span>
                </span>
              ) : null}
            </div>

            <p className="mt-0.5 text-[0.9375rem] font-bold text-[#FF7900]">
              {provider.profession}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-[#4D4D4D]">
              <MapPin className="h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
              <span>
                {provider.commune} · {provider.quartier}
              </span>
            </p>
          </div>
        </div>

        {/* Note & disponibilité */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-y border-[#D9D9D9] py-3 text-[0.9375rem]">
          <div className="flex items-center gap-1.5 font-medium text-[#000000]">
            <Star className="h-4 w-4 fill-[#FF7900] text-[#FF7900]" aria-hidden="true" />
            <span>{provider.rating.toFixed(1)}</span>
            <span className="font-normal text-[#4D4D4D]">
              ({provider.reviewCount} avis démo)
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 font-medium text-[#4D4D4D]">
            {provider.isAvailableNow ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7900]" aria-hidden="true" />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
            )}
            <span>
              {provider.isAvailableNow ? 'Disponible (démo)' : 'Sur rendez-vous'}
            </span>
          </span>
        </div>
      </div>

      {/* Tarif et action */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[1rem] font-bold text-[#000000]">
          {provider.priceLabel}
        </span>

        <button
          type="button"
          onClick={() => onViewProfile(provider)}
          className="inline-flex min-h-[46px] cursor-pointer items-center justify-center rounded-xl border border-[#FF7900] bg-[#FF7900] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
        >
          Voir le profil
        </button>
      </div>
    </article>
  );
};
