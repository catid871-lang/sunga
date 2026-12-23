/**
 * Types TypeScript du module de gestion des missions SUNGA (Phase 2).
 *
 * Alignement strict avec le schéma SQL local (`supabase/migrations/20261213_security_and_rls_hardening.sql`) :
 * - Table `public.missions` : id, client_id, provider_id, status ('requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'),
 *   title, description, completed_at, created_at, updated_at.
 * - RPC existantes : accept_mission(uuid), start_mission(uuid), complete_mission(uuid), cancel_mission(uuid, text).
 *
 * Les fonctionnalités avancées (devis, contre-offres, confirmation client, refus explicite, litiges,
 * événements chronologiques et notifications) sont implémentées uniquement dans l'adaptateur local
 * de démonstration tant que les tables/RPC Supabase correspondantes ne sont pas créées.
 */

export type SqlMissionStatus =
  | 'requested'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type MissionWorkflowStage =
  | 'requested'
  | 'awaiting_response'
  | 'quote_sent'
  | 'quote_accepted'
  | 'accepted'
  | 'in_progress'
  | 'work_declared_completed'
  | 'completed'
  | 'cancelled'
  | 'disputed';

export type MissionActorRole = 'client' | 'provider';

export type MissionCurrency = 'USD' | 'FC';

export type MissionDataSource = 'local_demo' | 'local_persisted' | 'supabase_remote';

export type MissionQuoteStatus = 'sent' | 'revised' | 'accepted' | 'declined' | 'counter_offered';

export interface MissionParticipant {
  id: string;
  fullName: string;
  initials: string;
  commune: string;
  quartier?: string;
  profession?: string;
}

export interface MissionAttachmentRef {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  storagePath?: string;
  localUri?: string;
}

export interface MissionQuote {
  id: string;
  amount: number;
  currency: MissionCurrency;
  description: string;
  estimatedDelay: string;
  conditions: string;
  status: MissionQuoteStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface MissionCounterOffer {
  id: string;
  proposedBy: MissionActorRole;
  amount: number;
  currency: MissionCurrency;
  estimatedDelay: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export type MissionDisputeReason =
  | 'quality_issue'
  | 'delay_exceeded'
  | 'pricing_mismatch'
  | 'no_show'
  | 'communication_issue'
  | 'other';

export type MissionDisputeStatus = 'pending_resolution' | 'resolved';

export interface MissionDisputeEntry {
  id: string;
  reportedBy: MissionActorRole;
  reportedByName: string;
  reason: MissionDisputeReason;
  reasonLabel: string;
  description: string;
  status: MissionDisputeStatus;
  resolutionNote?: string;
  resolvedAt?: string;
  createdAt: string;
}

export type MissionTimelineEventType =
  | 'request_created'
  | 'marked_awaiting'
  | 'quote_sent'
  | 'quote_revised'
  | 'quote_accepted'
  | 'quote_declined'
  | 'counter_offer_sent'
  | 'counter_offer_accepted'
  | 'counter_offer_declined'
  | 'mission_accepted'
  | 'mission_declined'
  | 'mission_started'
  | 'work_declared_completed'
  | 'mission_confirmed_completed'
  | 'mission_cancelled'
  | 'dispute_opened'
  | 'dispute_resolved';

export interface MissionTimelineEvent {
  id: string;
  type: MissionTimelineEventType;
  actorRole: MissionActorRole;
  actorName: string;
  label: string;
  detail?: string;
  statusSnapshot?: MissionWorkflowStage;
  timestamp: string;
}

export interface MissionRecord {
  // Champs alignés sur `public.missions`
  id: string;
  clientId: string;
  providerId: string;
  sqlStatus: SqlMissionStatus;
  title: string;
  description: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;

  // Champs de cycle de vie étendu (locaux / futures migrations)
  reference: string;
  stage: MissionWorkflowStage;
  isDemo: boolean;
  dataSource: MissionDataSource;
  client: MissionParticipant;
  provider: MissionParticipant;
  serviceCategory?: string | null;
  indicativeBudget?: number | null;
  indicativeBudgetCurrency?: MissionCurrency | null;
  preferredDate?: string | null;
  locationLabel?: string;
  attachments?: readonly MissionAttachmentRef[];
  agreedAmount?: number | null;
  agreedCurrency?: MissionCurrency | null;
  quote?: MissionQuote | null;
  quoteHistory?: readonly MissionQuote[];
  counterOffer?: MissionCounterOffer | null;
  counterOfferHistory?: readonly MissionCounterOffer[];
  cancellationReason?: string | null;
  cancelledBy?: MissionActorRole | null;
  declinedByProvider?: boolean;
  workDeclaredAt?: string | null;
  startedAt?: string | null;
  acceptedAt?: string | null;
  disputes: readonly MissionDisputeEntry[];
  timeline: readonly MissionTimelineEvent[];
}

export interface MissionNotification {
  id: string;
  missionId: string;
  missionReference: string;
  targetRole: MissionActorRole;
  title: string;
  body: string;
  category: 'request' | 'quote' | 'status' | 'completion' | 'dispute';
  eventType?: MissionTimelineEventType;
  isRead: boolean;
  createdAt: string;
  isDemo: boolean;
  dataSource?: MissionDataSource;
}

export type ClientMissionFilterTab =
  | 'all'
  | 'awaiting_quote'
  | 'quotes_received'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'history';

export type ProviderMissionFilterTab =
  | 'new_requests'
  | 'pending'
  | 'quotes_sent'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'declined_cancelled';

export interface CreateMissionInput {
  client: MissionParticipant;
  provider: MissionParticipant;
  title: string;
  description: string;
  serviceCategory?: string;
  indicativeBudget?: number | string | null;
  indicativeBudgetCurrency?: MissionCurrency | null;
  preferredDate?: string;
  locationLabel?: string;
  attachments?: readonly MissionAttachmentRef[];
}

export interface SubmitQuoteInput {
  amount: string | number;
  currency: MissionCurrency;
  description: string;
  estimatedDelay: string;
  conditions?: string;
}

export interface CounterOfferInput {
  amount: string | number;
  currency: MissionCurrency;
  estimatedDelay: string;
  note: string;
}

export interface CancelMissionInput {
  reason: string;
}

export interface ReportDisputeInput {
  reason: MissionDisputeReason;
  description: string;
}

export type MissionErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_TRANSITION'
  | 'UNAUTHORIZED_ROLE'
  | 'UNAUTHORIZED_PARTICIPANT'
  | 'NOT_FOUND'
  | 'BACKEND_DISCONNECTED'
  | 'MISSING_BACKEND_DEPENDENCY'
  | 'STORAGE_ERROR';

export interface MissionOperationResult {
  success: boolean;
  mission?: MissionRecord;
  notification?: MissionNotification;
  error?: string;
  errorCode?: MissionErrorCode;
  requiresBackend?: boolean;
  missingDependency?: string;
}

export interface MissionMutationOptions {
  actorUserId?: string;
  timestamp?: string;
  dataSource?: MissionDataSource;
  isDemo?: boolean;
}

export interface MissionAdapterCapabilities {
  readonly supportsQuotes: boolean;
  readonly supportsCounterOffers: boolean;
  readonly supportsDisputes: boolean;
  readonly supportsTimeline: boolean;
  readonly supportsClientCompletionConfirmation: boolean;
  readonly supportsCancellationReasonPersistence: boolean;
  readonly supportsRealtimeNotifications: boolean;
  readonly supportsAttachments: boolean;
}

export interface MissionServiceAdapter {
  readonly mode: MissionDataSource;
  readonly isSynchronized: boolean;
  readonly capabilities?: MissionAdapterCapabilities;
  loadMissions: () => Promise<readonly MissionRecord[]>;
  saveMissions: (missions: readonly MissionRecord[]) => Promise<void>;
  loadNotifications: () => Promise<readonly MissionNotification[]>;
  saveNotifications: (notifications: readonly MissionNotification[]) => Promise<void>;
  resetDemoData?: () => Promise<{
    missions: readonly MissionRecord[];
    notifications: readonly MissionNotification[];
  }>;
}

export interface MissionBackendDependency {
  readonly id: string;
  readonly kind: 'table' | 'column' | 'rpc' | 'constraint' | 'realtime' | 'storage';
  readonly target: string;
  readonly reason: string;
  readonly expectedStructure: string;
  readonly blockingFeatures: readonly string[];
}
