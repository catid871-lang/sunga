import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Camera,
  Eye,
  Film,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  RefreshCw,
  Star,
  UserPlus,
  UserCheck,
  ClipboardList,
} from 'lucide-react';
import {
  ProviderProfileLoadOutcome,
  ProviderProfileViewData,
  ProviderPublicationItem,
  buildProviderInitials,
  computeUniqueTotalLikes,
  fetchFullProviderProfile,
  formatExperienceYears,
  formatProviderSeniority,
  toggleProviderSubscription,
  uploadProviderAvatar,
  uploadProviderCover,
} from '../../services/providerProfileService';
import { formatProviderServicePrice } from '../../services/providerService';
import { getSungaAvatarPublicUrl } from '../../services/supabaseClient';
import { formatCompactCount, getModerationStatusMeta } from '../../video/videoValidation';
import { VerifiedBadge } from '../VerifiedBadge';
import { ProviderPublicationDetailModal } from './ProviderPublicationDetailModal';
import { ProviderProfileEditModal } from './ProviderProfileEditModal';

export type ProviderProfileTab = 'publications' | 'services' | 'reviews';

export interface ProviderProfileSeed {
  providerId: string;
  displayName?: string | null;
  commune?: string | null;
  neighborhood?: string | null;
  avatarPath?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  yearsExperience?: number | null;
  createdAt?: string | null;
  isVerified?: boolean;
  verificationBadgeStatus?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  currency?: 'CDF' | 'USD';
}

interface ProviderPublicProfileViewProps {
  mode: 'owner' | 'visitor';
  providerId: string | null | undefined;
  viewerUserId?: string | null;
  seedProfile?: ProviderProfileSeed;
  initialLoadedData?: ProviderProfileViewData | null;
  onStartChat?: () => void;
  onRequestMission?: () => void;
  onOpenRealisationsUpload?: () => void;
  onOpenServicesManager?: () => void;
  onRequireLogin?: () => void;
  onOwnProfileChanged?: () => void;
  onEditOwnFallback?: () => void;
}

export const ProviderPublicProfileView: React.FC<
  ProviderPublicProfileViewProps
> = ({
  mode,
  providerId,
  viewerUserId = null,
  seedProfile,
  initialLoadedData = null,
  onStartChat,
  onRequestMission,
  onOpenRealisationsUpload,
  onOpenServicesManager,
  onRequireLogin,
  onOwnProfileChanged,
  onEditOwnFallback,
}) => {
  const [outcome, setOutcome] = useState<ProviderProfileLoadOutcome | null>(
    initialLoadedData ? { status: 'loaded', data: initialLoadedData } : null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialLoadedData);
  const [activeTab, setActiveTab] = useState<ProviderProfileTab>('publications');
  const [selectedPublication, setSelectedPublication] =
    useState<ProviderPublicationItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [coverImgError, setCoverImgError] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const hasSeedProfile = Boolean(seedProfile);

  const loadProfile = useCallback(async () => {
    if (initialLoadedData) {
      setOutcome({ status: 'loaded', data: initialLoadedData });
      setIsLoading(false);
      return;
    }
    const cleanId = providerId?.trim() || '';
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cleanId,
      );
    if (!cleanId || (mode === 'owner' && !isUuid && hasSeedProfile)) {
      setIsLoading(false);
      setOutcome({
        status: 'unconfigured',
        message: 'Connectez un compte Supabase pour synchroniser vos données.',
      });
      return;
    }
    setIsLoading(true);
    setAvatarImgError(false);
    setCoverImgError(false);
    const res = await fetchFullProviderProfile({
      providerId: cleanId,
      viewerUserId,
      isOwner: mode === 'owner',
    });
    setOutcome(res);
    setIsLoading(false);
  }, [initialLoadedData, providerId, viewerUserId, mode, hasSeedProfile]);

  const refreshProfileSilently = useCallback(async () => {
    if (initialLoadedData) return;
    const cleanId = providerId?.trim() || '';
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cleanId,
      );
    if (!isUuid) return;
    const res = await fetchFullProviderProfile({
      providerId: cleanId,
      viewerUserId,
      isOwner: mode === 'owner',
    });
    if (res.status === 'loaded') {
      setOutcome(res);
    }
  }, [initialLoadedData, providerId, viewerUserId, mode]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    setActiveTab('publications');
    setSelectedPublication(null);
    setActionFeedback(null);
  }, [providerId]);

  const buildFallbackOwnerView = (): ProviderProfileViewData | null => {
    if (!seedProfile) return null;
    const name = seedProfile.displayName?.trim() || 'Prestataire SUNGA';
    const commune = seedProfile.commune?.trim() || null;
    const neighborhood = seedProfile.neighborhood?.trim() || null;
    const rawAvatarPath = seedProfile.avatarPath?.trim() || null;
    const avatarUrl =
      seedProfile.avatarUrl ||
      (rawAvatarPath ? getSungaAvatarPublicUrl(rawAvatarPath) : null);

    return {
      providerId: seedProfile.providerId,
      isOwner: mode === 'owner',
      isPubliclyAccessible: false,
      accountStatus: 'pending',
      isVisible: false,
      displayName: name,
      initials: buildProviderInitials(name),
      specialty: null,
      commune,
      neighborhood,
      locationLabel: [commune, neighborhood].filter(Boolean).join(' · ') || null,
      bio: seedProfile.bio?.trim() || null,
      isVerified: Boolean(seedProfile.isVerified),
      verificationBadgeStatus: seedProfile.verificationBadgeStatus || 'unverified',
      avatarPath: rawAvatarPath,
      avatarUrl,
      cover: {
        objectPath: null,
        signedUrl: null,
        isSchemaReady: false,
        isUnavailable: false,
      },
      yearsExperience: seedProfile.yearsExperience ?? null,
      yearsExperienceLabel: formatExperienceYears(seedProfile.yearsExperience),
      createdAt: seedProfile.createdAt ?? null,
      seniorityLabel: formatProviderSeniority(seedProfile.createdAt),
      minPrice: seedProfile.minPrice ?? null,
      maxPrice: seedProfile.maxPrice ?? null,
      currency: seedProfile.currency ?? 'CDF',
      serviceAreas: commune ? [commune] : [],
      services: [],
      publications: [],
      reviews: [],
      totalLikesCount: 0,
      noteSummary: { hasRating: false, average: null, count: 0 },
      subscription: {
        status: 'unconfigured',
        followerCount: null,
        isFollowing: false,
      },
      warnings: [],
    };
  };

  if (isLoading) {
    return (
      <div className="w-full overflow-hidden rounded-2xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515]">
        <div className="h-44 w-full animate-pulse bg-[#EAEAE8] dark:bg-[#242422]" />
        <div className="flex flex-col items-center px-4 pb-8">
          <div className="-mt-14 h-28 w-28 animate-pulse rounded-full border-4 border-[#FFFFFF] dark:border-[#151515] bg-[#D6D6D4] dark:bg-[#2E2E2B]" />
          <div className="mt-4 h-5 w-44 animate-pulse rounded-full bg-[#EAEAE8] dark:bg-[#242422]" />
          <div className="mt-2 h-3.5 w-28 animate-pulse rounded-full bg-[#F5F5F4] dark:bg-[#1E1E1D]" />
          <div className="mt-5 grid w-full max-w-xs grid-cols-3 gap-4">
            <div className="h-10 animate-pulse rounded-lg bg-[#F5F5F4] dark:bg-[#1E1E1D]" />
            <div className="h-10 animate-pulse rounded-lg bg-[#F5F5F4] dark:bg-[#1E1E1D]" />
            <div className="h-10 animate-pulse rounded-lg bg-[#F5F5F4] dark:bg-[#1E1E1D]" />
          </div>
        </div>
      </div>
    );
  }

  if (outcome && outcome.status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] px-5 py-14 text-center">
        <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          Impossible de charger ce profil
        </p>
        <p className="mt-1 max-w-sm text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome.message}
        </p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Réessayer</span>
        </button>
      </div>
    );
  }

  if (
    outcome &&
    (outcome.status === 'private' || outcome.status === 'not_found')
  ) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] px-5 py-14 text-center">
        <AlertCircle className="mb-2.5 h-6 w-6 text-[#6E6E6E]" aria-hidden="true" />
        <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          {outcome.status === 'private'
            ? 'Profil prestataire indisponible'
            : 'Profil introuvable'}
        </p>
        <p className="mt-1 max-w-sm text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome.message}
        </p>
      </div>
    );
  }

  const data: ProviderProfileViewData | null =
    outcome?.status === 'loaded' ? outcome.data : buildFallbackOwnerView();

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FFFFFF] dark:bg-[#151515] px-5 py-14 text-center">
        <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          Profil prestataire non disponible
        </p>
        <p className="mt-1 max-w-sm text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome?.status === 'unconfigured'
            ? outcome.message
            : 'Connectez-vous pour consulter ce profil professionnel.'}
        </p>
      </div>
    );
  }

  const isSupabaseBacked = outcome?.status === 'loaded';

  const handleAvatarSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isUploadingAvatar) return;
    if (!isSupabaseBacked) {
      setActionFeedback('Connexion Supabase requise pour enregistrer une photo.');
      return;
    }
    setIsUploadingAvatar(true);
    setActionFeedback(null);
    const res = await uploadProviderAvatar(file);
    setIsUploadingAvatar(false);
    if (!res.success) {
      setActionFeedback(res.error || 'Impossible de mettre à jour la photo de profil.');
      return;
    }
    setAvatarImgError(false);
    setOutcome((prev) =>
      prev && prev.status === 'loaded'
        ? {
            status: 'loaded',
            data: {
              ...prev.data,
              avatarPath: res.avatarPath ?? prev.data.avatarPath,
              avatarUrl: res.avatarUrl ?? prev.data.avatarUrl,
            },
          }
        : prev,
    );
    setActionFeedback('Photo de profil mise à jour.');
    void refreshProfileSilently();
    onOwnProfileChanged?.();
  };

  const handleCoverSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isUploadingCover) return;
    if (!isSupabaseBacked) {
      setActionFeedback('Connexion Supabase requise pour enregistrer une bannière.');
      return;
    }
    setIsUploadingCover(true);
    setActionFeedback(null);
    const res = await uploadProviderCover(file, {
      previousCoverPath: data.cover.objectPath,
    });
    setIsUploadingCover(false);
    if (!res.success) {
      setActionFeedback(res.error || 'Impossible de mettre à jour la bannière.');
      return;
    }
    setCoverImgError(false);
    setOutcome((prev) =>
      prev && prev.status === 'loaded'
        ? {
            status: 'loaded',
            data: {
              ...prev.data,
              cover: {
                objectPath: res.coverPath ?? prev.data.cover.objectPath,
                signedUrl: res.signedUrl ?? prev.data.cover.signedUrl,
                isSchemaReady: true,
                isUnavailable: Boolean(res.isUnavailable),
              },
            },
          }
        : prev,
    );
    setActionFeedback(
      res.isUnavailable || !res.signedUrl
        ? 'Bannière enregistrée sur votre profil, mais l’aperçu signé n’a pas pu être généré immédiatement.'
        : 'Bannière mise à jour.',
    );
    void refreshProfileSilently();
    onOwnProfileChanged?.();
  };

  const handleToggleFollow = async () => {
    if (isTogglingFollow) return;
    if (!viewerUserId) {
      if (onRequireLogin) {
        onRequireLogin();
      } else {
        setActionFeedback('Connectez-vous à votre compte SUNGA pour vous abonner.');
      }
      return;
    }
    if (viewerUserId === data.providerId || data.isOwner) {
      setActionFeedback('Vous ne pouvez pas vous abonner à votre propre profil.');
      return;
    }
    if (!isSupabaseBacked) {
      setActionFeedback('Connexion Supabase requise pour gérer les abonnements.');
      return;
    }
    if (data.subscription.status === 'migration_pending') {
      setActionFeedback(
        'Migration SQL requise sur Supabase : exécutez le brouillon `provider_subscriptions` pour activer les abonnements.',
      );
      return;
    }

    setIsTogglingFollow(true);
    setActionFeedback(null);
    const res = await toggleProviderSubscription({
      providerId: data.providerId,
      currentlyFollowing: data.subscription.isFollowing,
    });
    setIsTogglingFollow(false);

    if (!res.success) {
      setActionFeedback(res.error || 'Impossible de mettre à jour votre abonnement.');
      return;
    }

    setOutcome((prev) =>
      prev && prev.status === 'loaded'
        ? {
            status: 'loaded',
            data: {
              ...prev.data,
              subscription: {
                status: 'ready',
                isFollowing: Boolean(res.isFollowing),
                followerCount:
                  typeof res.followerCount === 'number'
                    ? res.followerCount
                    : prev.data.subscription.followerCount,
              },
            },
          }
        : prev,
    );
    void refreshProfileSilently();
  };

  const subscriberStatText =
    data.subscription.status === 'ready' && data.subscription.followerCount !== null
      ? formatCompactCount(data.subscription.followerCount)
      : '—';

  const likesStatText = formatCompactCount(data.totalLikesCount);

  const noteStatText =
    data.noteSummary.hasRating && data.noteSummary.average !== null
      ? `${data.noteSummary.average.toFixed(1)} (${data.noteSummary.count})`
      : '—';

  const secondaryMetadataParts = [
    data.yearsExperienceLabel,
    data.seniorityLabel,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  const priceSummaryLabel =
    data.minPrice !== null || data.maxPrice !== null
      ? formatProviderServicePrice(data.minPrice, data.maxPrice, data.currency)
      : null;

  return (
    <section
      aria-label={`Profil professionnel de ${data.displayName}`}
      className="w-full text-[#151515] dark:text-[#FFFFFF]"
    >
      {/* A. Bannière de couverture pleine largeur + découpe convexe centrée (sans bouton superposé) */}
      <div className="relative h-44 w-full overflow-hidden bg-[#151515] sm:h-52">
        {data.cover.signedUrl && !coverImgError ? (
          <img
            src={data.cover.signedUrl}
            alt={`Bannière de ${data.displayName}`}
            onError={() => setCoverImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="relative h-full w-full bg-gradient-to-br from-[#151515] via-[#261E17] to-[#3B210B]"
          >
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 30%, #FF7A00 0%, transparent 45%), radial-gradient(circle at 82% 20%, #FF7A00 0%, transparent 38%)',
              }}
            />
          </div>
        )}

        {/* Input fichier caché pour la couverture (déclenché depuis la modale unique) */}
        {data.isOwner ? (
          <input
            ref={coverInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleCoverSelected(e)}
            className="hidden"
          />
        ) : null}

        {/* Arche / dôme convexe blanc (ou noir en thème sombre) proportionnel à l'avatar centré */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 -bottom-px left-0 z-10 flex items-end"
        >
          <div className="h-[9px] flex-1 bg-[#FFFFFF] dark:bg-[#151515]" />
          <svg
            viewBox="0 0 240 44"
            preserveAspectRatio="none"
            className="h-11 w-[210px] shrink-0 fill-[#FFFFFF] dark:fill-[#151515] sm:w-[248px]"
          >
            <path d="M0,44 L0,35 C38,35 66,4 120,4 C174,4 202,35 240,35 L240,44 Z" />
          </svg>
          <div className="h-[9px] flex-1 bg-[#FFFFFF] dark:bg-[#151515]" />
        </div>
      </div>

      {/* B. Avatar circulaire centré chevauchant l'encoche + bouton d'action à droite */}
      <div className="relative z-20 px-3 sm:px-6">
        <div className="relative flex min-h-[54px] items-start justify-center">
          <div className="relative -mt-[54px] sm:-mt-[72px]">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-[3px] border-[#FF7A00] bg-[#151515] text-[1.5rem] font-extrabold text-[#FFFFFF] ring-4 ring-[#FFFFFF] dark:ring-[#151515] sm:h-32 sm:w-32 sm:text-[1.75rem]">
              {data.avatarUrl && !avatarImgError ? (
                <img
                  src={data.avatarUrl}
                  alt={`Photo de profil de ${data.displayName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{data.initials}</span>
              )}
            </div>

            {data.isOwner ? (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleAvatarSelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={isUploadingAvatar}
                  aria-label="Modifier la photo de profil"
                  className="absolute bottom-0 left-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#151515] text-[#FFFFFF] transition-colors hover:bg-[#FF7A00] disabled:opacity-60"
                >
                  {isUploadingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </>
            ) : null}
          </div>

          {/* Action alignée à droite au niveau de la transition couverture / profil */}
          <div className="absolute top-2 right-0 flex items-center gap-1.5">
            {data.isOwner ? (
              <button
                type="button"
                onClick={() => {
                  if (isSupabaseBacked) {
                    setIsEditModalOpen(true);
                  } else if (onEditOwnFallback) {
                    onEditOwnFallback();
                  } else {
                    setActionFeedback(
                      'Connectez Supabase pour enregistrer les modifications du profil.',
                    );
                  }
                }}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FF7A00] px-2.5 py-1 text-[0.6875rem] font-bold text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#E86E00] sm:min-h-[36px] sm:px-4 sm:py-1.5 sm:text-[0.8125rem]"
              >
                <Pencil className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
                <span>Modifier le profil</span>
              </button>
            ) : viewerUserId && viewerUserId === data.providerId ? null : (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                disabled={isTogglingFollow}
                aria-pressed={data.subscription.isFollowing}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[0.75rem] font-bold transition-colors disabled:opacity-60 sm:min-h-[36px] sm:px-4 sm:py-1.5 sm:text-[0.8125rem] ${
                  data.subscription.isFollowing
                    ? 'border border-[#FF7A00] bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1F14]'
                    : 'bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86E00]'
                }`}
              >
                {isTogglingFollow ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : data.subscription.isFollowing ? (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {data.subscription.isFollowing ? 'Abonné' : 'S’abonner'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* C. Identité centrée */}
        <div className="mt-2.5 flex flex-col items-center text-center">
          <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5">
            <h1 className="text-[1.25rem] font-extrabold tracking-tight text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
              {data.displayName}
            </h1>
            {data.isVerified ? <VerifiedBadge size="md" /> : null}
          </div>

          {data.specialty ? (
            <p className="mt-0.5 text-[0.875rem] font-semibold text-[#525252] dark:text-[#B3B3B3]">
              {data.specialty}
            </p>
          ) : null}

          {data.locationLabel ? (
            <p className="mt-1 inline-flex items-center justify-center gap-1 text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              <MapPin
                className="h-3.5 w-3.5 shrink-0 text-[#FF7A00]"
                aria-hidden="true"
              />
              <span>{data.locationLabel}</span>
            </p>
          ) : null}

          {/* D. 3 Statistiques horizontales centrées */}
          <div className="mt-5 grid w-full max-w-sm grid-cols-3 gap-2">
            <div className="flex flex-col items-center">
              <span className="text-[1.0625rem] font-extrabold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                {subscriberStatText}
              </span>
              <span className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Abonnés
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[1.0625rem] font-extrabold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                {likesStatText}
              </span>
              <span className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                J’aime
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1 text-[1.0625rem] font-extrabold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                {data.noteSummary.hasRating ? (
                  <Star
                    className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]"
                    aria-hidden="true"
                  />
                ) : null}
                <span>{noteStatText}</span>
              </span>
              <span className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Note
              </span>
            </div>
          </div>

          {/* E. Ligne secondaire discrète : expérience métier & ancienneté SUNGA */}
          {secondaryMetadataParts.length > 0 ? (
            <p className="mt-3 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              {secondaryMetadataParts.join(' · ')}
            </p>
          ) : null}

          {data.bio ? (
            <p className="mt-2.5 max-w-md text-[0.875rem] leading-relaxed text-[#4A4A4A] dark:text-[#CCCCCC]">
              {data.bio}
            </p>
          ) : null}

          {/* Actions rapides visiteur (Contacter / Demander devis) si non géré dans pied de modale */}
          {!data.isOwner && (onStartChat || onRequestMission) ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {onRequestMission ? (
                <button
                  type="button"
                  onClick={onRequestMission}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  <span>Demander un devis</span>
                </button>
              ) : null}
              {onStartChat ? (
                <button
                  type="button"
                  onClick={onStartChat}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#151515] dark:bg-[#2A2A28] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#2A2A28]"
                >
                  <MessageCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                  <span>Contacter</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {actionFeedback ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[#FF7A00]/40 bg-[#FFF4EB] dark:bg-[#2B1F14] px-3.5 py-2 text-center text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF]"
          >
            {actionFeedback}
          </div>
        ) : null}
      </div>

      {/* F. Barre d'onglets horizontale avec indicateur actif SUNGA */}
      <div
        role="tablist"
        aria-label="Sections du profil professionnel"
        className="mt-5 grid grid-cols-3 border-b border-[#EAEAE8] dark:border-[#2A2A28]"
      >
        {(
          [
            {
              id: 'publications',
              label: `Publications`,
              count: data.publications.length,
            },
            {
              id: 'services',
              label: `Prestations`,
              count: data.services.length,
            },
            {
              id: 'reviews',
              label: `Avis`,
              count: data.reviews.length,
            },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`relative min-h-[44px] cursor-pointer px-2 py-2.5 text-[0.875rem] transition-colors ${
                isActive
                  ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                  : 'font-medium text-[#6E6E6E] hover:text-[#151515] dark:text-[#A3A3A3] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <span>
                {tab.label}
                {tab.count > 0 ? ` (${tab.count})` : ''}
              </span>
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute right-6 bottom-0 left-6 h-[2.5px] rounded-full bg-[#FF7A00]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* G. Contenu des onglets */}
      <div className="p-3 sm:p-5">
        {activeTab === 'publications' ? (
          data.publications.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <Film
                className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                aria-hidden="true"
              />
              <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Aucune publication pour le moment
              </p>
              <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {data.isOwner
                  ? 'Publiez vos photos et vidéos de réalisations pour enrichir votre profil professionnel.'
                  : 'Ce prestataire n’a pas encore publié de réalisation visible.'}
              </p>
              {data.isOwner && onOpenRealisationsUpload ? (
                <button
                  type="button"
                  onClick={onOpenRealisationsUpload}
                  className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  <span>Publier une réalisation</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
              {data.publications.map((item) => {
                const modMeta = getModerationStatusMeta(item.moderationStatus);
                const showOwnerModBadge =
                  data.isOwner &&
                  (item.moderationStatus !== 'approved' || !item.isVisible);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedPublication(item)}
                    aria-label={
                      item.caption
                        ? `Voir la publication : ${item.caption}`
                        : `Voir la publication ${item.mediaType === 'video' ? 'vidéo' : 'photo'}`
                    }
                    className="group relative aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-xl bg-[#F5F5F4] dark:bg-[#1E1E1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
                  >
                    {item.isUnavailable || !item.signedUrl ? (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[#6E6E6E] dark:text-[#A3A3A3]">
                        <AlertCircle className="mb-1 h-4 w-4" aria-hidden="true" />
                        <span className="text-[0.6875rem] font-medium">
                          Indisponible
                        </span>
                      </div>
                    ) : item.mediaType === 'video' ? (
                      <video
                        src={item.signedUrl}
                        preload="metadata"
                        muted
                        playsInline
                        className="pointer-events-none h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <img
                        src={item.signedUrl}
                        alt={item.caption || `Réalisation de ${data.displayName}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}

                    {/* Badge vidéo */}
                    {item.mediaType === 'video' ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#151515]/70 text-[#FFFFFF]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    ) : null}

                    {/* Statut de modération visible uniquement pour le propriétaire */}
                    {showOwnerModBadge ? (
                      <span
                        className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[0.625rem] font-bold ${
                          item.moderationStatus === 'rejected'
                            ? 'bg-[#B42318] text-[#FFFFFF]'
                            : 'bg-[#FF7A00] text-[#FFFFFF]'
                        }`}
                      >
                        {!item.isVisible && item.moderationStatus === 'approved'
                          ? 'Masquée'
                          : modMeta.label}
                      </span>
                    ) : null}

                    {/* Compteur de vues réel */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-[#151515]/80 via-[#151515]/35 to-transparent px-2 pt-4 pb-1.5 text-[0.6875rem] font-bold text-[#FFFFFF] tabular-nums"
                    >
                      <Eye className="h-3 w-3 shrink-0" />
                      <span>{formatCompactCount(item.viewsCount)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : null}

        {activeTab === 'services' ? (
          <div className="space-y-4">
            {(priceSummaryLabel || data.serviceAreas.length > 0) ? (
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#EAEAE8] dark:border-[#2A2A28] bg-[#FAF9F7] dark:bg-[#1C1C1B] p-3.5 sm:grid-cols-2">
                {priceSummaryLabel ? (
                  <div>
                    <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Tarifs indicatifs
                    </p>
                    <p className="mt-0.5 text-[0.875rem] font-bold text-[#FF7A00]">
                      {priceSummaryLabel}
                    </p>
                  </div>
                ) : null}
                {data.serviceAreas.length > 0 ? (
                  <div>
                    <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Zones d’intervention
                    </p>
                    <p className="mt-0.5 text-[0.875rem] font-medium">
                      {data.serviceAreas.join(', ')}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {data.services.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-8 text-center">
                <Briefcase
                  className="mb-2 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                  aria-hidden="true"
                />
                <p className="text-[0.9375rem] font-semibold">
                  Aucune prestation publiée
                </p>
                {data.isOwner && onOpenServicesManager ? (
                  <button
                    type="button"
                    onClick={onOpenServicesManager}
                    className="mt-3 inline-flex min-h-[36px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                  >
                    Gérer mes prestations
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="divide-y divide-[#EAEAE8] dark:divide-[#2A2A28]">
                {data.services.map((svc) => (
                  <div key={svc.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[0.9375rem] font-bold">
                          {svc.title || svc.categoryName}
                        </p>
                        {svc.categoryName ? (
                          <p className="text-[0.75rem] font-semibold text-[#FF7A00]">
                            {svc.categoryName}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                        {svc.priceLabel}
                      </span>
                    </div>
                    {svc.description ? (
                      <p className="mt-1 text-[0.8125rem] text-[#525252] dark:text-[#B3B3B3]">
                        {svc.description}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'reviews' ? (
          data.reviews.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <Star
                className="mb-2 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                aria-hidden="true"
              />
              <p className="text-[0.9375rem] font-semibold">Aucun avis publié</p>
              <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Les avis vérifiés des clients apparaîtront ici après leurs missions.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EAEAE8] dark:divide-[#2A2A28]">
              {data.reviews.map((rev) => (
                <div key={rev.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[0.875rem] font-bold">
                      <Star
                        className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]"
                        aria-hidden="true"
                      />
                      <span>{rev.rating.toFixed(1)}</span>
                      {rev.isVerifiedService ? (
                        <span className="ml-1 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                          · Mission vérifiée
                        </span>
                      ) : null}
                    </span>
                    {rev.dateLabel ? (
                      <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {rev.dateLabel}
                      </span>
                    ) : null}
                  </div>
                  {rev.comment ? (
                    <p className="mt-1 text-[0.875rem] text-[#4A4A4A] dark:text-[#D4D4D4]">
                      {rev.comment}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )
        ) : null}
      </div>

      <ProviderPublicationDetailModal
        publication={selectedPublication}
        providerName={data.displayName}
        isOwner={data.isOwner}
        viewerUserId={viewerUserId}
        onClose={() => setSelectedPublication(null)}
        onRequireLogin={onRequireLogin}
        onPublicationUpdated={(updated) => {
          setSelectedPublication(updated);
          setOutcome((prev) => {
            if (!prev || prev.status !== 'loaded') return prev;
            const nextPubs = prev.data.publications.map((p) =>
              p.id === updated.id ? updated : p,
            );
            const nextLikes = computeUniqueTotalLikes(nextPubs);
            return {
              status: 'loaded',
              data: {
                ...prev.data,
                publications: nextPubs,
                totalLikesCount: nextLikes,
              },
            };
          });
          void refreshProfileSilently();
        }}
        onPublicationDeleted={(mediaId) => {
          setOutcome((prev) => {
            if (!prev || prev.status !== 'loaded') return prev;
            const nextPubs = prev.data.publications.filter(
              (p) => p.id !== mediaId,
            );
            const nextLikes = computeUniqueTotalLikes(nextPubs);
            return {
              status: 'loaded',
              data: {
                ...prev.data,
                publications: nextPubs,
                totalLikesCount: nextLikes,
              },
            };
          });
          void refreshProfileSilently();
        }}
      />

      {data.isOwner ? (
        <ProviderProfileEditModal
          isOpen={isEditModalOpen}
          data={data}
          onClose={() => setIsEditModalOpen(false)}
          onSaved={() => {
            setActionFeedback('Profil professionnel mis à jour.');
            void loadProfile();
            onOwnProfileChanged?.();
          }}
        />
      ) : null}
    </section>
  );
};
