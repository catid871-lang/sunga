import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  FileCheck,
  MessageSquare,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadSavedNotificationPreferences,
  NotificationPreferences,
  saveNotificationPreferences,
} from '../../utils/settingsPreferences';

export const NotificationsSettings: React.FC = () => {
  const { t } = useSungaI18n();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    loadSavedNotificationPreferences().then(setPrefs);
  }, []);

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
    setNotice('Toutes les notifications sont désormais activées.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handleDisableAll = async () => {
    const allDisabled = Object.keys(prefs).reduce((acc, k) => {
      acc[k as keyof NotificationPreferences] = false;
      return acc;
    }, {} as NotificationPreferences);
    setPrefs(allDisabled);
    await saveNotificationPreferences(allDisabled);
    setNotice('Toutes les notifications sont désormais désactivées.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handleResetDefaults = async () => {
    setPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
    await saveNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
    setNotice('Paramètres de notification par défaut restaurés.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Notice locale */}
      {notice ? (
        <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/10 p-3.5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
          <CheckCircle2 className="h-5 w-5 text-[#FF7900]" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Boutons d'action globale */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={handleEnableAll}
          className="cursor-pointer rounded-xl bg-[#000000] dark:bg-[#1E293B] px-3.5 py-2.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#FF7900] transition-colors"
        >
          {t.notifications.enableAll}
        </button>
        <button
          type="button"
          onClick={handleDisableAll}
          className="cursor-pointer rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] px-3.5 py-2.5 text-[0.8125rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900] transition-colors"
        >
          {t.notifications.disableAll}
        </button>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#0F172A] px-3.5 py-2.5 text-[0.8125rem] font-bold text-[#000000] dark:text-[#CBD5E1] hover:border-[#FF7900] transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.notifications.restoreDefaults}</span>
        </button>
      </div>

      {/* A. Messages */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2.5 border-b border-[#D9D9D9] dark:border-[#1E293B] pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7900]/10 text-[#FF7900]">
            <MessageSquare className="h-4 w-4" />
          </div>
          <h3 className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[1.0625rem]">
            {t.notifications.messagesGroup}
          </h3>
        </div>

        <ToggleRow
          label={t.notifications.newMessages}
          desc="Recevoir une alerte visuelle lors d’un nouveau message de client ou prestataire."
          checked={prefs.newMessages}
          onChange={(val) => updatePref('newMessages', val)}
        />
        <ToggleRow
          label={t.notifications.messageSounds}
          desc="Émettre un son distinctif à la réception d’un message."
          checked={prefs.messageSounds}
          onChange={(val) => updatePref('messageSounds', val)}
        />
        <ToggleRow
          label={t.notifications.vibrations}
          desc="Faire vibrer le téléphone lors d’un message entrant."
          checked={prefs.vibrations}
          onChange={(val) => updatePref('vibrations', val)}
        />
      </section>

      {/* B. Missions */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2.5 border-b border-[#D9D9D9] dark:border-[#1E293B] pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7900]/10 text-[#FF7900]">
            <FileCheck className="h-4 w-4" />
          </div>
          <h3 className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[1.0625rem]">
            {t.notifications.missionsGroup}
          </h3>
        </div>

        <ToggleRow
          label={t.notifications.newMissionRequests}
          desc="Notification lorsqu’un client demande une intervention dans votre commune."
          checked={prefs.newMissionRequests}
          onChange={(val) => updatePref('newMissionRequests', val)}
        />
        <ToggleRow
          label={t.notifications.newMissionProposals}
          desc="Nouvelle proposition tarifaire ou devis envoyé par un technicien."
          checked={prefs.newMissionProposals}
          onChange={(val) => updatePref('newMissionProposals', val)}
        />
        <ToggleRow
          label={t.notifications.missionAcceptance}
          desc="Alerte lorsqu’une mission est acceptée par les deux parties."
          checked={prefs.missionAcceptance}
          onChange={(val) => updatePref('missionAcceptance', val)}
        />
        <ToggleRow
          label={t.notifications.missionStatusChanges}
          desc="Changement d’état : en route, sur place, en cours de travaux."
          checked={prefs.missionStatusChanges}
          onChange={(val) => updatePref('missionStatusChanges', val)}
        />
        <ToggleRow
          label={t.notifications.missionEndConfirmations}
          desc="Confirmation de clôture des travaux et demande d’évaluation client."
          checked={prefs.missionEndConfirmations}
          onChange={(val) => updatePref('missionEndConfirmations', val)}
        />
      </section>

      {/* C. Compte & Sécurité */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2.5 border-b border-[#D9D9D9] dark:border-[#1E293B] pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7900]/10 text-[#FF7900]">
            <Shield className="h-4 w-4" />
          </div>
          <h3 className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[1.0625rem]">
            {t.notifications.accountGroup}
          </h3>
        </div>

        <ToggleRow
          label={t.notifications.profileVerification}
          desc="Notification lorsque l’administration valide ou demande une pièce complémentaire."
          checked={prefs.profileVerification}
          onChange={(val) => updatePref('profileVerification', val)}
        />
        <ToggleRow
          label={t.notifications.importantChanges}
          desc="Modifications des coordonnées, mot de passe ou politique de l’application."
          checked={prefs.importantChanges}
          onChange={(val) => updatePref('importantChanges', val)}
        />
        <ToggleRow
          label={t.notifications.accountSecurityAlerts}
          desc="Tentatives de connexion inhabituelles et alertes de sécurité."
          checked={prefs.accountSecurityAlerts}
          onChange={(val) => updatePref('accountSecurityAlerts', val)}
        />
      </section>

      {/* D. SUNGA ONE */}
      <section className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2.5 border-b border-[#D9D9D9] dark:border-[#1E293B] pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7900]/10 text-[#FF7900]">
            <Sparkles className="h-4 w-4" />
          </div>
          <h3 className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[1.0625rem]">
            {t.notifications.s1Group}
          </h3>
        </div>

        <ToggleRow
          label={t.notifications.s1Promotions}
          desc="Alertes de performances de vos photos et vidéos mises en avant."
          checked={prefs.promotions}
          onChange={(val) => updatePref('promotions', val)}
        />
        <ToggleRow
          label={t.notifications.s1PromoExpiration}
          desc="Avis 48h avant l’expiration de votre forfait de mise en avant À LA UNE."
          checked={prefs.promoExpiration}
          onChange={(val) => updatePref('promoExpiration', val)}
        />
        <ToggleRow
          label={t.notifications.s1Deals}
          desc="Nouveaux avantages exclusifs réservés aux prestataires SUNGA ONE."
          checked={prefs.s1Deals}
          onChange={(val) => updatePref('s1Deals', val)}
        />
      </section>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  desc: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-2">
    <div className="flex-1">
      <p className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[0.9375rem]">{label}</p>
      <p className="text-[0.8125rem] text-[#737373] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
        {desc}
      </p>
    </div>
    <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-1">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <div className="peer h-6 w-11 rounded-full bg-[#D9D9D9] dark:bg-[#334155] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-[#FFFFFF] after:transition-all after:content-[''] peer-checked:bg-[#FF7900] peer-checked:after:translate-x-full" />
    </label>
  </div>
);
