import {
  localNoopMissionRealtimeAdapter,
  MissionRealtimeTransportAdapter,
} from './missionEvents';
import {
  acceptCounterOffer,
  acceptMissionQuote,
  acceptMissionRequest,
  cancelMission,
  confirmMissionCompleted,
  createMissionRecord,
  declareWorkCompleted,
  declineCounterOffer,
  declineMissionQuote,
  declineMissionRequest,
  reportMissionDispute,
  sendCounterOffer,
  startMissionWork,
  submitQuoteToMission,
} from './missionRules';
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

export interface MissionApplicationState {
  readonly missions: readonly MissionRecord[];
  readonly notifications: readonly MissionNotification[];
}

export interface MissionApplicationService {
  readonly mode: MissionDataSource;
  readonly isDemoMode: boolean;
  readonly isSynchronized: boolean;
  readonly realtimeConnected: boolean;
  readonly capabilities: MissionAdapterCapabilities;
  readonly realtimeAdapter: MissionRealtimeTransportAdapter;
  loadState: () => Promise<MissionApplicationState>;
  saveMissions: (missions: readonly MissionRecord[]) => Promise<void>;
  saveNotifications: (notifications: readonly MissionNotification[]) => Promise<void>;
  resetDemoData?: () => Promise<MissionApplicationState>;
  createMission: (input: CreateMissionInput) => MissionOperationResult;
  submitQuote: (
    mission: MissionRecord,
    role: MissionActorRole,
    input: SubmitQuoteInput,
    actorUserId?: string,
  ) => MissionOperationResult;
  acceptQuote: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  declineQuote: (
    mission: MissionRecord,
    role: MissionActorRole,
    reason?: string,
    actorUserId?: string,
  ) => MissionOperationResult;
  proposeCounterOffer: (
    mission: MissionRecord,
    role: MissionActorRole,
    input: CounterOfferInput,
    actorUserId?: string,
  ) => MissionOperationResult;
  acceptOfferCounter: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  declineOfferCounter: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  acceptRequest: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  declineRequest: (
    mission: MissionRecord,
    role: MissionActorRole,
    reason: string,
    actorUserId?: string,
  ) => MissionOperationResult;
  startMission: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  declareCompleted: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  confirmCompleted: (
    mission: MissionRecord,
    role: MissionActorRole,
    actorUserId?: string,
  ) => MissionOperationResult;
  cancelMission: (
    mission: MissionRecord,
    role: MissionActorRole,
    input: CancelMissionInput,
    actorUserId?: string,
  ) => MissionOperationResult;
  reportDispute: (
    mission: MissionRecord,
    role: MissionActorRole,
    input: ReportDisputeInput,
    actorUserId?: string,
  ) => MissionOperationResult;
}

const DEFAULT_CAPABILITIES: MissionAdapterCapabilities = {
  supportsQuotes: false,
  supportsCounterOffers: false,
  supportsDisputes: false,
  supportsTimeline: false,
  supportsClientCompletionConfirmation: false,
  supportsCancellationReasonPersistence: false,
  supportsRealtimeNotifications: false,
  supportsAttachments: false,
};

function createBackendBlockedOperation(featureLabel: string): MissionOperationResult {
  return {
    success: false,
    requiresBackend: true,
    errorCode: 'BACKEND_DISCONNECTED',
    error: `L’opération « ${featureLabel} » nécessite le branchement backend Supabase et ses migrations associées.`,
  };
}

/**
 * Couche de service applicative découplée de `localStorage` et de `Supabase`.
 * Aucun basculement silencieux entre adaptateurs n'est autorisé.
 */
export function createMissionApplicationService(
  adapter: MissionServiceAdapter,
  realtimeAdapter: MissionRealtimeTransportAdapter = localNoopMissionRealtimeAdapter,
): MissionApplicationService {
  const capabilities = adapter.capabilities ?? DEFAULT_CAPABILITIES;
  const isRemote = adapter.mode === 'supabase_remote';

  const guardRemoteOrRun = (
    featureLabel: string,
    supported: boolean,
    run: () => MissionOperationResult,
  ): MissionOperationResult => {
    if (isRemote && !supported) {
      return createBackendBlockedOperation(featureLabel);
    }
    return run();
  };

  return {
    mode: adapter.mode,
    isDemoMode: adapter.mode === 'local_demo',
    isSynchronized: adapter.isSynchronized,
    realtimeConnected: realtimeAdapter.isConnected,
    capabilities,
    realtimeAdapter,

    async loadState(): Promise<MissionApplicationState> {
      const [missions, notifications] = await Promise.all([
        adapter.loadMissions(),
        adapter.loadNotifications(),
      ]);
      return { missions, notifications };
    },

    saveMissions: (missions) => adapter.saveMissions(missions),
    saveNotifications: (notifications) => adapter.saveNotifications(notifications),

    resetDemoData: adapter.resetDemoData
      ? async () => adapter.resetDemoData!()
      : undefined,

    createMission: (input) =>
      isRemote
        ? createBackendBlockedOperation('Création de mission distante')
        : createMissionRecord(input, undefined, {
            dataSource: adapter.mode,
            isDemo: adapter.mode === 'local_demo',
          }),

    submitQuote: (mission, role, input, actorUserId) =>
      guardRemoteOrRun('Devis', capabilities.supportsQuotes, () =>
        submitQuoteToMission(mission, role, input, undefined, actorUserId),
      ),

    acceptQuote: (mission, role, actorUserId) =>
      guardRemoteOrRun('Acceptation de devis', capabilities.supportsQuotes, () =>
        acceptMissionQuote(mission, role, undefined, actorUserId),
      ),

    declineQuote: (mission, role, reason, actorUserId) =>
      guardRemoteOrRun('Refus de devis', capabilities.supportsQuotes, () =>
        declineMissionQuote(mission, role, reason, undefined, actorUserId),
      ),

    proposeCounterOffer: (mission, role, input, actorUserId) =>
      guardRemoteOrRun('Contre-offre', capabilities.supportsCounterOffers, () =>
        sendCounterOffer(mission, role, input, undefined, actorUserId),
      ),

    acceptOfferCounter: (mission, role, actorUserId) =>
      guardRemoteOrRun('Acceptation de contre-offre', capabilities.supportsCounterOffers, () =>
        acceptCounterOffer(mission, role, undefined, actorUserId),
      ),

    declineOfferCounter: (mission, role, actorUserId) =>
      guardRemoteOrRun('Refus de contre-offre', capabilities.supportsCounterOffers, () =>
        declineCounterOffer(mission, role, undefined, actorUserId),
      ),

    acceptRequest: (mission, role, actorUserId) =>
      guardRemoteOrRun('Acceptation de demande', !isRemote, () =>
        acceptMissionRequest(mission, role, undefined, actorUserId),
      ),

    declineRequest: (mission, role, reason, actorUserId) =>
      guardRemoteOrRun('Refus de demande', capabilities.supportsCancellationReasonPersistence, () =>
        declineMissionRequest(mission, role, reason, undefined, actorUserId),
      ),

    startMission: (mission, role, actorUserId) =>
      guardRemoteOrRun('Démarrage de mission', !isRemote, () =>
        startMissionWork(mission, role, undefined, actorUserId),
      ),

    declareCompleted: (mission, role, actorUserId) =>
      guardRemoteOrRun(
        'Déclaration de fin prestataire',
        capabilities.supportsClientCompletionConfirmation,
        () => declareWorkCompleted(mission, role, undefined, actorUserId),
      ),

    confirmCompleted: (mission, role, actorUserId) =>
      guardRemoteOrRun(
        'Confirmation finale client',
        capabilities.supportsClientCompletionConfirmation,
        () => confirmMissionCompleted(mission, role, undefined, actorUserId),
      ),

    cancelMission: (mission, role, input, actorUserId) =>
      guardRemoteOrRun('Annulation de mission', !isRemote, () =>
        cancelMission(mission, role, input, undefined, actorUserId),
      ),

    reportDispute: (mission, role, input, actorUserId) =>
      guardRemoteOrRun('Signalement de litige', capabilities.supportsDisputes, () =>
        reportMissionDispute(mission, role, input, undefined, actorUserId),
      ),
  };
}
