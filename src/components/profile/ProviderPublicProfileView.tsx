import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  ClipboardList,
  Eye,
  Film,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  Settings,
  Star,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { SupabaseChatClientLike } from '../../chat/supabaseChatAdapter';
import { UserProfileState } from '../../data/sungaMockData';
import { buildQrMatrixRenderData } from '../../qr';
import {
  ProviderProfileLoadOutcome,
  ProviderProfileViewData,
  ProviderPublicationItem,
  buildProviderInitials,
  computeUniqueTotalLikes,
  formatExperienceYears,
  formatProviderSeniority,
  toggleProviderSubscription,
} from '../../services/providerProfileService';
import {
  fetchFullProviderProfileWithCache,
  prefetchApprovedImageThumbnails,
  readCachedProviderProfile,
} from '../../offline';
import { formatProviderServicePrice } from '../../services/providerService';
import {
  fetchMyPublicShareLinkWithClient,
  shareOrCopyProfileLink,
} from '../../services/publicProfileShareService';
import {
  getSungaAvatarPublicUrl,
  getSupabaseClient,
  isSupabaseConfigured,
} from '../../services/supabaseClient';
import { formatCompactCount, getModerationStatusMeta } from '../../video/videoValidation';
import { ProviderPublicationDetailModal } from './ProviderPublicationDetailModal';
import { ProviderProfileEditModal } from './ProviderProfileEditModal';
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

type InfoSheetKind = 'zone' | 'seniority' | 'followers' | 'likes' | null;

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
  onOpenSettings?: () => void;
  onOpenMissions?: () => void;
  onSignOut?: () => void;
  onRequireLogin?: () => void;
  onOwnProfileChanged?: () => void;
  onUpdateLocalProfile?: (next: UserProfileState) => void;
  onEditOwnFallback?: () => void;
}

const ScallopedVerifiedBadge: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    role="img"
    aria-label="Compte vérifié"
    className="ml-1 inline-block h-[23px] w-[23px] shrink-0 align-[-3px]"
  >
    <path
      d="M21.60 12.00A3 3 0 0 1 20.31 16.80A3 3 0 0 1 16.80 20.31A3 3 0 0 1 12.00 21.60A3 3 0 0 1 7.20 20.31A3 3 0 0 1 3.69 16.80A3 3 0 0 1 2.40 12.00A3 3 0 0 1 3.69 7.20A3 3 0 0 1 7.20 3.69A3 3 0 0 1 12.00 2.40A3 3 0 0 1 16.80 3.69A3 3 0 0 1 20.31 7.20A3 3 0 0 1 21.60 12.00Z"
      fill="#1d9bf0"
    />
    <path
      d="M7.5 12.3l3 3 6-6.3"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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
  onOpenSettings,
  onOpenMissions,
  onSignOut,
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

  // Share & QR bottom sheet state
  const [isShareSheetOpen, setIsShareSheetOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [profilePath, setProfilePath] = useState<string | null>(null);
  const [isLoadingShareLink, setIsLoadingShareLink] = useState(false);
  const [shareLoadError, setShareLoadError] = useState<string | null>(null);
  const [shareActionFeedback, setShareActionFeedback] = useState<string | null>(null);
  const [copyConfirmed, setCopyConfirmed] = useState(false);

  // Lightweight detail sheet for Zone, Ancienneté, Abonnés, J’aime
  const [infoSheet, setInfoSheet] = useState<InfoSheetKind>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  const tabsAnchorRef = useRef<HTMLDivElement | null>(null);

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
    setAvatarImgError(false);
    setCoverImgError(false);

    const cached = await readCachedProviderProfile({
      providerId: cleanId,
      viewerUserId,
      isOwner: mode === 'owner',
    });
    if (cached && cached.status === 'loaded') {
      setOutcome(cached);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    const res = await fetchFullProviderProfileWithCache({
      providerId: cleanId,
      viewerUserId,
      isOwner: mode === 'owner',
    });
    if (res.status === 'loaded' || !cached) {
      setOutcome(res);
    }
    setIsLoading(false);

    if (res.status === 'loaded') {
      const imageCandidates = [
        ...(res.data.avatarUrl
          ? [{ stableKey: `avatar:${cleanId}`, url: res.data.avatarUrl, mediaType: 'image' as const, isPublic: true }]
          : []),
        ...res.data.publications
          .filter((p) => p.mediaType === 'photo' && p.signedUrl && p.moderationStatus === 'approved')
          .slice(0, 5)
          .map((p) => ({
            stableKey: p.objectPath || `pub:${p.id}`,
            url: p.signedUrl!,
            mediaType: 'photo' as const,
            isPublic: false,
          })),
      ];
      if (imageCandidates.length > 0) {
        void prefetchApprovedImageThumbnails({
          accountId: viewerUserId,
          candidates: imageCandidates,
        });
      }
    }
  }, [initialLoadedData, providerId, viewerUserId, mode, hasSeedProfile]);

  const refreshProfileSilently = useCallback(async () => {
    if (initialLoadedData) return;
    const cleanId = providerId?.trim() || '';
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cleanId,
      );
    if (!isUuid) return;
    const res = await fetchFullProviderProfileWithCache({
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
    setIsShareSheetOpen(false);
    setInfoSheet(null);
    setIsProfileMenuOpen(false);
  }, [providerId]);

  // Fetch real public share link & QR URL for the owner
  const fetchShareLink = useCallback(async (targetUserId: string | null | undefined) => {
    const cleanUid = targetUserId?.trim() || '';
    if (!cleanUid) {
      setShareUrl(null);
      setProfilePath(null);
      setShareLoadError('Connectez-vous pour obtenir votre lien public.');
      return;
    }
    setIsLoadingShareLink(true);
    setShareLoadError(null);
    const client = isSupabaseConfigured()
      ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
      : null;

    const res = await fetchMyPublicShareLinkWithClient({
      client,
      currentUserId: cleanUid,
      isVisitor: false,
    });
    setIsLoadingShareLink(false);
    if (res.ok && res.url) {
      setShareUrl(res.url);
      setProfilePath(res.profilePath ?? null);
      setShareLoadError(null);
    } else {
      setShareUrl(null);
      setProfilePath(null);
      setShareLoadError(res.error || 'Lien public indisponible pour le moment.');
    }
  }, []);

  useEffect(() => {
    if (mode !== 'owner') return;
    const targetUid = viewerUserId || providerId;
    void fetchShareLink(targetUid);
  }, [mode, viewerUserId, providerId, fetchShareLink]);

  useEffect(() => {
    if (!isShareSheetOpen && !infoSheet && !isProfileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsShareSheetOpen(false);
        setInfoSheet(null);
        setIsProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isShareSheetOpen, infoSheet, isProfileMenuOpen]);

  useEffect(() => {
    if (!shareActionFeedback && !copyConfirmed) return;
    const timer = window.setTimeout(() => {
      setShareActionFeedback(null);
      setCopyConfirmed(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [shareActionFeedback, copyConfirmed]);

  const qrMatrix = useMemo(() => {
    if (!shareUrl) return null;
    try {
      return buildQrMatrixRenderData(shareUrl, 2);
    } catch {
      return null;
    }
  }, [shareUrl]);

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
      locationLabel: [commune, neighborhood].filter(Boolean).join(', ') || null,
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
      <div className="w-full bg-[#FFFFFF] dark:bg-[#151515] font-['Figtree',system-ui,sans-serif]">
        <div className="aspect-[2.2] max-h-[260px] w-full animate-pulse bg-[#f6f2ee] dark:bg-[#24211E]" />
        <div className="mx-auto flex max-w-[430px] flex-col items-center px-4 pb-10">
          <div className="-mt-[54px] h-[108px] w-[108px] animate-pulse rounded-full border-[3px] border-[#FFFFFF] dark:border-[#151515] bg-[#eee8e2] dark:bg-[#2E2925]" />
          <div className="mt-3 h-6 w-44 animate-pulse rounded-full bg-[#f6f2ee] dark:bg-[#24211E]" />
          <div className="mt-2 h-4 w-48 animate-pulse rounded-full bg-[#f6f2ee] dark:bg-[#24211E]" />
          <div className="mt-6 grid w-full grid-cols-3 divide-x divide-[#eee8e2] dark:divide-[#2E2925]">
            <div className="flex flex-col items-center gap-1 py-1">
              <div className="h-6 w-10 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
              <div className="h-3 w-14 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
            </div>
            <div className="flex flex-col items-center gap-1 py-1">
              <div className="h-6 w-10 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
              <div className="h-3 w-14 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
            </div>
            <div className="flex flex-col items-center gap-1 py-1">
              <div className="h-6 w-10 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
              <div className="h-3 w-14 animate-pulse rounded bg-[#f6f2ee] dark:bg-[#24211E]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (outcome && outcome.status === 'error') {
    return (
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Figtree',system-ui,sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#f5780a]" aria-hidden="true" />
        <p className="text-[16px] font-bold text-[#171514] dark:text-[#FFFFFF]">
          Impossible de charger ce profil
        </p>
        <p className="mt-1.5 max-w-sm text-[14px] text-[#766c64] dark:text-[#A89F96]">
          {outcome.message}
        </p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#f5780a] px-6 py-2.5 text-[14px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#e06a00]"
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
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Figtree',system-ui,sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#766c64]" aria-hidden="true" />
        <p className="text-[16px] font-bold text-[#171514] dark:text-[#FFFFFF]">
          {outcome.status === 'private'
            ? 'Profil prestataire indisponible'
            : 'Profil introuvable'}
        </p>
        <p className="mt-1.5 max-w-sm text-[14px] text-[#766c64] dark:text-[#A89F96]">
          {outcome.message}
        </p>
      </div>
    );
  }

  const data: ProviderProfileViewData | null =
    outcome?.status === 'loaded' ? outcome.data : buildFallbackOwnerView();

  if (!data) {
    return (
      <div className="flex w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-5 py-20 text-center font-['Figtree',system-ui,sans-serif]">
        <AlertCircle className="mb-3 h-6 w-6 text-[#f5780a]" aria-hidden="true" />
        <p className="text-[16px] font-bold text-[#171514] dark:text-[#FFFFFF]">
          Profil prestataire non disponible
        </p>
        <p className="mt-1.5 max-w-sm text-[14px] text-[#766c64] dark:text-[#A89F96]">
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
        'Les abonnements sont momentanément indisponibles.',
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

  const handleOpenShareSheet = () => {
    setShareActionFeedback(null);
    setCopyConfirmed(false);
    setIsShareSheetOpen(true);
    if (!shareUrl && !isLoadingShareLink) {
      void fetchShareLink(viewerUserId || data.providerId);
    }
  };

  const handleShareProfile = async () => {
    if (!shareUrl) return;
    const res = await shareOrCopyProfileLink({
      url: shareUrl,
      displayName: data.displayName,
    });
    if (res.ok) {
      if (res.method === 'clipboard') {
        setCopyConfirmed(true);
      }
      setShareActionFeedback(res.message);
    } else if (res.message) {
      setShareActionFeedback(res.message);
    }
  };

  const handleCopyProfileLink = async () => {
    if (!shareUrl) return;
    const res = await shareOrCopyProfileLink({
      url: shareUrl,
      displayName: data.displayName,
      preferCopyOnly: true,
    });
    if (res.ok) {
      setCopyConfirmed(true);
      setShareActionFeedback('Lien copié');
    } else {
      setShareActionFeedback(res.message || 'Copie impossible');
    }
  };

  const handleOpenPublicProfile = () => {
    if (!profilePath || typeof window === 'undefined') return;
    setIsShareSheetOpen(false);
    window.history.pushState({}, '', profilePath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleOpenScanner = () => {
    setIsShareSheetOpen(false);
    if (onOpenQrScanner) {
      onOpenQrScanner();
    } else {
      setActionFeedback('Scanner QR indisponible depuis cette vue.');
    }
  };

  const scrollToTabsAndSelect = (tab: ProviderProfileTab) => {
    setActiveTab(tab);
    setInfoSheet(null);
    if (typeof window !== 'undefined' && tabsAnchorRef.current) {
      tabsAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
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

  const formattedJoinDate = (() => {
    if (!data.createdAt) return null;
    const d = new Date(data.createdAt);
    if (Number.isNaN(d.getTime())) return null;
    try {
      return d.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return null;
    }
  })();

  return (
    <section
      aria-label={`Profil professionnel de ${data.displayName}`}
      className="w-full bg-[#FFFFFF] dark:bg-[#151515] font-['Figtree',system-ui,sans-serif] text-[15px] font-medium leading-[1.4] text-[#171514] dark:text-[#FFFFFF]"
    >
      {/* 1. Couverture plein bord (ratio 2.2), unique bouton crayon rond 44 px en haut à droite */}
      <div className="relative aspect-[2.2] max-h-[280px] w-full overflow-hidden rounded-none bg-[#171514]">
        {data.cover.signedUrl && !coverImgError ? (
          <img
            src={data.cover.signedUrl}
            alt={`Bannière de ${data.displayName}`}
            onError={() => setCoverImgError(true)}
            className="block h-full w-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="relative h-full w-full bg-gradient-to-br from-[#171514] via-[#261E17] to-[#3B210B]"
          >
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 30%, #f5780a 0%, transparent 45%), radial-gradient(circle at 82% 20%, #f5780a 0%, transparent 38%)',
              }}
            />
          </div>
        )}

        {data.isOwner ? (
          <>
            <button
              type="button"
              onClick={() => setIsProfileMenuOpen(true)}
              data-testid="provider-profile-menu-btn"
              aria-label="Menu du profil"
              title="Menu du profil"
              className="absolute top-[14px] left-[14px] z-20 grid h-[44px] w-[44px] cursor-pointer place-items-center rounded-full bg-[#FFFFFF] text-[#171514] shadow-sm transition-transform active:scale-95 hover:bg-[#f6f2ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a] dark:bg-[#1C1A19] dark:text-[#FFFFFF] dark:hover:bg-[#2A2623]"
            >
              <Menu className="h-[20px] w-[20px]" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleOpenEdit}
              aria-label="Modifier le profil"
              title="Modifier le profil"
              className="absolute top-[14px] right-[14px] z-20 grid h-[44px] w-[44px] cursor-pointer place-items-center rounded-full bg-[#FFFFFF] text-[#171514] shadow-sm transition-transform active:scale-95 hover:bg-[#f6f2ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a] dark:bg-[#1C1A19] dark:text-[#FFFFFF] dark:hover:bg-[#2A2623]"
            >
              <Pencil className="h-[20px] w-[20px]" strokeWidth={1.6} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      {/* Contenu principal sans cartes ni fonds derrière les informations */}
      <div className="mx-auto w-full max-w-[560px] px-4 pb-[96px]">
        {/* 2. Avatar rond 108 px avec anneau orange #f5780a et liseré blanc intérieur */}
        <div className="relative z-10 mx-auto -mt-[54px] mb-2 box-border h-[108px] w-[108px] rounded-full border-[3px] border-[#f5780a] bg-[#FFFFFF] p-[3px] dark:bg-[#151515]">
          <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#171514] text-[30px] font-extrabold text-[#FFFFFF]">
            {data.avatarUrl && !avatarImgError ? (
              <img
                src={data.avatarUrl}
                alt={`Photo de profil de ${data.displayName}`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarImgError(true)}
                className="block h-full w-full object-cover"
              />
            ) : (
              <span>{data.initials}</span>
            )}
          </div>
        </div>

        {/* 3. Nom centré 26 px + badge bleu vérifié UNIQUEMENT si compte vérifié */}
        <h1 className="m-0 text-center text-[26px] font-extrabold leading-[1.2] tracking-[-0.4px] text-[#171514] dark:text-[#FFFFFF]">
          <span>{data.displayName}</span>
          {data.isVerified ? <ScallopedVerifiedBadge /> : null}
        </h1>

        {tradeAndExperienceLine ? (
          <p className="mt-1 text-center text-[14px] font-medium text-[#574f48] dark:text-[#C8BEB5]">
            {tradeAndExperienceLine}
          </p>
        ) : null}

        {/* 4. Zone & Ancienneté : liens texte nus (zéro pastille/carte), icônes orange #d96500 */}
        {data.locationLabel || data.seniorityLabel ? (
          <div className="mt-[6px] mb-[20px] flex flex-wrap items-center justify-center gap-x-[18px] gap-y-1">
            {data.locationLabel ? (
              <button
                type="button"
                onClick={() => setInfoSheet('zone')}
                className="inline-flex cursor-pointer items-center gap-[6px] bg-transparent py-[6px] text-[14px] font-medium text-[#766c64] transition-transform active:scale-95 hover:text-[#171514] dark:text-[#A89F96] dark:hover:text-[#FFFFFF]"
              >
                <MapPin
                  className="h-[17px] w-[17px] shrink-0 text-[#d96500]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span>{data.locationLabel}</span>
              </button>
            ) : null}

            {data.seniorityLabel ? (
              <button
                type="button"
                onClick={() => setInfoSheet('seniority')}
                className="inline-flex cursor-pointer items-center gap-[6px] bg-transparent py-[6px] text-[14px] font-medium text-[#766c64] transition-transform active:scale-95 hover:text-[#171514] dark:text-[#A89F96] dark:hover:text-[#FFFFFF]"
              >
                <Calendar
                  className="h-[17px] w-[17px] shrink-0 text-[#d96500]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span>{data.seniorityLabel}</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mb-[20px]" />
        )}

        {/* 5. Statistiques 3 colonnes sans fond ni icône, séparées par un trait fin #eee8e2 */}
        <div className="grid w-full grid-cols-3 gap-0">
          <button
            type="button"
            onClick={() => setInfoSheet('followers')}
            className="flex cursor-pointer flex-col items-center rounded-none bg-transparent p-[4px] transition-transform focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a] active:scale-95"
          >
            <b className="text-[26px] font-extrabold leading-tight tabular-nums text-[#171514] dark:text-[#FFFFFF]">
              {subscriberStatText}
            </b>
            <small className="text-[13px] font-medium text-[#766c64] dark:text-[#A89F96]">
              Abonnés
            </small>
          </button>

          <button
            type="button"
            onClick={() => setInfoSheet('likes')}
            className="flex cursor-pointer flex-col items-center rounded-none border-l border-[#eee8e2] bg-transparent p-[4px] transition-transform focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a] active:scale-95 dark:border-[#2E2925]"
          >
            <b className="text-[26px] font-extrabold leading-tight tabular-nums text-[#171514] dark:text-[#FFFFFF]">
              {likesStatText}
            </b>
            <small className="text-[13px] font-medium text-[#766c64] dark:text-[#A89F96]">
              J’aime
            </small>
          </button>

          <button
            type="button"
            onClick={() => scrollToTabsAndSelect('reviews')}
            className="flex cursor-pointer flex-col items-center rounded-none border-l border-[#eee8e2] bg-transparent p-[4px] transition-transform focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a] active:scale-95 dark:border-[#2E2925]"
          >
            <b className="text-[26px] font-extrabold leading-tight tabular-nums text-[#171514] dark:text-[#FFFFFF]">
              {noteStatText}
            </b>
            <small className="text-[13px] font-medium text-[#766c64] dark:text-[#A89F96]">
              Note
            </small>
          </button>
        </div>

        {/* Bio discrète et nue */}
        {data.bio ? (
          <p className="mx-auto mt-5 max-w-[440px] text-center text-[14px] leading-relaxed text-[#574f48] dark:text-[#C8BEB5]">
            {data.bio}
          </p>
        ) : null}

        {/* 6. Ligne « Mon lien et QR code » (propriétaire uniquement), entre deux traits fins #eee8e2 */}
        {data.isOwner ? (
          <button
            type="button"
            onClick={handleOpenShareSheet}
            aria-label="Mon lien et QR code"
            className="mt-[22px] flex w-full cursor-pointer items-center gap-[14px] rounded-none border-y border-[#eee8e2] bg-transparent px-[2px] py-[18px] text-left text-[#171514] transition-colors active:bg-[#f6f2ee] dark:border-[#2E2925] dark:text-[#FFFFFF] dark:active:bg-[#221F1D]"
          >
            <QrCode
              className="h-[28px] w-[28px] shrink-0 text-[#e96a00]"
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 font-extrabold">
              Mon lien et QR code
              <small className="block text-[13px] font-medium text-[#766c64] dark:text-[#A89F96]">
                Partager, copier ou scanner
              </small>
            </span>
            <span
              aria-hidden="true"
              className="shrink-0 text-[22px] leading-none text-[#766c64] dark:text-[#A89F96]"
            >
              ›
            </span>
          </button>
        ) : null}

        {/* Actions visiteur uniquement */}
        {!data.isOwner &&
        (viewerUserId !== data.providerId || onStartChat || onRequestMission) ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {viewerUserId !== data.providerId ? (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                disabled={isTogglingFollow}
                aria-pressed={data.subscription.isFollowing}
                className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 text-[14px] font-bold transition-transform active:scale-95 disabled:opacity-60 ${
                  data.subscription.isFollowing
                    ? 'border border-[#f5780a] bg-transparent text-[#f5780a]'
                    : 'bg-[#f5780a] text-[#FFFFFF] hover:bg-[#e06a00]'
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
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#f5780a] px-5 py-2 text-[14px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#e06a00]"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span>Demander un devis</span>
              </button>
            ) : null}

            {onStartChat ? (
              <button
                type="button"
                onClick={onStartChat}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#171514] px-5 py-2 text-[14px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#2A2623] dark:bg-[#2A2623]"
              >
                <MessageCircle className="h-4 w-4 text-[#f5780a]" aria-hidden="true" />
                <span>Contacter</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {actionFeedback ? (
          <p
            role="status"
            className="mt-4 text-center text-[13px] font-semibold text-[#e96a00]"
          >
            {actionFeedback}
          </p>
        ) : null}

        {/* 7. Onglets nus avec fin séparateur inférieur #eee8e2 et trait actif orange #f5780a */}
        <nav
          ref={tabsAnchorRef}
          role="tablist"
          aria-label="Sections du profil professionnel"
          className="mt-[8px] flex gap-0 border-b border-[#eee8e2] dark:border-[#2E2925]"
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
                className={`flex-1 cursor-pointer rounded-none border-b-2 bg-transparent py-[14px] text-[14px] font-bold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'border-[#f5780a] text-[#171514] dark:text-[#FFFFFF]'
                    : 'border-transparent text-[#8a817a] hover:text-[#171514] dark:text-[#8E847C] dark:hover:text-[#FFFFFF]'
                }`}
              >
                {tab.label}
                {tab.count > 0 ? ` ${tab.count}` : ''}
              </button>
            );
          })}
        </nav>

        {/* 8. Contenu des onglets sans cartes */}
        <div className={activeTab === 'publications' && data.publications.length > 0 ? 'pt-0.5' : ''}>
          {activeTab === 'publications' ? (
            data.publications.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-12 text-center">
                <Film
                  className="mb-3 h-6 w-6 text-[#8a817a]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <p className="text-[15px] font-bold text-[#171514] dark:text-[#FFFFFF]">
                  Aucune publication pour le moment
                </p>
                <p className="mt-1.5 max-w-xs text-[13px] text-[#766c64] dark:text-[#A89F96]">
                  {data.isOwner
                    ? 'Publiez vos photos et vidéos de réalisations pour enrichir votre profil professionnel.'
                    : 'Ce prestataire n’a pas encore publié de réalisation visible.'}
                </p>
                {data.isOwner && onOpenRealisationsUpload ? (
                  <button
                    type="button"
                    onClick={onOpenRealisationsUpload}
                    className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#f5780a] px-6 py-2.5 text-[14px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#e06a00]"
                  >
                    <span>Publier une réalisation</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="-mx-4 grid grid-cols-3 gap-[2px] bg-[#FFFFFF] sm:mx-0 dark:bg-[#151515]">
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
                      className="group relative aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-none bg-[#f6f2ee] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#f5780a] dark:bg-[#24211E]"
                    >
                      {item.isUnavailable || !item.signedUrl ? (
                        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[#766c64] dark:text-[#A89F96]">
                          <AlertCircle className="mb-1 h-4 w-4" aria-hidden="true" />
                          <span className="text-[11px] font-medium">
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
                          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#171514]/65 text-[#FFFFFF]"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </span>
                      ) : null}

                      {showOwnerModBadge ? (
                        <span
                          className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.moderationStatus === 'rejected'
                              ? 'bg-[#B42318] text-[#FFFFFF]'
                              : 'bg-[#f5780a] text-[#FFFFFF]'
                          }`}
                        >
                          {!item.isVisible && item.moderationStatus === 'approved'
                            ? 'Masquée'
                            : modMeta.label}
                        </span>
                      ) : null}

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-[#171514]/80 via-[#171514]/30 to-transparent px-2 pt-5 pb-1.5 text-[11px] font-bold tabular-nums text-[#FFFFFF]"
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
            <div className="py-5">
              {priceSummaryLabel || data.serviceAreas.length > 0 ? (
                <div className="mb-4 flex flex-wrap gap-x-8 gap-y-3 border-b border-[#eee8e2] pb-4 dark:border-[#2E2925]">
                  {priceSummaryLabel ? (
                    <div>
                      <p className="text-[12px] font-medium text-[#766c64] dark:text-[#A89F96]">
                        Tarifs indicatifs
                      </p>
                      <p className="mt-0.5 text-[15px] font-extrabold text-[#d96500]">
                        {priceSummaryLabel}
                      </p>
                    </div>
                  ) : null}
                  {data.serviceAreas.length > 0 ? (
                    <div>
                      <p className="text-[12px] font-medium text-[#766c64] dark:text-[#A89F96]">
                        Zones d’intervention
                      </p>
                      <p className="mt-0.5 text-[15px] font-medium text-[#171514] dark:text-[#FFFFFF]">
                        {data.serviceAreas.join(', ')}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {data.services.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-10 text-center">
                  <Briefcase
                    className="mb-3 h-6 w-6 text-[#8a817a]"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <p className="text-[15px] font-bold text-[#171514] dark:text-[#FFFFFF]">
                    Aucune prestation publiée
                  </p>
                  {data.isOwner && onOpenServicesManager ? (
                    <button
                      type="button"
                      onClick={onOpenServicesManager}
                      className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center rounded-full bg-[#f5780a] px-6 py-2 text-[14px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#e06a00]"
                    >
                      Gérer mes prestations
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="divide-y divide-[#eee8e2] dark:divide-[#2E2925]">
                  {data.services.map((svc) => (
                    <div key={svc.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold text-[#171514] dark:text-[#FFFFFF]">
                            {svc.title || svc.categoryName}
                          </p>
                          {svc.categoryName ? (
                            <p className="mt-0.5 text-[12px] font-semibold text-[#d96500]">
                              {svc.categoryName}
                            </p>
                          ) : null}
                        </div>
                        <span className="shrink-0 text-[14px] font-bold tabular-nums text-[#171514] dark:text-[#FFFFFF]">
                          {svc.priceLabel}
                        </span>
                      </div>
                      {svc.description ? (
                        <p className="mt-1.5 text-[14px] leading-relaxed text-[#766c64] dark:text-[#A89F96]">
                          {svc.description}
                        </p>
                      ) : null}
                    </div>
                  ))}
                  {data.isOwner && onOpenServicesManager ? (
                    <div className="pt-4 text-center">
                      <button
                        type="button"
                        onClick={onOpenServicesManager}
                        className="inline-flex min-h-[40px] cursor-pointer items-center rounded-full bg-[#f6f2ee] px-5 py-2 text-[13px] font-bold text-[#171514] transition-transform active:scale-95 dark:bg-[#2A2623] dark:text-[#FFFFFF]"
                      >
                        Gérer mes prestations
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === 'reviews' ? (
            <div className="py-5">
              {data.reviews.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-10 text-center">
                  <Star
                    className="mb-3 h-6 w-6 text-[#8a817a]"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <p className="text-[15px] font-bold text-[#171514] dark:text-[#FFFFFF]">
                    Aucun avis pour le moment
                  </p>
                  <p className="mt-1.5 max-w-xs text-[13px] text-[#766c64] dark:text-[#A89F96]">
                    Les avis vérifiés des clients apparaîtront ici après leurs missions.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#eee8e2] dark:divide-[#2E2925]">
                  {data.reviews.map((rev) => (
                    <div key={rev.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold tabular-nums">
                          <Star
                            className="h-3.5 w-3.5 fill-[#f5780a] text-[#f5780a]"
                            aria-hidden="true"
                          />
                          <span>{rev.rating.toFixed(1)}</span>
                          {rev.isVerifiedService ? (
                            <span className="text-[12px] font-medium text-[#766c64] dark:text-[#A89F96]">
                              · Mission vérifiée
                            </span>
                          ) : null}
                        </span>
                        {rev.dateLabel ? (
                          <span className="text-[12px] text-[#766c64] dark:text-[#A89F96]">
                            {rev.dateLabel}
                          </span>
                        ) : null}
                      </div>
                      {rev.comment ? (
                        <p className="mt-1.5 text-[14px] leading-relaxed text-[#574f48] dark:text-[#C8BEB5]">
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
      </div>

      {/* Feuille modale : Mon lien et QR code */}
      {isShareSheetOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Mon lien et QR code"
              className="fixed inset-0 z-[100] flex items-end justify-center bg-[#171514]/60 font-['Figtree',system-ui,sans-serif]"
              onClick={() => setIsShareSheetOpen(false)}
            >
              <div
                className="w-full max-w-[430px] rounded-t-[30px] bg-[#FFFFFF] px-[20px] pt-[22px] pb-[calc(28px+env(safe-area-inset-bottom,0px))] text-center shadow-2xl dark:bg-[#1C1A19]"
                onClick={(e) => e.stopPropagation()}
              >
            <div className="mx-auto mb-[12px] grid h-[170px] w-[170px] place-items-center overflow-hidden rounded-[24px] border-2 border-dashed border-[#f5780a] bg-[#FFFFFF] p-2.5 text-[#766c64]">
              {isLoadingShareLink ? (
                <Loader2 className="h-7 w-7 animate-spin text-[#f5780a]" aria-label="Chargement du QR code" />
              ) : qrMatrix ? (
                <svg
                  role="img"
                  aria-label={`QR code SUNGA de ${data.displayName}`}
                  viewBox={`0 0 ${qrMatrix.totalModules} ${qrMatrix.totalModules}`}
                  className="h-full w-full"
                  shapeRendering="crispEdges"
                >
                  <rect
                    x={0}
                    y={0}
                    width={qrMatrix.totalModules}
                    height={qrMatrix.totalModules}
                    fill="#FFFFFF"
                  />
                  <path d={qrMatrix.pathData} fill="#171514" />
                </svg>
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-2 text-[12px] font-medium leading-snug text-[#766c64]">
                  <QrCode className="h-8 w-8 text-[#f5780a]/70" strokeWidth={1.5} aria-hidden="true" />
                  <span>QR code indisponible</span>
                </div>
              )}
            </div>

            {shareUrl ? (
              <div className="mb-2 break-all text-[13px] text-[#766c64] dark:text-[#A89F96]">
                {shareUrl}
              </div>
            ) : (
              <div className="mb-2 text-[13px] leading-snug text-[#766c64] dark:text-[#A89F96]">
                {isLoadingShareLink
                  ? 'Chargement du lien…'
                  : shareLoadError || 'Lien public indisponible'}
              </div>
            )}

            {shareActionFeedback ? (
              <p
                role="status"
                className="mb-1 text-[13px] font-semibold text-[#e96a00]"
              >
                {shareActionFeedback}
              </p>
            ) : null}

            <button
              type="button"
              disabled={!shareUrl}
              onClick={() => void handleShareProfile()}
              className="mt-[8px] w-full cursor-pointer rounded-full bg-[#f5780a] p-[14px] text-[15px] font-bold text-[#FFFFFF] transition-transform active:scale-95 hover:bg-[#e06a00] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Partager mon profil
            </button>

            <button
              type="button"
              disabled={!shareUrl}
              onClick={() => void handleCopyProfileLink()}
              className="mt-[8px] w-full cursor-pointer rounded-full bg-[#f6f2ee] p-[14px] text-[15px] font-bold text-[#171514] transition-transform active:scale-95 hover:bg-[#eee8e2] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2A2623] dark:text-[#FFFFFF] dark:hover:bg-[#35302C]"
            >
              {copyConfirmed ? 'Lien copié' : 'Copier le lien'}
            </button>

            <button
              type="button"
              disabled={!profilePath}
              onClick={handleOpenPublicProfile}
              className="mt-[8px] w-full cursor-pointer rounded-full bg-[#f6f2ee] p-[14px] text-[15px] font-bold text-[#171514] transition-transform active:scale-95 hover:bg-[#eee8e2] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2A2623] dark:text-[#FFFFFF] dark:hover:bg-[#35302C]"
            >
              Ouvrir
            </button>

            <button
              type="button"
              onClick={handleOpenScanner}
              className="mt-[8px] w-full cursor-pointer rounded-full bg-[#f6f2ee] p-[14px] text-[15px] font-bold text-[#171514] transition-transform active:scale-95 hover:bg-[#eee8e2] dark:bg-[#2A2623] dark:text-[#FFFFFF] dark:hover:bg-[#35302C]"
            >
              Scanner un QR
            </button>

            {onOpenMyQr ? (
              <button
                type="button"
                onClick={() => {
                  setIsShareSheetOpen(false);
                  onOpenMyQr();
                }}
                className="mt-[8px] w-full cursor-pointer rounded-full bg-transparent py-[10px] text-[13px] font-bold text-[#d96500] transition-transform active:scale-95"
              >
                Afficher en plein écran / Télécharger
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setIsShareSheetOpen(false)}
              className="mt-[4px] w-full cursor-pointer rounded-full bg-transparent p-[12px] text-[15px] font-bold text-[#766c64] transition-transform active:scale-95 dark:text-[#A89F96]"
            >
              Fermer
            </button>
          </div>
        </div>,
            document.body,
          )
        : null}

      {/* Feuille d’information légère (Zone, Ancienneté, Abonnés, J’aime) */}
      {infoSheet && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Détails du profil"
              className="fixed inset-0 z-[100] flex items-end justify-center bg-[#171514]/60 font-['Figtree',system-ui,sans-serif]"
              onClick={() => setInfoSheet(null)}
            >
              <div
                className="w-full max-w-[430px] rounded-t-[30px] bg-[#FFFFFF] px-[22px] pt-[24px] pb-[calc(28px+env(safe-area-inset-bottom,0px))] text-center shadow-2xl dark:bg-[#1C1A19]"
                onClick={(e) => e.stopPropagation()}
              >
            {infoSheet === 'zone' ? (
              <>
                <MapPin className="mx-auto mb-2 h-6 w-6 text-[#d96500]" strokeWidth={1.6} aria-hidden="true" />
                <h2 className="text-[19px] font-extrabold text-[#171514] dark:text-[#FFFFFF]">
                  Zone d’intervention
                </h2>
                <p className="mt-2 text-[15px] font-medium text-[#574f48] dark:text-[#C8BEB5]">
                  {data.locationLabel || 'Non renseignée'}
                </p>
                {data.serviceAreas.length > 0 ? (
                  <p className="mt-2 border-t border-[#eee8e2] pt-3 text-[13px] text-[#766c64] dark:border-[#2E2925] dark:text-[#A89F96]">
                    Communes couvertes : {data.serviceAreas.join(', ')}
                  </p>
                ) : null}
                {priceSummaryLabel ? (
                  <p className="mt-2 text-[13px] font-semibold text-[#d96500]">
                    Tarifs indicatifs : {priceSummaryLabel}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => scrollToTabsAndSelect('services')}
                  className="mt-5 w-full cursor-pointer rounded-full bg-[#f5780a] p-[14px] text-[15px] font-bold text-[#FFFFFF] transition-transform active:scale-95"
                >
                  Voir les prestations
                </button>
              </>
            ) : null}

            {infoSheet === 'seniority' ? (
              <>
                <Calendar className="mx-auto mb-2 h-6 w-6 text-[#d96500]" strokeWidth={1.6} aria-hidden="true" />
                <h2 className="text-[19px] font-extrabold text-[#171514] dark:text-[#FFFFFF]">
                  Ancienneté
                </h2>
                <p className="mt-2 text-[15px] font-medium text-[#574f48] dark:text-[#C8BEB5]">
                  {data.seniorityLabel || 'Non renseignée'}
                </p>
                {formattedJoinDate ? (
                  <p className="mt-1 text-[13px] text-[#766c64] dark:text-[#A89F96]">
                    Inscrit le {formattedJoinDate}
                  </p>
                ) : null}
                {data.yearsExperienceLabel ? (
                  <p className="mt-2 border-t border-[#eee8e2] pt-3 text-[13px] text-[#766c64] dark:border-[#2E2925] dark:text-[#A89F96]">
                    Expérience déclarée : {data.yearsExperienceLabel}
                  </p>
                ) : null}
                <p className="mt-1.5 text-[13px] text-[#766c64] dark:text-[#A89F96]">
                  Statut du compte : {data.isVerified ? 'Vérifié' : 'Non vérifié'}
                </p>
              </>
            ) : null}

            {infoSheet === 'followers' ? (
              <>
                <b className="block text-[34px] font-extrabold leading-none tabular-nums text-[#171514] dark:text-[#FFFFFF]">
                  {subscriberStatText}
                </b>
                <h2 className="mt-1 text-[17px] font-extrabold text-[#171514] dark:text-[#FFFFFF]">
                  Abonnés
                </h2>
                <p className="mt-2 text-[14px] text-[#766c64] dark:text-[#A89F96]">
                  {data.subscription.status === 'ready'
                    ? 'Nombre total de comptes SUNGA abonnés à ce profil professionnel.'
                    : 'Le compteur d’abonnés est momentanément indisponible.'}
                </p>
                {!data.isOwner && viewerUserId !== data.providerId ? (
                  <button
                    type="button"
                    disabled={isTogglingFollow}
                    onClick={() => {
                      setInfoSheet(null);
                      void handleToggleFollow();
                    }}
                    className="mt-5 w-full cursor-pointer rounded-full bg-[#f5780a] p-[14px] text-[15px] font-bold text-[#FFFFFF] transition-transform active:scale-95 disabled:opacity-50"
                  >
                    {data.subscription.isFollowing ? 'Se désabonner' : 'S’abonner'}
                  </button>
                ) : null}
              </>
            ) : null}

            {infoSheet === 'likes' ? (
              <>
                <b className="block text-[34px] font-extrabold leading-none tabular-nums text-[#171514] dark:text-[#FFFFFF]">
                  {likesStatText}
                </b>
                <h2 className="mt-1 text-[17px] font-extrabold text-[#171514] dark:text-[#FFFFFF]">
                  J’aime reçus
                </h2>
                <p className="mt-2 text-[14px] text-[#766c64] dark:text-[#A89F96]">
                  Cumul des mentions J’aime sur les {data.publications.length}{' '}
                  publication{data.publications.length > 1 ? 's' : ''} de ce profil.
                </p>
                <button
                  type="button"
                  onClick={() => scrollToTabsAndSelect('publications')}
                  className="mt-5 w-full cursor-pointer rounded-full bg-[#f5780a] p-[14px] text-[15px] font-bold text-[#FFFFFF] transition-transform active:scale-95"
                >
                  Voir les publications
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => setInfoSheet(null)}
              className="mt-2 w-full cursor-pointer rounded-full bg-transparent p-[12px] text-[15px] font-bold text-[#766c64] transition-transform active:scale-95 dark:text-[#A89F96]"
            >
              Fermer
            </button>
          </div>
        </div>,
            document.body,
          )
        : null}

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

      {data.isOwner && isProfileMenuOpen
        ? createPortal(
            <div
              className="sunga-backdrop-enter fixed inset-0 z-[100] flex items-end justify-center bg-[#171514]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
              onClick={() => setIsProfileMenuOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-labelledby="provider-profile-menu-title"
              data-testid="provider-profile-menu-sheet"
            >
              <div
                className="sunga-sheet-enter w-full max-w-md rounded-t-3xl border border-[#eee8e2] bg-[#FFFFFF] p-5 pb-7 text-[#171514] shadow-2xl dark:border-[#2E2925] dark:bg-[#1C1A19] dark:text-[#FFFFFF] sm:rounded-3xl sm:pb-5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#eee8e2] pb-3 dark:border-[#2E2925]">
                  <h2
                    id="provider-profile-menu-title"
                    className="text-[17px] font-extrabold tracking-[-0.2px]"
                  >
                    Menu du profil
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsProfileMenuOpen(false)}
                    aria-label="Fermer le menu"
                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#f6f2ee] text-[#171514] dark:bg-[#2A2623] dark:text-[#FFFFFF]"
                  >
                    <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>

                <nav aria-label="Options du profil prestataire" className="divide-y divide-[#eee8e2] dark:divide-[#2E2925]">
                  {onOpenSettings ? (
                    <button
                      type="button"
                      data-testid="provider-profile-menu-settings"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenSettings();
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-bold text-[#171514] transition-colors hover:text-[#f5780a] dark:text-[#FFFFFF]"
                    >
                      <Settings className="h-5 w-5 shrink-0 text-[#f5780a]" strokeWidth={1.8} aria-hidden="true" />
                      <span className="flex-1">Paramètres</span>
                    </button>
                  ) : null}

                  {onOpenServicesManager ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenServicesManager();
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-semibold text-[#171514] transition-colors hover:text-[#f5780a] dark:text-[#FFFFFF]"
                    >
                      <Briefcase className="h-5 w-5 shrink-0 text-[#766c64] dark:text-[#A89F96]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex-1">Mes prestations</span>
                    </button>
                  ) : null}

                  {onOpenMissions ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenMissions();
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-semibold text-[#171514] transition-colors hover:text-[#f5780a] dark:text-[#FFFFFF]"
                    >
                      <ClipboardList className="h-5 w-5 shrink-0 text-[#766c64] dark:text-[#A89F96]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex-1">Missions</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      handleOpenShareSheet();
                    }}
                    className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-semibold text-[#171514] transition-colors hover:text-[#f5780a] dark:text-[#FFFFFF]"
                  >
                    <QrCode className="h-5 w-5 shrink-0 text-[#766c64] dark:text-[#A89F96]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1">Mon lien et QR code</span>
                  </button>

                  {onOpenQrScanner ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenQrScanner();
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-semibold text-[#171514] transition-colors hover:text-[#f5780a] dark:text-[#FFFFFF]"
                    >
                      <QrCode className="h-5 w-5 shrink-0 text-[#766c64] dark:text-[#A89F96]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex-1">Scanner un QR code</span>
                    </button>
                  ) : null}

                  {onSignOut ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onSignOut();
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center gap-3.5 bg-transparent px-1 py-3 text-left text-[15px] font-semibold text-[#B42318] transition-opacity hover:opacity-80 dark:text-[#F97066]"
                    >
                      <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                      <span className="flex-1">Se déconnecter</span>
                    </button>
                  ) : null}
                </nav>
              </div>
            </div>,
            document.body,
          )
        : null}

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
