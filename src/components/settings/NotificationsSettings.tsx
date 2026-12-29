import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MoreVertical,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { SungaOneBrand } from '../SungaOneBrand';
import {
  getNotificationPreferenceLabels,
  KNOWN_NOTIFICATION_PREFERENCE_KEYS,
  NotificationKnownPreferenceKey,
  useNotifications,
} from '../../notifications';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadSavedNotificationPreferences,
  NotificationPreferences,
  saveNotificationPreferences,
} from '../../utils/settingsPreferences';

const MessagesIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <path d="M8 9h8" />
    <path d="M8 13h5" />
  </svg>
);

const MissionsIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const SecurityIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const SungaOneIcon: React.FC = () => (
  <SungaOneBrand
    size="sm"
    variant="symbol"
    className="!gap-0"
    iconClassName="h-9 w-9"
  />
);

export const NotificationsSettings: React.FC<{
  lockedRole?: 'client' | 'provider';
}> = ({ lockedRole }) => {
  const { t, language } = useSungaI18n();
  const isClient = lockedRole === 'client';
  const notificationsCtx = useNotifications();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [notice, setNotice] = useState<string | null>(null);
  const [remoteSavingKey, setRemoteSavingKey] = useState<string | null>(null);
  const [remoteFeedback, setRemoteFeedback] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    messages: true,
    missions: false,
    account: false,
    s1: false,
  });
  const [showManageMenu, setShowManageMenu] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    loadSavedNotificationPreferences().then(setPrefs);
  }, []);

  const remoteKeys =
    notificationsCtx.preferences && notificationsCtx.preferences.availableKeys.length > 0
      ? notificationsCtx.preferences.availableKeys
      : KNOWN_NOTIFICATION_PREFERENCE_KEYS;

  const handleToggleRemotePreference = async (key: string, nextValue: boolean) => {
    if (remoteSavingKey) return;
    setRemoteSavingKey(key);
    setRemoteFeedback(null);
    const res = await notificationsCtx.updatePreference(key, nextValue);
    setRemoteSavingKey(null);
    if (res.ok) {
      setRemoteFeedback({ tone: 'ok', text: t.notificationsExtra.remoteSaved });
      setTimeout(() => setRemoteFeedback(null), 2500);
    } else {
      setRemoteFeedback({
        tone: 'error',
        text: res.error ?? t.errors.unexpectedError,
      });
    }
  };

  const remotePrefLabels = getNotificationPreferenceLabels(language);

  const getRemotePreferenceLabel = (key: string): { title: string; description: string } => {
    if (key in remotePrefLabels) {
      return remotePrefLabels[key as NotificationKnownPreferenceKey];
    }
    const readable = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: readable,
      description: t.notificationsExtra.remoteAccountSubtitle,
    };
  };

  useEffect(() => {
    if (!showManageMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowManageMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showManageMenu]);

  const updatePref = async (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    await saveNotificationPreferences(next);
  };

  const handleEnableAll = async () => {
    const allEnabled = Object.keys(prefs).reduce((acc, k) => {
      acc[k as keyof NotificationPreferences] = true;
      return acc;
    }, {} as NotificationPreferences);
    setPrefs(allEnabled);
    await saveNotificationPreferences(allEnabled);
    setShowManageMenu(false);
    setNotice(t.ui.allNotifEnabled);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleDisableAll = async () => {
    const allDisabled = Object.keys(prefs).reduce((acc, k) => {
      acc[k as keyof NotificationPreferences] = false;
      return acc;
    }, {} as NotificationPreferences);
    setPrefs(allDisabled);
    await saveNotificationPreferences(allDisabled);
    setShowManageMenu(false);
    setNotice(t.ui.allNotifDisabled);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleResetDefaults = async () => {
    setPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
    await saveNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
    setShowManageMenu(false);
    setShowResetConfirm(false);
    setNotice(t.ui.defaultsRestored);
    setTimeout(() => setNotice(null), 3000);
  };

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
  };

  const countActive = (keys: (keyof NotificationPreferences)[]) =>
    keys.filter((k) => prefs[k]).length;

  const messagesKeys: (keyof NotificationPreferences)[] = ['newMessages', 'messageSounds', 'vibrations'];
  const missionsKeys: (keyof NotificationPreferences)[] = [
    'newMissionRequests',
    'newMissionProposals',
    'missionAcceptance',
    'missionStatusChanges',
    'missionEndConfirmations',
  ];
  const accountKeys: (keyof NotificationPreferences)[] = [
    'profileVerification',
    'importantChanges',
    'accountSecurityAlerts',
  ];
  const s1Keys: (keyof NotificationPreferences)[] = ['promotions', 'promoExpiration', 's1Deals'];

  return (
    <div className="space-y-4 pb-10 text-[#151515] dark:text-[#FFFFFF]">
      {/* En-tête épuré et sophistiqué */}
      <div className="flex items-start justify-between gap-3 border-b border-[#EFEFEF] dark:border-[#2A2A2A] pb-4">
        <div>
          <h2 className="text-[1.25rem] font-extrabold tracking-tight text-[#151515] dark:text-[#FFFFFF]">
            {t.notifications.title}
          </h2>
          <p className="mt-0.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.notifications.subtitle}
          </p>
        </div>

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowManageMenu((prev) => !prev)}
            aria-expanded={showManageMenu}
            aria-haspopup="menu"
            aria-label={t.ui.manage}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span className="hidden sm:inline">{t.ui.manage}</span>
            <MoreVertical className="h-4 w-4 sm:hidden" aria-hidden="true" />
          </button>

          {showManageMenu ? (
            <div
              role="menu"
              aria-label={t.notifications.title}
              className="absolute end-0 top-[44px] z-30 w-64 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] py-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleEnableAll}
                className="flex w-full cursor-pointer items-center px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#2A2A2A]"
              >
                {t.notifications.enableAll}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleDisableAll}
                className="flex w-full cursor-pointer items-center px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#2A2A2A]"
              >
                {t.notifications.disableAll}
              </button>
              <div className="my-1 border-t border-[#EFEFEF] dark:border-[#2E2E2E]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowManageMenu(false);
                  setShowResetConfirm(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#B42318] hover:bg-[#FEF3F2] dark:hover:bg-[#2D1615]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t.notifications.restoreDefaults}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Notice temporaire */}
      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#FF7A00]/40 bg-[#FFF4EB] dark:bg-[#2B1C11] p-3.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Préférences serveur (table notification_preferences) */}
      <section
        aria-label={t.notificationsExtra.syncedSectionTitle}
        data-testid="remote-notification-preferences"
        className="border-b border-[#EFEFEF] pb-4 dark:border-[#2A2A2A]"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {t.notificationsExtra.remoteAccountTitle}
            </h3>
            <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              {t.notificationsExtra.remoteAccountSubtitle}
            </p>
          </div>
          {notificationsCtx.preferencesState === 'error' ? (
            <button
              type="button"
              onClick={() => void notificationsCtx.refreshPreferences()}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full border border-[#E5E5E5] px-3 text-[0.75rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:text-[#FFFFFF]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.common.retry}</span>
            </button>
          ) : null}
        </div>

        {remoteFeedback ? (
          <div
            role={remoteFeedback.tone === 'error' ? 'alert' : 'status'}
            data-testid="remote-preferences-feedback"
            className={`mb-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-[0.8125rem] font-semibold ${
              remoteFeedback.tone === 'ok'
                ? 'border border-[#FF7A00]/40 bg-[#FFF4EB] text-[#151515] dark:bg-[#2B1C11] dark:text-[#FFFFFF]'
                : 'border border-[#F1B8BE] bg-[#FCEBEC] text-[#842029]'
            }`}
          >
            {remoteFeedback.tone === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{remoteFeedback.text}</span>
          </div>
        ) : null}

        {notificationsCtx.preferencesState === 'loading' ? (
          <div className="flex items-center gap-2 py-3 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            <Loader2 className="h-4 w-4 animate-spin text-[#FF7A00]" aria-hidden="true" />
            <span>{t.common.loadingData}</span>
          </div>
        ) : notificationsCtx.preferencesState === 'unconfigured' ? (
          <p className="py-2 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.notifications.localOnlyNote}
          </p>
        ) : notificationsCtx.preferencesState === 'error' ? (
          <p role="alert" className="py-2 text-[0.8125rem] text-[#B42318]">
            {notificationsCtx.preferencesError || t.errors.unexpectedError}
          </p>
        ) : (
          <div className="divide-y divide-[#F5F5F5] dark:divide-[#242424]">
            {!notificationsCtx.preferencesHasRemoteRow ? (
              <p className="pb-2 text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {t.notifications.localOnlyNote}
              </p>
            ) : null}
            {remoteKeys.map((key) => {
              const info = getRemotePreferenceLabel(key);
              const value = notificationsCtx.preferences?.values[key];
              const checked = typeof value === 'boolean' ? value : true;
              const isSaving = remoteSavingKey === key;
              return (
                <div key={key} className="flex items-start justify-between gap-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                      {info.title}
                    </p>
                    <p className="mt-0.5 text-[0.75rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {info.description}
                    </p>
                  </div>
                  <label className="relative mt-0.5 inline-flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={Boolean(remoteSavingKey)}
                      onChange={(e) => void handleToggleRemotePreference(key, e.target.checked)}
                      aria-label={info.title}
                      data-testid={`remote-pref-toggle-${key}`}
                      className="peer sr-only"
                    />
                    <div
                      className={`peer h-6 w-11 rounded-full bg-[#E5E5E5] after:absolute after:start-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7A00] peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full dark:bg-[#2A2A2A] ${
                        isSaving ? 'opacity-60' : ''
                      }`}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Liste plate avec séparateurs fins et sections repliables (préférences locales de l'appareil) */}
      <div className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
        {/* A. Messages et discussions */}
        <CategorySection
          icon={<MessagesIcon className="h-5 w-5 text-[#FF7A00]" />}
          title={t.notifications.messagesGroup}
          description={t.ui.notifMessagesDesc}
          activeCount={`${countActive(messagesKeys)}/${messagesKeys.length}`}
          isOpen={openSections.messages}
          onToggle={() => toggleSection('messages')}
        >
          <div className="space-y-3 pt-2 pb-1">
            <ToggleRow
              label={t.notifications.newMessages}
              desc={t.notificationsExtra.localNewMessagesDesc}
              checked={prefs.newMessages}
              onChange={(val) => updatePref('newMessages', val)}
            />
            <ToggleRow
              label={t.notifications.messageSounds}
              desc={t.notificationsExtra.localMessageSoundsDesc}
              checked={prefs.messageSounds}
              onChange={(val) => updatePref('messageSounds', val)}
            />
            <ToggleRow
              label={t.notifications.vibrations}
              desc={t.notificationsExtra.localVibrationsDesc}
              checked={prefs.vibrations}
              onChange={(val) => updatePref('vibrations', val)}
            />
          </div>
        </CategorySection>

        {!isClient ? (
          <CategorySection
            icon={<MissionsIcon className="h-5 w-5 text-[#FF7A00]" />}
            title={t.notifications.missionsGroup}
            description={t.ui.notifMissionsDesc}
            activeCount={`${countActive(missionsKeys)}/${missionsKeys.length}`}
            isOpen={openSections.missions}
            onToggle={() => toggleSection('missions')}
          >
            <div className="space-y-3 pt-2 pb-1">
              <ToggleRow
                label={t.notifications.newMissionRequests}
                desc={t.notificationsExtra.localNewMissionRequestsDesc}
                checked={prefs.newMissionRequests}
                onChange={(val) => updatePref('newMissionRequests', val)}
              />
              <ToggleRow
                label={t.notifications.newMissionProposals}
                desc={t.notificationsExtra.localNewMissionProposalsDesc}
                checked={prefs.newMissionProposals}
                onChange={(val) => updatePref('newMissionProposals', val)}
              />
              <ToggleRow
                label={t.notifications.missionAcceptance}
                desc={t.notificationsExtra.localMissionAcceptanceDesc}
                checked={prefs.missionAcceptance}
                onChange={(val) => updatePref('missionAcceptance', val)}
              />
              <ToggleRow
                label={t.notifications.missionStatusChanges}
                desc={t.notificationsExtra.localMissionStatusChangesDesc}
                checked={prefs.missionStatusChanges}
                onChange={(val) => updatePref('missionStatusChanges', val)}
              />
              <ToggleRow
                label={t.notifications.missionEndConfirmations}
                desc={t.notificationsExtra.localMissionEndConfirmationsDesc}
                checked={prefs.missionEndConfirmations}
                onChange={(val) => updatePref('missionEndConfirmations', val)}
              />
            </div>
          </CategorySection>
        ) : null}

        <CategorySection
          icon={<SecurityIcon className="h-5 w-5 text-[#FF7A00]" />}
          title={t.notifications.accountGroup}
          description={t.ui.notifAccountDesc}
          activeCount={`${countActive(accountKeys)}/${accountKeys.length}`}
          isOpen={openSections.account}
          onToggle={() => toggleSection('account')}
        >
          <div className="space-y-3 pt-2 pb-1">
            <ToggleRow
              label={t.notifications.profileVerification}
              desc={t.notificationsExtra.localProfileVerificationDesc}
              checked={prefs.profileVerification}
              onChange={(val) => updatePref('profileVerification', val)}
            />
            <ToggleRow
              label={t.notifications.importantChanges}
              desc={t.notificationsExtra.localImportantChangesDesc}
              checked={prefs.importantChanges}
              onChange={(val) => updatePref('importantChanges', val)}
            />
            <ToggleRow
              label={t.notifications.accountSecurityAlerts}
              desc={t.notificationsExtra.localAccountSecurityAlertsDesc}
              checked={prefs.accountSecurityAlerts}
              onChange={(val) => updatePref('accountSecurityAlerts', val)}
            />
          </div>
        </CategorySection>

        <CategorySection
          icon={<SungaOneIcon />}
          title={t.notifications.s1Group}
          description={t.ui.notifS1Desc}
          activeCount={`${countActive(s1Keys)}/${s1Keys.length}`}
          isOpen={openSections.s1}
          onToggle={() => toggleSection('s1')}
        >
          <div className="space-y-3 pt-2 pb-1">
            <ToggleRow
              label={t.notifications.s1Promotions}
              desc={t.notificationsExtra.localS1PromotionsDesc}
              checked={prefs.promotions}
              onChange={(val) => updatePref('promotions', val)}
            />
            <ToggleRow
              label={t.notifications.s1PromoExpiration}
              desc={t.notificationsExtra.localS1PromoExpirationDesc}
              checked={prefs.promoExpiration}
              onChange={(val) => updatePref('promoExpiration', val)}
            />
            <ToggleRow
              label={t.notifications.s1Deals}
              desc={t.notificationsExtra.localS1DealsDesc}
              checked={prefs.s1Deals}
              onChange={(val) => updatePref('s1Deals', val)}
            />
          </div>
        </CategorySection>
      </div>

      {/* Modal de confirmation de réinitialisation */}
      {showResetConfirm ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#151515]/60 p-4"
          onClick={() => setShowResetConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
            className="w-full max-w-sm rounded-3xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 text-[#151515] dark:text-[#FFFFFF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2.5 text-[#B42318]">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h3 id="reset-modal-title" className="text-[1.0625rem] font-extrabold">
                {t.ui.resetNotifTitle}
              </h3>
            </div>
            <p className="text-[0.875rem] text-[#4A4A4A] dark:text-[#A3A3A3] leading-relaxed">
              {t.ui.resetNotifBody}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] dark:border-[#333333] font-bold text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#2A2A2A]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#B42318] font-bold text-[#FFFFFF] hover:bg-[#991B1B]"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

interface CategorySectionProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  activeCount: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const CategorySection: React.FC<CategorySectionProps> = ({
  icon,
  title,
  description,
  activeCount,
  isOpen,
  onToggle,
  children,
}) => (
  <div className="py-3.5">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="flex w-full cursor-pointer items-center justify-between gap-3 text-start transition-colors hover:opacity-85"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF4EB] dark:bg-[#2B1C11]">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {title}
          </p>
          <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {description}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span className="rounded-full bg-[#F5F5F5] dark:bg-[#262626] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
          {activeCount}
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
        )}
      </div>
    </button>

    {isOpen ? <div className="mt-3 ps-13 sm:ps-13 pe-1">{children}</div> : null}
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  desc: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-2.5">
    <div className="min-w-0 flex-1">
      <p className="text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">{label}</p>
      <p className="mt-0.5 text-[0.75rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
        {desc}
      </p>
    </div>
    <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-0.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <div className="peer h-6 w-11 rounded-full bg-[#E5E5E5] dark:bg-[#2A2A2A] after:absolute after:start-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7A00] peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full" />
    </label>
  </div>
);
