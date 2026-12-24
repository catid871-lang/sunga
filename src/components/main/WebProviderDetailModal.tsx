import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  ClipboardList,
  Heart,
  MapPin,
  MessageCircle,
  Star,
  X,
} from 'lucide-react';
import { DEMO_PROMOTIONS, DemoProvider } from '../../data/sungaMockData';
import { S1Badge } from '../S1Badge';
import { UserDisplayName } from '../UserDisplayName';
import { isPromotionActive } from '../../utils/sungaLogic';
import {
  FullscreenVideoTarget,
  WebFullscreenVideoModal,
} from '../media/WebFullscreenVideoModal';
import {
  WebProviderImage,
  WebProviderVideoPreview,
  WebRealisationGallery,
} from '../media/WebProviderMedia';
import { ProviderReputationSection } from '../../video';

interface WebProviderDetailModalProps {
  provider: DemoProvider | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
  onRequestMission?: (provider: DemoProvider) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (providerId: string) => void;
}

type ProviderDetailTab = 'overview' | 'gallery' | 'reviews';

export const WebProviderDetailModal: React.FC<WebProviderDetailModalProps> = ({
  provider,
  onClose,
  onStartChat,
  onRequestMission,
  isFavorite = false,
  onToggleFavorite,
}) => {
  const [activeDetailTab, setActiveDetailTab] = useState<ProviderDetailTab>('overview');
  const [fullscreenVideo, setFullscreenVideo] = useState<FullscreenVideoTarget | null>(null);
  const [previewMuted, setPreviewMuted] = useState(true);

  useEffect(() => {
    setActiveDetailTab('overview');
  }, [provider?.id]);

  const isPromotedActive = useMemo(() => {
    if (!provider || provider.isDemo === false) return false;
    return DEMO_PROMOTIONS.some(
      (promo) => promo.providerId === provider.id && isPromotionActive(promo),
    );
  }, [provider]);

  useEffect(() => {
    if (!provider) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !fullscreenVideo) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [provider, fullscreenVideo, onClose]);

  if (!provider) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-modal-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#E5E5E5] bg-[#FFFFFF] text-[#151515] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête compact */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E5E5] bg-[#FFFFFF] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Retour"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] text-[#151515] hover:border-[#FF7A00]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <span className="block truncate text-[0.9375rem] font-bold text-[#151515]">
                {provider.fullName}
              </span>
              <span className="block truncate text-[0.75rem] font-semibold text-[#FF7A00]">
                {provider.profession}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isPromotedActive ? (
              <div className="hidden sm:inline-flex">
                <S1Badge size="sm" />
              </div>
            ) : null}

            {onToggleFavorite ? (
              <button
                type="button"
                onClick={() => onToggleFavorite(provider.id)}
                aria-pressed={isFavorite}
                aria-label={
                  isFavorite
                    ? `Retirer ${provider.fullName} des favoris`
                    : `Ajouter ${provider.fullName} aux favoris`
                }
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                  isFavorite
                    ? 'border-[#FF7A00] bg-[#FFF4EB] text-[#FF7A00]'
                    : 'border-[#E5E5E5] bg-[#F6F6F6] text-[#151515] hover:border-[#FF7A00]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${isFavorite ? 'fill-[#FF7A00]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] text-[#151515] hover:border-[#FF7A00]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Synthèse essentielle toujours visible + onglets secondaires */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[170px_1fr]">
            <WebProviderImage
              src={provider.avatarMediaUrl}
              alt={`Photo de profil de ${provider.fullName}`}
              fallbackInitials={provider.initials}
              fallbackShade={provider.accentShade}
              aspectClassName="aspect-[4/3] sm:aspect-square"
            />

            <div className="flex flex-col justify-center">
              <div id="provider-modal-title">
                <UserDisplayName
                  name={provider.fullName}
                  isVerified={provider.isVerified}
                  size="xl"
                />
              </div>

              <p className="mt-1 flex items-center gap-1.5 text-[0.875rem] text-[#4A4A4A]">
                <MapPin className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                <span>
                  {[provider.commune, provider.quartier].filter(Boolean).join(', ') || 'Kinshasa'}
                </span>
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-2">
                  <p className="text-[0.7rem] text-[#6E6E6E]">Note</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[0.875rem] font-bold text-[#151515]">
                    <Star className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
                    {provider.hasRating === false || provider.reviewCount === 0
                      ? '—'
                      : provider.rating.toFixed(1)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-2">
                  <p className="text-[0.7rem] text-[#6E6E6E]">Expérience</p>
                  <p className="mt-0.5 text-[0.875rem] font-bold text-[#151515]">
                    {provider.yearsExperienceKnown === false
                      ? '—'
                      : `${provider.yearsExperience} ans`}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-2">
                  <p className="text-[0.7rem] text-[#6E6E6E]">Tarif</p>
                  <p className="mt-0.5 truncate text-[0.8125rem] font-bold text-[#FF7A00]">
                    {provider.hasBasePrice === false
                      ? 'Sur devis'
                      : `${provider.basePriceFc.toLocaleString('fr-FR')} FC+`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Onglets secondaires compacts */}
          <div className="flex gap-2 border-b border-[#E5E5E5] pb-2" role="tablist">
            {(
              [
                { id: 'overview', label: 'Présentation' },
                { id: 'gallery', label: 'Réalisations' },
                { id: 'reviews', label: `Avis (${provider.reviewCount})` },
              ] as const
            ).map((tab) => {
              const active = activeDetailTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveDetailTab(tab.id)}
                  className={`min-h-[38px] flex-1 cursor-pointer rounded-xl px-3 py-1.5 text-[0.8125rem] font-bold transition-colors ${
                    active
                      ? 'bg-[#151515] text-[#FFFFFF]'
                      : 'bg-[#F6F6F6] text-[#4A4A4A] hover:text-[#151515]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeDetailTab === 'overview' ? (
            <div className="space-y-4">
              <p className="text-[0.9375rem] leading-6 text-[#4A4A4A]">
                {provider.bio || 'Aucune description renseignée.'}
              </p>

              {provider.skills.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5">
                  {provider.skills.map((skill) => (
                    <li
                      key={skill}
                      className="rounded-lg border border-[#E5E5E5] bg-[#F6F6F6] px-2.5 py-1 text-[0.8125rem] font-medium text-[#151515]"
                    >
                      {skill}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#E5E5E5] bg-[#F6F6F6] p-3.5 sm:grid-cols-3">
                <div>
                  <p className="flex items-center gap-1 text-[0.75rem] font-bold text-[#6E6E6E]">
                    <Briefcase className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                    Tarifs
                  </p>
                  <p className="mt-0.5 text-[0.875rem] font-bold text-[#151515]">
                    {provider.priceLabel}
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[0.75rem] font-bold text-[#6E6E6E]">
                    <MapPin className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                    Zone
                  </p>
                  <p className="mt-0.5 text-[0.875rem] font-medium text-[#151515]">
                    {provider.interventionZone || 'Non précisée'}
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[0.75rem] font-bold text-[#6E6E6E]">
                    <Calendar className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                    Disponibilité
                  </p>
                  <p className="mt-0.5 text-[0.875rem] font-medium text-[#151515]">
                    {provider.availabilitySchedule || 'Non précisée'}
                  </p>
                </div>
              </div>

              {provider.isDemo === false ? (
                <ProviderReputationSection
                  providerId={provider.id}
                  isVerified={provider.isVerified}
                />
              ) : null}
            </div>
          ) : null}

          {activeDetailTab === 'gallery' ? (
            <div className="space-y-4">
              <WebProviderVideoPreview
                videoUrl={provider.videoMediaUrl}
                posterUrl={provider.avatarMediaUrl}
                title={provider.videoDemoTitle}
                durationLabel={provider.videoMediaUrl ? '0:04' : undefined}
                isPlayingInline={false}
                isMuted={previewMuted}
                onToggleInlineMute={() => setPreviewMuted((m) => !m)}
                onOpenFullscreen={() => {
                  if (!provider.videoMediaUrl) return;
                  setFullscreenVideo({
                    provider,
                    videoUrl: provider.videoMediaUrl,
                    posterUrl: provider.avatarMediaUrl,
                    title: provider.videoDemoTitle,
                    isPromoted: isPromotedActive,
                  });
                }}
              />
              <WebRealisationGallery
                items={provider.realisationGallery}
                providerName={provider.fullName}
              />
            </div>
          ) : null}

          {activeDetailTab === 'reviews' ? (
            provider.demoReviews.length === 0 ? (
              <p className="rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-4 text-[0.875rem] text-[#4A4A4A]">
                Aucun avis publié.
              </p>
            ) : (
              <div className="space-y-2.5">
                {provider.demoReviews.map((review) => (
                  <div
                    key={review.id}
                    className="rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.875rem] font-bold text-[#151515]">
                        {review.author || 'Client SUNGA'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[0.8125rem] font-bold text-[#151515]">
                        <Star className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
                        {review.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.875rem] text-[#4A4A4A]">{review.comment}</p>
                    {review.commune || review.dateLabel ? (
                      <p className="mt-1 text-[0.75rem] text-[#6E6E6E]">
                        {[review.commune, review.dateLabel].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )
          ) : null}
        </div>

        {/* Actions principales */}
        <div className="flex flex-col gap-2 border-t border-[#E5E5E5] bg-[#FFFFFF] p-4 sm:flex-row sm:px-5">
          {onRequestMission ? (
            <button
              type="button"
              onClick={() => onRequestMission(provider)}
              className="flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>Demander un devis</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onStartChat(provider)}
            className="flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#151515] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#2E2E2E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <MessageCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>Contacter</span>
          </button>
        </div>
      </div>

      <WebFullscreenVideoModal
        target={fullscreenVideo}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={() => setFullscreenVideo(null)}
      />
    </div>
  );
};
