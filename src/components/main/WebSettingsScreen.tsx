import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Film,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { useMissions } from '../../missions/MissionContext';
import { MissionActorRole, MissionParticipant } from '../../missions/missionTypes';
import { useSungaTheme } from '../../theme/ThemeContext';
import { sanitizePhoneDigits } from '../../utils/authValidation';
import {
  saveAccountPersonalInfoToSupabase,
  ServerSyncOutcome,
} from '../../utils/settingsWiring';
import { WebMissionsScreen } from '../missions/WebMissionsScreen';
import { AboutSettings } from '../settings/AboutSettings';
import { AppearanceSettings } from '../settings/AppearanceSettings';
import { CustomerServiceSettings } from '../settings/CustomerServiceSettings';
import { LanguageSettings } from '../settings/LanguageSettings';
import { NotificationsSettings } from '../settings/NotificationsSettings';
import { ReportProblemSettings } from '../settings/ReportProblemSettings';
import { SungaOneBrand } from '../SungaOneBrand';
import { S1ScreenId, WebS1CenterScreen } from './S1CenterComponents';
import {
  ClientHistorySubPage,
  ClientPaymentsSubPage,
  ProviderActivitySubPage,
  ProviderServicesSubPage,
  ProviderVerificationSubPage,
} from './WebProfileSubpages';

type SettingsRubricId =
  | 'personal_info'
  | 'payments'
  | 'history'
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'report'
  | 'about'
  | 'support'
  | 'verification'
  | 'activity'
  | 'services'
  | 'sign_out';

const ICON_PATHS = {
  user: 'M12 4a4 4 0 1 1-.1 0M4 21c1-9 15-9 16 0',
  bell: 'M6 16v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  eye: 'M12 3a9 9 0 1 1-.1 0M12 3v18M12 8h7M12 16h7',
  globe:
    'M12 3a9 9 0 1 1-.1 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18',
  card: 'M3 6h18v12H3zM3 10h18',
  clock: 'M12 3a9 9 0 1 1-.1 0M12 7v5l4 2',
  one: 'M16 7c-2-3-9-3-8 2s9 2 8 7-8 4-9 1',
  head: 'M5 14v-3a7 7 0 0 1 14 0v3M5 13h3v6H5zM16 13h3v6h-3zM18 19c0 2-3 3-6 3',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.1',
  info: 'M12 3a9 9 0 1 1-.1 0M12 11v6M12 7v.1',
  out: 'M10 4H5v16h5M14 8l5 4-5 4M19 12H9',
} as const;

const SettingsLineIcon: React.FC<{
  path: string;
  className?: string;
}> = ({ path, className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`h-[22px] w-[22px] shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] ${className}`}
    style={{ strokeWidth: 1.6 }}
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);

const HEADER_WAVES = Array.from({ length: 22 }, (_, i) => {
  const y0 = i * 9 - 20;
  const c1y = i * 7;
  const c2y = 150 - i * 3;
  const y1 = i * 5 - 30;
  return `M0 ${y0}C130 ${c1y} 240 ${c2y} 400 ${y1}`;
});

interface WebSettingsScreenProps {
  onBackToLogin: () => Promise<void> | void;
  isMissionsOpen?: boolean;
  onOpenMissions?: () => void;
  onCloseMissions?: () => void;
  initialMissionId?: string | null;
  onClearInitialMission?: () => void;
  clientParticipant?: MissionParticipant;
  pendingMissionsCount?: number;
  lockedRole?: MissionActorRole;
  profile?: UserProfileState;
  onUpdateProfile?: (next: UserProfileState) => void;
  onOpenProviderWorkspace?: () => void;
  onOpenRealisations?: () => void;
  onOpenSungaOne?: (screen?: S1ScreenId) => void;
  onOpenProfile?: () => void;
  onOpenLogin?: () => void;
  onOpenRegister?: () => void;
}

export const WebSettingsScreen: React.FC<WebSettingsScreenProps> = ({
  onBackToLogin,
  isMissionsOpen = false,
  onOpenMissions,
  onCloseMissions,
  initialMissionId,
  onClearInitialMission,
  clientParticipant,
  pendingMissionsCount = 0,
  lockedRole,
  profile,
  onUpdateProfile,
  onOpenProviderWorkspace,
  onOpenRealisations,
  onOpenSungaOne,
  onOpenLogin,
  onOpenRegister,
}) => {
  const { t, meta, language } = useSungaI18n();
  const { themeMode } = useSungaTheme();
  const { missions } = useMissions();

  const [activeRubric, setActiveRubric] = useState<SettingsRubricId | null>(null);
  const [localS1Screen, setLocalS1Screen] = useState<S1ScreenId | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // État du formulaire Informations personnelles
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [middleName, setMiddleName] = useState(profile?.middleName ?? '');
  const [lastName, setLastName] = useState(profile?.lastName ?? '');
  const [phoneDigits, setPhoneDigits] = useState(profile?.phoneDigits ?? '');
  const [commune, setCommune] = useState(
    profile?.commune ?? KINSHASA_COMMUNES[0]?.name ?? 'Gombe',
  );
  const [quartier, setQuartier] = useState(profile?.quartier ?? '');
  const [isSavingPersonalInfo, setIsSavingPersonalInfo] = useState(false);
  const [personalInfoStatus, setPersonalInfoStatus] = useState<{
    kind: 'confirmed' | 'local' | 'error';
    text: string;
  } | null>(null);

  // État Déconnexion
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    setFirstName(profile?.firstName ?? '');
    setMiddleName(profile?.middleName ?? '');
    setLastName(profile?.lastName ?? '');
    setPhoneDigits(profile?.phoneDigits ?? '');
    setCommune(profile?.commune ?? KINSHASA_COMMUNES[0]?.name ?? 'Gombe');
    setQuartier(profile?.quartier ?? '');
  }, [
    profile?.firstName,
    profile?.middleName,
    profile?.lastName,
    profile?.phoneDigits,
    profile?.commune,
    profile?.quartier,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  }, []);

  const openSungaOneHub = useCallback(
    (screen: S1ScreenId = 'apercu_home') => {
      if (onOpenSungaOne) {
        onOpenSungaOne(screen);
      } else {
        setLocalS1Screen(screen);
      }
    },
    [onOpenSungaOne],
  );

  const isProvider = lockedRole === 'provider';
  const details = profile?.providerDetails;
  const isVerified =
    Boolean(details?.isVerifiedDemo) &&
    details?.verificationBadgeStatus !== 'unverified';
  const publishedCount = details?.publishedServices?.length ?? 0;

  if (isMissionsOpen && isProvider) {
    return (
      <WebMissionsScreen
        onBack={() => onCloseMissions?.()}
        initialMissionId={initialMissionId}
        onClearInitialMission={onClearInitialMission}
        clientParticipant={clientParticipant}
        lockedRole={lockedRole}
      />
    );
  }

  const themeLabel =
    themeMode === 'light'
      ? t.ui.lightShort
      : themeMode === 'dark'
        ? t.ui.darkShort
        : t.appearance.systemMode;

  const fullNameSummary = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim()
    : '';

  const handleSavePersonalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || isSavingPersonalInfo) return;

    setIsSavingPersonalInfo(true);
    setPersonalInfoStatus(null);

    const cleanDigits = sanitizePhoneDigits(phoneDigits);
    const result: ServerSyncOutcome = await saveAccountPersonalInfoToSupabase({
      userId: profile.authUserId,
      isVisitor: profile.isVisitor,
      firstName,
      middleName,
      lastName,
      dialCode: profile.dialCode || '+243',
      phoneDigits: cleanDigits,
      commune,
      quartier,
      preferredLanguage: profile.preferredLanguage || meta.code,
    });

    if (result.reason === 'validation_error') {
      setPersonalInfoStatus({ kind: 'error', text: result.feedbackMessage });
      showToast(result.feedbackMessage);
      setIsSavingPersonalInfo(false);
      return;
    }

    if (result.savedLocally && onUpdateProfile) {
      onUpdateProfile({
        ...profile,
        firstName: firstName.trim(),
        middleName: middleName.trim(),
        lastName: lastName.trim(),
        phoneDigits: cleanDigits,
        commune: commune.trim(),
        quartier: quartier.trim(),
      });
    }

    if (result.syncedToServer) {
      setPersonalInfoStatus({ kind: 'confirmed', text: result.feedbackMessage });
      showToast(result.feedbackMessage);
    } else if (result.reason === 'server_error') {
      setPersonalInfoStatus({ kind: 'error', text: result.feedbackMessage });
      showToast(t.settings.syncErrorPrefix);
    } else {
      setPersonalInfoStatus({ kind: 'local', text: result.feedbackMessage });
      showToast(t.settings.localPreferenceSaved);
    }

    setIsSavingPersonalInfo(false);
  };

  const handleConfirmSignOut = async () => {
    if (isSigningOut) return;
    setSignOutError(null);
    setIsSigningOut(true);
    try {
      await onBackToLogin();
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? `${t.errors.unexpectedError}: ${err.message}`
          : t.errors.unexpectedError;
      setSignOutError(msg);
      showToast(t.common.retry);
      setIsSigningOut(false);
    }
  };

  const renderBackButton = (label = t.common.back) => (
    <button
      type="button"
      onClick={() => {
        setPersonalInfoStatus(null);
        setSignOutError(null);
        setActiveRubric(null);
      }}
      aria-label={label}
      className="sunga-settings-back focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5780a]"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[22px] w-[22px] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] rtl:rotate-180"
        style={{ strokeWidth: 1.6 }}
        aria-hidden="true"
      >
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );

  let delayIndex = 0;
  const nextDelay = () => `${delayIndex++ * 30}ms`;

  const renderSubView = () => {
    if (!activeRubric) return null;

    if (activeRubric === 'personal_info') {
      return (
        <div className="sunga-settings-pg space-y-5">
          <div>
            {renderBackButton()}
            <h1 className="mt-4 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.settings.personalInfoTitle}
            </h1>
          </div>

          {!profile ? (
            <div className="space-y-4">
              <p className="text-[15px] leading-relaxed text-[var(--sunga-set-mute)]">
                {t.settingsExtra.visitorSettingsPrompt}
              </p>
              <div className="space-y-2.5 pt-2">
                {onOpenLogin ? (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="sunga-settings-go"
                  >
                    {t.auth.loginButton}
                  </button>
                ) : null}
                {onOpenRegister ? (
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    className="w-full cursor-pointer rounded-2xl bg-[var(--sunga-set-soft)] px-4 py-3.5 text-[15px] font-bold text-[var(--sunga-set-ink)]"
                  >
                    {t.authExtra.createAccountCta}
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSavePersonalInfo} className="space-y-3">
              <div className="rounded-2xl bg-[var(--sunga-set-soft)] px-4 py-3 text-[13px] text-[var(--sunga-set-mute)]">
                <p>
                  <span className="font-semibold text-[var(--sunga-set-ink)]">
                    {t.settingsExtra.accountEmailLabel}:
                  </span>{' '}
                  {profile.email || t.common.none}
                </p>
                <p className="mt-0.5">
                  <span className="font-semibold text-[var(--sunga-set-ink)]">
                    {t.settingsExtra.accountTypeLabel}:
                  </span>{' '}
                  {isProvider ? t.auth.providerRole : t.auth.clientRole}
                  {profile.joinedDemoDate ? ` · ${profile.joinedDemoDate}` : ''}
                </p>
              </div>

              {personalInfoStatus ? (
                <div
                  role={personalInfoStatus.kind === 'error' ? 'alert' : 'status'}
                  className={`rounded-2xl px-4 py-3 text-[14px] font-semibold ${
                    personalInfoStatus.kind === 'confirmed'
                      ? 'bg-[#E9F9F0] text-[#0E7A46] dark:bg-[#112A1D] dark:text-[#4ADE80]'
                      : personalInfoStatus.kind === 'error'
                        ? 'bg-[#FCEBEC] text-[#B42318] dark:bg-[#2E1517] dark:text-[#FCA5A5]'
                        : 'bg-[var(--sunga-set-soft)] text-[var(--sunga-set-ink)]'
                  }`}
                >
                  {personalInfoStatus.text}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="settings-firstname"
                  className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                >
                  {t.auth.firstNameLabel}
                </label>
                <input
                  id="settings-firstname"
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={t.auth.firstNameLabel}
                  className="sunga-settings-input"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-lastname"
                  className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                >
                  {t.auth.lastNameLabel}
                </label>
                <input
                  id="settings-lastname"
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={t.auth.lastNameLabel}
                  className="sunga-settings-input"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-middlename"
                  className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                >
                  {t.auth.middleNameLabel} ({t.common.optional})
                </label>
                <input
                  id="settings-middlename"
                  type="text"
                  autoComplete="additional-name"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  placeholder={t.auth.middleNameLabel}
                  className="sunga-settings-input"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-phone"
                  className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                >
                  {t.auth.phoneLabel} ({profile.dialCode || '+243'})
                </label>
                <input
                  id="settings-phone"
                  type="tel"
                  autoComplete="tel-national"
                  value={phoneDigits}
                  onChange={(e) => setPhoneDigits(sanitizePhoneDigits(e.target.value))}
                  placeholder={t.auth.phonePlaceholder}
                  className="sunga-settings-input"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-commune"
                    className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                  >
                    {t.auth.communeLabel}
                  </label>
                  <select
                    id="settings-commune"
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="sunga-settings-input"
                  >
                    {KINSHASA_COMMUNES.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="settings-quartier"
                    className="mb-1 block text-[13px] font-semibold text-[var(--sunga-set-mute)]"
                  >
                    {t.auth.quartierLabel}
                  </label>
                  <input
                    id="settings-quartier"
                    type="text"
                    value={quartier}
                    onChange={(e) => setQuartier(e.target.value)}
                    placeholder={t.auth.quartierLabel}
                    className="sunga-settings-input"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSavingPersonalInfo}
                  className="sunga-settings-go"
                >
                  {isSavingPersonalInfo ? t.settingsExtra.savingChanges : t.common.save}
                </button>
              </div>
            </form>
          )}
        </div>
      );
    }

    if (activeRubric === 'payments') {
      return (
        <div className="sunga-settings-pg space-y-5">
          <ClientPaymentsSubPage
            missions={missions}
            onBack={() => setActiveRubric(null)}
            onOpenMissionDetail={isProvider ? () => onOpenMissions?.() : undefined}
          />
          <div className="border-t border-[var(--sunga-set-soft)] pt-4">
            <p className="mb-3 text-[13px] text-[var(--sunga-set-mute)]">
              {t.payments.subtitle}
            </p>
            <button
              type="button"
              onClick={() => openSungaOneHub('payments_hub')}
              className="sunga-settings-go inline-flex items-center justify-center gap-2.5"
            >
              <SungaOneBrand
                size="xs"
                variant="symbol"
                surface="dark"
                className="!gap-0 shrink-0"
                iconClassName="h-6 w-6"
              />
              <span>{t.s1.name} · {t.payments.title}</span>
            </button>
          </div>
        </div>
      );
    }

    if (activeRubric === 'history') {
      return (
        <div className="sunga-settings-pg">
          <ClientHistorySubPage
            missions={missions}
            onBack={() => setActiveRubric(null)}
            onOpenMissionDetail={isProvider ? () => onOpenMissions?.() : undefined}
          />
        </div>
      );
    }

    if (activeRubric === 'verification' && profile && isProvider) {
      return (
        <div className="sunga-settings-pg">
          <ProviderVerificationSubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onOpenS1Screen={(screen) => {
              setActiveRubric(null);
              openSungaOneHub(screen);
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'activity' && profile && isProvider) {
      return (
        <div className="sunga-settings-pg">
          <ProviderActivitySubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onOpenS1Screen={(screen) => {
              setActiveRubric(null);
              openSungaOneHub(screen);
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'services' && profile && isProvider) {
      return (
        <div className="sunga-settings-pg">
          <ProviderServicesSubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onOpenPublishModal={() => {
              setActiveRubric(null);
              onOpenProviderWorkspace?.();
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'notifications') {
      return (
        <div className="sunga-settings-pg space-y-4">
          <div className="flex items-center gap-3">
            {renderBackButton()}
            <h1 className="font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.settings.notifications}
            </h1>
          </div>
          <p className="rounded-2xl bg-[var(--sunga-set-soft)] px-4 py-2.5 text-[13px] text-[var(--sunga-set-mute)]">
            {t.notificationsExtra.remoteAccountSubtitle}. {t.notifications.localOnlyNote}
          </p>
          <NotificationsSettings lockedRole={lockedRole} />
        </div>
      );
    }

    if (activeRubric === 'appearance') {
      return (
        <div className="sunga-settings-pg space-y-4">
          <div>
            {renderBackButton()}
            <h1 className="mt-4 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.settings.appearance}
            </h1>
          </div>
          <p className="rounded-2xl bg-[var(--sunga-set-soft)] px-4 py-2.5 text-[13px] text-[var(--sunga-set-mute)]">
            {t.settings.localPreferenceSaved}
          </p>
          <AppearanceSettings onFeedback={showToast} />
        </div>
      );
    }

    if (activeRubric === 'language') {
      return (
        <div className="sunga-settings-pg space-y-4">
          <div>
            {renderBackButton()}
            <h1 className="mt-4 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.ui.languageShortTitle}
            </h1>
          </div>
          <LanguageSettings onFeedback={showToast} />
        </div>
      );
    }

    if (activeRubric === 'support') {
      return (
        <div className="sunga-settings-pg">
          <CustomerServiceSettings onBack={() => setActiveRubric(null)} />
        </div>
      );
    }

    if (activeRubric === 'report') {
      return (
        <div className="sunga-settings-pg">
          <ReportProblemSettings onBack={() => setActiveRubric(null)} />
        </div>
      );
    }

    if (activeRubric === 'about') {
      return (
        <div className="sunga-settings-pg space-y-5">
          <div>
            {renderBackButton()}
            <h1 className="mt-4 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.settings.about}
            </h1>
          </div>
          <AboutSettings />
        </div>
      );
    }

    if (activeRubric === 'sign_out') {
      return (
        <div className="sunga-settings-pg space-y-5">
          <div>
            {renderBackButton()}
            <h1 className="mt-4 font-heading text-[28px] font-extrabold leading-tight tracking-[-0.5px]">
              {t.profile.logoutButton}
            </h1>
          </div>
          <p className="text-[16px] leading-relaxed text-[var(--sunga-set-ink)]">
            {t.ui.signOutDesc}
          </p>
          {signOutError ? (
            <p
              role="alert"
              className="rounded-2xl bg-[#FCEBEC] px-4 py-3 text-[14px] font-semibold text-[#B42318] dark:bg-[#2E1517] dark:text-[#FCA5A5]"
            >
              {signOutError}
            </p>
          ) : null}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => void handleConfirmSignOut()}
              className="sunga-settings-go"
            >
              {isSigningOut ? t.common.loading : t.profile.logoutButton}
            </button>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => setActiveRubric(null)}
              className="w-full cursor-pointer rounded-2xl bg-[var(--sunga-set-soft)] px-4 py-3.5 text-[15px] font-bold text-[var(--sunga-set-ink)]"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="sunga-settings-shell mx-auto min-h-[calc(100dvh-5rem)] w-full max-w-[480px] pb-24">
      {activeRubric ? (
        renderSubView()
      ) : (
        <main>
          <header className="sunga-settings-header">
            <svg
              className="sunga-settings-header-svg"
              viewBox="0 0 400 140"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {HEADER_WAVES.map((d, index) => (
                <path key={index} d={d} />
              ))}
            </svg>
            <h1 className="font-heading">{t.settings.title}</h1>
            <p>{t.settings.subtitle}</p>
          </header>

          <h2 className="sunga-settings-group-title">{t.settingsExtra.accountGroup}</h2>

          <button
            type="button"
            onClick={() => setActiveRubric('personal_info')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.user} />
            <span className="flex-1 truncate">{t.settings.personalInfoTitle}</span>
            {fullNameSummary ? (
              <em className="sunga-settings-row-value max-w-[120px] truncate">
                {fullNameSummary}
              </em>
            ) : null}
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('payments')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.card} />
            <span className="flex-1 truncate">{t.payments.title}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('history')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.clock} />
            <span className="flex-1 truncate">{t.settings.historyTitle}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => openSungaOneHub('apercu_home')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SungaOneBrand
              size="xs"
              variant="symbol"
              className="!gap-0 shrink-0"
              iconClassName="h-[26px] w-[26px]"
            />
            <span className="flex-1 truncate">{t.s1.name}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          {isProvider ? (
            <h2 className="sunga-settings-group-title">{t.settingsExtra.providerSpaceGroup}</h2>
          ) : null}

          {isProvider ? (
            <button
              type="button"
              onClick={() => onOpenMissions?.()}
              style={{ animationDelay: nextDelay() }}
              className="sunga-settings-row"
            >
              <ClipboardList
                className="h-[22px] w-[22px] shrink-0 text-[#f5780a]"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <span className="flex-1 truncate">{t.ui.myMissions}</span>
              {pendingMissionsCount > 0 ? (
                <em className="sunga-settings-row-value tabular-nums">
                  {pendingMissionsCount}
                </em>
              ) : null}
              <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
            </button>
          ) : null}

          {isProvider ? (
            <>
              {profile ? (
                <button
                  type="button"
                  onClick={() => setActiveRubric('verification')}
                  style={{ animationDelay: nextDelay() }}
                  className="sunga-settings-row"
                >
                  <ShieldCheck
                    className="h-[22px] w-[22px] shrink-0"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{t.settingsExtra.verificationRowTitle}</span>
                  <em className="sunga-settings-row-value">
                    {isVerified ? t.common.verified : t.profile.standardBadge}
                  </em>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
                </button>
              ) : null}

              {profile ? (
                <button
                  type="button"
                  onClick={() => setActiveRubric('activity')}
                  style={{ animationDelay: nextDelay() }}
                  className="sunga-settings-row"
                >
                  <Activity
                    className="h-[22px] w-[22px] shrink-0"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{t.settingsExtra.activityRowTitle}</span>
                  <em className="sunga-settings-row-value">
                    {details?.promotionStatus === 'active'
                      ? t.common.active
                      : details?.promotionStatus === 'expired'
                        ? t.s1.inactive
                        : t.sunga_one.freePlanLabel}
                  </em>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
                </button>
              ) : null}

              {onOpenProviderWorkspace || profile ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenProviderWorkspace) {
                      onOpenProviderWorkspace();
                    } else {
                      setActiveRubric('services');
                    }
                  }}
                  style={{ animationDelay: nextDelay() }}
                  className="sunga-settings-row"
                >
                  <Layers
                    className="h-[22px] w-[22px] shrink-0"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{t.settingsExtra.myServicesRowTitle}</span>
                  {publishedCount > 0 ? (
                    <em className="sunga-settings-row-value tabular-nums">
                      {publishedCount}
                    </em>
                  ) : null}
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
                </button>
              ) : null}

              {onOpenRealisations ? (
                <button
                  type="button"
                  onClick={onOpenRealisations}
                  style={{ animationDelay: nextDelay() }}
                  className="sunga-settings-row"
                >
                  <Film
                    className="h-[22px] w-[22px] shrink-0 text-[#f5780a]"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{t.settingsExtra.myRealisationsRowTitle}</span>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => openSungaOneHub('services_list')}
                style={{ animationDelay: nextDelay() }}
                className="sunga-settings-row"
              >
                <CreditCard
                  className="h-[22px] w-[22px] shrink-0"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{t.settingsExtra.subscriptionRowTitle}</span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
              </button>
            </>
          ) : null}

          <h2 className="sunga-settings-group-title">{t.settingsExtra.preferencesGroup}</h2>

          <button
            type="button"
            onClick={() => setActiveRubric('notifications')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.bell} />
            <span className="flex-1 truncate">{t.settings.notifications}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('appearance')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.eye} />
            <span className="flex-1 truncate">{t.settings.appearance}</span>
            <em className="sunga-settings-row-value">{themeLabel}</em>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('language')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.globe} />
            <span className="flex-1 truncate">{t.settings.language}</span>
            <em className="sunga-settings-row-value">{meta.nativeName}</em>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <h2 className="sunga-settings-group-title">{t.settingsExtra.helpGroup}</h2>

          <button
            type="button"
            onClick={() => setActiveRubric('support')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.head} />
            <span className="flex-1 truncate">{t.settings.customerService}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('report')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.warn} />
            <span className="flex-1 truncate">{t.settings.reportProblem}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveRubric('about')}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.info} />
            <span className="flex-1 truncate">{t.settings.about}</span>
            <em className="sunga-settings-row-value">v1.2.0</em>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>

          <h2 className="sunga-settings-group-title" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setSignOutError(null);
              setActiveRubric('sign_out');
            }}
            style={{ animationDelay: nextDelay() }}
            className="sunga-settings-row"
          >
            <SettingsLineIcon path={ICON_PATHS.out} />
            <span className="flex-1 truncate">{t.profile.logoutButton}</span>
            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sunga-set-mute)] rtl:rotate-180" aria-hidden="true" />
          </button>
        </main>
      )}

      {localS1Screen && profile ? (
        <WebS1CenterScreen
          profile={profile}
          initialScreen={localS1Screen}
          onClose={() => setLocalS1Screen(null)}
          onUpdateProfile={onUpdateProfile}
        />
      ) : null}

      {localS1Screen && !profile ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/60 p-4"
          onClick={() => setLocalS1Screen(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="s1-visitor-title"
            className="w-full max-w-sm rounded-3xl bg-[#ffffff] p-6 text-[#171514] shadow-2xl dark:bg-[#231e1b] dark:text-[#f8f1ea]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <SungaOneBrand
                size="md"
                variant="symbol"
                className="!gap-0 shrink-0"
              />
              <h3 id="s1-visitor-title" className="font-heading text-[18px] font-extrabold">
                {t.s1.name}
              </h3>
            </div>
            <p className="mt-2 text-[14px] text-[#766c64] dark:text-[#a89e95]">
              {t.settingsExtra.s1VisitorModalBody}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setLocalS1Screen(null)}
                className="flex-1 cursor-pointer rounded-2xl bg-[#f6f2ee] px-4 py-3 text-[14px] font-bold text-[#171514] dark:bg-[#141110] dark:text-[#f8f1ea]"
              >
                {t.common.close}
              </button>
              {onOpenLogin ? (
                <button
                  type="button"
                  onClick={() => {
                    setLocalS1Screen(null);
                    onOpenLogin();
                  }}
                  className="flex-1 cursor-pointer rounded-2xl bg-[#f5780a] px-4 py-3 text-[14px] font-extrabold text-[#171514]"
                >
                  {t.auth.loginButton}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <div className="sunga-settings-toast" role="status" hidden={!toastMsg}>
        {toastMsg ?? ''}
      </div>
    </div>
  );
};
