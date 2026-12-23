import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadSavedNotificationPreferences,
  NotificationPreferences,
} from '../utils/settingsPreferences';
import { localDemoMissionAdapter } from './localMissionAdapter';
import { MissionRealtimeTransportAdapter } from './missionEvents';
import { countActionableMissions } from './missionRules';
import { createMissionApplicationService } from './missionService';
import {
  CancelMissionInput,
  CounterOfferInput,
  CreateMissionInput,
  MissionActorRole,
  MissionAdapterCapabilities,
  MissionDataSource,
  MissionNotification,
  MissionOperationResult,
  MissionRecord,
  MissionServiceAdapter,
  ReportDisputeInput,
  SubmitQuoteInput,
} from './missionTypes';

interface MissionContextValue {
  missions: readonly MissionRecord[];
  notifications: readonly MissionNotification[];
  isLoaded: boolean;
  isDemoMode: boolean;
  isSynchronized: boolean;
  dataSourceMode: MissionDataSource;
  realtimeConnected: boolean;
  capabilities: MissionAdapterCapabilities;
  activeRole: MissionActorRole;
  setActiveRole: (role: MissionActorRole) => void;
  actionableCountForActiveRole: number;
  unreadNotificationsCount: number;
  toastMessage: string | null;
  clearToast: () => void;
  createMission: (input: CreateMissionInput) => MissionOperationResult;
  submitQuote: (missionId: string, input: SubmitQuoteInput) => MissionOperationResult;
  acceptQuote: (missionId: string) => MissionOperationResult;
  declineQuote: (missionId: string, reason?: string) => MissionOperationResult;
  proposeCounterOffer: (missionId: string, input: CounterOfferInput) => MissionOperationResult;
  acceptOfferCounter: (missionId: string) => MissionOperationResult;
  declineOfferCounter: (missionId: string) => MissionOperationResult;
  acceptRequest: (missionId: string) => MissionOperationResult;
  declineRequest: (missionId: string, reason: string) => MissionOperationResult;
  startMission: (missionId: string) => MissionOperationResult;
  declareCompleted: (missionId: string) => MissionOperationResult;
  confirmCompleted: (missionId: string) => MissionOperationResult;
  cancelMissionById: (missionId: string, input: CancelMissionInput) => MissionOperationResult;
  reportDispute: (missionId: string, input: ReportDisputeInput) => MissionOperationResult;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: (role: MissionActorRole) => void;
  resetDemoMissions: () => Promise<void>;
}

const MissionContext = createContext<MissionContextValue | null>(null);

function shouldStoreNotification(
  notif: MissionNotification,
  prefs: NotificationPreferences,
): boolean {
  switch (notif.category) {
    case 'request':
      return prefs.newMissionRequests;
    case 'quote':
      return prefs.newMissionProposals;
    case 'completion':
      return prefs.missionEndConfirmations;
    case 'status':
      return prefs.missionAcceptance || prefs.missionStatusChanges;
    case 'dispute':
      return true;
  }
}

export const MissionProvider: React.FC<{
  initialRole?: MissionActorRole;
  adapter?: MissionServiceAdapter;
  realtimeAdapter?: MissionRealtimeTransportAdapter;
  activeUserId?: string;
  children: React.ReactNode;
}> = ({
  initialRole = 'client',
  adapter = localDemoMissionAdapter,
  realtimeAdapter,
  activeUserId,
  children,
}) => {
  const service = useMemo(
    () => createMissionApplicationService(adapter, realtimeAdapter),
    [adapter, realtimeAdapter],
  );
  const [missions, setMissions] = useState<readonly MissionRecord[]>([]);
  const [notifications, setNotifications] = useState<readonly MissionNotification[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeRole, setActiveRole] = useState<MissionActorRole>(initialRole);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      service.loadState(),
      loadSavedNotificationPreferences(),
    ]).then(([state, prefs]) => {
      if (!active) return;
      setMissions(state.missions);
      setNotifications(state.notifications);
      setNotifPrefs(prefs);
      setIsLoaded(true);
    }).catch(() => {
      if (!active) return;
      setMissions([]);
      setNotifications([]);
      setIsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [service]);

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const persistUpdate = useCallback(
    (
      nextMissions: readonly MissionRecord[],
      nextNotif?: MissionNotification,
      toast?: string,
    ) => {
      setMissions(nextMissions);
      void service.saveMissions(nextMissions);

      if (nextNotif && shouldStoreNotification(nextNotif, notifPrefs)) {
        setNotifications((prev) => {
          const updated = [nextNotif, ...prev].slice(0, 40);
          void service.saveNotifications(updated);
          return updated;
        });
      }

      if (toast) {
        setToastMessage(toast);
      }
    },
    [service, notifPrefs],
  );

  const applyMutation = useCallback(
    (
      missionId: string,
      mutator: (m: MissionRecord) => MissionOperationResult,
      successToast: string,
    ): MissionOperationResult => {
      const target = missions.find((m) => m.id === missionId);
      if (!target) {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          error: 'Mission introuvable dans la source de données active.',
        };
      }
      const res = mutator(target);
      if (!res.success || !res.mission) {
        return res;
      }
      const nextList = missions.map((m) => (m.id === missionId ? res.mission! : m));
      persistUpdate(nextList, res.notification, successToast);
      return res;
    },
    [missions, persistUpdate],
  );

  const createMission = useCallback(
    (input: CreateMissionInput): MissionOperationResult => {
      const res = service.createMission(input);
      if (!res.success || !res.mission) return res;
      const nextList = [res.mission, ...missions];
      persistUpdate(
        nextList,
        res.notification,
        `Demande locale ${res.mission.reference} créée.`,
      );
      return res;
    },
    [service, missions, persistUpdate],
  );

  const submitQuote = useCallback(
    (missionId: string, input: SubmitQuoteInput) =>
      applyMutation(
        missionId,
        (m) => service.submitQuote(m, activeRole, input, activeUserId),
        'Devis enregistré localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const acceptQuote = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.acceptQuote(m, activeRole, activeUserId),
        'Devis accepté. La mission est confirmée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const declineQuote = useCallback(
    (missionId: string, reason?: string) =>
      applyMutation(
        missionId,
        (m) => service.declineQuote(m, activeRole, reason, activeUserId),
        'Devis refusé localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const proposeCounterOffer = useCallback(
    (missionId: string, input: CounterOfferInput) =>
      applyMutation(
        missionId,
        (m) => service.proposeCounterOffer(m, activeRole, input, activeUserId),
        'Contre-offre envoyée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const acceptOfferCounter = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.acceptOfferCounter(m, activeRole, activeUserId),
        'Contre-offre acceptée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const declineOfferCounter = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.declineOfferCounter(m, activeRole, activeUserId),
        'Contre-offre refusée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const acceptRequest = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.acceptRequest(m, activeRole, activeUserId),
        'Mission acceptée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const declineRequest = useCallback(
    (missionId: string, reason: string) =>
      applyMutation(
        missionId,
        (m) => service.declineRequest(m, activeRole, reason, activeUserId),
        'Demande refusée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const startMission = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.startMission(m, activeRole, activeUserId),
        'Mission démarrée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const declareCompleted = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.declareCompleted(m, activeRole, activeUserId),
        'Travail déclaré terminé (confirmation client attendue).',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const confirmCompleted = useCallback(
    (missionId: string) =>
      applyMutation(
        missionId,
        (m) => service.confirmCompleted(m, activeRole, activeUserId),
        'Mission confirmée terminée.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const cancelMissionById = useCallback(
    (missionId: string, input: CancelMissionInput) =>
      applyMutation(
        missionId,
        (m) => service.cancelMission(m, activeRole, input, activeUserId),
        'Mission annulée localement.',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const reportDispute = useCallback(
    (missionId: string, input: ReportDisputeInput) =>
      applyMutation(
        missionId,
        (m) => service.reportDispute(m, activeRole, input, activeUserId),
        'Problème signalé (en attente de résolution — aucune décision simulée).',
      ),
    [applyMutation, service, activeRole, activeUserId],
  );

  const markNotificationRead = useCallback(
    (notificationId: string) => {
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n));
        void service.saveNotifications(next);
        return next;
      });
    },
    [service],
  );

  const markAllNotificationsRead = useCallback(
    (role: MissionActorRole) => {
      setNotifications((prev) => {
        const next = prev.map((n) => (n.targetRole === role ? { ...n, isRead: true } : n));
        void service.saveNotifications(next);
        return next;
      });
    },
    [service],
  );

  const resetDemoMissions = useCallback(async () => {
    if (!service.resetDemoData) return;
    const fresh = await service.resetDemoData();
    setMissions(fresh.missions);
    setNotifications(fresh.notifications);
    setToastMessage('Données locales de démonstration réinitialisées.');
  }, [service]);

  const actionableCountForActiveRole = useMemo(
    () => countActionableMissions(missions, activeRole),
    [missions, activeRole],
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => n.targetRole === activeRole && !n.isRead).length,
    [notifications, activeRole],
  );

  const value: MissionContextValue = {
    missions,
    notifications,
    isLoaded,
    isDemoMode: service.isDemoMode,
    isSynchronized: service.isSynchronized,
    dataSourceMode: service.mode,
    realtimeConnected: service.realtimeConnected,
    capabilities: service.capabilities,
    activeRole,
    setActiveRole,
    actionableCountForActiveRole,
    unreadNotificationsCount,
    toastMessage,
    clearToast: () => setToastMessage(null),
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
  };

  return <MissionContext.Provider value={value}>{children}</MissionContext.Provider>;
};

export function useMissions(): MissionContextValue {
  const ctx = useContext(MissionContext);
  if (!ctx) {
    throw new Error('useMissions must be used inside a MissionProvider.');
  }
  return ctx;
}
