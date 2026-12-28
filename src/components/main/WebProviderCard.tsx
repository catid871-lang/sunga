import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Star } from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';
import { UserDisplayName } from '../UserDisplayName';

interface WebProviderCardProps {
  provider: DemoProvider;
  onViewProfile: (provider: DemoProvider) => void;
}

function isSafeAvatarSrc(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  );
}

export const WebProviderCard: React.FC<WebProviderCardProps> = ({
  provider,
  onViewProfile,
}) => {
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [provider.avatarMediaUrl]);

  const showAvatarImage =
    !avatarLoadError && isSafeAvatarSrc(provider.avatarMediaUrl);

  return (
    <article className="flex flex-col justify-between rounded-[20px] border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] p-4 shadow-[0_6px_18px_rgba(0,0,0,0.06)] transition-colors hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E]">
      <div>
        <div className="flex items-start gap-3.5">
          {/* Avatar réel ou initiales */}
          <div
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[1.5px] border-[#E5E5E5] text-[1.125rem] font-bold text-[#FFFFFF] dark:border-[#2E2E2E]"
            style={{ backgroundColor: showAvatarImage ? '#F6F6F6' : provider.accentShade }}
          >
            {showAvatarImage ? (
              <img
                src={provider.avatarMediaUrl}
                alt={`Photo de profil de ${provider.fullName}`}
                loading="lazy"
                onError={() => setAvatarLoadError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              provider.initials
            )}
          </div>

          <div className="min-w-0 flex-1">
            <UserDisplayName
              name={provider.fullName}
              isVerified={provider.isVerified}
              size="lg"
            />

            <p className="mt-0.5 text-[0.9375rem] font-bold text-[#FF7A00]">
              {provider.profession}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-[#4A4A4A] dark:text-[#BDBDBD]">
              <MapPin className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#9E9E9E]" aria-hidden="true" />
              <span>
                {[provider.commune, provider.quartier].filter(Boolean).join(' · ') || 'Localisation non précisée'}
              </span>
            </p>
          </div>
        </div>

        {/* Note & disponibilité */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-y border-[#E5E5E5] py-3 text-[0.9375rem] dark:border-[#2E2E2E]">
          <div className="flex items-center gap-1.5 font-medium text-[#151515] dark:text-[#FFFFFF]">
            <Star className="h-4 w-4 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
            {provider.hasRating === false || provider.reviewCount === 0 ? (
              <span className="font-normal text-[#4A4A4A] dark:text-[#BDBDBD]">Aucun avis</span>
            ) : (
              <>
                <span>{provider.rating.toFixed(1)}</span>
                <span className="font-normal text-[#4A4A4A]">
                  ({provider.reviewCount} {provider.isDemo === false ? 'avis' : 'avis démo'})
                </span>
              </>
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 font-medium text-[#4A4A4A]">
            {provider.availabilityKnown === false ? (
              <>
                <Clock className="h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
                <span>Disponibilité non précisée</span>
              </>
            ) : provider.isAvailableNow ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                <span>{provider.isDemo === false ? 'Disponible' : 'Disponible (démo)'}</span>
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
                <span>Sur rendez-vous</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Tarif et action */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[1rem] font-bold text-[#151515]">
          {provider.priceLabel}
        </span>

        <button
          type="button"
          onClick={() => onViewProfile(provider)}
          className="inline-flex min-h-[46px] cursor-pointer items-center justify-center rounded-xl border border-[#FF7A00] bg-[#FF7A00] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#E86E00] hover:bg-[#E86E00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]"
        >
          Voir le profil
        </button>
      </div>
    </article>
  );
};
