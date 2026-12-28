import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Heart,
  Pencil,
  Settings,
  Star,
  Trash2,
} from 'lucide-react';
import {
  DEMO_PROVIDERS,
  DemoProvider,
  UserProfileState,
} from '../../data/sungaMockData';
import { MissionRecord } from '../../missions/missionTypes';
import { fetchPublicProviderById } from '../../services/providerService';
import {
  fetchMyPublicShareLinkWithClient,
  shareOrCopyProfileLink,
} from '../../services/publicProfileShareService';
import { updateUserProfileAvatar } from '../../services/registrationService';
import { getSupabaseClient, isSupabaseConfigured } from '../../services/supabaseClient';
import { SupabaseChatClientLike } from '../../chat/supabaseChatAdapter';
import { getFavoriteProviders, LocalClientReview } from '../../utils/sungaLogic';

export interface ClientSocialProfileViewProps {
  profile: UserProfileState;
  favoriteProviderIds: readonly string[];
  clientReviews: readonly LocalClientReview[];
  missions: readonly MissionRecord[];
  onBack?: () => void;
  onOpenSettings?: () => void;
  onEditProfile: () => void;
  onUpdateProfile: (next: UserProfileState) => void;
  onOpenMyQr: () => void;
  onOpenQrScanner: () => void;
  onSelectProvider?: (provider: DemoProvider) => void;
  onToggleFavoriteProvider?: (providerId: string) => void;
  onExploreSearch?: () => void;
  onAddClientReview?: (input: {
    missionId: string;
    providerId: string;
    providerName: string;
    providerProfession: string;
    rating: number;
    comment: string;
  }) => { error?: string };
}

type ClientTabId = 'favorites' | 'reviews';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildClientCoverStorageKey(profile: UserProfileState): string {
  const key = (profile.authUserId || profile.email || 'local').trim().toLowerCase();
  return `sunga_client_cover_v1:${key}`;
}

function readStoredCover(storageKey: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(storageKey);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

function getClientInitials(profile: UserProfileState): string {
  const parts = [profile.firstName, profile.lastName]
    .map((v) => v.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  const single = (profile.firstName || profile.lastName || profile.email || 'C').trim();
  return single.slice(0, 2).toUpperCase() || 'C';
}

function getClientFullName(profile: UserProfileState): string {
  const joined = [profile.firstName, profile.middleName, profile.lastName]
    .map((v) => v.trim())
    .filter(Boolean)
    .join(' ');
  return joined || 'Client SUNGA';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Lecture du fichier impossible.'));
      }
    };
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

const FavoriteAvatar: React.FC<{ provider: DemoProvider }> = ({ provider }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [provider.id, provider.avatarMediaUrl]);

  return (
    <div className="grid h-[48px] w-[48px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#171514] text-[15px] font-extrabold text-[#FFFFFF] dark:bg-[#2A2A2A]">
      {provider.avatarMediaUrl && !failed ? (
        <img
          src={provider.avatarMediaUrl}
          alt={provider.fullName}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{provider.initials}</span>
      )}
    </div>
  );
};

export const ClientSocialProfileView: React.FC<ClientSocialProfileViewProps> = ({
  profile,
  favoriteProviderIds,
  clientReviews,
  missions,
  onBack,
  onOpenSettings,
  onEditProfile,
  onUpdateProfile,
  onOpenMyQr,
  onOpenQrScanner,
  onSelectProvider,
  onToggleFavoriteProvider,
  onExploreSearch,
  onAddClientReview,
}) => {
  const coverStorageKey = useMemo(() => buildClientCoverStorageKey(profile), [profile]);
  const [activeTab, setActiveTab] = useState<ClientTabId>('favorites');
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(() =>
    readStoredCover(coverStorageKey),
  );
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareLoadError, setShareLoadError] = useState<string | null>(null);
  const [remoteFavorites, setRemoteFavorites] = useState<Record<string, DemoProvider>>({});

  // Review form state (only shown if completed unreviewed items exist)
  const completedUnreviewed = useMemo(
    () =>
      missions.filter(
        (m) => m.stage === 'completed' && !clientReviews.some((rev) => rev.missionId === m.id),
      ),
    [missions, clientReviews],
  );
  const [selectedReviewItemId, setSelectedReviewItemId] = useState(
    completedUnreviewed[0]?.id ?? '',
  );
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const shareSheetCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setCoverDataUrl(readStoredCover(coverStorageKey));
  }, [coverStorageKey]);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [profile.avatarPublicUrl, avatarPreviewUrl]);

  useEffect(() => {
    if (completedUnreviewed.length > 0 && !completedUnreviewed.some((m) => m.id === selectedReviewItemId)) {
      setSelectedReviewItemId(completedUnreviewed[0].id);
    }
  }, [completedUnreviewed, selectedReviewItemId]);

  // Fetch share link once for the authenticated client
  useEffect(() => {
    let active = true;
    const client = isSupabaseConfigured()
      ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
      : null;

    void fetchMyPublicShareLinkWithClient({
      client,
      currentUserId: profile.authUserId,
      isVisitor: profile.isVisitor,
    }).then((res) => {
      if (!active) return;
      if (res.ok && res.url) {
        setShareUrl(res.url);
        setShareLoadError(null);
      } else {
        setShareUrl(null);
        setShareLoadError(res.error || null);
      }
    });

    return () => {
      active = false;
    };
  }, [profile.authUserId, profile.isVisitor]);

  // Resolve real favorite providers when Supabase is active
  useEffect(() => {
    if (!isSupabaseConfigured() || favoriteProviderIds.length === 0) return;
    let cancelled = false;
    const missingUuids = favoriteProviderIds.filter(
      (id) => UUID_RE.test(id) && !remoteFavorites[id],
    );
    if (missingUuids.length === 0) return;

    void Promise.all(
      missingUuids.map(async (id) => {
        const res = await fetchPublicProviderById(id);
        return { id, provider: res.provider };
      }),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, DemoProvider> = {};
      for (const item of results) {
        if (item.provider) next[item.id] = item.provider;
      }
      if (Object.keys(next).length > 0) {
        setRemoteFavorites((prev) => ({ ...prev, ...next }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [favoriteProviderIds, remoteFavorites]);

  // Close share bottom sheet with Escape
  useEffect(() => {
    if (!isShareOpen) return;
    shareSheetCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsShareOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isShareOpen]);

  // Auto-dismiss short notices
  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const fullName = getClientFullName(profile);
  const initials = getClientInitials(profile);
  const displayedAvatarUrl = !avatarLoadFailed
    ? avatarPreviewUrl || profile.avatarPublicUrl || null
    : null;

  const resolvedFavorites = useMemo(() => {
    if (!isSupabaseConfigured()) {
      return getFavoriteProviders(DEMO_PROVIDERS, favoriteProviderIds);
    }
    return favoriteProviderIds
      .map((id) => remoteFavorites[id] ?? null)
      .filter((p): p is DemoProvider => Boolean(p));
  }, [favoriteProviderIds, remoteFavorites]);

  const unresolvedFavoriteIds = useMemo(() => {
    const resolvedSet = new Set(resolvedFavorites.map((p) => p.id));
    return favoriteProviderIds.filter((id) => !resolvedSet.has(id));
  }, [favoriteProviderIds, resolvedFavorites]);

  const validateImageFile = (file: File): string | null => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return 'Format non pris en charge. Choisissez une image JPG, PNG ou WebP.';
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return 'Image trop volumineuse (maximum 5 Mo).';
    }
    return null;
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorNotice(null);

    const validationError = validateImageFile(file);
    if (validationError) {
      setErrorNotice(validationError);
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCoverDataUrl(dataUrl);
      try {
        window.localStorage.setItem(coverStorageKey, dataUrl);
      } catch {
        // Quota localStorage atteinte : l'aperçu reste visible pour cette session.
      }
      setStatusNotice('Couverture mise à jour sur cet appareil.');
    } catch {
      setErrorNotice('Impossible de charger la photo de couverture.');
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorNotice(null);

    const validationError = validateImageFile(file);
    if (validationError) {
      setErrorNotice(validationError);
      return;
    }

    if (isSupabaseConfigured() && profile.authUserId && !profile.isVisitor) {
      setIsUploadingAvatar(true);
      try {
        const res = await updateUserProfileAvatar({
          userId: profile.authUserId,
          avatar: {
            blob: file,
            mimeType: file.type,
            sizeBytes: file.size,
          },
        });
        if (!res.success) {
          setErrorNotice(res.errorMessage || 'Impossible d’enregistrer la photo de profil.');
          return;
        }
        setAvatarPreviewUrl(res.avatarPublicUrl ?? null);
        setAvatarLoadFailed(false);
        onUpdateProfile({
          ...profile,
          avatarPath: res.avatarPath ?? profile.avatarPath,
          avatarPublicUrl: res.avatarPublicUrl ?? profile.avatarPublicUrl,
        });
        setStatusNotice('Photo de profil enregistrée.');
      } finally {
        setIsUploadingAvatar(false);
      }
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setAvatarPreviewUrl(dataUrl);
      setAvatarLoadFailed(false);
      onUpdateProfile({
        ...profile,
        avatarPublicUrl: dataUrl,
      });
      setStatusNotice('Photo de profil mise à jour.');
    } catch {
      setErrorNotice('Impossible de charger la photo de profil.');
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareUrl) {
      setErrorNotice(
        shareLoadError || 'Lien de profil indisponible pour le moment.',
      );
      setIsShareOpen(false);
      return;
    }
    const res = await shareOrCopyProfileLink({
      url: shareUrl,
      displayName: fullName,
      preferCopyOnly: true,
    });
    setIsShareOpen(false);
    if (res.ok) {
      setStatusNotice(res.message || 'Lien copié.');
    } else {
      setErrorNotice(res.message || 'Copie impossible.');
    }
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddClientReview) return;
    const target = completedUnreviewed.find((m) => m.id === selectedReviewItemId);
    if (!target) return;
    const res = onAddClientReview({
      missionId: target.id,
      providerId: target.providerId,
      providerName: target.provider.fullName,
      providerProfession: target.provider.profession ?? 'Prestataire',
      rating,
      comment,
    });
    if (res.error) {
      setReviewError(res.error);
      return;
    }
    setReviewError(null);
    setComment('');
    setRating(5);
    setStatusNotice('Avis publié.');
  };

  const favoriteCount = favoriteProviderIds.length;
  const reviewCount = clientReviews.length;

  return (
    <div className="mx-auto w-full max-w-[430px] bg-[#FFFFFF] font-['Manrope',system-ui,sans-serif] text-[14px] font-medium leading-[1.45] text-[#141414] dark:bg-[#151515] dark:text-[#FFFFFF]">
      {/* Bannière de couverture */}
      <div
        className="relative h-[180px] w-full bg-cover bg-center"
        style={{
          backgroundImage: coverDataUrl
            ? `url("${coverDataUrl}")`
            : 'linear-gradient(135deg, #3a332f, #171514)',
        }}
      >
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="absolute top-[12px] left-[12px] grid h-[36px] w-[36px] cursor-pointer place-items-center rounded-full bg-[#000000]/55 text-[#FFFFFF] backdrop-blur-xs transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a]"
          >
            <ChevronLeft className="h-[20px] w-[20px]" aria-hidden="true" />
          </button>
        ) : null}

        {onOpenSettings ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Paramètres"
            className="absolute top-[12px] right-[12px] grid h-[36px] w-[36px] cursor-pointer place-items-center rounded-full bg-[#000000]/55 text-[#FFFFFF] backdrop-blur-xs transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a]"
          >
            <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        ) : null}

        <label
          aria-label="Changer la couverture"
          className="absolute right-[12px] bottom-[12px] grid h-[36px] w-[36px] cursor-pointer place-items-center rounded-full bg-[#000000]/55 text-[#FFFFFF] backdrop-blur-xs transition-transform active:scale-95 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#f5780a]"
        >
          <Camera className="h-[17px] w-[17px]" aria-hidden="true" />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => void handleCoverChange(e)}
          />
        </label>
      </div>

      {/* Avatar chevauchant la couverture */}
      <div className="relative -mt-[59px] ml-[16px] h-[118px] w-[118px]">
        <div className="grid h-full w-full place-items-center overflow-hidden rounded-full border-[4px] border-[#FFFFFF] bg-[#f5780a] text-[34px] font-extrabold text-[#141414] dark:border-[#151515]">
          {displayedAvatarUrl ? (
            <img
              src={displayedAvatarUrl}
              alt={fullName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarLoadFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>

        <label
          aria-label={isUploadingAvatar ? 'Envoi de la photo...' : 'Changer la photo'}
          className={`absolute right-[4px] bottom-[4px] grid h-[32px] w-[32px] place-items-center rounded-full border-[2px] border-[#FFFFFF] bg-[#171514]/80 text-[#FFFFFF] transition-transform active:scale-95 dark:border-[#151515] ${
            isUploadingAvatar ? 'cursor-wait opacity-70' : 'cursor-pointer'
          } focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#f5780a]`}
        >
          <Camera className="h-[14px] w-[14px]" aria-hidden="true" />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            disabled={isUploadingAvatar}
            className="sr-only"
            onChange={(e) => void handleAvatarChange(e)}
          />
        </label>
      </div>

      {/* Identité, stats et actions */}
      <div className="px-[16px]">
        <h1 className="mt-[10px] text-[24px] leading-tight font-extrabold tracking-[-0.4px] text-[#141414] dark:text-[#FFFFFF]">
          {fullName}
        </h1>
        <p className="text-[14px] font-medium text-[#706a66] dark:text-[#A3A3A3]">
          Client · SUNGA
        </p>

        <div className="mt-[10px] mb-[14px] flex items-center gap-[18px] text-[14px] text-[#706a66] dark:text-[#A3A3A3]">
          <span>
            <b className="mr-[4px] text-[16px] font-extrabold text-[#141414] tabular-nums dark:text-[#FFFFFF]">
              {favoriteCount}
            </b>{' '}
            {favoriteCount > 1 ? 'favoris' : 'favori'}
          </span>
          <span>
            <b className="mr-[4px] text-[16px] font-extrabold text-[#141414] tabular-nums dark:text-[#FFFFFF]">
              {reviewCount}
            </b>{' '}
            avis
          </span>
        </div>

        <div className="flex gap-[8px]">
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#f5780a] px-[10px] py-[10px] text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96]"
          >
            <Pencil className="h-[15px] w-[15px]" aria-hidden="true" />
            <span>Modifier le profil</span>
          </button>

          <button
            type="button"
            onClick={() => setIsShareOpen(true)}
            className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-[10px] bg-[#efedeb] px-[10px] py-[10px] text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96] dark:bg-[#262626] dark:text-[#FFFFFF]"
          >
            Partager
          </button>
        </div>

        {statusNotice ? (
          <p
            role="status"
            className="mt-3 rounded-[10px] bg-[#FFF4EB] px-3 py-2 text-[13px] font-semibold text-[#141414] dark:bg-[#241B14] dark:text-[#FFFFFF]"
          >
            {statusNotice}
          </p>
        ) : null}

        {errorNotice ? (
          <p
            role="alert"
            className="mt-3 rounded-[10px] bg-[#FCEBEC] px-3 py-2 text-[13px] font-semibold text-[#842029]"
          >
            {errorNotice}
          </p>
        ) : null}
      </div>

      {/* Onglets collants : Favoris / Avis uniquement */}
      <div
        role="tablist"
        aria-label="Sections du profil client"
        className="sticky top-0 z-10 mt-[16px] flex border-b border-[#e8e5e2] bg-[#FFFFFF] dark:border-[#2E2E2E] dark:bg-[#151515]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'favorites'}
          onClick={() => setActiveTab('favorites')}
          className={`flex-1 cursor-pointer border-b-[3px] p-[14px] text-[14px] font-bold transition-colors ${
            activeTab === 'favorites'
              ? 'border-[#f5780a] text-[#141414] dark:text-[#FFFFFF]'
              : 'border-transparent text-[#8a847f] dark:text-[#8E8E8E]'
          }`}
        >
          Favoris
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reviews'}
          onClick={() => setActiveTab('reviews')}
          className={`flex-1 cursor-pointer border-b-[3px] p-[14px] text-[14px] font-bold transition-colors ${
            activeTab === 'reviews'
              ? 'border-[#f5780a] text-[#141414] dark:text-[#FFFFFF]'
              : 'border-transparent text-[#8a847f] dark:text-[#8E8E8E]'
          }`}
        >
          Avis
        </button>
      </div>

      {/* Contenu des onglets */}
      {activeTab === 'favorites' ? (
        <div
          role="tabpanel"
          aria-label="Favoris"
          className="min-h-[420px] animate-[fadeIn_0.25s_ease-out]"
        >
          {favoriteCount === 0 ? (
            <div className="px-[30px] py-[60px] text-center text-[#706a66] dark:text-[#A3A3A3]">
              <b className="block text-[17px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                Aucun prestataire favori
              </b>
              <p className="mt-1">
                Ajoutez vos prestataires préférés pour les retrouver ici rapidement.
              </p>
              {onExploreSearch ? (
                <button
                  type="button"
                  onClick={onExploreSearch}
                  className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-[10px] bg-[#f5780a] px-5 py-2.5 text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96]"
                >
                  Explorer
                </button>
              ) : null}
            </div>
          ) : (
            <div>
              {resolvedFavorites.map((prov) => (
                <div
                  key={prov.id}
                  className="flex items-center gap-[12px] border-b-[8px] border-[#f3f1ef] px-[16px] py-[14px] dark:border-[#1E1E1E]"
                >
                  <FavoriteAvatar provider={prov} />

                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[14px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                      {prov.fullName}
                    </b>
                    <small className="block truncate text-[13px] text-[#706a66] dark:text-[#A3A3A3]">
                      {prov.profession} · {prov.commune}
                    </small>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {onSelectProvider ? (
                      <button
                        type="button"
                        onClick={() => onSelectProvider(prov)}
                        className="cursor-pointer rounded-[10px] bg-[#efedeb] px-[12px] py-[10px] text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96] dark:bg-[#262626] dark:text-[#FFFFFF]"
                      >
                        Voir
                      </button>
                    ) : null}
                    {onToggleFavoriteProvider ? (
                      <button
                        type="button"
                        onClick={() => onToggleFavoriteProvider(prov.id)}
                        aria-label={`Retirer ${prov.fullName} des favoris`}
                        className="grid h-[38px] w-[38px] cursor-pointer place-items-center rounded-[10px] text-[#706a66] hover:bg-[#efedeb] dark:text-[#A3A3A3] dark:hover:bg-[#262626]"
                      >
                        <Trash2 className="h-[16px] w-[16px]" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}

              {unresolvedFavoriteIds.map((favId) => (
                <div
                  key={favId}
                  className="flex items-center gap-[12px] border-b-[8px] border-[#f3f1ef] px-[16px] py-[14px] dark:border-[#1E1E1E]"
                >
                  <div className="grid h-[48px] w-[48px] shrink-0 place-items-center rounded-full bg-[#171514] text-[#FFFFFF] dark:bg-[#2A2A2A]">
                    <Heart className="h-[19px] w-[19px] fill-current" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[14px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                      Prestataire favori
                    </b>
                    <small className="block truncate text-[13px] text-[#706a66] dark:text-[#A3A3A3]">
                      Retrouvez-le rapidement
                    </small>
                  </div>

                  {onToggleFavoriteProvider ? (
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteProvider(favId)}
                      aria-label="Retirer ce prestataire des favoris"
                      className="cursor-pointer rounded-[10px] bg-[#efedeb] px-[12px] py-[10px] text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96] dark:bg-[#262626] dark:text-[#FFFFFF]"
                    >
                      Retirer
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          role="tabpanel"
          aria-label="Avis"
          className="min-h-[420px] animate-[fadeIn_0.25s_ease-out]"
        >
          {completedUnreviewed.length > 0 && onAddClientReview ? (
            <form
              onSubmit={handleReviewSubmit}
              className="space-y-3 border-b-[8px] border-[#f3f1ef] px-[16px] py-[16px] dark:border-[#1E1E1E]"
            >
              <p className="text-[14px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                Laisser un avis
              </p>
              <select
                aria-label="Prestation à évaluer"
                value={selectedReviewItemId}
                onChange={(e) => setSelectedReviewItemId(e.target.value)}
                className="min-h-[40px] w-full rounded-[10px] border border-[#e8e5e2] bg-[#FFFFFF] px-3 text-[14px] text-[#141414] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                {completedUnreviewed.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.provider.fullName} — {m.title}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1" role="group" aria-label="Note">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#efedeb] dark:hover:bg-[#262626]"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        value <= rating
                          ? 'fill-[#f5780a] text-[#f5780a]'
                          : 'text-[#C4C4C4] dark:text-[#555555]'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Partagez votre appréciation..."
                className="w-full rounded-[10px] border border-[#e8e5e2] bg-[#FFFFFF] p-3 text-[14px] text-[#141414] focus:border-[#f5780a] focus:outline-none dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              />

              {reviewError ? (
                <p className="text-[13px] font-semibold text-[#C62828]">{reviewError}</p>
              ) : null}

              <button
                type="submit"
                className="inline-flex cursor-pointer items-center rounded-[10px] bg-[#f5780a] px-4 py-2.5 text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.96]"
              >
                Publier mon avis
              </button>
            </form>
          ) : null}

          {reviewCount === 0 ? (
            <div className="px-[30px] py-[60px] text-center text-[#706a66] dark:text-[#A3A3A3]">
              <b className="text-[17px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                Aucun avis pour le moment
              </b>
              <br />
              <span>Vos appréciations apparaîtront ici.</span>
            </div>
          ) : (
            <div>
              {clientReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="border-b-[8px] border-[#f3f1ef] px-[16px] py-[14px] dark:border-[#1E1E1E]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-[14px] font-extrabold text-[#141414] dark:text-[#FFFFFF]">
                      {rev.providerName}
                    </b>
                    <span className="text-[12px] text-[#706a66] dark:text-[#A3A3A3]">
                      {rev.createdAtLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] font-bold text-[#f5780a]">
                    {rev.rating}/5 · {rev.providerProfession}
                  </p>
                  <p className="mt-1 text-[14px] text-[#141414] dark:text-[#E5E5E5]">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Feuille de partage en bas */}
      {isShareOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/45"
          onClick={() => setIsShareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Partager mon profil"
            className="w-full max-w-[430px] rounded-t-[18px] bg-[#FFFFFF] p-[16px] pb-[max(16px,env(safe-area-inset-bottom))] shadow-2xl dark:bg-[#1C1C1C]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setIsShareOpen(false);
                onOpenMyQr();
              }}
              className="mt-[8px] block w-full cursor-pointer rounded-[10px] bg-[#efedeb] p-[14px] text-center text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.98] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
            >
              Mon QR code
            </button>
            <button
              type="button"
              onClick={() => {
                setIsShareOpen(false);
                onOpenQrScanner();
              }}
              className="mt-[8px] block w-full cursor-pointer rounded-[10px] bg-[#efedeb] p-[14px] text-center text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.98] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
            >
              Scanner un QR
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="mt-[8px] block w-full cursor-pointer rounded-[10px] bg-[#efedeb] p-[14px] text-center text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.98] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
            >
              Copier le lien
            </button>
            <button
              ref={shareSheetCloseRef}
              type="button"
              onClick={() => setIsShareOpen(false)}
              className="mt-[8px] block w-full cursor-pointer rounded-[10px] bg-transparent p-[14px] text-center text-[14px] font-bold text-[#141414] transition-transform active:scale-[0.98] dark:text-[#FFFFFF]"
            >
              Fermer
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
