import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  ClipboardList,
  Eye,
  Film,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  ScanLine,
  Star,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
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
} from '../../services/providerProfileService';
import { formatProviderServicePrice } from '../../services/providerService';
import { getSungaAvatarPublicUrl } from '../../services/supabaseClient';
import { formatCompactCount, getModerationStatusMeta } from '../../video/videoValidation';
import { VerifiedBadge } from '../VerifiedBadge';
import { ProviderPublicationDetailModal } from './ProviderPublicationDetailModal';
import { ProviderProfileEditModal } from './ProviderProfileEditModal';
import { PublicProfileShareBar } from './PublicProfileShareBar';
import { TikTokVideoPlayer } from '../../video/TikTokVideoPlayer';
import { VideoCommentsSheet } from '../../video/VideoCommentsSheet';
import { DiscoverFeedItem } from '../../video/videoTypes';
import {
  addMediaLike,
  deleteProviderVideo,
  recordUniqueMediaView,
  toggleMediaLike,
  updateProviderVideoCaption,
} from '../../video/videoMediaService';

export type ProviderProfileTab = 'publications' | 'services' | 'reviews';

export interface ProviderProfileSeed {
  providerId: string;
  displayName?: string | null;
  specialty?: string | null;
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
  userProfile?: UserProfileState;
  initialLoadedData?: ProviderProfileViewData | null;
  onStartChat?: () => void;
  onRequestMission?: () => void;
  onOpenRealisationsUpload?: () => void;
  onOpenServicesManager?: () => void;
  onOpenMyQr?: () => void;
  onOpenQrScanner?: () => void;
  onRequireLogin?: () => void;
  onOwnProfileChanged?: () => void;
  onUpdateLocalProfile?: (next: UserProfileState) => void;
  onEditOwnFallback?: () => void;
}

export const ProviderPublicProfileView: React.FC<
  ProviderPublicProfileViewProps
> = ({
  mode,
  providerId,
  viewerUserId = null,
  seedProfile,
  userProfile,
  initialLoadedData = null,
  onStartChat,
  onRequestMission,
  onOpenRealisationsUpload,
  onOpenServicesManager,
  onOpenMyQr,
  onOpenQrScanner,
  onRequireLogin,
  onOwnProfileChanged,
  onUpdateLocalProfile,
  onEditOwnFallback,
}) => {
  const [outcome, setOutcome] = useState<ProviderProfileLoadOutcome | null>(
    initialLoadedData ? { status: 'loaded', data: initialLoadedData } : null,
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [videoCommentsItem, setVideoCommentsItem] = useState<DiscoverFeedItem | null>(null);
  const [videoLikeBusyIds, setVideoLikeBusyIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState<boolean>(!initialLoadedData);
  const [activeTab, setActiveTab] = useState<ProviderProfileTab>('publications');
  const [selectedPublication, setSelectedPublication] =
    useState<ProviderPublicationItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [coverImgError, setCoverImgError] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);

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
      isPubliclyAccessible: true,
      accountStatus: 'active',
      isVisible: true,
      displayName: name,
      initials: buildProviderInitials(name),
      specialty: seedProfile.specialty?.trim() || null,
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
      <div className="w-full bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif]">
        <div className="h-44 w-full animate-pulse bg-[#ECECE9] dark:bg-[#242422] sm:h-56" />
        <div className="flex flex-col items-center px-5 pb-10">
          <div className="-mt-[52px] h-[104px] w-[104px] animate-pulse rounded-full border-4 border-[#FFFFFF] dark:border-[#151515] bg-[#DCDCD9] dark:bg-[#2E2E2B] sm:-mt-[58px] sm:h-[116px] sm:w-[116px]" />
          <div className="mt-4 h-5 w-44 animate-pulse rounded-full bg-[#ECECE9] dark:bg-[#242422]" />
          <div className="mt-2 h-4 w-32 animate-pulse rounded-full bg-[#F5F5F3] dark:bg-[#1E1E1D]" />
          <div className="mt-7 grid w-full max-w-sm grid-cols-3 gap-4">
            <div className="h-12 animate-pulse rounded-lg bg-[#F5F5F3] dark:bg-[#1E1E1D]" />
            <div className="h-12 animate-pulse rounded-lg bg-[#F5F5F3] dark:bg-[#1E1E1D]" />
            <div className="h-12 animate-pulse rounded-lg bg-[#F5F5F3] dark:bg-[#1E1E1D]" />
          </div>
        </div>
      </div>
    );
  }

  if (outcome && outcome.status === 'error') {
    return (
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Manrope',sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          Impossible de charger ce profil
        </p>
        <p className="mt-1.5 max-w-sm text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome.message}
        </p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="mt-5 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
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
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Manrope',sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#6E6E6E]" aria-hidden="true" />
        <p className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          {outcome.status === 'private'
            ? 'Profil prestataire indisponible'
            : 'Profil introuvable'}
        </p>
        <p className="mt-1.5 max-w-sm text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome.message}
        </p>
      </div>
    );
  }

  const data: ProviderProfileViewData | null =
    outcome?.status === 'loaded' ? outcome.data : buildFallbackOwnerView();

  if (!data) {
    return (
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Manrope',sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          Profil prestataire non disponible
        </p>
        <p className="mt-1.5 max-w-sm text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {outcome?.status === 'unconfigured'
            ? outcome.message
            : 'Connectez-vous pour consulter ce profil professionnel.'}
        </p>
      </div>
    );
  }

  const isSupabaseBacked = outcome?.status === 'loaded';

  const handleOpenEdit = () => {
    if (isSupabaseBacked) {
      setIsEditModalOpen(true);
    } else if (onEditOwnFallback) {
      onEditOwnFallback();
    } else {
      setActionFeedback(
        'Connectez Supabase pour enregistrer les modifications du profil.',
      );
    }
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

  const displayTrade =
    data.specialty || userProfile?.providerDetails.mainProfession?.trim() || null;

  const tradeAndExperienceLine = [displayTrade, data.yearsExperienceLabel]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' · ');

  const priceSummaryLabel =
    data.minPrice !== null || data.maxPrice !== null
      ? formatProviderServicePrice(data.minPrice, data.maxPrice, data.currency)
      : null;

  return (
    <section
      aria-label={`Profil professionnel de ${data.displayName}`}
      className="w-full bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
    >
      {/* 1. Couverture de bord à bord, sans coins arrondis, avec unique icône stylo ronde (44 px) en haut à droite */}
      <div className="relative h-44 w-full overflow-hidden rounded-none bg-[#151515] sm:h-56">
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

        {data.isOwner ? (
          <button
            type="button"
            onClick={handleOpenEdit}
            aria-label="Modifier le profil"
            title="Modifier le profil"
            className="absolute top-3 right-3 z-20 flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#FFFFFF]/92 text-[#151515] shadow-sm backdrop-blur-sm transition-colors hover:bg-[#FF7A00] hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:bg-[#151515]/88 dark:text-[#FFFFFF] dark:hover:bg-[#FF7A00] sm:top-4 sm:right-4"
          >
            <Pencil className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* 2. Photo ronde à cheval sur la couverture + identité aérée */}
      <div className="relative z-10 flex flex-col items-center px-5 text-center sm:px-8">
        <div className="-mt-[52px] flex h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-full border-4 border-[#FFFFFF] bg-[#151515] text-[1.625rem] font-extrabold text-[#FFFFFF] ring-2 ring-[#FF7A00] dark:border-[#151515] sm:-mt-[58px] sm:h-[116px] sm:w-[116px] sm:text-[1.875rem]">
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

        {/* Nom + badge vérifié + deux petites icônes QR (mon code, scanner) */}
        <div className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-1.5">
          <h1 className="text-[1.375rem] font-extrabold leading-tight tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.5rem]">
            {data.displayName}
          </h1>
          {data.isVerified ? <VerifiedBadge size="md" /> : null}
          {data.isOwner && onOpenMyQr ? (
            <button
              type="button"
              onClick={onOpenMyQr}
              aria-label="Mon QR code"
              title="Mon QR code"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F4F4F2] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:text-[#FFFFFF] dark:hover:bg-[#242422] dark:hover:text-[#FF7A00]"
            >
              <QrCode className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : null}
          {data.isOwner && onOpenQrScanner ? (
            <button
              type="button"
              onClick={onOpenQrScanner}
              aria-label="Scanner un QR"
              title="Scanner un QR"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F4F4F2] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:text-[#FFFFFF] dark:hover:bg-[#242422] dark:hover:text-[#FF7A00]"
            >
              <ScanLine className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Métier et expérience */}
        {tradeAndExperienceLine ? (
          <p className="mt-1.5 text-[0.9375rem] font-semibold text-[#4A4A4A] dark:text-[#C8C8C6]">
            {tradeAndExperienceLine}
          </p>
        ) : null}

        {/* Lieu */}
        {data.locationLabel ? (
          <button
            type="button"
            onClick={() => setActionFeedback(`Zone d’intervention : ${data.locationLabel}`)}
            className="mt-1.5 inline-flex cursor-pointer items-center justify-center gap-1.5 text-[0.875rem] font-medium text-[#6E6E6E] hover:text-[#FF7A00] dark:text-[#A3A3A3]"
          >
            <MapPin
              className="h-3.5 w-3.5 shrink-0 text-[#FF7A00]"
              aria-hidden="true"
            />
            <span>{data.locationLabel}</span>
          </button>
        ) : null}

        {/* 3. Abonnés, J’aime et Note avec espace généreux et sans lignes inutiles */}
        <div className="mt-7 grid w-full max-w-sm grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setActionFeedback(`Abonnés : ${subscriberStatText}`)}
            className="flex flex-col items-center cursor-pointer hover:opacity-80 transition-opacity"
          >
            <span className="text-[1.25rem] font-extrabold leading-none tabular-nums text-[#151515] dark:text-[#FFFFFF]">
              {subscriberStatText}
            </span>
            <span className="mt-1.5 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              Abonnés
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActionFeedback(`Total J’aime : ${likesStatText}`)}
            className="flex flex-col items-center cursor-pointer hover:opacity-80 transition-opacity"
          >
            <span className="text-[1.25rem] font-extrabold leading-none tabular-nums text-[#151515] dark:text-[#FFFFFF]">
              {likesStatText}
            </span>
            <span className="mt-1.5 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              J’aime
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActionFeedback(`Note moyenne : ${noteStatText}`)}
            className="flex flex-col items-center cursor-pointer hover:opacity-80 transition-opacity"
          >
            <span className="inline-flex items-center gap-1 text-[1.25rem] font-extrabold leading-none tabular-nums text-[#151515] dark:text-[#FFFFFF]">
              {data.noteSummary.hasRating ? (
                <Star
                  className="h-4 w-4 fill-[#FF7A00] text-[#FF7A00]"
                  aria-hidden="true"
                />
              ) : null}
              <span>{noteStatText}</span>
            </span>
            <span className="mt-1.5 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              Note
            </span>
          </button>
        </div>

        {/* Description et ancienneté discrète */}
        {data.bio ? (
          <p className="mt-6 max-w-md text-[0.875rem] leading-relaxed text-[#4A4A4A] dark:text-[#CCCCCC]">
            {data.bio}
          </p>
        ) : null}

        {data.seniorityLabel ? (
          <button
            type="button"
            onClick={() => setActionFeedback(data.seniorityLabel || '')}
            className="mt-2.5 cursor-pointer text-[0.75rem] font-medium text-[#8A8A88] hover:text-[#FF7A00] dark:text-[#8E8E8C]"
          >
            {data.seniorityLabel}
          </button>
        ) : null}

        {data.isOwner ? (
          <PublicProfileShareBar
            currentUserId={viewerUserId || data.providerId}
            displayName={data.displayName}
            compact
          />
        ) : null}

        {/* Actions visiteur uniquement */}
        {!data.isOwner &&
        ((viewerUserId !== data.providerId) || onStartChat || onRequestMission) ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {viewerUserId !== data.providerId ? (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                disabled={isTogglingFollow}
                aria-pressed={data.subscription.isFollowing}
                className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 text-[0.875rem] font-bold transition-colors disabled:opacity-60 ${
                  data.subscription.isFollowing
                    ? 'border border-[#FF7A00] bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1F14]'
                    : 'bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86E00]'
                }`}
              >
                {isTogglingFollow ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : data.subscription.isFollowing ? (
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {data.subscription.isFollowing ? 'Abonné' : 'S’abonner'}
                </span>
              </button>
            ) : null}

            {onRequestMission ? (
              <button
                type="button"
                onClick={onRequestMission}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span>Demander un devis</span>
              </button>
            ) : null}

            {onStartChat ? (
              <button
                type="button"
                onClick={onStartChat}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#151515] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#2A2A28] dark:bg-[#2A2A28]"
              >
                <MessageCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Contacter</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {actionFeedback ? (
          <p
            role="status"
            className="mt-5 text-center text-[0.8125rem] font-semibold text-[#FF7A00]"
          >
            {actionFeedback}
          </p>
        ) : null}
      </div>

      {/* 4. Onglets Publications, Prestations, Avis */}
      <div
        role="tablist"
        aria-label="Sections du profil professionnel"
        className="mt-7 grid grid-cols-3 border-b border-[#EFEFED] dark:border-[#242422]"
      >
        {(
          [
            {
              id: 'publications',
              label: 'Publications',
              count: data.publications.length,
            },
            {
              id: 'services',
              label: 'Prestations',
              count: data.services.length,
            },
            {
              id: 'reviews',
              label: 'Avis',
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
              className={`relative min-h-[48px] cursor-pointer px-2 py-3 text-[0.875rem] whitespace-nowrap transition-colors ${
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
                  className="absolute right-6 bottom-0 left-6 h-[2px] rounded-full bg-[#FF7A00]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* 5. Grille 3 colonnes de bord à bord, écart de 2 px */}
      <div>
        {activeTab === 'publications' ? (
          data.publications.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <Film
                className="mb-3 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                aria-hidden="true"
              />
              <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Aucune publication pour le moment
              </p>
              <p className="mt-1.5 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {data.isOwner
                  ? 'Publiez vos photos et vidéos de réalisations pour enrichir votre profil professionnel.'
                  : 'Ce prestataire n’a pas encore publié de réalisation visible.'}
              </p>
              {data.isOwner && onOpenRealisationsUpload ? (
                <button
                  type="button"
                  onClick={onOpenRealisationsUpload}
                  className="mt-5 inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  <span>Publier une réalisation</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-[2px] bg-[#FFFFFF] dark:bg-[#151515]">
              {data.publications.map((item) => {
                const modMeta = getModerationStatusMeta(item.moderationStatus);
                const showOwnerModBadge =
                  data.isOwner &&
                  (item.moderationStatus !== 'approved' || !item.isVisible);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.mediaType === 'video') {
                        setSelectedVideoId(item.id);
                      } else {
                        setSelectedPublication(item);
                      }
                    }}
                    aria-label={
                      item.caption
                        ? `Voir la publication : ${item.caption}`
                        : `Voir la publication ${item.mediaType === 'video' ? 'vidéo' : 'photo'}`
                    }
                    className="group relative aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-none bg-[#F5F5F4] dark:bg-[#1E1E1D] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#FF7A00]"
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

                    {item.mediaType === 'video' ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#151515]/65 text-[#FFFFFF]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    ) : null}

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

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-[#151515]/80 via-[#151515]/30 to-transparent px-2 pt-5 pb-1.5 text-[0.6875rem] font-bold tabular-nums text-[#FFFFFF]"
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
          <div className="mx-auto max-w-2xl space-y-6 px-5 py-6 sm:px-6">
            {priceSummaryLabel || data.serviceAreas.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2">
                {priceSummaryLabel ? (
                  <div>
                    <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Tarifs indicatifs
                    </p>
                    <p className="mt-1 text-[0.9375rem] font-extrabold text-[#FF7A00]">
                      {priceSummaryLabel}
                    </p>
                  </div>
                ) : null}
                {data.serviceAreas.length > 0 ? (
                  <div>
                    <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Zones d’intervention
                    </p>
                    <p className="mt-1 text-[0.9375rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
                      {data.serviceAreas.join(', ')}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {data.services.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <Briefcase
                  className="mb-3 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                  aria-hidden="true"
                />
                <p className="text-[0.9375rem] font-semibold">
                  Aucune prestation publiée
                </p>
                {data.isOwner && onOpenServicesManager ? (
                  <button
                    type="button"
                    onClick={onOpenServicesManager}
                    className="mt-4 inline-flex min-h-[40px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                  >
                    Gérer mes prestations
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFED] dark:divide-[#242422]">
                {data.services.map((svc) => (
                  <div key={svc.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[0.9375rem] font-bold">
                          {svc.title || svc.categoryName}
                        </p>
                        {svc.categoryName ? (
                          <p className="mt-0.5 text-[0.75rem] font-semibold text-[#FF7A00]">
                            {svc.categoryName}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[0.875rem] font-bold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                        {svc.priceLabel}
                      </span>
                    </div>
                    {svc.description ? (
                      <p className="mt-1.5 text-[0.875rem] leading-relaxed text-[#525252] dark:text-[#B3B3B3]">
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
          <div className="mx-auto max-w-2xl px-5 py-6 sm:px-6">
            {data.reviews.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <Star
                  className="mb-3 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                  aria-hidden="true"
                />
                <p className="text-[0.9375rem] font-semibold">Aucun avis publié</p>
                <p className="mt-1.5 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  Les avis vérifiés des clients apparaîtront ici après leurs missions.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFED] dark:divide-[#242422]">
                {data.reviews.map((rev) => (
                  <div key={rev.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[0.875rem] font-bold tabular-nums">
                        <Star
                          className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]"
                          aria-hidden="true"
                        />
                        <span>{rev.rating.toFixed(1)}</span>
                        {rev.isVerifiedService ? (
                          <span className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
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
                      <p className="mt-1.5 text-[0.875rem] leading-relaxed text-[#4A4A4A] dark:text-[#D4D4D4]">
                        {rev.comment}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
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

      {selectedVideoId ? (() => {
        const videoPubs = data.publications.filter((p) => p.mediaType === 'video');
        const feedItems: DiscoverFeedItem[] = videoPubs.map((pub) => ({
          media: {
            id: pub.id,
            providerId: pub.providerId,
            mediaType: 'video',
            mediaPath: pub.objectPath,
            signedUrl: pub.signedUrl,
            signedUrlExpiresAt: null,
            title: pub.caption,
            caption: pub.caption,
            isApproved: pub.moderationStatus === 'approved',
            moderationStatus: pub.moderationStatus,
            createdAt: pub.createdAt,
            updatedAt: pub.createdAt,
            stats: {
              mediaId: pub.id,
              likesCount: pub.likesCount,
              commentsCount: pub.commentsCount,
              viewsCount: pub.viewsCount,
              updatedAt: null,
            },
          },
          provider: {
            userId: data.providerId,
            displayName: data.displayName,
            profession: data.specialty || '',
            commune: data.commune || '',
            avatarPath: data.avatarPath,
            avatarUrl: data.avatarUrl,
            isVerified: data.isVerified,
            ratingAverage: data.noteSummary.average,
            ratingCount: data.noteSummary.count,
            completedMissionsCount: 0,
            reputationScore: 0,
          },
          likedByCurrentUser: pub.likedByViewer,
        }));

        const applyPubUpdate = (mediaId: string, updater: (p: ProviderPublicationItem) => ProviderPublicationItem) => {
          setOutcome((prev) => {
            if (!prev || prev.status !== 'loaded') return prev;
            const nextPubs = prev.data.publications.map((p) =>
              p.id === mediaId ? updater(p) : p,
            );
            return {
              status: 'loaded',
              data: {
                ...prev.data,
                publications: nextPubs,
                totalLikesCount: computeUniqueTotalLikes(nextPubs),
              },
            };
          });
        };

        return (
          <>
            <TikTokVideoPlayer
              items={feedItems}
              initialMediaId={selectedVideoId}
              currentUserId={viewerUserId}
              likeInFlightIds={videoLikeBusyIds}
              onClose={() => setSelectedVideoId(null)}
              onOpenProfile={() => setSelectedVideoId(null)}
              onRequireLogin={onRequireLogin}
              onContactProvider={
                !data.isOwner && onStartChat
                  ? () => {
                      setSelectedVideoId(null);
                      onStartChat();
                    }
                  : undefined
              }
              onOpenComments={(item) => setVideoCommentsItem(item)}
              onLikeToggle={(item) => {
                if (!viewerUserId) {
                  onRequireLogin?.();
                  return;
                }
                if (videoLikeBusyIds.has(item.media.id)) return;
                setVideoLikeBusyIds((prev) => new Set(prev).add(item.media.id));
                void toggleMediaLike({
                  mediaId: item.media.id,
                  userId: viewerUserId,
                  currentlyLiked: item.likedByCurrentUser,
                })
                  .then((res) => {
                    if (res.success && res.data) {
                      applyPubUpdate(item.media.id, (p) => ({
                        ...p,
                        likedByViewer: res.data!.liked,
                        likesCount: res.data!.stats?.likesCount ?? p.likesCount,
                      }));
                    }
                  })
                  .finally(() => {
                    setVideoLikeBusyIds((prev) => {
                      const next = new Set(prev);
                      next.delete(item.media.id);
                      return next;
                    });
                  });
              }}
              onLikeAdd={(item) => {
                if (!viewerUserId) {
                  onRequireLogin?.();
                  return;
                }
                if (item.likedByCurrentUser || videoLikeBusyIds.has(item.media.id)) return;
                setVideoLikeBusyIds((prev) => new Set(prev).add(item.media.id));
                void addMediaLike({
                  mediaId: item.media.id,
                  userId: viewerUserId,
                })
                  .then((res) => {
                    if (res.success && res.data) {
                      applyPubUpdate(item.media.id, (p) => ({
                        ...p,
                        likedByViewer: true,
                        likesCount: res.data!.stats?.likesCount ?? p.likesCount + 1,
                      }));
                    }
                  })
                  .finally(() => {
                    setVideoLikeBusyIds((prev) => {
                      const next = new Set(prev);
                      next.delete(item.media.id);
                      return next;
                    });
                  });
              }}
              onSaveCaption={async (item, nextCaption) => {
                const res = await updateProviderVideoCaption({
                  mediaId: item.media.id,
                  providerId: item.provider.userId,
                  caption: nextCaption,
                });
                if (!res.success || !res.data) {
                  return { success: false, error: res.error };
                }
                applyPubUpdate(item.media.id, (p) => ({
                  ...p,
                  caption: res.data!.caption,
                }));
                void refreshProfileSilently();
                return { success: true };
              }}
              onDeleteVideo={async (item) => {
                const res = await deleteProviderVideo({
                  mediaId: item.media.id,
                  providerId: item.provider.userId,
                  mediaPath: item.media.mediaPath,
                });
                if (!res.success) {
                  return { success: false, error: res.error };
                }
                setOutcome((prev) => {
                  if (!prev || prev.status !== 'loaded') return prev;
                  const nextPubs = prev.data.publications.filter(
                    (p) => p.id !== item.media.id,
                  );
                  return {
                    status: 'loaded',
                    data: {
                      ...prev.data,
                      publications: nextPubs,
                      totalLikesCount: computeUniqueTotalLikes(nextPubs),
                    },
                  };
                });
                void refreshProfileSilently();
                return { success: true };
              }}
              onWatchProgress={(item, watched) => {
                if (!viewerUserId || watched < 2 || !item.media.isApproved) return;
                void recordUniqueMediaView({
                  mediaId: item.media.id,
                  userId: viewerUserId,
                }).then((res) => {
                  if (res.success && typeof res.data?.viewsCount === 'number') {
                    applyPubUpdate(item.media.id, (p) => ({
                      ...p,
                      viewsCount: res.data!.viewsCount!,
                    }));
                  }
                });
              }}
            />

            <VideoCommentsSheet
              mediaId={videoCommentsItem?.media.id ?? null}
              mediaTitle={videoCommentsItem?.media.caption || data.displayName}
              currentUserId={viewerUserId}
              currentUserName={
                userProfile
                  ? `${userProfile.firstName} ${userProfile.lastName}`.trim() || undefined
                  : undefined
              }
              currentUserAvatarUrl={userProfile?.avatarPublicUrl ?? null}
              onClose={() => setVideoCommentsItem(null)}
              onRequireLogin={onRequireLogin}
            />
          </>
        );
      })() : null}

      {data.isOwner ? (
        <ProviderProfileEditModal
          isOpen={isEditModalOpen}
          data={data}
          userProfile={userProfile}
          onClose={() => setIsEditModalOpen(false)}
          onUpdateLocalProfile={onUpdateLocalProfile}
          onSaved={(warning) => {
            setActionFeedback(
              warning
                ? `Profil mis à jour (${warning})`
                : 'Profil professionnel mis à jour.',
            );
            void loadProfile();
            onOwnProfileChanged?.();
          }}
        />
      ) : null}
    </section>
  );
};
