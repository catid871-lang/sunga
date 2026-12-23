import {
  MissionActorRole,
  MissionDataSource,
  MissionNotification,
  MissionTimelineEventType,
} from './missionTypes';

/**
 * Contrat de transport pour les événements et notifications de mission.
 *
 * Aucun transport temps réel (Supabase Realtime / Push) n'est connecté pendant
 * la Phase 2.2. L'adaptateur local déclare explicitement `isConnected: false`.
 */
export const MISSION_REALTIME_EVENT_TYPES = [
  'request_created',
  'quote_sent',
  'quote_revised',
  'counter_offer_sent',
  'quote_accepted',
  'quote_declined',
  'counter_offer_accepted',
  'counter_offer_declined',
  'mission_accepted',
  'mission_declined',
  'mission_started',
  'work_declared_completed',
  'mission_confirmed_completed',
  'mission_cancelled',
  'dispute_opened',
  'dispute_resolved',
] as const satisfies readonly MissionTimelineEventType[];

export type MissionNotificationEventType = (typeof MISSION_REALTIME_EVENT_TYPES)[number];

export interface MissionRealtimeEvent {
  readonly eventId: string;
  readonly type: MissionNotificationEventType;
  readonly missionId: string;
  readonly missionReference: string;
  readonly actorRole: MissionActorRole;
  readonly targetRole: MissionActorRole;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: string;
  readonly dataSource: MissionDataSource;
}

export interface MissionRealtimeSubscription {
  readonly unsubscribe: () => void;
}

export interface MissionRealtimeTransportAdapter {
  readonly mode: 'local_only' | 'supabase_realtime';
  readonly isConnected: boolean;
  subscribe: (
    params: {
      userId: string;
      role: MissionActorRole;
      onEvent: (event: MissionRealtimeEvent) => void;
      onError?: (message: string) => void;
    },
  ) => MissionRealtimeSubscription;
}

export const MISSION_EVENT_CATEGORY_MAP: Record<
  MissionNotificationEventType,
  MissionNotification['category']
> = {
  request_created: 'request',
  quote_sent: 'quote',
  quote_revised: 'quote',
  counter_offer_sent: 'quote',
  quote_accepted: 'status',
  quote_declined: 'quote',
  counter_offer_accepted: 'status',
  counter_offer_declined: 'quote',
  mission_accepted: 'status',
  mission_declined: 'status',
  mission_started: 'status',
  work_declared_completed: 'completion',
  mission_confirmed_completed: 'completion',
  mission_cancelled: 'status',
  dispute_opened: 'dispute',
  dispute_resolved: 'dispute',
};

export const MISSION_EVENT_DEFAULT_TITLES: Record<MissionNotificationEventType, string> = {
  request_created: 'Nouvelle demande de mission',
  quote_sent: 'Nouveau devis reçu',
  quote_revised: 'Devis mis à jour',
  counter_offer_sent: 'Contre-offre reçue',
  quote_accepted: 'Devis accepté',
  quote_declined: 'Devis refusé',
  counter_offer_accepted: 'Contre-offre acceptée',
  counter_offer_declined: 'Contre-offre refusée',
  mission_accepted: 'Mission acceptée',
  mission_declined: 'Demande refusée',
  mission_started: 'Intervention démarrée',
  work_declared_completed: 'Travail déclaré terminé',
  mission_confirmed_completed: 'Mission confirmée terminée',
  mission_cancelled: 'Mission annulée',
  dispute_opened: 'Litige ouvert sur une mission',
  dispute_resolved: 'Litige résolu',
};

export function createNotificationFromRealtimeEvent(
  event: MissionRealtimeEvent,
  body: string,
): MissionNotification {
  return {
    id: `notif-evt-${event.eventId}`,
    missionId: event.missionId,
    missionReference: event.missionReference,
    targetRole: event.targetRole,
    title: MISSION_EVENT_DEFAULT_TITLES[event.type],
    body: body.trim() || MISSION_EVENT_DEFAULT_TITLES[event.type],
    category: MISSION_EVENT_CATEGORY_MAP[event.type],
    eventType: event.type,
    isRead: false,
    createdAt: event.occurredAt,
    isDemo: event.dataSource === 'local_demo',
    dataSource: event.dataSource,
  };
}

/**
 * Adaptateur local passif : ne prétend jamais être connecté en temps réel.
 */
export const localNoopMissionRealtimeAdapter: MissionRealtimeTransportAdapter = {
  mode: 'local_only',
  isConnected: false,
  subscribe() {
    return {
      unsubscribe() {
        // Aucun canal réseau ouvert en mode local.
      },
    };
  },
};
