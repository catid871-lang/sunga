import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  Heart,
  MessageCircle,
  X,
} from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';
import {
  ProviderProfileViewData,
  buildProviderInitials,
  formatExperienceYears,
} from '../../services/providerProfileService';
import { isValidSupabaseUuid } from '../../video/videoValidation';
import { ProviderPublicProfileView } from '../profile/ProviderPublicProfileView';

interface WebProviderDetailModalProps {
  provider: DemoProvider | null;
  viewerUserId?: string | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
  onRequestMission?: (provider: DemoProvider) => void;
  onRequireLogin?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: (providerId: string) => void;
}

function buildSeededProfileDataFromProvider(
  provider: DemoProvider,
): ProviderProfileViewData {
  const locationLabel =
    [provider.commune, provider.quartier].filter(Boolean).join(' · ') || null;
  const reviews = provider.demoReviews.map((rev, idx) => ({
    id: rev.id || `rev-${idx}`,
    rating: rev.rating,
    comment: rev.comment,
    isVerifiedService: true,
    createdAt: '',
    dateLabel: rev.dateLabel,
  }));

  const publications = provider.realisationGallery.map((item, idx) => ({
    id: item.id || `pub-${idx}`,
    providerId: provider.id,
    mediaType: 'photo' as const,
    objectPath: item.storagePath ?? '',
    signedUrl: item.mediaUrl || null,
    isUnavailable: Boolean(item.isUnavailable) || !item.mediaUrl,
    caption: item.caption || item.title,
    sortOrder: idx,
    isVisible: true,
    moderationStatus: 'approved' as const,
    createdAt: '',
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    likedByViewer: false,
  }));

  return {
    providerId: provider.id,
    isOwner: false,
    isPubliclyAccessible: true,
    accountStatus: 'approved',
    isVisible: true,
    displayName: provider.fullName,
    initials: provider.initials || buildProviderInitials(provider.fullName),
    specialty: provider.profession || null,
    commune: provider.commune || null,
    neighborhood: provider.quartier || null,
    locationLabel,
    bio: provider.bio || null,
    isVerified: Boolean(provider.isVerified),
    verificationBadgeStatus: provider.isVerified ? 'verified' : 'unverified',
    avatarPath: null,
    avatarUrl: provider.avatarMediaUrl || null,
    cover: {
      objectPath: null,
      signedUrl: null,
      isSchemaReady: false,
      isUnavailable: false,
    },
    yearsExperience:
      provider.yearsExperienceKnown === false ? null : provider.yearsExperience,
    yearsExperienceLabel:
      provider.yearsExperienceKnown === false
        ? null
        : formatExperienceYears(provider.yearsExperience),
    createdAt: null,
    seniorityLabel: null,
    minPrice: provider.hasBasePrice === false ? null : provider.basePriceFc,
    maxPrice: null,
    currency: 'CDF',
    serviceAreas: provider.coveredCommunes ? [...provider.coveredCommunes] : [],
    services: provider.skills.map((skill, idx) => ({
      id: `skill-${idx}`,
      categoryId: provider.categoryId,
      categoryName: provider.profession,
      title: skill,
      description: '',
      priceFrom: provider.hasBasePrice === false ? null : provider.basePriceFc,
      priceTo: null,
      currency: 'CDF' as const,
      priceLabel: provider.priceLabel,
      isActive: true,
      createdAt: '',
    })),
    publications,
    reviews,
    totalLikesCount: 0,
    noteSummary:
      provider.hasRating === false || provider.reviewCount === 0
        ? { hasRating: false, average: null, count: 0 }
        : {
            hasRating: true,
            average: provider.rating,
            count: provider.reviewCount,
          },
    subscription: {
      status: 'unconfigured',
      followerCount: null,
      isFollowing: false,
    },
    warnings: [],
  };
}

export const WebProviderDetailModal: React.FC<WebProviderDetailModalProps> = ({
  provider,
  viewerUserId = null,
  onClose,
  onStartChat,
  onRequestMission,
  onRequireLogin,
  isFavorite = false,
  onToggleFavorite,
}) => {
  useEffect(() => {
    if (!provider) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [provider, onClose]);

  if (!provider) return null;

  const isUuidProvider = isValidSupabaseUuid(provider.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Profil de ${provider.fullName}`}
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête compact modal */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] dark:bg-[#242422] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EAEAE8] dark:hover:bg-[#2E2E2B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="truncate text-[0.9375rem] font-bold">
            {provider.fullName}
          </span>

          <div className="flex items-center gap-2">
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
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isFavorite
                    ? 'bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1F14]'
                    : 'bg-[#F5F5F4] text-[#151515] hover:bg-[#EAEAE8] dark:bg-[#242422] dark:text-[#FFFFFF]'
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
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] dark:bg-[#242422] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EAEAE8] dark:hover:bg-[#2E2E2B]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Contenu du profil professionnel fidèle à la maquette */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <ProviderPublicProfileView
            mode="visitor"
            providerId={provider.id}
            viewerUserId={viewerUserId}
            initialLoadedData={
              isUuidProvider ? null : buildSeededProfileDataFromProvider(provider)
            }
            seedProfile={{
              providerId: provider.id,
              displayName: provider.fullName,
              commune: provider.commune,
              neighborhood: provider.quartier,
              avatarUrl: provider.avatarMediaUrl,
              bio: provider.bio,
              yearsExperience:
                provider.yearsExperienceKnown === false
                  ? null
                  : provider.yearsExperience,
              isVerified: provider.isVerified,
            }}
            onRequireLogin={onRequireLogin}
          />
        </div>

        {/* Barre d'actions visiteur */}
        <div className="flex flex-col gap-2 border-t border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] p-3.5 sm:flex-row sm:px-5">
          {onRequestMission ? (
            <button
              type="button"
              onClick={() => onRequestMission(provider)}
              className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>Demander un devis</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onStartChat(provider)}
            className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#151515] dark:bg-[#2A2A28] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#2E2E2E]"
          >
            <MessageCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>Contacter</span>
          </button>
        </div>
      </div>
    </div>
  );
};
