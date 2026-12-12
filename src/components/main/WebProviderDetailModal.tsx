import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Calendar,
  MapPin,
  MessageCircle,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { DEMO_PROMOTIONS, DemoProvider } from '../../data/sungaMockData';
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

interface WebProviderDetailModalProps {
  provider: DemoProvider | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
}

/**
 * Écran de profil professionnel complet du prestataire :
 * - Photo de profil, Nom, Métier, Présentation
 * - Vidéo de présentation (plein écran), Galerie de réalisations
 * - Compétences, Expérience, Tarifs, Zone d'intervention, Disponibilité
 * - Vérification, Avis clients (démo), Bouton « Contacter » (réutilise Chat)
 */
export const WebProviderDetailModal: React.FC<WebProviderDetailModalProps> = ({
  provider,
  onClose,
  onStartChat,
}) => {
  const [fullscreenVideo, setFullscreenVideo] = useState<FullscreenVideoTarget | null>(null);
  const [previewMuted, setPreviewMuted] = useState(true);

  const isPromotedActive = useMemo(() => {
    if (!provider) return false;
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-modal-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] shadow-[0_18px_46px_rgba(0,0,0,0.25)] sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barre supérieure fixe */}
        <div className="flex items-center justify-between gap-3 border-b border-[#D9D9D9] bg-[#FFFFFF] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Retour"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] text-[#000000] hover:border-[#FF7900]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <span className="block text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7900]">
                Profil professionnel · Démo
              </span>
              <span className="text-[0.9375rem] font-bold text-[#000000]">
                {provider.fullName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isPromotedActive ? (
              <span className="hidden items-center gap-1 rounded-lg bg-[#FF7900] px-2.5 py-1 text-[0.75rem] font-bold text-[#FFFFFF] sm:inline-flex">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Mis en avant
              </span>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fiche prestataire"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] text-[#000000] transition-colors hover:border-[#FF7900]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Contenu défilant */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* 1. Photo de profil + 2. Nom + 3. Métier + 12. Vérification */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
            <WebProviderImage
              src={provider.avatarMediaUrl}
              alt={`Photo de profil de ${provider.fullName}`}
              fallbackInitials={provider.initials}
              fallbackShade={provider.accentShade}
              aspectClassName="aspect-[4/3] sm:aspect-square"
            />

            <div className="flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="provider-modal-title"
                  className="text-[1.5rem] font-bold leading-tight text-[#000000]"
                >
                  {provider.fullName}
                </h2>
                {provider.isVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#FF7900] bg-[#FF7900]/[0.08] px-2.5 py-0.5 text-[0.8125rem] font-bold text-[#000000]">
                    <BadgeCheck className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
                    Vérifié (démo)
                  </span>
                ) : (
                  <span className="rounded-lg border border-[#D9D9D9] bg-[#F2F2F2] px-2.5 py-0.5 text-[0.8125rem] font-medium text-[#4D4D4D]">
                    Profil standard (démo)
                  </span>
                )}
              </div>

              <p className="mt-1 text-[1.0625rem] font-bold text-[#FF7900]">
                {provider.profession}
              </p>

              <p className="mt-1.5 flex items-center gap-1.5 text-[0.9375rem] font-medium text-[#4D4D4D]">
                <MapPin className="h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
                <span>
                  {provider.commune}, {provider.quartier}
                </span>
              </p>

              {/* 8. Expérience + 9. Tarifs + note démo */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-2.5">
                  <p className="text-[0.75rem] text-[#4D4D4D]">Note démo</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[0.9375rem] font-bold text-[#000000]">
                    <Star className="h-4 w-4 fill-[#FF7900] text-[#FF7900]" aria-hidden="true" />
                    {provider.rating.toFixed(1)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-2.5">
                  <p className="text-[0.75rem] text-[#4D4D4D]">Expérience</p>
                  <p className="mt-0.5 text-[0.9375rem] font-bold text-[#000000]">
                    {provider.yearsExperience} ans
                  </p>
                </div>
                <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-2.5">
                  <p className="text-[0.75rem] text-[#4D4D4D]">Tarif indicatif</p>
                  <p className="mt-0.5 text-[0.875rem] font-bold text-[#FF7900]">
                    {provider.basePriceFc.toLocaleString('fr-FR')} FC+
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Présentation */}
          <section>
            <h3 className="text-[1rem] font-bold text-[#000000]">Présentation</h3>
            <p className="mt-1.5 text-[0.9375rem] leading-6 text-[#4D4D4D]">{provider.bio}</p>
          </section>

          {/* 5. Vidéo de présentation */}
          <section>
            <h3 className="mb-2 text-[1rem] font-bold text-[#000000]">
              Vidéo de présentation
            </h3>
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
          </section>

          {/* 6. Galerie de réalisations */}
          <section>
            <h3 className="mb-2 text-[1rem] font-bold text-[#000000]">
              Galerie de réalisations
            </h3>
            <WebRealisationGallery
              items={provider.realisationGallery}
              providerName={provider.fullName}
            />
          </section>

          {/* 7. Compétences */}
          <section>
            <h3 className="text-[1rem] font-bold text-[#000000]">Compétences</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {provider.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] px-3 py-1.5 text-[0.9375rem] font-medium text-[#000000]"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </section>

          {/* 9. Tarifs, 10. Zone d'intervention, 11. Disponibilité */}
          <section className="grid grid-cols-1 gap-3 rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#F2F2F2] p-4 sm:grid-cols-3">
            <div>
              <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-[#4D4D4D]">
                <Briefcase className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
                Tarifs
              </p>
              <p className="mt-1 text-[0.9375rem] font-bold text-[#000000]">
                {provider.priceLabel}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-[#4D4D4D]">
                <MapPin className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
                Zone d&apos;intervention
              </p>
              <p className="mt-1 text-[0.9375rem] font-medium text-[#000000]">
                {provider.interventionZone}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-[#4D4D4D]">
                <Calendar className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
                Disponibilité
              </p>
              <p className="mt-1 text-[0.9375rem] font-medium text-[#000000]">
                {provider.availabilitySchedule}
              </p>
            </div>
          </section>

          {/* 13. Avis clients (démonstration) */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[1rem] font-bold text-[#000000]">Avis clients</h3>
              <span className="text-[0.8125rem] font-medium text-[#4D4D4D]">
                Données de démonstration ({provider.reviewCount} avis)
              </span>
            </div>
            <div className="space-y-2.5">
              {provider.demoReviews.map((review) => (
                <div
                  key={review.id}
                  className="rounded-2xl border border-[#D9D9D9] bg-[#FFFFFF] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.9375rem] font-bold text-[#000000]">
                      {review.author}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[0.875rem] font-bold text-[#000000]">
                      <Star className="h-3.5 w-3.5 fill-[#FF7900] text-[#FF7900]" aria-hidden="true" />
                      {review.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-1 text-[0.9375rem] text-[#4D4D4D]">{review.comment}</p>
                  <p className="mt-1 text-[0.75rem] font-medium text-[#737373]">
                    {review.commune} · {review.dateLabel}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 14. Bouton « Contacter » (réutilise la messagerie existante) */}
        <div className="border-t border-[#D9D9D9] bg-[#FFFFFF] p-4 sm:px-6">
          <button
            type="button"
            onClick={() => onStartChat(provider)}
            className="flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#FF7900] bg-[#FF7900] px-4 py-3 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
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
