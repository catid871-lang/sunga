import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BriefcaseBusiness,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  FileText,
  Inbox,
  MoreVertical,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { DEMO_PROVIDERS, DemoProvider } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { DEMO_CLIENT_PARTICIPANT } from '../../missions/missionDemoData';
import {
  computeMissionSummaryMetrics,
  filterMissionsForClient,
  filterMissionsForProvider,
  MISSION_STAGE_META,
  sortMissionsByActionPriority,
} from '../../missions/missionRules';
import {
  ClientMissionFilterTab,
  MissionActorRole,
  MissionNotification,
  MissionParticipant,
  MissionRecord,
  MissionWorkflowStage,
  ProviderMissionFilterTab,
} from '../../missions/missionTypes';
import { useMissions } from '../../missions/MissionContext';
import { SungaLoader } from '../SungaLoader';
import { MissionCard } from './MissionCard';
import { MissionDetailView } from './MissionDetailView';
import { NewMissionRequestModal } from './MissionModals';
import {
  SungaActionFeedback,
  SungaListReveal,
  SungaPressButton,
  SungaScreenTransition,
} from './SungaMotion';
import { formatMissionDateTime } from './MissionTimeline';

type MissionCategoryTab = 'all' | 'pending' | 'in_progress' | 'completed';

const FILTER_CLIENT_OPTIONS: ReadonlyArray<{ id: ClientMissionFilterTab; label: string }> = [
  { id: 'quotes_received', label: 'Devis reçus' },
  { id: 'accepted', label: 'Acceptées' },
  { id: 'cancelled', label: 'Annulées' },
  { id: 'history', label: 'Historique' },
];

const FILTER_PROVIDER_OPTIONS: ReadonlyArray<{ id: ProviderMissionFilterTab; label: string }> = [
  { id: 'new_requests', label: 'Nouvelles' },
  { id: 'quotes_sent', label: 'Devis envoyés' },
  { id: 'accepted', label: 'Acceptées' },
  { id: 'declined_cancelled', label: 'Annulées' },
];

function matchesCategoryTab(mission: MissionRecord, tab: MissionCategoryTab): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'pending':
      return (
        mission.stage === 'requested' ||
        mission.stage === 'awaiting_response' ||
        mission.stage === 'quote_sent'
      );
    case 'in_progress':
      return (
        mission.stage === 'quote_accepted' ||
        mission.stage === 'accepted' ||
        mission.stage === 'in_progress' ||
        mission.stage === 'work_declared_completed' ||
        mission.stage === 'disputed'
      );
    case 'completed':
      return mission.stage === 'completed';
  }
}

function matchesSearchQuery(mission: MissionRecord, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return [
    mission.reference,
    mission.title,
    mission.description,
    mission.serviceCategory ?? '',
    mission.client.fullName,
    mission.provider.fullName,
    mission.provider.profession ?? '',
    mission.locationLabel ?? '',
    mission.client.commune,
    mission.provider.commune,
  ]
    .join(' ')
    .toLowerCase()
    .includes(q);
}

function formatRelativeNotificationTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  ).getTime();
  const calendarDaysDiff = Math.round((startOfToday - startOfTarget) / 86400000);

  if (calendarDaysDiff === 0) return `Il y a ${diffHours} h`;
  if (calendarDaysDiff === 1) return 'Hier';
  if (calendarDaysDiff < 7) return `Il y a ${calendarDaysDiff} j`;
  if (calendarDaysDiff < 30) {
    return `Il y a ${Math.floor(calendarDaysDiff / 7)} sem.`;
  }
  return parsed.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

interface NotificationVisual {
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  toneClass: string;
}

function getNotificationVisual(category: MissionNotification['category']): NotificationVisual {
  switch (category) {
    case 'request':
      return {
        Icon: Inbox,
        toneClass: 'bg-[#FFF3E8] text-[#D96500] dark:bg-[#2B1D12] dark:text-[#FF9838]',
      };
    case 'quote':
      return {
        Icon: FileText,
        toneClass: 'bg-[#F3F3F1] text-[#151515] dark:bg-[#232321] dark:text-[#FFFFFF]',
      };
    case 'status':
      return {
        Icon: RefreshCw,
        toneClass: 'bg-[#F3F3F1] text-[#3F3F3D] dark:bg-[#232321] dark:text-[#D4D4D0]',
      };
    case 'completion':
      return {
        Icon: CheckCircle2,
        toneClass: 'bg-[#F4FAF6] text-[#1B6440] dark:bg-[#15241C] dark:text-[#7CE8AF]',
      };
    case 'dispute':
      return {
        Icon: AlertTriangle,
        toneClass: 'bg-[#FDF5F4] text-[#A6281E] dark:bg-[#281615] dark:text-[#F89C95]',
      };
  }
}

interface WebMissionsScreenProps {
  onBack?: () => void;
  initialMissionId?: string | null;
  onClearInitialMission?: () => void;
  clientParticipant?: MissionParticipant;
  lockedRole?: MissionActorRole;
}

export const WebMissionsScreen: React.FC<WebMissionsScreenProps> = ({
  onBack,
  initialMissionId = null,
  onClearInitialMission,
  clientParticipant = DEMO_CLIENT_PARTICIPANT,
  lockedRole,
}) => {
  const { t, language } = useSungaI18n();
  const {
    missions,
    notifications,
    activeRole,
    setActiveRole,
    unreadNotificationsCount,
    isLoaded,
    createMission,
    submitQuote,
    acceptQuote,
    declineQuote,
    proposeCounterOffer,
    acceptOfferCounter,
    declineOfferCounter,
    acceptRequest,
    declineRequest,
    startMission,
    declareCompleted,
    confirmCompleted,
    cancelMissionById,
    reportDispute,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoMissions,
  } = useMissions();

  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(initialMissionId);
  const [categoryTab, setCategoryTab] = useState<MissionCategoryTab>('all');
  const [clientFilter, setClientFilter] = useState<ClientMissionFilterTab | null>(null);
  const [providerFilter, setProviderFilter] = useState<ProviderMissionFilterTab | null>(null);
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<MissionWorkflowStage | 'all'>('all');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [showNotificationsView, setShowNotificationsView] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<MissionNotification | null>(
    null,
  );
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showProviderPicker, setShowProviderPicker] = useState(false);
  const [pickedProvider, setPickedProvider] = useState<DemoProvider | null>(null);
  const [screenFeedback, setScreenFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const effectiveRole: MissionActorRole = lockedRole ?? activeRole;
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (lockedRole && activeRole !== lockedRole) {
      setActiveRole(lockedRole);
    }
  }, [lockedRole, activeRole, setActiveRole]);

  useEffect(() => {
    if (initialMissionId) {
      setSelectedMissionId(initialMissionId);
      setShowNotificationsView(false);
      setSelectedNotification(null);
      onClearInitialMission?.();
    }
  }, [initialMissionId, onClearInitialMission]);

  useEffect(() => {
    if (!showHeaderMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowHeaderMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showHeaderMenu]);

  const roleNotifications = useMemo(
    () =>
      notifications
        .filter((n) => n.targetRole === effectiveRole)
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notifications, effectiveRole],
  );

  const selectedMission = useMemo(
    () => missions.find((m) => m.id === selectedMissionId) ?? null,
    [missions, selectedMissionId],
  );

  const metrics = useMemo(() => computeMissionSummaryMetrics(missions), [missions]);

  const secondaryFilterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    if (effectiveRole === 'client') {
      for (const opt of FILTER_CLIENT_OPTIONS) {
        map[opt.id] = filterMissionsForClient(missions, opt.id).length;
      }
    } else {
      for (const opt of FILTER_PROVIDER_OPTIONS) {
        map[opt.id] = filterMissionsForProvider(missions, opt.id).length;
      }
    }
    return map;
  }, [missions, effectiveRole]);

  const visibleMissions = useMemo(() => {
    let base: MissionRecord[];

    if (effectiveRole === 'client' && clientFilter) {
      base = filterMissionsForClient(missions, clientFilter, query, stageFilter);
    } else if (effectiveRole === 'provider' && providerFilter) {
      base = filterMissionsForProvider(missions, providerFilter, query, stageFilter);
    } else {
      base = missions.filter((m) => {
        if (!matchesCategoryTab(m, categoryTab)) return false;
        if (stageFilter !== 'all' && m.stage !== stageFilter) return false;
        if (!matchesSearchQuery(m, query)) return false;
        return true;
      });
    }

    return sortMissionsByActionPriority(base, effectiveRole);
  }, [missions, effectiveRole, categoryTab, clientFilter, providerFilter, query, stageFilter]);

  const handleSelectCategoryTab = (tab: MissionCategoryTab) => {
    setClientFilter(null);
    setProviderFilter(null);
    setStageFilter('all');
    setCategoryTab(tab);
  };

  const handleResetFilters = () => {
    setQuery('');
    setStageFilter('all');
    setCategoryTab('all');
    setClientFilter(null);
    setProviderFilter(null);
  };

  const handleSwitchRole = (nextRole: MissionActorRole) => {
    setActiveRole(nextRole);
    setShowNotificationsView(false);
    setSelectedNotification(null);
    setShowHeaderMenu(false);
    handleResetFilters();
  };

  const hasPanelFilterActive =
    stageFilter !== 'all' ||
    (effectiveRole === 'client' ? clientFilter !== null : providerFilter !== null);

  const activeAdvancedCount =
    (stageFilter !== 'all' ? 1 : 0) +
    ((effectiveRole === 'client' ? clientFilter !== null : providerFilter !== null) ? 1 : 0);

  const hasAnyFilterActive =
    hasPanelFilterActive || categoryTab !== 'all' || query.trim().length > 0;

  const categoryTabs: ReadonlyArray<{
    key: MissionCategoryTab;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: t.missions.tabAll, count: missions.length },
    { key: 'pending', label: t.missions.tabPending, count: metrics.pending },
    { key: 'in_progress', label: t.missions.tabInProgress, count: metrics.inProgress },
    { key: 'completed', label: t.missions.tabCompleted, count: metrics.completed },
  ];

  // 1. Fiche détaillée d'une mission
  if (selectedMission) {
    return (
      <SungaScreenTransition
        transitionKey={`detail-${selectedMission.id}`}
        className="mx-auto w-full max-w-4xl pb-12 font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
      >
        <MissionDetailView
          mission={selectedMission}
          role={effectiveRole}
          currentUserId={effectiveRole === 'client' ? clientParticipant.id : null}
          onBack={() => setSelectedMissionId(null)}
          onSubmitQuote={(input) => submitQuote(selectedMission.id, input)}
          onAcceptQuote={() => acceptQuote(selectedMission.id)}
          onDeclineQuote={(reason) => declineQuote(selectedMission.id, reason)}
          onSendCounterOffer={(input) => proposeCounterOffer(selectedMission.id, input)}
          onAcceptCounterOffer={() => acceptOfferCounter(selectedMission.id)}
          onDeclineCounterOffer={() => declineOfferCounter(selectedMission.id)}
          onAcceptRequest={() => acceptRequest(selectedMission.id)}
          onDeclineRequest={(reason) => declineRequest(selectedMission.id, reason)}
          onStartMission={() => startMission(selectedMission.id)}
          onDeclareCompleted={() => declareCompleted(selectedMission.id)}
          onConfirmCompleted={() => confirmCompleted(selectedMission.id)}
          onCancel={(input) => cancelMissionById(selectedMission.id, input)}
          onReportDispute={(input) => reportDispute(selectedMission.id, input)}
        />
      </SungaScreenTransition>
    );
  }

  // 2. Vue Notifications des missions
  if (showNotificationsView) {
    const selectedNotifVisual = selectedNotification
      ? getNotificationVisual(selectedNotification.category)
      : null;
    const SelectedNotifIcon = selectedNotifVisual?.Icon;

    return (
      <SungaScreenTransition
        transitionKey="missions-notifications"
        className="mx-auto w-full max-w-4xl space-y-5 pb-12 font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
      >
        <header className="flex items-center justify-between gap-2 border-b border-[#EAEAE8] dark:border-[#282826] pb-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedNotification(null);
                setShowNotificationsView(false);
              }}
              aria-label="Retour aux missions"
              className="sunga-pressable flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#F4F4F2] dark:text-[#FFFFFF] dark:hover:bg-[#222220]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <h1 className="truncate text-[1.25rem] font-extrabold leading-tight tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF]">
              Notifications
            </h1>
          </div>

          {unreadNotificationsCount > 0 ? (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(effectiveRole)}
              className="sunga-pressable inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#D96500] hover:bg-[#FFF3E8] dark:text-[#FF9838] dark:hover:bg-[#2B1D12]"
            >
              <CheckCheck className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              <span>Tout lire</span>
            </button>
          ) : null}
        </header>

        {roleNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F4F2] text-[#7A7A77] dark:bg-[#222220] dark:text-[#91918D]">
              <Bell className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
            </span>
            <p className="mt-4 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              Aucune notification
            </p>
            <p className="mt-1 max-w-xs text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              Les nouvelles demandes, devis et validations apparaîtront ici.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#ECECE9] border-y border-[#ECECE9] dark:divide-[#262624] dark:border-[#262624]">
            {roleNotifications.map((notif, index) => {
              const { Icon: NotifIcon, toneClass } = getNotificationVisual(notif.category);
              const relativeTime = formatRelativeNotificationTime(notif.createdAt);

              return (
                <li key={notif.id}>
                  <SungaListReveal index={index}>
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(notif.id);
                        setSelectedNotification({ ...notif, isRead: true });
                      }}
                      className={`sunga-pressable flex w-full cursor-pointer items-start gap-3.5 px-3 py-4 text-start transition-colors hover:bg-[#F9F9F8] dark:hover:bg-[#1B1B1A] sm:px-4 ${
                        notif.isRead ? '' : 'bg-[#FFFBF6] dark:bg-[#1E1914]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClass}`}
                      >
                        <NotifIcon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden={true} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p
                            className={`truncate text-[0.9375rem] leading-snug ${
                              notif.isRead
                                ? 'font-semibold text-[#3F3F3D] dark:text-[#D4D4D0]'
                                : 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                            }`}
                          >
                            {notif.title}
                          </p>
                          {relativeTime ? (
                            <span className="shrink-0 whitespace-nowrap text-[0.75rem] tabular-nums text-[#7A7A77] dark:text-[#91918D]">
                              {relativeTime}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-relaxed text-[#666664] dark:text-[#A3A3A0]">
                          {notif.body}
                        </p>
                        {!notif.isRead ? (
                          <p className="mt-1 text-[0.75rem] font-semibold text-[#D96500] dark:text-[#FF9838]">
                            Non lue
                          </p>
                        ) : null}
                      </div>
                    </button>
                  </SungaListReveal>
                </li>
              );
            })}
          </ul>
        )}

        {/* Panneau détail notification */}
        {selectedNotification && selectedNotifVisual && SelectedNotifIcon ? (
          <div
            className="sunga-backdrop-enter fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/50 p-0 sm:items-center sm:p-4"
            onClick={() => setSelectedNotification(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selectedNotification.title}
              className="sunga-sheet-enter w-full max-w-md rounded-t-3xl border border-[#EAEAE8] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD8] dark:bg-[#3A3A36] sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${selectedNotifVisual.toneClass}`}
                  >
                    <SelectedNotifIcon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden={true} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[1.0625rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                      {selectedNotification.title}
                    </h2>
                    <p className="mt-0.5 text-[0.75rem] tabular-nums text-[#666664] dark:text-[#A3A3A0]">
                      {formatMissionDateTime(selectedNotification.createdAt)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  aria-label="Fermer"
                  className="sunga-pressable flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F2] text-[#151515] hover:bg-[#E8E8E4] dark:bg-[#282826] dark:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-4 text-[0.9375rem] leading-relaxed text-[#3F3F3D] dark:text-[#D8D8D4]">
                {selectedNotification.body}
              </p>

              <div className="mt-4 flex items-center justify-between border-y border-[#ECECE9] py-2.5 text-[0.8125rem] dark:border-[#2A2A28]">
                <span className="text-[#666664] dark:text-[#A3A3A0]">Référence</span>
                <span className="font-mono font-semibold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                  {selectedNotification.missionReference}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <SungaPressButton
                  variant="outline"
                  onClick={() => setSelectedNotification(null)}
                  className="flex-1"
                >
                  Fermer
                </SungaPressButton>
                <SungaPressButton
                  variant="primary"
                  onClick={() => {
                    const targetId = selectedNotification.missionId;
                    setSelectedNotification(null);
                    setShowNotificationsView(false);
                    setSelectedMissionId(targetId);
                  }}
                  className="flex-1"
                >
                  Voir la mission
                </SungaPressButton>
              </div>
            </div>
          </div>
        ) : null}
      </SungaScreenTransition>
    );
  }

  // 3. Écran principal Mes missions
  return (
    <SungaScreenTransition
      transitionKey={`missions-list-${effectiveRole}`}
      className="mx-auto w-full max-w-4xl space-y-5 pb-24 font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
    >
      {/* En-tête éditorial sobre */}
      <header className="flex items-center justify-between gap-2 pb-0.5">
        <div className="flex min-w-0 items-center gap-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={t.common.back}
              className="sunga-pressable flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#F4F4F2] dark:text-[#FFFFFF] dark:hover:bg-[#222220]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={1.8} aria-hidden="true" />
            </button>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-[1.4375rem] font-extrabold leading-tight tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.6875rem]">
              {t.missions.title}
            </h1>
            <p className="truncate text-[0.8125rem] font-medium text-[#666664] dark:text-[#A3A3A0]">
              {language === 'fr' && effectiveRole === 'provider'
                ? 'Suivi des demandes, devis et interventions'
                : t.ui.myMissionsDesc}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowHeaderMenu(false);
              setShowNotificationsView(true);
            }}
            aria-label={
              unreadNotificationsCount > 0
                ? `Notifications des missions (${unreadNotificationsCount})`
                : 'Notifications des missions'
            }
            className="sunga-pressable relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#EAEAE8] bg-[#FFFFFF] text-[#151515] hover:border-[#D4D4D0] hover:bg-[#F7F7F5] dark:border-[#2C2C2A] dark:bg-[#1B1B1A] dark:text-[#FFFFFF] dark:hover:border-[#3D3D3A]"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            {unreadNotificationsCount > 0 ? (
              <span className="absolute -top-0.5 -end-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-[#FFFFFF] bg-[#FF7A00] px-1 text-[0.625rem] font-bold tabular-nums leading-none text-[#FFFFFF] dark:border-[#151515]">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            ) : null}
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowHeaderMenu((prev) => !prev)}
              aria-label="Options des missions"
              aria-expanded={showHeaderMenu}
              aria-haspopup="menu"
              className="sunga-pressable flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#F4F4F2] dark:text-[#FFFFFF] dark:hover:bg-[#222220]"
            >
              <MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            </button>

            {showHeaderMenu ? (
              <div
                role="menu"
                aria-label="Options de consultation des missions"
                className="sunga-panel-enter absolute end-0 top-[48px] z-30 w-60 rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] py-1.5 shadow-xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B]"
              >
                {!lockedRole ? (
                  <>
                    <p className="px-3.5 py-1.5 text-[0.75rem] font-semibold text-[#7A7A77] dark:text-[#91918D]">
                      Mode de consultation locale
                    </p>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSwitchRole('client')}
                      className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] hover:bg-[#F6F6F4] dark:text-[#FFFFFF] dark:hover:bg-[#252523]"
                    >
                      <span className="flex items-center gap-2">
                        <User className="h-4 w-4 text-[#666664]" aria-hidden="true" />
                        <span>Vue Client</span>
                      </span>
                      {activeRole === 'client' ? (
                        <span className="text-[0.75rem] font-bold text-[#FF7A00]">Actif</span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSwitchRole('provider')}
                      className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] hover:bg-[#F6F6F4] dark:text-[#FFFFFF] dark:hover:bg-[#252523]"
                    >
                      <span className="flex items-center gap-2">
                        <BriefcaseBusiness className="h-4 w-4 text-[#666664]" aria-hidden="true" />
                        <span>Vue Prestataire</span>
                      </span>
                      {activeRole === 'provider' ? (
                        <span className="text-[0.75rem] font-bold text-[#FF7A00]">Actif</span>
                      ) : null}
                    </button>

                    <div className="my-1 border-t border-[#ECECE9] dark:border-[#2A2A28]" />
                  </>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    setShowHeaderMenu(false);
                    try {
                      await resetDemoMissions();
                      setScreenFeedback({
                        tone: 'info',
                        message: 'Données de démonstration actualisées.',
                      });
                    } catch {
                      setScreenFeedback({
                        tone: 'error',
                        message: 'Impossible d’actualiser les missions pour le moment.',
                      });
                    }
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#5C5C5A] hover:bg-[#F6F6F4] hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:bg-[#252523] dark:hover:text-[#FFFFFF]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Actualiser la démo</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {screenFeedback ? (
        <SungaActionFeedback
          tone={screenFeedback.tone}
          message={screenFeedback.message}
          onDismiss={() => setScreenFeedback(null)}
        />
      ) : null}

      {/* Résumé visuel Prestataire — strictement masqué côté client */}
      {effectiveRole === 'provider' ? (
        <section
          aria-label="Synthèse de vos missions"
          data-testid="provider-missions-summary"
          className="overflow-hidden rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] shadow-[0_6px_24px_rgba(21,21,21,0.05)] dark:border-[#292927] dark:bg-[#1A1A19]"
        >
          <div className="grid grid-cols-3 divide-x divide-[#F1F1ED] dark:divide-[#262624]">
            <button
              type="button"
              onClick={() => handleSelectCategoryTab('pending')}
              className={`sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3.5 py-3.5 text-left transition-colors hover:bg-[#FAFAF8] dark:hover:bg-[#222220] sm:px-5 ${
                !hasPanelFilterActive && categoryTab === 'pending'
                  ? 'bg-[#FFF9F3] dark:bg-[#231B14]'
                  : ''
              }`}
            >
              <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
                À traiter
              </span>
              <span
                className={`mt-1 text-[1.375rem] font-extrabold leading-none tabular-nums tracking-[-0.025em] sm:text-[1.625rem] ${
                  metrics.pending > 0
                    ? 'text-[#FF7A00]'
                    : 'text-[#151515] dark:text-[#FFFFFF]'
                }`}
              >
                {metrics.pending}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectCategoryTab('in_progress')}
              className={`sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3.5 py-3.5 text-left transition-colors hover:bg-[#FAFAF8] dark:hover:bg-[#222220] sm:px-5 ${
                !hasPanelFilterActive && categoryTab === 'in_progress'
                  ? 'bg-[#FFF9F3] dark:bg-[#231B14]'
                  : ''
              }`}
            >
              <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
                En cours
              </span>
              <span className="mt-1 text-[1.375rem] font-extrabold leading-none tabular-nums tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.625rem]">
                {metrics.inProgress}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectCategoryTab('completed')}
              className={`sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3.5 py-3.5 text-left transition-colors hover:bg-[#FAFAF8] dark:hover:bg-[#222220] sm:px-5 ${
                !hasPanelFilterActive && categoryTab === 'completed'
                  ? 'bg-[#FFF9F3] dark:bg-[#231B14]'
                  : ''
              }`}
            >
              <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
                Clôturées
              </span>
              <span className="mt-1 text-[1.375rem] font-extrabold leading-none tabular-nums tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.625rem]">
                {metrics.completed}
              </span>
            </button>
          </div>
        </section>
      ) : null}

      {/* Sélecteur de catégories élégant — filets et soulignement animé (sans 3 grosses cartes) */}
      <nav
        aria-label="Filtrer par avancement"
        className="flex items-stretch gap-1 overflow-x-auto border-b border-[#EAEAE8] dark:border-[#282826] sm:gap-2"
      >
        {categoryTabs.map((tab) => {
          const isActive =
            !hasPanelFilterActive && categoryTab === tab.key;

          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleSelectCategoryTab(tab.key)}
              className={`relative flex min-h-[46px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 pb-3 pt-2 text-[0.875rem] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-3.5 ${
                isActive
                  ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                  : 'font-medium text-[#666664] hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[0.75rem] font-semibold tabular-nums ${
                  isActive
                    ? 'text-[#FF7A00]'
                    : 'text-[#8F8F8B] dark:text-[#7A7A76]'
                }`}
              >
                {tab.count}
              </span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-1 bottom-0 h-[2px] origin-center rounded-full bg-[#FF7A00] transition-transform duration-200 ease-out ${
                  isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Recherche épurée + filtres avancés */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-[#E6E6E3] bg-[#F8F8F7] ps-3.5 pe-2 transition-colors duration-150 focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:border-[#2C2C2A] dark:bg-[#1B1B1A] dark:focus-within:border-[#FF7A00] dark:focus-within:bg-[#20201E]">
            <Search className="h-4 w-4 shrink-0 text-[#7A7A77]" strokeWidth={1.8} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une mission, un client, une commune..."
              aria-label="Rechercher une mission"
              className="min-w-0 flex-1 bg-transparent text-[0.875rem] text-[#151515] placeholder:text-[#8A8A86] focus:outline-none dark:text-[#FFFFFF] dark:placeholder:text-[#7A7A76]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#7A7A77] transition-colors hover:bg-[#EAEAE6] dark:hover:bg-[#30302D]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersPanel((prev) => !prev)}
            aria-expanded={showFiltersPanel}
            aria-label={
              activeAdvancedCount > 0
                ? `Filtres (${activeAdvancedCount} actif)`
                : 'Filtres avancés'
            }
            className={`sunga-pressable flex h-11 min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 text-[0.8125rem] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
              showFiltersPanel || hasPanelFilterActive
                ? 'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
                : 'border-[#E6E6E3] bg-[#FFFFFF] text-[#151515] hover:border-[#D0D0CC] hover:bg-[#F7F7F5] dark:border-[#2C2C2A] dark:bg-[#1B1B1A] dark:text-[#FFFFFF] dark:hover:bg-[#242422]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            <span className="hidden sm:inline">Filtres</span>
            {activeAdvancedCount > 0 ? (
              <span className="text-[0.75rem] font-bold tabular-nums text-[#FF7A00]">
                {activeAdvancedCount}
              </span>
            ) : null}
          </button>
        </div>

        {/* Panneau filtres avancés animé */}
        {showFiltersPanel ? (
          <div className="sunga-panel-enter space-y-3.5 rounded-2xl border border-[#EAEAE8] bg-[#F8F8F7] p-4 dark:border-[#2A2A28] dark:bg-[#1B1B1A]">
            <div className="flex flex-wrap items-center gap-2">
              {(effectiveRole === 'client' ? FILTER_CLIENT_OPTIONS : FILTER_PROVIDER_OPTIONS).map(
                (opt) => {
                  const isActive =
                    effectiveRole === 'client'
                      ? clientFilter === opt.id
                      : providerFilter === opt.id;
                  const count = secondaryFilterCounts[opt.id] ?? 0;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setCategoryTab('all');
                        if (effectiveRole === 'client') {
                          setClientFilter((prev) =>
                            prev === opt.id ? null : (opt.id as ClientMissionFilterTab),
                          );
                        } else {
                          setProviderFilter((prev) =>
                            prev === opt.id ? null : (opt.id as ProviderMissionFilterTab),
                          );
                        }
                      }}
                      className={`sunga-pressable inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-semibold ${
                        isActive
                          ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
                          : 'border-[#E2E2DE] bg-[#FFFFFF] text-[#151515] hover:border-[#CBCBC7] dark:border-[#32322F] dark:bg-[#232321] dark:text-[#FFFFFF] dark:hover:border-[#454541]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {count > 0 ? (
                        <span
                          className={`text-[0.75rem] tabular-nums ${
                            isActive ? 'text-[#FFFFFF]/85' : 'text-[#7A7A77] dark:text-[#91918D]'
                          }`}
                        >
                          {count}
                        </span>
                      ) : null}
                    </button>
                  );
                },
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={stageFilter}
                onChange={(e) => {
                  setClientFilter(null);
                  setProviderFilter(null);
                  setStageFilter(e.target.value as MissionWorkflowStage | 'all');
                }}
                aria-label="Filtrer par étape précise"
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#E2E2DE] bg-[#FFFFFF] px-3 text-[0.8125rem] font-semibold text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321] dark:text-[#FFFFFF]"
              >
                <option value="all">Toutes les étapes</option>
                {(Object.keys(MISSION_STAGE_META) as MissionWorkflowStage[]).map((stage) => (
                  <option key={stage} value={stage}>
                    {MISSION_STAGE_META[stage].label}
                  </option>
                ))}
              </select>

              {hasAnyFilterActive ? (
                <SungaPressButton variant="ghost" size="sm" onClick={handleResetFilters}>
                  Réinitialiser
                </SungaPressButton>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Résumé discret quand un filtre avancé ou recherche est actif */}
      {hasAnyFilterActive && isLoaded ? (
        <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
          <span className="tabular-nums">
            {visibleMissions.length <= 1
              ? `${visibleMissions.length} mission trouvée`
              : `${visibleMissions.length} missions trouvées`}
          </span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="cursor-pointer font-semibold text-[#D96500] hover:underline dark:text-[#FF9838]"
          >
            Effacer les filtres
          </button>
        </div>
      ) : null}

      {/* Chargement / État vide / Liste éditoriale */}
      {!isLoaded ? (
        <div className="flex min-h-[240px] items-center justify-center">
          <SungaLoader variant="screen" />
        </div>
      ) : visibleMissions.length === 0 ? (
        <div className="sunga-feedback-enter flex flex-col items-center justify-center rounded-2xl border border-[#ECECE9] bg-[#FAFAFA] px-5 py-14 text-center dark:border-[#262624] dark:bg-[#191918]">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFFFF] text-[#7A7A77] border border-[#E8E8E4] dark:border-[#2E2E2B] dark:bg-[#222220] dark:text-[#9A9A96]">
            <ClipboardList className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
          </span>
          <p className="mt-4 text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {hasAnyFilterActive
              ? 'Aucune mission ne correspond'
              : 'Aucune mission pour le moment'}
          </p>
          <p className="mt-1 max-w-sm text-[0.8125rem] leading-relaxed text-[#666664] dark:text-[#A3A3A0]">
            {hasAnyFilterActive
              ? 'Essayez un autre mot-clé ou réinitialisez les filtres actifs.'
              : effectiveRole === 'provider'
                ? 'Les nouvelles demandes des clients apparaîtront directement dans cet espace.'
                : 'Créez une demande de devis pour démarrer un suivi avec un prestataire.'}
          </p>
          {hasAnyFilterActive ? (
            <div className="mt-4">
              <SungaPressButton variant="outline" size="sm" onClick={handleResetFilters}>
                Réinitialiser les filtres
              </SungaPressButton>
            </div>
          ) : null}
        </div>
      ) : (
        <div
          key={`${categoryTab}-${clientFilter ?? ''}-${providerFilter ?? ''}-${stageFilter}`}
          className={
            effectiveRole === 'provider'
              ? 'overflow-hidden rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] shadow-[0_6px_24px_rgba(21,21,21,0.05)] dark:border-[#292927] dark:bg-[#1A1A19]'
              : 'overflow-hidden rounded-2xl border border-[#EAEAE8] bg-[#FFFFFF] dark:border-[#282826] dark:bg-[#181817]'
          }
        >
          {visibleMissions.map((mission, index) => (
            <SungaListReveal key={mission.id} index={index}>
              <MissionCard
                mission={mission}
                role={effectiveRole}
                onOpen={(m) => setSelectedMissionId(m.id)}
                showDivider={index < visibleMissions.length - 1}
              />
            </SungaListReveal>
          ))}
        </div>
      )}

      {/* Bouton flottant Nouvelle demande (Client uniquement) */}
      {effectiveRole === 'client' ? (
        <button
          type="button"
          onClick={() => setShowProviderPicker(true)}
          aria-label={t.missions.newRequest}
          className="sunga-pressable fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] end-4 z-30 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] text-[#FFFFFF] shadow-[0_8px_24px_rgba(255,122,0,0.34)] hover:bg-[#E86E00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] sm:end-[max(1.5rem,calc(50%-28rem+1.5rem))]"
        >
          <Plus className="h-6 w-6 stroke-[2.25]" aria-hidden="true" />
        </button>
      ) : null}

      {/* Sélecteur de prestataire (Client) */}
      {showProviderPicker ? (
        <div
          className="sunga-backdrop-enter fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/50 p-0 sm:items-center sm:p-4"
          onClick={() => setShowProviderPicker(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choisir un prestataire"
            className="sunga-sheet-enter flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-[#EAEAE8] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD8] dark:bg-[#3A3A36] sm:hidden" />
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Choisir un prestataire
              </h2>
              <button
                type="button"
                onClick={() => setShowProviderPicker(false)}
                aria-label="Fermer"
                className="sunga-pressable flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F2] text-[#151515] dark:bg-[#282826] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="divide-y divide-[#ECECE9] overflow-y-auto pr-1 dark:divide-[#2A2A28]">
              {DEMO_PROVIDERS.map((prov) => (
                <li key={prov.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPickedProvider(prov);
                      setShowProviderPicker(false);
                    }}
                    className="sunga-pressable flex w-full cursor-pointer items-center gap-3 py-3 text-start hover:bg-[#F9F9F8] dark:hover:bg-[#232321]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#151515] text-[0.8125rem] font-bold text-[#FFFFFF] dark:bg-[#2A2A28]">
                      {prov.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                        {prov.fullName}
                      </p>
                      <p className="truncate text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                        {prov.profession} · {prov.commune}
                      </p>
                    </div>
                    <span className="shrink-0 text-[0.8125rem] font-bold text-[#FF7A00]">
                      Choisir
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {pickedProvider ? (
        <NewMissionRequestModal
          isOpen={true}
          client={clientParticipant}
          provider={{
            id: pickedProvider.id,
            fullName: pickedProvider.fullName,
            initials: pickedProvider.initials,
            commune: pickedProvider.commune,
            quartier: pickedProvider.quartier,
            profession: pickedProvider.profession,
          }}
          onClose={() => setPickedProvider(null)}
          onSubmit={(payload) => {
            const res = createMission(payload);
            if (res.success && res.mission) {
              setSelectedMissionId(res.mission.id);
            }
            return res;
          }}
        />
      ) : null}
    </SungaScreenTransition>
  );
};
