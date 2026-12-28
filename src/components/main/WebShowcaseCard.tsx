import React from 'react';
import { MapPin, Play } from 'lucide-react';
import { DemoProvider, ProviderPromotion } from '../../data/sungaMockData';
import { S1Badge } from '../S1Badge';
import { WebProviderImage } from '../media/WebProviderMedia';

interface VerticalCardBaseProps {
  provider: DemoProvider;
  promotion: ProviderPromotion;
  onViewProfile: (provider: DemoProvider) => void;
}

interface WebShowcaseVideoCardProps extends VerticalCardBaseProps {
  onOpenVideoFullscreen: () => void;
}

const ASPECT_CLASS_MAP: Record<NonNullable<ProviderPromotion['cardAspect']>, string> = {
  '3/4': 'aspect-[3/4]',
  '4/5': 'aspect-[4/5]',
  '9/14': 'aspect-[9/14]',
};

/**
 * Pied d'information minimaliste sous le média :
 * Nom, Métier et Commune / quartier uniquement, sans masquer la photo ou vidéo.
 */
const CardMetadataFooter: React.FC<{
  provider: DemoProvider;
  onViewProfile: (provider: DemoProvider) => void;
}> = ({ provider, onViewProfile }) => (
  <button
    type="button"
    onClick={() => onViewProfile(provider)}
    aria-label={`Ouvrir le profil de ${provider.fullName}`}
    className="w-full cursor-pointer px-2.5 pb-2.5 pt-2 text-left transition-colors hover:bg-[#F6F6F6]/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#262626]/70"
  >
    <h3 className="truncate text-[0.9375rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
      {provider.fullName}
    </h3>
    <p className="mt-0.5 truncate text-[0.8125rem] font-bold leading-tight text-[#FF7A00]">
      {provider.profession}
    </p>
    <p className="mt-1 flex items-center gap-1 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
      <span className="truncate">
        {provider.commune} · {provider.quartier}
      </span>
    </p>
  </button>
);

/**
 * Carte photo verticale réutilisable (grilles de découverte 2 colonnes).
 */
export const WebShowcasePhotoCard: React.FC<VerticalCardBaseProps> = ({
  provider,
  promotion,
  onViewProfile,
}) => {
  const aspectClass = ASPECT_CLASS_MAP[promotion.cardAspect ?? '3/4'];

  return (
    <article
      data-testid={`showcase-card-${provider.id}`}
      data-media-kind="photo"
      className="mb-2.5 break-inside-avoid overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-colors hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E]"
    >
      <button
        type="button"
        onClick={() => onViewProfile(provider)}
        aria-label={`Voir le profil de ${provider.fullName} — ${provider.profession}`}
        className="group relative block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
      >
        <WebProviderImage
          src={promotion.mediaUrl}
          alt={`${promotion.mediaTitle} — ${provider.fullName}`}
          fallbackInitials={provider.initials}
          fallbackShade={provider.accentShade}
          aspectClassName={aspectClass}
          className="rounded-none border-0"
        />

        <div className="pointer-events-none absolute left-2 top-2">
          <S1Badge />
        </div>
      </button>

      <CardMetadataFooter provider={provider} onViewProfile={onViewProfile} />
    </article>
  );
};

/**
 * Carte vidéo verticale réutilisable :
 * charge uniquement l'aperçu léger dans la grille (optimisé réseau limité)
 * et lance la lecture verticale plein écran au toucher.
 */
export const WebShowcaseVideoCard: React.FC<WebShowcaseVideoCardProps> = ({
  provider,
  promotion,
  onOpenVideoFullscreen,
  onViewProfile,
}) => {
  const aspectClass = ASPECT_CLASS_MAP[promotion.cardAspect ?? '9/14'];

  return (
    <article
      data-testid={`showcase-card-${provider.id}`}
      data-media-kind="video"
      className="mb-2.5 break-inside-avoid overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-colors hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E]"
    >
      <div className="relative w-full">
        <button
          type="button"
          onClick={onOpenVideoFullscreen}
          aria-label={`Lire la vidéo de ${provider.fullName} : ${promotion.mediaTitle}`}
          className="group relative block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
        >
          <WebProviderImage
            src={promotion.posterUrl ?? provider.avatarMediaUrl}
            alt={`Aperçu vidéo ${promotion.mediaTitle} — ${provider.fullName}`}
            fallbackInitials={provider.initials}
            fallbackShade={provider.accentShade}
            aspectClassName={aspectClass}
            className="rounded-none border-0 bg-[#141414]"
          />

          <div className="pointer-events-none absolute left-2 top-2">
            <S1Badge />
          </div>

          {/* Icône de lecture visible au centre sans masquer excessivement le média */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#FFFFFF] bg-[#151515]/70 text-[#FFFFFF] shadow-md transition-transform group-hover:scale-105 group-hover:bg-[#FF7A00]">
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </span>
          </span>

          <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#151515]/75 px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#FFFFFF]">
            <Play className="h-2.5 w-2.5 fill-current text-[#E86E00]" aria-hidden="true" />
            {promotion.durationLabel ?? 'Vidéo'}
          </span>
        </button>
      </div>

      <CardMetadataFooter provider={provider} onViewProfile={onViewProfile} />
    </article>
  );
};

interface WebShowcaseCardProps extends VerticalCardBaseProps {
  onOpenVideoFullscreen: () => void;
}

export const WebShowcaseCard: React.FC<WebShowcaseCardProps> = ({
  provider,
  promotion,
  onOpenVideoFullscreen,
  onViewProfile,
}) => {
  if (promotion.mediaType === 'video') {
    return (
      <WebShowcaseVideoCard
        provider={provider}
        promotion={promotion}
        onOpenVideoFullscreen={onOpenVideoFullscreen}
        onViewProfile={onViewProfile}
      />
    );
  }

  return (
    <WebShowcasePhotoCard
      provider={provider}
      promotion={promotion}
      onViewProfile={onViewProfile}
    />
  );
};
