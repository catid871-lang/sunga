import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Film,
  Globe,
  Info,
  Layers,
  LogOut,
  Palette,
  ShieldCheck,
  User,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { MissionParticipant } from '../../missions/missionTypes';
import { useSungaTheme } from '../../theme/ThemeContext';
import { SupportHeadsetIcon } from '../icons/SupportHeadsetIcon';
import { SungaOneBrand } from '../SungaOneBrand';
import { WebMissionsScreen } from '../missions/WebMissionsScreen';
import { AboutSettings } from '../settings/AboutSettings';
import { AppearanceSettings } from '../settings/AppearanceSettings';
import { CustomerServiceSettings } from '../settings/CustomerServiceSettings';
import { LanguageSettings } from '../settings/LanguageSettings';
import { NotificationsSettings } from '../settings/NotificationsSettings';
import { ReportProblemSettings } from '../settings/ReportProblemSettings';
import { S1ScreenId } from './S1CenterComponents';
import {
  PersonalInfoSubPage,
  ProviderActivitySubPage,
  ProviderServicesSubPage,
  ProviderVerificationSubPage,
} from './WebProfileSubpages';

type SettingsRubricId =
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'report'
  | 'about'
  | 'support'
  | 'personal_info'
  | 'verification'
  | 'activity'
  | 'services';

interface WebSettingsScreenProps {
  onBackToLogin: () => void;
  isMissionsOpen?: boolean;
  onOpenMissions?: () => void;
  onCloseMissions?: () => void;
  initialMissionId?: string | null;
  onClearInitialMission?: () => void;
  clientParticipant?: MissionParticipant;
  pendingMissionsCount?: number;
  lockedRole?: import('../../missions/missionTypes').MissionActorRole;
  profile?: UserProfileState;
  onOpenProviderWorkspace?: () => void;
  onOpenRealisations?: () => void;
  onOpenSungaOne?: (screen?: S1ScreenId) => void;
  onOpenProfile?: () => void;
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
  onOpenProviderWorkspace,
  onOpenRealisations,
  onOpenSungaOne,
  onOpenProfile,
}) => {
  const { t, meta } = useSungaI18n();
  const { themeMode } = useSungaTheme();
  const [activeRubric, setActiveRubric] = useState<SettingsRubricId | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const isProvider = lockedRole === 'provider';
  const details = profile?.providerDetails;
  const isVerified =
    Boolean(details?.isVerifiedDemo) &&
    details?.verificationBadgeStatus !== 'unverified';
  const publishedCount = details?.publishedServices?.length ?? 0;

  if (isMissionsOpen) {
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

  const rubrics: {
    id: SettingsRubricId;
    title: string;
    badge?: string;
    icon: React.ComponentType<{
      className?: string;
      'aria-hidden'?: React.AriaAttributes['aria-hidden'];
    }>;
  }[] = [
    {
      id: 'notifications',
      title: t.settings.notifications,
      icon: Bell,
    },
    {
      id: 'appearance',
      title: t.settings.appearance,
      badge:
        themeMode === 'light'
          ? t.appearance.lightMode
          : themeMode === 'dark'
            ? t.appearance.darkMode
            : t.appearance.systemMode,
      icon: Palette,
    },
    {
      id: 'language',
      title: t.settings.language,
      badge: `${meta.nativeName} (${meta.code.toUpperCase()})`,
      icon: Globe,
    },
    {
      id: 'report',
      title: t.settings.reportProblem,
      icon: AlertTriangle,
    },
    {
      id: 'about',
      title: t.settings.about,
      badge: 'v1.2.0',
      icon: Info,
    },
    {
      id: 'support',
      title: t.settings.customerService,
      icon: SupportHeadsetIcon,
    },
  ];

  if (activeRubric) {
    const activeItem = rubrics.find((r) => r.id === activeRubric);

    if (activeRubric === 'personal_info' && profile) {
      return (
        <div className="mx-auto max-w-4xl pb-20 font-['Manrope',sans-serif]">
          <PersonalInfoSubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onEdit={() => {
              setActiveRubric(null);
              onOpenProfile?.();
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'verification' && profile && isProvider) {
      return (
        <div className="mx-auto max-w-4xl pb-20 font-['Manrope',sans-serif]">
          <ProviderVerificationSubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onOpenS1Screen={(screen) => {
              setActiveRubric(null);
              onOpenSungaOne?.(screen);
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'activity' && profile && isProvider) {
      return (
        <div className="mx-auto max-w-4xl pb-20 font-['Manrope',sans-serif]">
          <ProviderActivitySubPage
            profile={profile}
            onBack={() => setActiveRubric(null)}
            onOpenS1Screen={(screen) => {
              setActiveRubric(null);
              onOpenSungaOne?.(screen);
            }}
          />
        </div>
      );
    }

    if (activeRubric === 'services' && profile && isProvider) {
      return (
        <div className="mx-auto max-w-4xl pb-20 font-['Manrope',sans-serif]">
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

    if (activeRubric === 'appearance') {
      return (
        <div className="mx-auto max-w-4xl pb-24">
          <header className="flex items-center gap-1.5 pb-6">
            <button
              type="button"
              onClick={() => setActiveRubric(null)}
              aria-label={t.common.back}
              className="-ms-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-[#151515] active:opacity-60 dark:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <h1 className="text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
              {activeItem?.title ?? t.appearance.title}
            </h1>
          </header>

          <AppearanceSettings />
        </div>
      );
    }

    if (activeRubric === 'language') {
      return (
        <div className="mx-auto max-w-4xl pb-20 font-['Manrope',sans-serif]">
          <header className="flex items-center gap-1.5 pb-4">
            <button
              type="button"
              onClick={() => setActiveRubric(null)}
              aria-label={t.common.back}
              className="-ms-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-[#151515] active:opacity-60 dark:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <h1 className="text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
              {t.ui.languageShortTitle}
            </h1>
          </header>

          <LanguageSettings />
        </div>
      );
    }

    if (activeRubric === 'report') {
      return <ReportProblemSettings onBack={() => setActiveRubric(null)} />;
    }

    if (activeRubric === 'support') {
      return <CustomerServiceSettings onBack={() => setActiveRubric(null)} />;
    }

    return (
      <div className="mx-auto max-w-4xl space-y-5 pb-8">
        <div className="flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
          <button
            type="button"
            onClick={() => setActiveRubric(null)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-full bg-[#F6F6F6] dark:bg-[#242424] px-3.5 py-1.5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#EBEBEB] dark:hover:bg-[#2E2E2E]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.common.back}</span>
          </button>

          <h2 className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {activeItem?.title}
          </h2>
        </div>

        {activeRubric === 'notifications' && <NotificationsSettings />}
        {activeRubric === 'about' && <AboutSettings />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-8 font-['Manrope',sans-serif]">
      <header className="border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <h1 className="text-[1.25rem] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
          {t.settings.title}
        </h1>
      </header>

      <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
        <button
          type="button"
          onClick={() => onOpenMissions?.()}
          className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <ClipboardList className="h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {t.ui.myMissions}
              </p>
              <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {t.ui.myMissionsDesc}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {pendingMissionsCount > 0 ? (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF7A00] px-1.5 text-[0.75rem] font-bold leading-none text-[#FFFFFF]">
                {pendingMissionsCount}
              </span>
            ) : null}
            <ChevronRight
              className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
              aria-hidden="true"
            />
          </div>
        </button>

        {profile ? (
          <button
            type="button"
            onClick={() => setActiveRubric('personal_info')}
            className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <User
                className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                aria-hidden="true"
              />
              <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Informations personnelles
              </span>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        ) : null}

        {isProvider ? (
          <>
            {profile ? (
              <button
                type="button"
                onClick={() => setActiveRubric('verification')}
                className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ShieldCheck
                    className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    Vérification
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {isVerified ? 'Vérifié' : 'Standard'}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ) : null}

            {onOpenSungaOne ? (
              <button
                type="button"
                onClick={() => onOpenSungaOne('apercu_home')}
                className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="shrink-0">
                    <SungaOneBrand size="sm" variant="symbol" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                      SUNGA ONE
                    </p>
                    <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Visibilité et avantages
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>
            ) : null}

            {profile ? (
              <button
                type="button"
                onClick={() => setActiveRubric('activity')}
                className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Activity
                    className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    Activité professionnelle
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {details?.promotionStatus === 'active'
                      ? 'Active'
                      : details?.promotionStatus === 'expired'
                        ? 'Expirée'
                        : 'Gratuite'}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                    aria-hidden="true"
                  />
                </div>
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
                className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Layers
                    className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    Mes prestations
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {publishedCount > 0 ? (
                    <span className="text-[0.8125rem] font-medium tabular-nums text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {publishedCount}
                    </span>
                  ) : null}
                  <ChevronRight
                    className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ) : null}

            {onOpenRealisations ? (
              <button
                type="button"
                onClick={onOpenRealisations}
                className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Film
                    className="h-5 w-5 shrink-0 text-[#FF7A00]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                      Mes réalisations
                    </p>
                    <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      Vidéos et photos de réalisations
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>
            ) : null}

            {onOpenSungaOne ? (
              <button
                type="button"
                onClick={() => onOpenSungaOne('services_list')}
                className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CreditCard
                    className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    Abonnement
                  </span>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </>
        ) : null}

        {rubrics.map((rubric) => {
          const Icon = rubric.icon;
          return (
            <button
              key={rubric.id}
              type="button"
              onClick={() => setActiveRubric(rubric.id)}
              className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Icon
                  className="h-5 w-5 shrink-0 text-[#151515] dark:text-[#FFFFFF]"
                  aria-hidden="true"
                />
                <span className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {rubric.title}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {rubric.badge ? (
                  <span className="text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {rubric.badge}
                  </span>
                ) : null}
                <ChevronRight
                  className="h-4 w-4 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180"
                  aria-hidden="true"
                />
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowSignOutConfirm(true)}
          className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[#FFF4EB]/60 dark:hover:bg-[#241B14]"
        >
          <div className="flex items-center gap-3">
            <LogOut className="h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {t.profile.logoutButton}
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3] rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>

      {showSignOutConfirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/55 p-4"
          onClick={() => setShowSignOutConfirm(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="settings-signout-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="settings-signout-title" className="text-[1rem] font-bold">
              {t.ui.signOutTitle}
            </h2>
            <p className="mt-1.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              {t.ui.signOutDesc}
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] px-4 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutConfirm(false);
                  onBackToLogin();
                }}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                {t.ui.signOutAction}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
