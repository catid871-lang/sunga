import { AsyncStorage } from '../utils/asyncStorage';
import {
  DEMO_MISSION_NOTIFICATIONS_SEED,
  DEMO_MISSIONS_SEED,
} from './missionDemoData';
import {
  MissionAdapterCapabilities,
  MissionNotification,
  MissionRecord,
  MissionServiceAdapter,
  MissionWorkflowStage,
  SqlMissionStatus,
} from './missionTypes';

// Clés de stockage dédiées exclusivement aux données locales.
// Elles ne sont jamais mélangées avec de futures réponses Supabase réelles (`supabase_remote`).
export const LOCAL_MISSIONS_STORAGE_KEY = '@sunga_local_demo_missions_v1';
export const LOCAL_MISSION_NOTIFICATIONS_STORAGE_KEY = '@sunga_local_demo_mission_notifs_v1';

const VALID_SQL_STATUSES = new Set<SqlMissionStatus>([
  'requested',
  'accepted',
  'in_progress',
  'completed',
  'cancelled',
]);

const VALID_WORKFLOW_STAGES = new Set<MissionWorkflowStage>([
  'requested',
  'awaiting_response',
  'quote_sent',
  'quote_accepted',
  'accepted',
  'in_progress',
  'work_declared_completed',
  'completed',
  'cancelled',
  'disputed',
]);

export const LOCAL_DEMO_ADAPTER_CAPABILITIES: MissionAdapterCapabilities = {
  supportsQuotes: true,
  supportsCounterOffers: true,
  supportsDisputes: true,
  supportsTimeline: true,
  supportsClientCompletionConfirmation: true,
  supportsCancellationReasonPersistence: true,
  supportsRealtimeNotifications: false,
  supportsAttachments: true,
};

function isLocalDataSource(source: unknown, isDemo: unknown): boolean {
  if (source === 'local_demo' && isDemo === true) return true;
  if (source === 'local_persisted' && isDemo === false) return true;
  return false;
}

export function isValidLocalMissionRecord(item: unknown): item is MissionRecord {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<MissionRecord>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.clientId === 'string' &&
    typeof candidate.providerId === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.description === 'string' &&
    typeof candidate.sqlStatus === 'string' &&
    VALID_SQL_STATUSES.has(candidate.sqlStatus as SqlMissionStatus) &&
    typeof candidate.stage === 'string' &&
    VALID_WORKFLOW_STAGES.has(candidate.stage as MissionWorkflowStage) &&
    Array.isArray(candidate.disputes) &&
    Array.isArray(candidate.timeline) &&
    isLocalDataSource(candidate.dataSource, candidate.isDemo)
  );
}

export function isValidLocalMissionNotification(item: unknown): item is MissionNotification {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<MissionNotification>;
  const validSource =
    candidate.dataSource === undefined
      ? candidate.isDemo === true
      : isLocalDataSource(candidate.dataSource, candidate.isDemo);
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.missionId === 'string' &&
    (candidate.targetRole === 'client' || candidate.targetRole === 'provider') &&
    typeof candidate.title === 'string' &&
    typeof candidate.body === 'string' &&
    typeof candidate.isRead === 'boolean' &&
    validSource
  );
}

/**
 * Normalise un enregistrement local sans effacer les données utilisateur existantes.
 */
function hydrateLocalMissionRecord(record: MissionRecord): MissionRecord {
  return {
    ...record,
    quoteHistory: Array.isArray(record.quoteHistory)
      ? record.quoteHistory
      : record.quote
        ? [record.quote]
        : [],
    counterOfferHistory: Array.isArray(record.counterOfferHistory)
      ? record.counterOfferHistory
      : record.counterOffer
        ? [record.counterOffer]
        : [],
    disputes: Array.isArray(record.disputes) ? record.disputes : [],
    timeline: Array.isArray(record.timeline) ? record.timeline : [],
  };
}

export const localDemoMissionAdapter: MissionServiceAdapter = {
  mode: 'local_demo',
  isSynchronized: false,
  capabilities: LOCAL_DEMO_ADAPTER_CAPABILITIES,

  async loadMissions(): Promise<readonly MissionRecord[]> {
    try {
      const raw = await AsyncStorage.getItem(LOCAL_MISSIONS_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed
        .filter(isValidLocalMissionRecord)
        .map(hydrateLocalMissionRecord);
    } catch {
      return [];
    }
  },

  async saveMissions(missions: readonly MissionRecord[]): Promise<void> {
    const safeLocalOnly = missions.filter(isValidLocalMissionRecord);
    await AsyncStorage.setItem(LOCAL_MISSIONS_STORAGE_KEY, JSON.stringify(safeLocalOnly));
  },

  async loadNotifications(): Promise<readonly MissionNotification[]> {
    try {
      const raw = await AsyncStorage.getItem(LOCAL_MISSION_NOTIFICATIONS_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter(isValidLocalMissionNotification);
    } catch {
      return [];
    }
  },

  async saveNotifications(notifications: readonly MissionNotification[]): Promise<void> {
    const safeLocalOnly = notifications.filter(isValidLocalMissionNotification);
    await AsyncStorage.setItem(
      LOCAL_MISSION_NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(safeLocalOnly),
    );
  },

  async resetDemoData() {
    await AsyncStorage.setItem(LOCAL_MISSIONS_STORAGE_KEY, JSON.stringify([]));
    await AsyncStorage.setItem(
      LOCAL_MISSION_NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify([]),
    );
    return {
      missions: [],
      notifications: [],
    };
  },
};
