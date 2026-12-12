import React from 'react';
import { CheckCircle2, MapPin, Star } from 'lucide-react';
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
    <article className="flex flex-col justify-between rounded-[20px] border border-[#343B5C]/85 bg-[#05091F]/80 p-4 backdrop-blur-xl shadow-[0_8px_24px_rgba(8,127,245,0.12)] transition-colors hover:border-[#087FF5]/60">
      <div>
        <div className="flex items-start gap-3">
          {/* Avatar initiales */}
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#087FF5]/45 text-[16px] font-bold text-[#F5F7FF]"
            style={{ backgroundColor: provider.accentShade }}
          >
            {provider.initials}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-[16px] font-bold text-[#F5F7FF]">
                {provider.fullName}
              </h3>
              {provider.isVerified ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[#087FF5]"
                  aria-label="Profil vérifié (démo)"
                />
              ) : null}
            </div>
            <p className="truncate text-[13.5px] font-medium text-[#087FF5]">
              {provider.profession}
            </p>
            <p className="mt-1 flex items-center gap-1 text-[12.5px] text-[#F5F7FF]/65">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F5F7FF]/55" aria-hidden="true" />
              <span className="truncate">
                {provider.commune} · {provider.quartier}
              </span>
            </p>
          </div>
        </div>

        {/* Note & disponibilité */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-[#343B5C]/55 py-2.5 text-[12.5px]">
          <div className="flex items-center gap-1.5 font-medium text-[#F5F7FF]">
            <Star className="h-3.5 w-3.5 fill-[#087FF5] text-[#087FF5]" aria-hidden="true" />
            <span>{provider.rating.toFixed(1)}</span>
            <span className="font-normal text-[#F5F7FF]/55">
              ({provider.reviewCount} avis démo)
            </span>
          </div>

          <span className="flex items-center gap-1.5 font-medium text-[#F5F7FF]/80">
            <span
              className={`h-2 w-2 rounded-full ${
                provider.isAvailableNow ? 'bg-[#087FF5]' : 'bg-[#343B5C]'
              }`}
              aria-hidden="true"
            />
            {provider.isAvailableNow ? 'Disponible (démo)' : 'Sur rendez-vous'}
          </span>
        </div>
      </div>

      {/* Tarif et action */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[13.5px] font-bold text-[#F5F7FF]">
          {provider.priceLabel}
        </span>

        <button
          type="button"
          onClick={() => onViewProfile(provider)}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl bg-[#087FF5] px-4 py-2 text-[13px] font-medium text-[#F5F7FF] shadow-[0_4px_14px_rgba(8,127,245,0.3)] transition-all hover:bg-[#087FF5]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          Voir le profil
        </button>
      </div>
    </article>
  );
};
