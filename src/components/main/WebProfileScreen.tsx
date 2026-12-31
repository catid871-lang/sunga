import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  RefreshCw,
  X,
} from 'lucide-react';
import { SungaFadeIn, SungaLoader } from '../SungaLoader';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import {
  DemoProvider,
  UserProfileState,
} from '../../data/sungaMockData';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { useSungaI18n } from '../../i18n';
import { getProfileScreenExtraCopy } from '../../i18n/locales/chatSearchProfile25';
import { normalizeUserFacingError } from '../../i18n/errorNormalizer';
import { useMissions } from '../../missions/MissionContext';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';
import {
  LocalClientReview,
  ProfileEditValidationErrors,
  resolveProfileScreenState,
  validateProfileEdit,
} from '../../utils/sungaLogic';
import { S1ScreenId, WebS1CenterScreen } from './S1CenterComponents';
import { ProviderPublicProfileView } from '../profile/ProviderPublicProfileView';
import { ClientSocialProfileView } from '../profile/ClientSocialProfileView';
import { WebProfileHeader } from './WebProfileHeader';
import {
  ProfileQrCodeSubPage,
  ProfileQrScannerSubPage,
} from './WebProfileQrViews';
import { QrResolvedProfile } from '../../qr';
import {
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
  onBack?: () => void;
  onOpenSettings?: () => void;
  initialEditOpen?: boolean;
  onInitialEditConsumed?: () => void;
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
  onBack,
  onOpenSettings,
  initialEditOpen = false,
  onInitialEditConsumed,
  onOpenMissions,
  onOpenProviderWorkspace,
  onOpenRealisations,
  favoriteProviderIds = [],
  onToggleFavoriteProvider,
  onSelectProvider,
  onExploreSearch,
  clientReviews = [],
  onAddClientReview,
  onStartDirectChatFromQr,
}) => {
  const { language } = useSungaI18n();
  const px = getProfileScreenExtraCopy(language);
  const { missions } = useMissions();
  const [activeSubPage, setActiveSubPage] = useState<ProfileSubPageId | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showS1Center, setShowS1Center] = useState(false);
  const [s1InitialScreen, setS1InitialScreen] = useState<S1ScreenId>('apercu_home');

  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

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
    if (!initialEditOpen || screenState !== 'client') return;
    setDraft(profile);
    setErrors({});
    setIsEditing(true);
    onInitialEditConsumed?.();
  }, [initialEditOpen, screenState, profile, onInitialEditConsumed]);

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
    setSavedBanner(px.profileUpdated);
  };

  const openS1 = (screen: S1ScreenId) => {
    setS1InitialScreen(screen);
    setShowS1Center(true);
  };

  if (screenState === 'loading') {
    return (
      <div className="mx-auto w-full max-w-4xl">
        <SungaLoader variant="screen" label={px.loadingProfile} />
      </div>
    );
  }

  if (screenState === 'error') {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-14 text-center">
        <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
        <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
          {px.errorTitle}
        </p>
        <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {loadError ? normalizeUserFacingError(loadError, { language }).message : ''}
        </p>
        {onRetryLoad ? (
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{px.retryBtn}</span>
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
            {px.visitorDesc}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNavigateToLogin ?? onSignOutToLogin}
              className="min-h-[42px] cursor-pointer rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00]"
            >
              {px.signInBtn}
            </button>
            {onNavigateToRegister ? (
              <button
                type="button"
                onClick={onNavigateToRegister}
                className="min-h-[42px] cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 py-2 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
              >
                {px.registerBtn}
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
    (details.verificationBadgeStatus
      ? details.verificationBadgeStatus.toLowerCase() === 'verified' &&
        (!details.verificationValidUntil ||
          Date.parse(details.verificationValidUntil) > Date.now())
      : false);
  const isEdgeToEdgeProviderView = isProvider && !activeSubPage;
  const isEdgeToEdgeClientView = !isProvider && !activeSubPage;

  return (
    <SungaFadeIn
      className={
        isEdgeToEdgeProviderView || isEdgeToEdgeClientView
          ? "w-full bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif] pb-8"
          : isProvider
            ? 'mx-auto w-full max-w-4xl space-y-4 px-4 pt-3.5 pb-8 sm:px-6 sm:pt-5'
            : 'mx-auto w-full max-w-[430px] space-y-4 px-4 pt-3.5 pb-8'
      }
    >
      {savedBanner ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2.5 rounded-xl border border-[#FF7A00]/50 bg-[#FFF4EB] dark:bg-[#241B14] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF] ${
            isEdgeToEdgeProviderView
              ? 'mx-4 mt-3 sm:mx-6'
              : isEdgeToEdgeClientView
                ? 'mx-auto mt-3 max-w-[430px]'
                : ''
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>{savedBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            aria-label={px.closeBanner}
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
              error: px.messagingUnavailable,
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
          onOpenServices={() => {
            if (onOpenProviderWorkspace) {
              onOpenProviderWorkspace();
            } else {
              setActiveSubPage('services');
            }
          }}
          onOpenRealisations={onOpenRealisations}
          onProfileChanged={onRetryLoad}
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
            if (onOpenProviderWorkspace) {
              onOpenProviderWorkspace();
            }
          }}
        />
      ) : (
        <>
          {isProvider ? (
            <ProviderPublicProfileView
              mode="owner"
              providerId={profile.authUserId}
              viewerUserId={profile.authUserId}
              userProfile={profile}
              seedProfile={{
                providerId: profile.authUserId || '',
                displayName:
                  details.displayName ||
                  [profile.firstName, profile.lastName].filter(Boolean).join(' '),
                specialty: details.categoryName || details.mainProfession || null,
                commune: profile.commune,
                neighborhood: profile.quartier,
                avatarPath: profile.avatarPath,
                avatarUrl: profile.avatarPublicUrl,
                bio: details.description,
                yearsExperience: (() => {
                  const m = /\d+/.exec(details.yearsExperience || '');
                  return m ? Number.parseInt(m[0], 10) : null;
                })(),
                isVerified,
                verificationBadgeStatus: details.verificationBadgeStatus,
                minPrice: details.minPrice ?? null,
                maxPrice: details.maxPrice ?? null,
                currency: details.currency === 'USD' ? 'USD' : 'CDF',
              }}
              onOpenRealisationsUpload={onOpenRealisations}
              onOpenServicesManager={
                onOpenProviderWorkspace ?? (() => setActiveSubPage('services'))
              }
              onOpenMyQr={() => setActiveSubPage('qr_code')}
              onOpenQrScanner={() => setActiveSubPage('qr_scanner')}
              onOpenSettings={onOpenSettings}
              onOpenMissions={onOpenMissions ? () => onOpenMissions('provider') : undefined}
              onSignOut={() => setShowSignOutConfirm(true)}
              onOwnProfileChanged={onRetryLoad}
              onUpdateLocalProfile={onUpdateProfile}
              onEditOwnFallback={openEditor}
            />
          ) : (
            <ClientSocialProfileView
              profile={profile}
              favoriteProviderIds={favoriteProviderIds}
              clientReviews={clientReviews}
              missions={missions}
              onBack={onBack}
              onOpenSettings={onOpenSettings}
              onEditProfile={openEditor}
              onUpdateProfile={onUpdateProfile}
              onOpenMyQr={() => setActiveSubPage('qr_code')}
              onOpenQrScanner={() => setActiveSubPage('qr_scanner')}
              onSelectProvider={onSelectProvider}
              onToggleFavoriteProvider={onToggleFavoriteProvider}
              onExploreSearch={onExploreSearch}
              onAddClientReview={onAddClientReview}
            />
          )}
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
              {px.signOutTitle}
            </h2>
            <p className="mt-1.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              {px.signOutDesc}
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] px-4 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
              >
                {px.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutConfirm(false);
                  onSignOutToLogin();
                }}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                {px.signOutBtn}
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
                {px.editProfileTitle}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label={px.closeBtn}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] text-[#151515] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {allowRoleSwitch ? (
                <div>
                  <p className="mb-1.5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    {px.accountTypeLabel}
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
                          <span>{type === 'client' ? px.clientLabel : px.providerLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <Field
                id="edit-lastName"
                label={px.lastNameLabel}
                value={draft.lastName}
                onChange={(lastName) => setDraft((p) => ({ ...p, lastName }))}
                error={errors.lastName}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  id="edit-middleName"
                  label={px.middleNameLabel}
                  value={draft.middleName}
                  onChange={(middleName) => setDraft((p) => ({ ...p, middleName }))}
                />
                <Field
                  id="edit-firstName"
                  label={px.firstNameLabel}
                  value={draft.firstName}
                  onChange={(firstName) => setDraft((p) => ({ ...p, firstName }))}
                  error={errors.firstName}
                />
              </div>
              <Field
                id="edit-phone"
                label={px.phoneOptionalLabel}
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
                    {px.communeLabel}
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
                  label={px.quartierLabel}
                  value={draft.quartier}
                  onChange={(quartier) => setDraft((p) => ({ ...p, quartier }))}
                  error={errors.quartier}
                />
              </div>

              {draft.accountType === 'provider' ? (
                <div className="space-y-3 border-t border-[#E5E5E5] dark:border-[#2E2E2E] pt-3">
                  <p className="text-[0.875rem] font-bold text-[#FF7A00]">
                    {px.providerInfoHeading}
                  </p>
                  <Field
                    id="edit-mainProfession"
                    label={px.mainProfessionLabel}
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
                    label={px.skillsLabel}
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
                    label={px.ratesLabel}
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
                    label={px.zoneLabel}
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
                    label={px.availabilityLabel}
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
                {px.saveBtn}
              </button>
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
