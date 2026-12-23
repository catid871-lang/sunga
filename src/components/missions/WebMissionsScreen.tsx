import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BriefcaseBusiness,
  CheckCheck,
  CheckCircle2,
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
import { MissionCard } from './MissionCard';
import { MissionDetailView } from './MissionDetailView';
import { NewMissionRequestModal } from './MissionModals';
import { formatMissionDateTime } from './MissionTimeline';

type SummaryTileKey = 'pending' | 'in_progress' | 'completed';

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

function matchesSummaryTile(mission: MissionRecord, tile: SummaryTileKey): boolean {
  switch (tile) {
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

  if (diffMin < 1) return 'à l’instant';
  if (diffMin < 60) return `il y a ${diffMin} min`;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  ).getTime();
  const calendarDaysDiff = Math.round((startOfToday - startOfTarget) / 86400000);

  if (calendarDaysDiff === 0) return `il y a ${diffHours} h`;
  if (calendarDaysDiff === 1) return 'hier';
  if (calendarDaysDiff < 7) return `il y a ${calendarDaysDiff} j`;
  if (calendarDaysDiff < 30) {
    return `il y a ${Math.floor(calendarDaysDiff / 7)} sem.`;
  }
  return parsed.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

interface NotificationVisual {
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  circleClass: string;
}

function getNotificationVisual(category: MissionNotification['category']): NotificationVisual {
  switch (category) {
    case 'request':
      return {
        Icon: Inbox,
        circleClass: 'bg-[#FFF3E6] text-[#D96500] dark:bg-[#2E1E12] dark:text-[#FF9E44]',
      };
    case 'quote':
      return {
        Icon: FileText,
        circleClass: 'bg-[#EBF4FF] text-[#1D6FE2] dark:bg-[#16273B] dark:text-[#60A5FA]',
      };
    case 'status':
      return {
        Icon: RefreshCw,
        circleClass: 'bg-[#EEF2FF] text-[#4338CA] dark:bg-[#1F2340] dark:text-[#A5B4FC]',
      };
    case 'completion':
      return {
        Icon: CheckCircle2,
        circleClass: 'bg-[#E7F8F1] text-[#0E8A5C] dark:bg-[#122B22] dark:text-[#34D399]',
      };
    case 'dispute':
      return {
        Icon: AlertTriangle,
        circleClass: 'bg-[#FEF2F2] text-[#C62828] dark:bg-[#311717] dark:text-[#FCA5A5]',
      };
  }
}

const EmptyStateIllustration: React.FC = () => (
  <svg
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="mx-auto h-24 w-24"
    aria-hidden="true"
  >
    <circle cx="48" cy="48" r="38" className="fill-[#FFF4EB] dark:fill-[#261B12]" />
    <rect
      x="28"
      y="24"
      width="40"
      height="50"
      rx="10"
      className="fill-[#FFFFFF] stroke-[#FFD2A8] dark:fill-[#1C1C1C] dark:stroke-[#5C3618]"
      strokeWidth="2.5"
    />
    <rect
      x="39"
      y="18"
      width="18"
      height="10"
      rx="5"
      className="fill-[#FF7A00]"
    />
    <rect
      x="37"
      y="38"
      width="22"
      height="4.5"
      rx="2.25"
      className="fill-[#E8E8E8] dark:fill-[#333333]"
    />
    <rect
      x="37"
      y="48"
      width="16"
      height="4.5"
      rx="2.25"
      className="fill-[#EFEFEF] dark:fill-[#2B2B2B]"
    />
    <circle cx="67" cy="66" r="11" className="fill-[#FF7A00]" />
    <path
      d="M62.5 66.2L65.4 69.1L71.5 63"
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface WebMissionsScreenProps {
  onBack?: () => void;
  initialMissionId?: string | null;
  onClearInitialMission?: () => void;
  clientParticipant?: MissionParticipant;
}

export const WebMissionsScreen: React.FC<WebMissionsScreenProps> = ({
  onBack,
  initialMissionId = null,
  onClearInitialMission,
  clientParticipant = DEMO_CLIENT_PARTICIPANT,
}) => {
  const {
    missions,
    notifications,
    activeRole,
    setActiveRole,
    unreadNotificationsCount,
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
  const [summaryFilter, setSummaryFilter] = useState<SummaryTileKey | null>(null);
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
  const menuRef = useRef<HTMLDivElement | null>(null);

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
        .filter((n) => n.targetRole === activeRole)
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notifications, activeRole],
  );

  const selectedMission = useMemo(
    () => missions.find((m) => m.id === selectedMissionId) ?? null,
    [missions, selectedMissionId],
  );

  const metrics = useMemo(() => computeMissionSummaryMetrics(missions), [missions]);

  const secondaryFilterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    if (activeRole === 'client') {
      for (const opt of FILTER_CLIENT_OPTIONS) {
        map[opt.id] = filterMissionsForClient(missions, opt.id).length;
      }
    } else {
      for (const opt of FILTER_PROVIDER_OPTIONS) {
        map[opt.id] = filterMissionsForProvider(missions, opt.id).length;
      }
    }
    return map;
  }, [missions, activeRole]);

  const visibleMissions = useMemo(() => {
    let base: MissionRecord[];

    if (activeRole === 'client' && clientFilter) {
      base = filterMissionsForClient(missions, clientFilter, query, stageFilter);
    } else if (activeRole === 'provider' && providerFilter) {
      base = filterMissionsForProvider(missions, providerFilter, query, stageFilter);
    } else {
      base = missions.filter((m) => {
        if (summaryFilter && !matchesSummaryTile(m, summaryFilter)) return false;
        if (stageFilter !== 'all' && m.stage !== stageFilter) return false;
        if (!matchesSearchQuery(m, query)) return false;
        return true;
      });
    }

    return sortMissionsByActionPriority(base, activeRole);
  }, [missions, activeRole, summaryFilter, clientFilter, providerFilter, query, stageFilter]);

  const handleToggleSummaryTile = (tile: SummaryTileKey) => {
    setClientFilter(null);
    setProviderFilter(null);
    setStageFilter('all');
    setSummaryFilter((prev) => (prev === tile ? null : tile));
  };

  const handleSwitchRole = (nextRole: MissionActorRole) => {
    setActiveRole(nextRole);
    setShowNotificationsView(false);
    setSelectedNotification(null);
    setShowHeaderMenu(false);
    setClientFilter(null);
    setProviderFilter(null);
    setStageFilter('all');
    setSummaryFilter(null);
  };

  const hasPanelFilterActive =
    stageFilter !== 'all' ||
    (activeRole === 'client' ? clientFilter !== null : providerFilter !== null);

  const hasAnyFilterActive =
    hasPanelFilterActive || summaryFilter !== null || query.trim().length > 0;

  const summaryTiles: ReadonlyArray<{
    key: SummaryTileKey;
    label: string;
    count: number;
  }> = [
    { key: 'pending', label: 'En attente', count: metrics.pending },
    { key: 'in_progress', label: 'En cours', count: metrics.inProgress },
    { key: 'completed', label: 'Terminées', count: metrics.completed },
  ];

  // 1. Page détail d'une mission
  if (selectedMission) {
    return (
      <div className="mx-auto max-w-3xl pb-10 text-[#151515] dark:text-[#FFFFFF]">
        <MissionDetailView
          mission={selectedMission}
          role={activeRole}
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
      </div>
    );
  }

  // 2. Page dédiée des notifications
  if (showNotificationsView) {
    const selectedNotifVisual = selectedNotification
      ? getNotificationVisual(selectedNotification.category)
      : null;
    const SelectedNotifIcon = selectedNotifVisual?.Icon;

    return (
      <div className="mx-auto max-w-3xl space-y-4 pb-10 text-[#151515] dark:text-[#FFFFFF]">
        <header className="flex items-center justify-between gap-2 pb-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedNotification(null);
                setShowNotificationsView(false);
              }}
              aria-label="Retour aux missions"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#242424]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <h1 className="whitespace-nowrap text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
              Notifications
            </h1>
          </div>

          {unreadNotificationsCount > 0 ? (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(activeRole)}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold text-[#FF7A00] transition-colors hover:bg-[#FFF4EB] dark:hover:bg-[#241B14]"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>Tout lire</span>
            </button>
          ) : null}
        </header>

        {roleNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <EmptyStateIllustration />
            <p className="mt-4 text-[0.9375rem] font-semibold text-[#4A4A4A] dark:text-[#B5B5B5]">
              Rien ici pour l’instant
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {roleNotifications.map((notif) => {
              const { Icon: NotifIcon, circleClass } = getNotificationVisual(notif.category);
              const relativeTime = formatRelativeNotificationTime(notif.createdAt);

              return (
                <li key={notif.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(notif.id);
                      setSelectedNotification({ ...notif, isRead: true });
                    }}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-start transition-all duration-150 hover:border-[#FFD2A8] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                      notif.isRead
                        ? 'border-[#ECECEC] bg-[#FFFFFF] dark:border-[#2A2A2A] dark:bg-[#1C1C1C]'
                        : 'border-[#FFD7AE] bg-[#FFFBF7] dark:border-[#5C3618] dark:bg-[#221A14]'
                    }`}
                  >
                    <div
                      className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${circleClass}`}
                    >
                      <NotifIcon className="h-5 w-5" aria-hidden={true} />
                      {!notif.isRead ? (
                        <span
                          className="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FFFFFF] bg-[#FF7A00] dark:border-[#221A14]"
                          aria-label="Non lue"
                        />
                      ) : null}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={`truncate text-[0.9375rem] leading-snug ${
                            notif.isRead
                              ? 'font-semibold text-[#151515] dark:text-[#FFFFFF]'
                              : 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                          }`}
                        >
                          {notif.title}
                        </p>
                        {relativeTime ? (
                          <span className="shrink-0 whitespace-nowrap text-[0.75rem] font-medium text-[#7A7A7A] dark:text-[#A3A3A3]">
                            {relativeTime}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[0.8125rem] text-[#5C5C5C] dark:text-[#B5B5B5]">
                        {notif.body}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Détail d'une notification : affiche le message complet et la référence MIS-LOC-... */}
        {selectedNotification && selectedNotifVisual && SelectedNotifIcon ? (
          <div
            className="fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
            onClick={() => setSelectedNotification(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={selectedNotification.title}
              className="w-full max-w-md rounded-t-3xl border border-[#ECECEC] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2E] dark:bg-[#1C1C1C] dark:text-[#FFFFFF] sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E0E0E0] dark:bg-[#3A3A3A] sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${selectedNotifVisual.circleClass}`}
                  >
                    <SelectedNotifIcon className="h-5 w-5" aria-hidden={true} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[1.0625rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                      {selectedNotification.title}
                    </h2>
                    <p className="mt-0.5 text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {formatMissionDateTime(selectedNotification.createdAt)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  aria-label="Fermer"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F5] text-[#151515] hover:bg-[#EAEAEA] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-4 text-[0.9375rem] leading-relaxed text-[#333333] dark:text-[#E5E5E5]">
                {selectedNotification.body}
              </p>

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F7F7F7] px-3.5 py-2.5 text-[0.8125rem] dark:bg-[#242424]">
                <span className="text-[#6E6E6E] dark:text-[#A3A3A3]">Référence</span>
                <span className="font-mono font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {selectedNotification.missionReference}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  className="min-h-[44px] flex-1 cursor-pointer rounded-2xl bg-[#F5F5F5] px-4 text-[0.875rem] font-semibold text-[#151515] transition-colors hover:bg-[#EAEAEA] dark:bg-[#2A2A2A] dark:text-[#FFFFFF] dark:hover:bg-[#333333]"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedNotification.missionId;
                    setSelectedNotification(null);
                    setShowNotificationsView(false);
                    setSelectedMissionId(targetId);
                  }}
                  className="min-h-[44px] flex-1 cursor-pointer rounded-2xl bg-[#FF7A00] px-4 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00]"
                >
                  Voir la mission
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // 3. Écran principal Mes missions
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24 text-[#151515] dark:text-[#FFFFFF]">
      {/* En-tête épuré : retour, titre « Mes missions » toujours entier, cloche, ⋮ */}
      <header className="flex items-center justify-between gap-2 pb-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#242424]"
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          ) : null}
          <h1 className="shrink-0 whitespace-nowrap text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
            Mes missions
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setShowHeaderMenu(false);
              setShowNotificationsView(true);
            }}
            aria-label="Notifications des missions"
            className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#242424]"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadNotificationsCount > 0 ? (
              <span className="absolute top-1 end-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[0.65rem] font-bold leading-none text-[#FFFFFF]">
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
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#242424]"
            >
              <MoreVertical className="h-5 w-5" aria-hidden="true" />
            </button>

            {showHeaderMenu ? (
              <div
                role="menu"
                aria-label="Options de consultation des missions"
                className="absolute end-0 top-[44px] z-30 w-60 rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] py-1.5 shadow-xl dark:border-[#2E2E2E] dark:bg-[#1E1E1E]"
              >
                <p className="px-3.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-[#6E6E6E] dark:text-[#A3A3A3]">
                  Mode de consultation locale
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSwitchRole('client')}
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#2A2A2A]"
                >
                  <span className="flex items-center gap-2">
                    <User className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                    <span>Vue Client</span>
                  </span>
                  {activeRole === 'client' ? (
                    <span className="h-2 w-2 rounded-full bg-[#FF7A00]" />
                  ) : null}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleSwitchRole('provider')}
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] hover:bg-[#F5F5F5] dark:text-[#FFFFFF] dark:hover:bg-[#2A2A2A]"
                >
                  <span className="flex items-center gap-2">
                    <BriefcaseBusiness className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                    <span>Vue Prestataire</span>
                  </span>
                  {activeRole === 'provider' ? (
                    <span className="h-2 w-2 rounded-full bg-[#FF7A00]" />
                  ) : null}
                </button>

                <div className="my-1 border-t border-[#EFEFEF] dark:border-[#2E2E2E]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    void resetDemoMissions();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#6E6E6E] hover:bg-[#F5F5F5] hover:text-[#151515] dark:text-[#A3A3A3] dark:hover:bg-[#2A2A2A] dark:hover:text-[#FFFFFF]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Actualiser la démo</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* 3 grandes tuiles cliquables fusionnant compteurs et filtres */}
      <div
        className="grid grid-cols-3 gap-2.5"
        role="group"
        aria-label="Filtrer par avancement"
      >
        {summaryTiles.map((tile) => {
          const isActive = summaryFilter === tile.key;
          return (
            <button
              key={tile.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleToggleSummaryTile(tile.key)}
              className={`flex min-h-[78px] cursor-pointer flex-col items-center justify-center rounded-2xl px-2 py-3 text-center transition-all duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
                isActive
                  ? 'bg-[#FF7A00] text-[#FFFFFF] shadow-[0_8px_20px_rgba(255,122,0,0.28)]'
                  : 'bg-[#F6F6F6] text-[#151515] hover:bg-[#EFEFEF] dark:bg-[#1E1E1E] dark:text-[#FFFFFF] dark:hover:bg-[#262626]'
              }`}
            >
              <span
                className={`text-[1.5rem] font-extrabold tabular-nums leading-none ${
                  isActive
                    ? 'text-[#FFFFFF]'
                    : tile.key === 'in_progress'
                      ? 'text-[#FF7A00]'
                      : 'text-[#151515] dark:text-[#FFFFFF]'
                }`}
              >
                {tile.count}
              </span>
              <span
                className={`mt-1.5 whitespace-nowrap text-[0.75rem] font-semibold leading-none sm:text-[0.8125rem] ${
                  isActive
                    ? 'text-[#FFFFFF]/95'
                    : 'text-[#666666] dark:text-[#A3A3A3]'
                }`}
              >
                {tile.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Recherche courte + bouton filtre */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-[#F6F6F6] ps-3.5 pe-2 transition-colors focus-within:bg-[#FFFFFF] focus-within:ring-1 focus-within:ring-[#FF7A00] dark:bg-[#1E1E1E] dark:focus-within:bg-[#242424]">
            <Search className="h-4 w-4 shrink-0 text-[#7A7A7A]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher"
              aria-label="Rechercher"
              className="min-w-0 flex-1 bg-transparent text-[0.875rem] text-[#151515] placeholder:text-[#7A7A7A] focus:outline-none dark:text-[#FFFFFF] dark:placeholder:text-[#A3A3A3]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#7A7A7A] hover:bg-[#EAEAEA] dark:hover:bg-[#333333]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersPanel((prev) => !prev)}
            aria-expanded={showFiltersPanel}
            aria-label="Filtres"
            className={`relative flex h-11 min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 text-[0.8125rem] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
              showFiltersPanel || hasPanelFilterActive
                ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]'
                : 'bg-[#F6F6F6] text-[#151515] hover:bg-[#EAEAEA] dark:bg-[#1E1E1E] dark:text-[#FFFFFF] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Filtres</span>
            {hasPanelFilterActive ? (
              <span
                className="absolute top-2 end-2 h-2 w-2 rounded-full bg-[#FF7A00] sm:static sm:h-1.5 sm:w-1.5"
                aria-hidden="true"
              />
            ) : null}
          </button>
        </div>

        {/* Panneau filtre : Devis reçus, Acceptées, Annulées, Historique + étapes */}
        {showFiltersPanel ? (
          <div className="space-y-3 rounded-2xl border border-[#ECECEC] bg-[#FAFAFA] p-3.5 dark:border-[#2A2A2A] dark:bg-[#1B1B1B]">
            <div className="flex flex-wrap items-center gap-2">
              {(activeRole === 'client' ? FILTER_CLIENT_OPTIONS : FILTER_PROVIDER_OPTIONS).map(
                (opt) => {
                  const isActive =
                    activeRole === 'client'
                      ? clientFilter === opt.id
                      : providerFilter === opt.id;
                  const count = secondaryFilterCounts[opt.id] ?? 0;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setSummaryFilter(null);
                        if (activeRole === 'client') {
                          setClientFilter((prev) =>
                            prev === opt.id ? null : (opt.id as ClientMissionFilterTab),
                          );
                        } else {
                          setProviderFilter((prev) =>
                            prev === opt.id ? null : (opt.id as ProviderMissionFilterTab),
                          );
                        }
                      }}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors ${
                        isActive
                          ? 'bg-[#FF7A00] text-[#FFFFFF]'
                          : 'bg-[#FFFFFF] text-[#151515] hover:bg-[#EFEFEF] dark:bg-[#252525] dark:text-[#FFFFFF] dark:hover:bg-[#2E2E2E]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {count > 0 ? (
                        <span
                          className={`text-[0.6875rem] tabular-nums ${
                            isActive ? 'text-[#FFFFFF]/90' : 'text-[#7A7A7A] dark:text-[#A3A3A3]'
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

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={stageFilter}
                onChange={(e) => {
                  setClientFilter(null);
                  setProviderFilter(null);
                  setStageFilter(e.target.value as MissionWorkflowStage | 'all');
                }}
                aria-label="Filtrer par étape"
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3 text-[0.8125rem] font-semibold text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#333333] dark:bg-[#242424] dark:text-[#FFFFFF]"
              >
                <option value="all">Toutes les étapes</option>
                {(Object.keys(MISSION_STAGE_META) as MissionWorkflowStage[]).map((stage) => (
                  <option key={stage} value={stage}>
                    {MISSION_STAGE_META[stage].label}
                  </option>
                ))}
              </select>

              {hasAnyFilterActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStageFilter('all');
                    setSummaryFilter(null);
                    setClientFilter(null);
                    setProviderFilter(null);
                  }}
                  className="min-h-[40px] cursor-pointer px-2.5 text-[0.8125rem] font-semibold text-[#FF7A00] hover:underline"
                >
                  Réinitialiser
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Liste plate des missions avec séparateurs fins alignés sur le titre */}
      {visibleMissions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <EmptyStateIllustration />
          <p className="mt-4 text-[0.9375rem] font-semibold text-[#4A4A4A] dark:text-[#B5B5B5]">
            Rien ici pour l’instant
          </p>
        </div>
      ) : (
        <div className="-mx-4 sm:-mx-4">
          {visibleMissions.map((mission, index) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              role={activeRole}
              onOpen={(m) => setSelectedMissionId(m.id)}
              showDivider={index < visibleMissions.length - 1}
            />
          ))}
        </div>
      )}

      {/* Bouton flottant rond orange « + » en bas à droite (Client) */}
      {activeRole === 'client' ? (
        <button
          type="button"
          onClick={() => setShowProviderPicker(true)}
          aria-label="Nouvelle demande"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] end-4 z-30 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] text-[#FFFFFF] shadow-[0_8px_24px_rgba(255,122,0,0.40)] transition-transform duration-150 hover:scale-105 hover:bg-[#E56D00] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] sm:end-[max(1.5rem,calc(50%-24rem+1.5rem))]"
        >
          <Plus className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
        </button>
      ) : null}

      {/* Sélecteur de prestataire pour nouvelle demande (Client) */}
      {showProviderPicker ? (
        <div
          className="fixed inset-0 z-[55] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setShowProviderPicker(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choisir un prestataire"
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E5E5] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2E] dark:bg-[#1C1C1C] dark:text-[#FFFFFF] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Choisir un prestataire
              </h2>
              <button
                type="button"
                onClick={() => setShowProviderPicker(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F5] text-[#151515] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="divide-y divide-[#EFEFEF] overflow-y-auto pr-1 dark:divide-[#2E2E2E]">
              {DEMO_PROVIDERS.map((prov) => (
                <li key={prov.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPickedProvider(prov);
                      setShowProviderPicker(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-start transition-colors hover:bg-[#F8F8F8] dark:hover:bg-[#242424]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#151515] text-[0.8125rem] font-bold text-[#FFFFFF] dark:bg-[#2A2A2A]">
                      {prov.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                        {prov.fullName}
                      </p>
                      <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {prov.profession} · {prov.commune}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FF7A00] px-3 py-1 text-[0.75rem] font-bold text-[#FFFFFF]">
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
    </div>
  );
};
