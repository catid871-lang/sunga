import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  Film,
  Heart,
  Layers,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { SungaFadeIn, SungaLoader } from '../SungaLoader';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import {
  DEMO_PROVIDERS,
  DemoProvider,
  UserProfileState,
} from '../../data/sungaMockData';
import { useMissions } from '../../missions/MissionContext';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';
import {
  LocalClientReview,
  ProfileEditValidationErrors,
  resolveProfileScreenState,
  validateProfileEdit,
} from '../../utils/sungaLogic';
import { S1ScreenId, WebS1CenterScreen } from './S1CenterComponents';
import { SungaOneBrand } from '../SungaOneBrand';
import { WebProfileHeader } from './WebProfileHeader';
import {
  ProfileQrCodeSubPage,
  ProfileQrScannerSubPage,
} from './WebProfileQrViews';
import { QrResolvedProfile } from '../../qr';
import {
  ClientFavoritesSubPage,
  ClientHistorySubPage,
  ClientPaymentsSubPage,
  ClientReviewsSubPage,
  PersonalInfoSubPage,
  ProfileSubPageId,
  ProProfileSubPage,
  ProviderActivitySubPage,
  ProviderServicesSubPage,
  ProviderVerificationSubPage,
} from './WebProfileSubpages';

interface WebProfileScreenProps {
  profile: UserProfileState;
  allowRoleSwitch?: boolean;
  isLoading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  onUpdateProfile: (next: UserProfileState) => void;
  onSignOutToLogin: () => void;
  onNavigateToLogin?: () => void;
  onNavigateToRegister?: () => void;
  onOpenMissions?: (role?: 'client' | 'provider') => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onOpenProviderWorkspace?: () => void;
  onOpenRealisations?: () => void;
  pendingMissionsCount?: number;
  favoriteProviderIds?: readonly string[];
  onToggleFavoriteProvider?: (providerId: string) => void;
  onSelectProvider?: (provider: DemoProvider) => void;
  onExploreSearch?: () => void;
  clientReviews?: readonly LocalClientReview[];
  onAddClientReview?: (input: {
    missionId: string;
    providerId: string;
    providerName: string;
    providerProfession: string;
    rating: number;
    comment: string;
  }) => { error?: string };
  onStartDirectChatFromQr?: (resolved: QrResolvedProfile) => Promise<{
    success: boolean;
    error?: string;
  }>;
}

interface ProfileNavRowProps {
  icon?: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  customIcon?: React.ReactNode;
  iconAccent?: boolean;
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeOrange?: boolean;
  onClick: () => void;
}

const ProfileNavRow: React.FC<ProfileNavRowProps> = ({
  icon: Icon,
  customIcon,
  iconAccent = false,
  title,
  subtitle,
  badgeText,
  badgeOrange = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
  >
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {customIcon ? (
        <div className="shrink-0">{customIcon}</div>
      ) : Icon ? (
        <Icon
          className={`h-5 w-5 shrink-0 ${
            iconAccent ? 'text-[#FF7A00]' : 'text-[#151515] dark:text-[#FFFFFF]'
          }`}
          aria-hidden={true}
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
          {title}
        </p>
        {subtitle ? (
          <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>

    <div className="flex shrink-0 items-center gap-2">
      {badgeText ? (
        <span
          className={
            badgeOrange
              ? 'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF7A00] px-1.5 text-[0.75rem] font-bold leading-none text-[#FFFFFF]'
              : 'text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]'
          }
        >
          {badgeText}
        </span>
      ) : null}
      <ChevronRight
        className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3]"
        aria-hidden="true"
      />
    </div>
  </button>
);

export const WebProfileScreen: React.FC<WebProfileScreenProps> = ({
  profile,
  allowRoleSwitch = false,
  isLoading = false,
  loadError = null,
  onRetryLoad,
  onUpdateProfile,
  onSignOutToLogin,
  onNavigateToLogin,
  onNavigateToRegister,
  onOpenMissions,
  onOpenMissionDetail,
  onOpenProviderWorkspace,
  onOpenRealisations,
  pendingMissionsCount = 0,
  favoriteProviderIds = [],
  onToggleFavoriteProvider,
  onSelectProvider,
  onExploreSearch,
  clientReviews = [],
  onAddClientReview,
  onStartDirectChatFromQr,
}) => {
  const { missions } = useMissions();
  const [activeSubPage, setActiveSubPage] = useState<ProfileSubPageId | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showS1Center, setShowS1Center] = useState(false);
  const [s1InitialScreen, setS1InitialScreen] = useState<S1ScreenId>('apercu_home');

  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [isPublishingOpen, setIsPublishingOpen] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubCategory, setPubCategory] = useState(
    profile.providerDetails.mainProfession || 'Plomberie',
  );
  const [pubDescription, setPubDescription] = useState('');
  const [pubPrice, setPubPrice] = useState('');
  const [pubCommune, setPubCommune] = useState(profile.commune || 'Gombe');
  const [pubError, setPubError] = useState<string | null>(null);

  const screenState = resolveProfileScreenState({
    isLoading,
    loadError,
    profile,
  });

  useEffect(() => {
    if (screenState === 'visitor' || screenState === 'client') {
      if (
        activeSubPage === 'pro_profile' ||
        activeSubPage === 'verification' ||
        activeSubPage === 'activity' ||
        activeSubPage === 'services'
      ) {
        setActiveSubPage(null);
      }
    } else if (screenState === 'provider') {
      if (
        activeSubPage === 'favorites' ||
        activeSubPage === 'reviews' ||
        activeSubPage === 'history' ||
        activeSubPage === 'payments'
      ) {
        setActiveSubPage(null);
      }
    }
  }, [activeSubPage, screenState]);

  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEditing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditing]);

  const openEditor = () => {
    setDraft(profile);
    setErrors({});
    setIsEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const safeDraft: UserProfileState = allowRoleSwitch
      ? draft
      : { ...draft, accountType: profile.accountType };
    const check = validateProfileEdit(safeDraft);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    onUpdateProfile(safeDraft);
    setIsEditing(false);
    setSavedBanner('Profil mis à jour.');
  };

  const handlePublishService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubTitle.trim() || !pubDescription.trim() || !pubPrice.trim()) {
      setPubError('Veuillez renseigner le titre, la description et le tarif.');
      return;
    }
    const newService = {
      id: `svc-${Date.now()}`,
      title: pubTitle.trim(),
      category: pubCategory.trim(),
      description: pubDescription.trim(),
      price: pubPrice.trim(),
      commune: pubCommune.trim(),
      date: new Date().toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    const existingServices = profile.providerDetails.publishedServices ?? [];
    onUpdateProfile({
      ...profile,
      providerDetails: {
        ...profile.providerDetails,
        publishedServices: [newService, ...existingServices],
        portfolioLabels: [newService.title, ...profile.providerDetails.portfolioLabels],
      },
    });
    setIsPublishingOpen(false);
    setPubTitle('');
    setPubDescription('');
    setPubPrice('');
    setSavedBanner(`Prestation « ${newService.title} » publiée.`);
  };

  const openS1 = (screen: S1ScreenId) => {
    setS1InitialScreen(screen);
    setShowS1Center(true);
  };

  if (screenState === 'loading') {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <SungaLoader variant="screen" label="Chargement du profil..." />
      </div>
    );
  }

  if (screenState === 'error') {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-14 text-center">
        <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
          Impossible d’afficher le profil
        </p>
        <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {loadError}
        </p>
        {onRetryLoad ? (
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        ) : null}
      </div>
    );
  }

  if (screenState === 'visitor') {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-6 pb-8">
        <WebProfileHeader profile={profile} />

        <div className="flex flex-col items-start space-y-4 pt-2">
          <p className="max-w-md text-[0.9375rem] leading-relaxed text-[#4A4A4A] dark:text-[#B5B5B5]">
            Connectez-vous ou créez un compte pour suivre vos missions, gérer vos favoris et accéder à votre espace personnel SUNGA.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNavigateToLogin ?? onSignOutToLogin}
              className="min-h-[42px] cursor-pointer rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
            >
              Se connecter
            </button>
            {onNavigateToRegister ? (
              <button
                type="button"
                onClick={onNavigateToRegister}
                className="min-h-[42px] cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 py-2 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
              >
                Créer un compte
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const isProvider = screenState === 'provider';
  const details = profile.providerDetails;
  const isVerified =
    Boolean(details.isVerifiedDemo) &&
    details.verificationBadgeStatus !== 'unverified';
  const publishedCount = details.publishedServices?.length ?? 0;

  return (
    <SungaFadeIn className="mx-auto w-full max-w-4xl space-y-4 pb-8">
      {savedBanner ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2.5 rounded-xl border border-[#FF7A00]/50 bg-[#FFF4EB] dark:bg-[#241B14] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>{savedBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            aria-label="Fermer la confirmation"
            className="cursor-pointer rounded-full p-1 hover:bg-[#FFFFFF]/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {activeSubPage === 'qr_code' ? (
        <ProfileQrCodeSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onOpenScanner={() => setActiveSubPage('qr_scanner')}
          onNavigateToLogin={onNavigateToLogin ?? onSignOutToLogin}
        />
      ) : activeSubPage === 'qr_scanner' ? (
        <ProfileQrScannerSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onOpenMyQr={() => setActiveSubPage('qr_code')}
          onStartDirectChat={
            onStartDirectChatFromQr ??
            (async () => ({
              success: false,
              error: 'Messagerie indisponible depuis cet écran.',
            }))
          }
        />
      ) : activeSubPage === 'personal_info' ? (
        <PersonalInfoSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onEdit={openEditor}
        />
      ) : activeSubPage === 'pro_profile' && isProvider ? (
        <ProProfileSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onEdit={openEditor}
          onOpenVerification={() => setActiveSubPage('verification')}
          onOpenServices={() => setActiveSubPage('services')}
        />
      ) : activeSubPage === 'favorites' && !isProvider ? (
        <ClientFavoritesSubPage
          providers={DEMO_PROVIDERS}
          favoriteIds={favoriteProviderIds}
          onBack={() => setActiveSubPage(null)}
          onRemoveFavorite={(id) => onToggleFavoriteProvider?.(id)}
          onSelectProvider={onSelectProvider}
          onExploreSearch={onExploreSearch}
        />
      ) : activeSubPage === 'reviews' && !isProvider ? (
        <ClientReviewsSubPage
          reviews={clientReviews}
          missions={missions}
          onBack={() => setActiveSubPage(null)}
          onAddReview={(input) =>
            onAddClientReview
              ? onAddClientReview(input)
              : { error: 'Action indisponible.' }
          }
        />
      ) : activeSubPage === 'history' && !isProvider ? (
        <ClientHistorySubPage
          missions={missions}
          onBack={() => setActiveSubPage(null)}
          onOpenMissionDetail={(missionId) => {
            if (onOpenMissionDetail) {
              onOpenMissionDetail(missionId);
            } else {
              onOpenMissions?.('client');
            }
          }}
        />
      ) : activeSubPage === 'payments' && !isProvider ? (
        <ClientPaymentsSubPage
          missions={missions}
          onBack={() => setActiveSubPage(null)}
          onOpenMissionDetail={(missionId) => {
            if (onOpenMissionDetail) {
              onOpenMissionDetail(missionId);
            } else {
              onOpenMissions?.('client');
            }
          }}
        />
      ) : activeSubPage === 'verification' && isProvider ? (
        <ProviderVerificationSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onOpenS1Screen={openS1}
        />
      ) : activeSubPage === 'activity' && isProvider ? (
        <ProviderActivitySubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onOpenS1Screen={openS1}
        />
      ) : activeSubPage === 'services' && isProvider ? (
        <ProviderServicesSubPage
          profile={profile}
          onBack={() => setActiveSubPage(null)}
          onOpenPublishModal={() => {
            setPubError(null);
            setIsPublishingOpen(true);
          }}
        />
      ) : (
        <>
          <WebProfileHeader
            profile={profile}
            onEditProfile={openEditor}
            onRequestSignOut={() => setShowSignOutConfirm(true)}
          />

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setActiveSubPage('qr_code')}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-4 py-2 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
            >
              <QrCode className="h-4 w-4 shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
              <span>Mon QR code</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubPage('qr_scanner')}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#FF7A00] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
            >
              <ScanLine className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Scanner un QR</span>
            </button>
          </div>

          <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
            {onOpenMissions ? (
              <ProfileNavRow
                icon={ClipboardList}
                iconAccent={true}
                title="Mes missions"
                subtitle="Demandes, devis et suivi"
                badgeText={
                  pendingMissionsCount > 0 ? String(pendingMissionsCount) : undefined
                }
                badgeOrange={true}
                onClick={() => onOpenMissions(isProvider ? 'provider' : 'client')}
              />
            ) : null}

            <ProfileNavRow
              icon={User}
              title="Informations personnelles"
              onClick={() => setActiveSubPage('personal_info')}
            />

            {!isProvider ? (
              <>
                <ProfileNavRow
                  icon={Heart}
                  title="Favoris"
                  badgeText={
                    favoriteProviderIds.length > 0
                      ? String(favoriteProviderIds.length)
                      : undefined
                  }
                  onClick={() => setActiveSubPage('favorites')}
                />
                <ProfileNavRow
                  icon={Star}
                  title="Avis"
                  badgeText={
                    clientReviews.length > 0 ? String(clientReviews.length) : undefined
                  }
                  onClick={() => setActiveSubPage('reviews')}
                />
                <ProfileNavRow
                  icon={Clock}
                  title="Historique utile"
                  onClick={() => setActiveSubPage('history')}
                />
                <ProfileNavRow
                  icon={CreditCard}
                  title="Paiements"
                  onClick={() => setActiveSubPage('payments')}
                />
              </>
            ) : (
              <ProfileNavRow
                icon={Briefcase}
                title="Profil professionnel"
                subtitle={details.mainProfession}
                onClick={() => setActiveSubPage('pro_profile')}
              />
            )}
          </div>

          {isProvider ? (
            <section className="pt-2">
              <h2 className="pb-1 text-[0.75rem] font-semibold uppercase tracking-wider text-[#6E6E6E] dark:text-[#A3A3A3]">
                Espace professionnel
              </h2>
              <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
                <ProfileNavRow
                  icon={ShieldCheck}
                  title="Vérification"
                  badgeText={isVerified ? 'Vérifié' : 'Standard'}
                  onClick={() => setActiveSubPage('verification')}
                />
                <ProfileNavRow
                  customIcon={<SungaOneBrand size="sm" variant="symbol" />}
                  title="SUNGA ONE"
                  subtitle="Visibilité & avantages"
                  onClick={() => openS1('apercu_home')}
                />
                <ProfileNavRow
                  icon={Activity}
                  title="Activité professionnelle"
                  badgeText={
                    details.promotionStatus === 'active'
                      ? 'Active'
                      : details.promotionStatus === 'expired'
                        ? 'Expirée'
                        : 'Gratuite'
                  }
                  onClick={() => setActiveSubPage('activity')}
                />
                <ProfileNavRow
                  icon={Layers}
                  title="Mes prestations"
                  badgeText={publishedCount > 0 ? String(publishedCount) : undefined}
                  onClick={() => {
                    if (onOpenProviderWorkspace) {
                      onOpenProviderWorkspace();
                    } else {
                      setActiveSubPage('services');
                    }
                  }}
                />
                {onOpenRealisations ? (
                  <ProfileNavRow
                    icon={Film}
                    iconAccent={true}
                    title="Mes réalisations"
                    subtitle="Vidéos professionnelles & statistiques"
                    onClick={onOpenRealisations}
                  />
                ) : null}
                <ProfileNavRow
                  icon={CreditCard}
                  title="Abonnement"
                  onClick={() => openS1('services_list')}
                />
              </div>
            </section>
          ) : null}
        </>
      )}

      {showS1Center ? (
        <WebS1CenterScreen
          profile={profile}
          initialScreen={s1InitialScreen}
          onClose={() => setShowS1Center(false)}
          onUpdateProfile={onUpdateProfile}
        />
      ) : null}

      {showSignOutConfirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/55 p-4"
          onClick={() => setShowSignOutConfirm(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="profile-signout-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="profile-signout-title" className="text-[1rem] font-bold">
              Se déconnecter ?
            </h2>
            <p className="mt-1.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Vous reviendrez à l’écran de connexion SUNGA.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] px-4 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutConfirm(false);
                  onSignOutToLogin();
                }}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isEditing ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setIsEditing(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-modal-title"
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
              <h2
                id="edit-profile-modal-title"
                className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                Modifier le profil
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] text-[#151515] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {allowRoleSwitch ? (
                <div>
                  <p className="mb-1.5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    Type de compte
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['client', 'provider'] as const).map((type) => {
                      const active = draft.accountType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDraft((p) => ({ ...p, accountType: type }))}
                          className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-[0.875rem] transition-colors ${
                            active
                              ? 'border-[#FF7A00] bg-[#FF7A00] font-bold text-[#FFFFFF]'
                              : 'border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#242424] font-medium text-[#151515] dark:text-[#FFFFFF]'
                          }`}
                        >
                          {active ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                          <span>{type === 'client' ? 'Client' : 'Prestataire'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <Field
                id="edit-lastName"
                label="Nom"
                value={draft.lastName}
                onChange={(lastName) => setDraft((p) => ({ ...p, lastName }))}
                error={errors.lastName}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  id="edit-middleName"
                  label="Postnom"
                  value={draft.middleName}
                  onChange={(middleName) => setDraft((p) => ({ ...p, middleName }))}
                />
                <Field
                  id="edit-firstName"
                  label="Prénom"
                  value={draft.firstName}
                  onChange={(firstName) => setDraft((p) => ({ ...p, firstName }))}
                  error={errors.firstName}
                />
              </div>
              <Field
                id="edit-phone"
                label="Téléphone (optionnel)"
                value={formatPhoneDisplay(draft.phoneDigits, 9)}
                onChange={(val) =>
                  setDraft((p) => ({
                    ...p,
                    phoneDigits: sanitizePhoneDigits(val).slice(0, 9),
                  }))
                }
                error={errors.phoneDigits}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-commune"
                    className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    Commune
                  </label>
                  <select
                    id="edit-commune"
                    value={draft.commune}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, commune: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                  >
                    {KINSHASA_COMMUNES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {errors.commune ? (
                    <p className="mt-1 text-[0.75rem] font-medium text-[#C62828]">
                      {errors.commune}
                    </p>
                  ) : null}
                </div>

                <Field
                  id="edit-quartier"
                  label="Quartier"
                  value={draft.quartier}
                  onChange={(quartier) => setDraft((p) => ({ ...p, quartier }))}
                  error={errors.quartier}
                />
              </div>

              {draft.accountType === 'provider' ? (
                <div className="space-y-3 border-t border-[#E5E5E5] dark:border-[#2E2E2E] pt-3">
                  <p className="text-[0.875rem] font-bold text-[#FF7A00]">
                    Informations Prestataire
                  </p>
                  <Field
                    id="edit-mainProfession"
                    label="Métier principal"
                    value={draft.providerDetails.mainProfession}
                    onChange={(mainProfession) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, mainProfession },
                      }))
                    }
                    error={errors.mainProfession}
                  />
                  <Field
                    id="edit-skills"
                    label="Compétences"
                    value={draft.providerDetails.skills}
                    onChange={(skills) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, skills },
                      }))
                    }
                  />
                  <Field
                    id="edit-rates"
                    label="Tarifs indicatifs"
                    value={draft.providerDetails.indicativeRates}
                    onChange={(indicativeRates) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, indicativeRates },
                      }))
                    }
                  />
                  <Field
                    id="edit-zone"
                    label="Zones d’intervention"
                    value={draft.providerDetails.interventionZone}
                    onChange={(interventionZone) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, interventionZone },
                      }))
                    }
                  />
                  <Field
                    id="edit-availability"
                    label="Disponibilité"
                    value={draft.providerDetails.availability}
                    onChange={(availability) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, availability },
                      }))
                    }
                  />
                </div>
              ) : null}

              <button
                type="submit"
                className="mt-2 min-h-[44px] w-full cursor-pointer rounded-full bg-[#FF7A00] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                Enregistrer
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {isPublishingOpen && isProvider ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/60 p-4"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="publish-modal-title"
                className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                Publier une prestation
              </h2>
              <button
                type="button"
                onClick={() => setIsPublishingOpen(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] text-[#151515] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handlePublishService} className="space-y-3">
              <div>
                <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Titre
                </label>
                <input
                  type="text"
                  placeholder="Ex: Réparation tableau électrique"
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Catégorie
                </label>
                <input
                  type="text"
                  value={pubCategory}
                  onChange={(e) => setPubCategory(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Détail du service..."
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    Tarif
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 25 000 FC"
                    value={pubPrice}
                    onChange={(e) => setPubPrice(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    Commune
                  </label>
                  <input
                    type="text"
                    value={pubCommune}
                    onChange={(e) => setPubCommune(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
              </div>

              {pubError ? (
                <p className="text-[0.8125rem] font-medium text-[#C62828]">{pubError}</p>
              ) : null}

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPublishingOpen(false)}
                  className="min-h-[42px] flex-1 cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-4 font-bold text-[#151515] dark:text-[#FFFFFF]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] flex-1 cursor-pointer rounded-full bg-[#FF7A00] px-4 font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  Publier
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </SungaFadeIn>
  );
};

const Field: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}> = ({ id, label, value, onChange, error }) => (
  <div>
    <label
      htmlFor={id}
      className="mb-1 block text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
    >
      {label}
    </label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
    />
    {error ? <p className="mt-1 text-[0.75rem] font-medium text-[#C62828]">{error}</p> : null}
  </div>
);
