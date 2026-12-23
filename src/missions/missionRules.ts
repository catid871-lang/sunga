import { S1_FIXED_USD_TO_FC_RATE } from '../utils/sungaOneRules';
import {
  CancelMissionInput,
  ClientMissionFilterTab,
  CounterOfferInput,
  CreateMissionInput,
  MissionActorRole,
  MissionCurrency,
  MissionDataSource,
  MissionDisputeReason,
  MissionErrorCode,
  MissionNotification,
  MissionOperationResult,
  MissionQuote,
  MissionRecord,
  MissionTimelineEvent,
  MissionWorkflowStage,
  ProviderMissionFilterTab,
  ReportDisputeInput,
  SqlMissionStatus,
  SubmitQuoteInput,
} from './missionTypes';

export const MISSION_DISPUTE_REASONS: ReadonlyArray<{
  id: MissionDisputeReason;
  label: string;
}> = [
  { id: 'quality_issue', label: 'Qualité du travail non conforme' },
  { id: 'delay_exceeded', label: 'Délai convenu dépassé' },
  { id: 'pricing_mismatch', label: 'Désaccord sur le montant' },
  { id: 'no_show', label: 'Absence au rendez-vous' },
  { id: 'communication_issue', label: 'Problème de communication' },
  { id: 'other', label: 'Autre motif' },
];

export interface MissionStageMeta {
  label: string;
  shortLabel: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  description: string;
}

export const MISSION_STAGE_META: Record<MissionWorkflowStage, MissionStageMeta> = {
  requested: {
    label: 'Demande créée',
    shortLabel: 'Nouvelle',
    bgClass: 'bg-[#FFF4EB]',
    textClass: 'text-[#FF7A00]',
    borderClass: 'border-[#FF7A00]/35',
    description: 'Demande transmise au prestataire.',
  },
  awaiting_response: {
    label: 'En attente de réponse',
    shortLabel: 'En attente',
    bgClass: 'bg-[#F6F6F6]',
    textClass: 'text-[#151515]',
    borderClass: 'border-[#E5E5E5]',
    description: 'En attente d’une réponse ou d’un devis.',
  },
  quote_sent: {
    label: 'Devis envoyé',
    shortLabel: 'Devis reçu',
    bgClass: 'bg-[#FFF4EB]',
    textClass: 'text-[#FF7A00]',
    borderClass: 'border-[#FF7A00]',
    description: 'Un devis chiffré attend la réponse du client.',
  },
  quote_accepted: {
    label: 'Devis accepté',
    shortLabel: 'Devis validé',
    bgClass: 'bg-[#151515]',
    textClass: 'text-[#FFFFFF]',
    borderClass: 'border-[#151515]',
    description: 'Devis accepté. Prête à démarrer.',
  },
  accepted: {
    label: 'Mission acceptée',
    shortLabel: 'Acceptée',
    bgClass: 'bg-[#151515]',
    textClass: 'text-[#FFFFFF]',
    borderClass: 'border-[#151515]',
    description: 'Mission confirmée par le prestataire.',
  },
  in_progress: {
    label: 'Mission en cours',
    shortLabel: 'En cours',
    bgClass: 'bg-[#FF7A00]',
    textClass: 'text-[#FFFFFF]',
    borderClass: 'border-[#FF7A00]',
    description: 'Intervention actuellement en cours.',
  },
  work_declared_completed: {
    label: 'Travail déclaré terminé',
    shortLabel: 'À confirmer',
    bgClass: 'bg-[#FFF4EB]',
    textClass: 'text-[#151515]',
    borderClass: 'border-[#FF7A00]',
    description: 'Confirmation finale du client attendue.',
  },
  completed: {
    label: 'Mission terminée',
    shortLabel: 'Terminée',
    bgClass: 'bg-[#F6F6F6]',
    textClass: 'text-[#151515]',
    borderClass: 'border-[#151515]/25',
    description: 'Mission clôturée et confirmée.',
  },
  cancelled: {
    label: 'Mission annulée',
    shortLabel: 'Annulée',
    bgClass: 'bg-[#FEF3F2]',
    textClass: 'text-[#B42318]',
    borderClass: 'border-[#FECDCA]',
    description: 'Mission annulée ou refusée.',
  },
  disputed: {
    label: 'Litige — en attente',
    shortLabel: 'Litige',
    bgClass: 'bg-[#FEF3F2]',
    textClass: 'text-[#B42318]',
    borderClass: 'border-[#B42318]',
    description: 'Problème signalé, en attente de résolution.',
  },
};

/**
 * Correspondance exacte vers l'enum `CHECK` de `public.missions.status` en SQL local.
 */
export function mapWorkflowToSqlStatus(stage: MissionWorkflowStage): SqlMissionStatus {
  switch (stage) {
    case 'requested':
    case 'awaiting_response':
    case 'quote_sent':
      return 'requested';
    case 'quote_accepted':
    case 'accepted':
      return 'accepted';
    case 'in_progress':
    case 'work_declared_completed':
    case 'disputed':
      return 'in_progress';
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
  }
}

export function formatMissionAmount(
  amount: number | null | undefined,
  currency: MissionCurrency | null | undefined,
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || !currency) {
    return 'Montant non convenu';
  }
  if (currency === 'USD') {
    return `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} USD`;
  }
  return `${Math.round(amount).toLocaleString('fr-FR')} FC`;
}

export function formatMissionDualAmount(amount: number, currency: MissionCurrency): string {
  if (currency === 'USD') {
    const fc = Math.round(amount * S1_FIXED_USD_TO_FC_RATE);
    return `${amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} USD (≈ ${fc.toLocaleString('fr-FR')} FC)`;
  }
  const usd = amount / S1_FIXED_USD_TO_FC_RATE;
  return `${Math.round(amount).toLocaleString('fr-FR')} FC (≈ ${usd.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} USD)`;
}

function nowIso(override?: string): string {
  return override || new Date().toISOString();
}

function buildId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildLocalReference(): string {
  const short = Math.floor(1000 + Math.random() * 9000);
  return `MIS-LOC-${new Date().getFullYear()}-${short}`;
}

function makeEvent(params: {
  type: MissionTimelineEvent['type'];
  actorRole: MissionActorRole;
  actorName: string;
  label: string;
  detail?: string;
  statusSnapshot?: MissionWorkflowStage;
  timestamp: string;
}): MissionTimelineEvent {
  return {
    id: buildId('evt'),
    ...params,
  };
}

function makeNotification(params: {
  mission: MissionRecord;
  targetRole: MissionActorRole;
  title: string;
  body: string;
  category: MissionNotification['category'];
  eventType?: MissionNotification['eventType'];
  timestamp: string;
}): MissionNotification {
  return {
    id: buildId('notif'),
    missionId: params.mission.id,
    missionReference: params.mission.reference,
    targetRole: params.targetRole,
    title: params.title,
    body: params.body,
    category: params.category,
    eventType: params.eventType,
    isRead: false,
    createdAt: params.timestamp,
    isDemo: params.mission.isDemo,
    dataSource: params.mission.dataSource,
  };
}

export function resolveMissionDataSourceLabel(dataSource: MissionDataSource): string {
  switch (dataSource) {
    case 'supabase_remote':
      return 'Synchronisé backend';
    case 'local_persisted':
      return 'Enregistré sur cet appareil';
    case 'local_demo':
      return 'Démonstration locale';
  }
}

export function isRealBackendMission(mission: Pick<MissionRecord, 'isDemo' | 'dataSource'>): boolean {
  return mission.dataSource === 'supabase_remote' && mission.isDemo === false;
}

// ---------------------------------------------------------------------------
// Validations des formulaires
// ---------------------------------------------------------------------------

export interface ValidationResult<T = Record<string, string>> {
  isValid: boolean;
  errors: T;
}

export function validateMissionRequestInput(input: {
  title: string;
  description: string;
  clientId: string;
  providerId: string;
  indicativeBudget?: number | string | null;
  indicativeBudgetCurrency?: MissionCurrency | null;
}): ValidationResult {
  const errors: Record<string, string> = {};
  if (!input.clientId || !input.providerId || input.clientId === input.providerId) {
    errors.participants = 'Le client et le prestataire doivent être deux comptes distincts.';
  }
  if (input.title.trim().length < 5) {
    errors.title = 'Le titre doit contenir au moins 5 caractères.';
  }
  if (input.description.trim().length < 15) {
    errors.description = 'Décrivez le besoin en au moins 15 caractères.';
  }
  if (
    input.indicativeBudget !== undefined &&
    input.indicativeBudget !== null &&
    String(input.indicativeBudget).trim() !== ''
  ) {
    const parsedBudget =
      typeof input.indicativeBudget === 'number'
        ? input.indicativeBudget
        : Number(String(input.indicativeBudget).replace(',', '.').trim());
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      errors.indicativeBudget = 'Le budget indicatif doit être un nombre strictement positif.';
    }
    if (input.indicativeBudgetCurrency && input.indicativeBudgetCurrency !== 'USD' && input.indicativeBudgetCurrency !== 'FC') {
      errors.indicativeBudgetCurrency = 'Devise de budget invalide (USD ou FC).';
    }
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateQuoteInput(input: SubmitQuoteInput): ValidationResult {
  const errors: Record<string, string> = {};
  const numericAmount =
    typeof input.amount === 'number'
      ? input.amount
      : Number(String(input.amount).replace(',', '.').trim());

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'Le montant proposé doit être un nombre strictement positif.';
  } else if (input.currency === 'FC' && numericAmount < 1000) {
    errors.amount = 'Pour une offre en FC, indiquez au moins 1 000 FC.';
  } else if (input.currency === 'USD' && numericAmount > 100000) {
    errors.amount = 'Montant USD anormalement élevé. Vérifiez la devise.';
  }

  if (input.currency !== 'USD' && input.currency !== 'FC') {
    errors.currency = 'Choisissez une devise valide (USD ou FC).';
  }
  if (input.description.trim().length < 15) {
    errors.description = 'Décrivez le travail inclus en au moins 15 caractères.';
  }
  if (input.estimatedDelay.trim().length < 3) {
    errors.estimatedDelay = 'Indiquez un délai estimé (ex. 2 jours, 4 heures).';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateCounterOfferInput(input: CounterOfferInput): ValidationResult {
  const errors: Record<string, string> = {};
  const numericAmount =
    typeof input.amount === 'number'
      ? input.amount
      : Number(String(input.amount).replace(',', '.').trim());

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'Le montant proposé doit être strictement positif.';
  }
  if (input.currency !== 'USD' && input.currency !== 'FC') {
    errors.currency = 'Devise invalide (USD ou FC uniquement).';
  }
  if (input.estimatedDelay.trim().length < 2) {
    errors.estimatedDelay = 'Précisez le délai souhaité.';
  }
  if (input.note.trim().length < 5) {
    errors.note = 'Ajoutez une courte justification pour votre contre-offre.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateCancelInput(input: CancelMissionInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (input.reason.trim().length < 8) {
    errors.reason = 'Veuillez indiquer un motif d’annulation d’au moins 8 caractères.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateDisputeInput(input: ReportDisputeInput): ValidationResult {
  const errors: Record<string, string> = {};
  if (!MISSION_DISPUTE_REASONS.some((r) => r.id === input.reason)) {
    errors.reason = 'Choisissez une catégorie de problème.';
  }
  if (input.description.trim().length < 15) {
    errors.description = 'Décrivez le problème en au moins 15 caractères.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

// ---------------------------------------------------------------------------
// Règles d'autorisation par rôle & statut (machine à états stricte)
// ---------------------------------------------------------------------------

export type MissionActionType =
  | 'send_quote'
  | 'edit_quote'
  | 'accept_quote'
  | 'decline_quote'
  | 'send_counter_offer'
  | 'accept_counter_offer'
  | 'decline_counter_offer'
  | 'accept_request'
  | 'decline_request'
  | 'start_mission'
  | 'declare_completed'
  | 'confirm_completed'
  | 'cancel'
  | 'report_dispute';

export interface MissionTransitionRule {
  readonly action: MissionActionType;
  readonly allowedRoles: readonly MissionActorRole[];
  readonly fromStages: readonly MissionWorkflowStage[];
  readonly toStage: MissionWorkflowStage | null;
  readonly backendRpc: string | null;
  readonly requiresBackendMigration: boolean;
}

/**
 * Source centrale et déclarative des transitions autorisées du cycle de vie.
 * Remarque sécurité : ces contrôles frontend ne remplacent jamais les contrôles SQL/RLS côté serveur.
 */
export const MISSION_ALLOWED_TRANSITIONS: Record<MissionActionType, MissionTransitionRule> = {
  send_quote: {
    action: 'send_quote',
    allowedRoles: ['provider'],
    fromStages: ['requested', 'awaiting_response'],
    toStage: 'quote_sent',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  edit_quote: {
    action: 'edit_quote',
    allowedRoles: ['provider'],
    fromStages: ['quote_sent'],
    toStage: 'quote_sent',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  accept_quote: {
    action: 'accept_quote',
    allowedRoles: ['client'],
    fromStages: ['quote_sent'],
    toStage: 'quote_accepted',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  decline_quote: {
    action: 'decline_quote',
    allowedRoles: ['client'],
    fromStages: ['quote_sent'],
    toStage: 'awaiting_response',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  send_counter_offer: {
    action: 'send_counter_offer',
    allowedRoles: ['client', 'provider'],
    fromStages: ['quote_sent'],
    toStage: 'quote_sent',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  accept_counter_offer: {
    action: 'accept_counter_offer',
    allowedRoles: ['client', 'provider'],
    fromStages: ['quote_sent'],
    toStage: 'quote_accepted',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  decline_counter_offer: {
    action: 'decline_counter_offer',
    allowedRoles: ['client', 'provider'],
    fromStages: ['quote_sent'],
    toStage: 'quote_sent',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  accept_request: {
    action: 'accept_request',
    allowedRoles: ['provider'],
    fromStages: ['requested', 'awaiting_response'],
    toStage: 'accepted',
    backendRpc: 'accept_mission',
    requiresBackendMigration: false,
  },
  decline_request: {
    action: 'decline_request',
    allowedRoles: ['provider'],
    fromStages: ['requested', 'awaiting_response'],
    toStage: 'cancelled',
    backendRpc: 'cancel_mission',
    requiresBackendMigration: true,
  },
  start_mission: {
    action: 'start_mission',
    allowedRoles: ['provider'],
    fromStages: ['quote_accepted', 'accepted'],
    toStage: 'in_progress',
    backendRpc: 'start_mission',
    requiresBackendMigration: false,
  },
  declare_completed: {
    action: 'declare_completed',
    allowedRoles: ['provider'],
    fromStages: ['in_progress'],
    toStage: 'work_declared_completed',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  confirm_completed: {
    action: 'confirm_completed',
    allowedRoles: ['client'],
    fromStages: ['work_declared_completed'],
    toStage: 'completed',
    backendRpc: null,
    requiresBackendMigration: true,
  },
  cancel: {
    action: 'cancel',
    allowedRoles: ['client', 'provider'],
    fromStages: ['requested', 'awaiting_response', 'quote_sent', 'quote_accepted', 'accepted'],
    toStage: 'cancelled',
    backendRpc: 'cancel_mission',
    requiresBackendMigration: false,
  },
  report_dispute: {
    action: 'report_dispute',
    allowedRoles: ['client', 'provider'],
    fromStages: ['accepted', 'quote_accepted', 'in_progress', 'work_declared_completed', 'disputed', 'completed'],
    toStage: null,
    backendRpc: null,
    requiresBackendMigration: true,
  },
};

export interface MissionActionGuardResult {
  allowed: boolean;
  reason?: string;
  errorCode?: MissionErrorCode;
}

/**
 * Vérifie qu'un identifiant utilisateur correspond bien au participant attendu de la mission.
 */
export function verifyMissionParticipantAccess(
  mission: Pick<MissionRecord, 'clientId' | 'providerId'>,
  role: MissionActorRole,
  actorUserId?: string,
): MissionActionGuardResult {
  if (!actorUserId || !actorUserId.trim()) {
    return { allowed: true };
  }
  const cleanActorId = actorUserId.trim();
  const expectedOwnerId = role === 'client' ? mission.clientId : mission.providerId;
  if (cleanActorId !== expectedOwnerId) {
    return {
      allowed: false,
      errorCode: 'UNAUTHORIZED_PARTICIPANT',
      reason: 'Vous n’êtes pas autorisé à modifier une mission qui ne vous appartient pas.',
    };
  }
  return { allowed: true };
}

export function canPerformMissionAction(
  mission: MissionRecord,
  role: MissionActorRole,
  action: MissionActionType,
  actorUserId?: string,
): MissionActionGuardResult {
  const ownership = verifyMissionParticipantAccess(mission, role, actorUserId);
  if (!ownership.allowed) {
    return ownership;
  }

  const rule = MISSION_ALLOWED_TRANSITIONS[action];
  const { stage } = mission;

  if (!rule.allowedRoles.includes(role)) {
    const roleMessages: Partial<Record<MissionActionType, string>> = {
      send_quote: 'Seul le prestataire peut envoyer un devis.',
      edit_quote: 'Seul le prestataire peut modifier son devis.',
      accept_quote: 'Seul le client peut accepter ou refuser un devis.',
      decline_quote: 'Seul le client peut accepter ou refuser un devis.',
      accept_request: 'Seul le prestataire assigné peut répondre à la demande.',
      decline_request: 'Seul le prestataire assigné peut répondre à la demande.',
      start_mission: 'Seul le prestataire peut démarrer la mission.',
      declare_completed: 'Seul le prestataire peut déclarer le travail terminé.',
      confirm_completed: 'Seul le client peut confirmer la fin de la mission.',
    };
    return {
      allowed: false,
      errorCode: 'UNAUTHORIZED_ROLE',
      reason: roleMessages[action] ?? 'Action non autorisée pour ce rôle.',
    };
  }

  if (stage === 'completed' && action !== 'report_dispute') {
    return {
      allowed: false,
      errorCode: 'INVALID_TRANSITION',
      reason: 'Une mission confirmée terminée ne peut plus être modifiée.',
    };
  }

  if (stage === 'cancelled') {
    return {
      allowed: false,
      errorCode: 'INVALID_TRANSITION',
      reason: 'Une mission annulée ou refusée ne peut plus évoluer.',
    };
  }

  if (!rule.fromStages.includes(stage)) {
    const stageMessages: Partial<Record<MissionActionType, string>> = {
      send_quote: 'Un devis initial ne peut être envoyé que sur une demande ouverte.',
      edit_quote: 'Le devis ne peut plus être modifié après acceptation.',
      accept_quote: 'Aucun devis en attente de réponse.',
      decline_quote: 'Aucun devis en attente de réponse.',
      send_counter_offer: 'Une contre-offre nécessite un devis actif non accepté.',
      accept_counter_offer: 'Aucune contre-offre en attente.',
      decline_counter_offer: 'Aucune contre-offre en attente.',
      accept_request: 'Cette demande a déjà été traitée.',
      decline_request: 'Cette demande a déjà été traitée.',
      start_mission: 'La mission doit être acceptée avant de pouvoir démarrer.',
      declare_completed: 'Une mission ne peut être déclarée terminée que si elle est en cours.',
      confirm_completed: 'Le prestataire doit d’abord déclarer le travail terminé.',
      cancel: 'Impossible d’annuler directement une mission déjà en cours ou en litige. Signalez un problème.',
      report_dispute: 'Le signalement de litige est disponible à partir de l’acceptation de la mission.',
    };
    return {
      allowed: false,
      errorCode: 'INVALID_TRANSITION',
      reason: stageMessages[action] ?? 'Transition de statut non autorisée.',
    };
  }

  switch (action) {
    case 'edit_quote':
      if (!mission.quote || mission.quote.status === 'accepted') {
        return {
          allowed: false,
          errorCode: 'INVALID_TRANSITION',
          reason: 'Le devis ne peut plus être modifié après acceptation.',
        };
      }
      return { allowed: true };

    case 'accept_quote':
    case 'decline_quote':
      if (!mission.quote || mission.quote.status === 'declined' || mission.quote.status === 'accepted') {
        return {
          allowed: false,
          errorCode: 'INVALID_TRANSITION',
          reason: 'Un devis refusé ou déjà accepté ne peut pas être traité sans nouvelle proposition.',
        };
      }
      return { allowed: true };

    case 'send_counter_offer':
      if (!mission.quote || mission.quote.status === 'declined' || mission.quote.status === 'accepted') {
        return {
          allowed: false,
          errorCode: 'INVALID_TRANSITION',
          reason: 'Une contre-offre nécessite un devis actif non accepté.',
        };
      }
      if (mission.counterOffer && mission.counterOffer.status === 'pending') {
        return {
          allowed: false,
          errorCode: 'INVALID_TRANSITION',
          reason: 'Une contre-offre est déjà en attente de réponse.',
        };
      }
      return { allowed: true };

    case 'accept_counter_offer':
    case 'decline_counter_offer':
      if (!mission.counterOffer || mission.counterOffer.status !== 'pending') {
        return {
          allowed: false,
          errorCode: 'INVALID_TRANSITION',
          reason: 'Aucune contre-offre en attente.',
        };
      }
      if (mission.counterOffer.proposedBy === role) {
        return {
          allowed: false,
          errorCode: 'UNAUTHORIZED_ROLE',
          reason: 'Vous ne pouvez pas valider votre propre contre-offre.',
        };
      }
      return { allowed: true };

    default:
      return { allowed: true };
  }
}

// ---------------------------------------------------------------------------
// Transitions pures du cycle de vie des missions (testables unitairement)
// ---------------------------------------------------------------------------

export function createMissionRecord(
  input: CreateMissionInput,
  timestamp?: string,
  options?: { dataSource?: MissionDataSource; isDemo?: boolean },
): MissionOperationResult {
  const validation = validateMissionRequestInput({
    title: input.title,
    description: input.description,
    clientId: input.client.id,
    providerId: input.provider.id,
    indicativeBudget: input.indicativeBudget,
    indicativeBudgetCurrency: input.indicativeBudgetCurrency,
  });
  if (!validation.isValid) {
    return {
      success: false,
      errorCode: 'INVALID_INPUT',
      error: Object.values(validation.errors)[0],
    };
  }

  const ts = nowIso(timestamp);
  const id = buildId('mission');
  const reference = buildLocalReference();
  const dataSource: MissionDataSource = options?.dataSource ?? 'local_demo';
  const isDemo = options?.isDemo ?? dataSource === 'local_demo';
  const parsedBudget =
    input.indicativeBudget !== undefined &&
    input.indicativeBudget !== null &&
    String(input.indicativeBudget).trim() !== ''
      ? typeof input.indicativeBudget === 'number'
        ? input.indicativeBudget
        : Number(String(input.indicativeBudget).replace(',', '.').trim())
      : null;

  const mission: MissionRecord = {
    id,
    reference,
    clientId: input.client.id,
    providerId: input.provider.id,
    sqlStatus: 'requested',
    stage: 'requested',
    title: input.title.trim(),
    description: input.description.trim(),
    serviceCategory: input.serviceCategory?.trim() || input.provider.profession?.trim() || null,
    indicativeBudget: parsedBudget,
    indicativeBudgetCurrency: parsedBudget !== null ? input.indicativeBudgetCurrency ?? 'USD' : null,
    preferredDate: input.preferredDate?.trim() || null,
    locationLabel: input.locationLabel?.trim() || [input.client.commune, input.client.quartier].filter(Boolean).join(', '),
    ...(input.attachments && input.attachments.length > 0 ? { attachments: [...input.attachments] } : {}),
    completedAt: null,
    createdAt: ts,
    updatedAt: ts,
    isDemo,
    dataSource,
    client: input.client,
    provider: input.provider,
    agreedAmount: null,
    agreedCurrency: null,
    quote: null,
    quoteHistory: [],
    counterOffer: null,
    counterOfferHistory: [],
    disputes: [],
    timeline: [
      makeEvent({
        type: 'request_created',
        actorRole: 'client',
        actorName: input.client.fullName,
        label: 'Demande de mission créée',
        detail: input.title.trim(),
        statusSnapshot: 'requested',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission,
    notification: makeNotification({
      mission,
      targetRole: 'provider',
      title: 'Nouvelle demande de mission',
      body: `${input.client.fullName} a envoyé une demande : « ${mission.title} ».`,
      category: 'request',
      eventType: 'request_created',
      timestamp: ts,
    }),
  };
}

export function submitQuoteToMission(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  input: SubmitQuoteInput,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const isRevision = mission.stage === 'quote_sent' && Boolean(mission.quote);
  const guard = canPerformMissionAction(
    mission,
    actorRole,
    isRevision ? 'edit_quote' : 'send_quote',
    actorUserId,
  );
  if (!guard.allowed) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const validation = validateQuoteInput(input);
  if (!validation.isValid) {
    return {
      success: false,
      errorCode: 'INVALID_INPUT',
      error: Object.values(validation.errors)[0],
    };
  }

  const ts = nowIso(timestamp);
  const amount =
    typeof input.amount === 'number'
      ? input.amount
      : Number(String(input.amount).replace(',', '.').trim());
  const nextVersion = (mission.quote?.version ?? 0) + 1;
  const previousHistory = mission.quoteHistory ?? (mission.quote ? [mission.quote] : []);
  const nextQuote: MissionQuote = {
    id: mission.quote?.id && isRevision ? mission.quote.id : buildId('quote'),
    amount,
    currency: input.currency,
    description: input.description.trim(),
    estimatedDelay: input.estimatedDelay.trim(),
    conditions: input.conditions?.trim() ?? '',
    status: isRevision ? 'revised' : 'sent',
    version: nextVersion,
    createdAt: isRevision && mission.quote ? mission.quote.createdAt : ts,
    updatedAt: ts,
  };

  const updated: MissionRecord = {
    ...mission,
    stage: 'quote_sent',
    sqlStatus: mapWorkflowToSqlStatus('quote_sent'),
    updatedAt: ts,
    counterOffer: null,
    quote: nextQuote,
    quoteHistory: [...previousHistory, nextQuote],
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: isRevision ? 'quote_revised' : 'quote_sent',
        actorRole: 'provider',
        actorName: mission.provider.fullName,
        label: isRevision ? `Devis modifié (v${nextVersion})` : 'Devis envoyé',
        detail: `${formatMissionAmount(amount, input.currency)} · Délai : ${input.estimatedDelay.trim()}`,
        statusSnapshot: 'quote_sent',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'client',
      title: isRevision ? 'Devis mis à jour' : 'Nouveau devis reçu',
      body: `${mission.provider.fullName} propose ${formatMissionAmount(amount, input.currency)} pour « ${mission.title} ».`,
      category: 'quote',
      eventType: isRevision ? 'quote_revised' : 'quote_sent',
      timestamp: ts,
    }),
  };
}

export function acceptMissionQuote(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'accept_quote', actorUserId);
  if (!guard.allowed || !mission.quote) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const ts = nowIso(timestamp);
  const acceptedQuote: MissionQuote = { ...mission.quote, status: 'accepted', updatedAt: ts };
  const previousQuoteHistory = mission.quoteHistory ?? [mission.quote];
  const declinedCounter = mission.counterOffer
    ? { ...mission.counterOffer, status: 'declined' as const }
    : null;
  const previousCounterHistory = mission.counterOfferHistory ?? [];

  const updated: MissionRecord = {
    ...mission,
    stage: 'quote_accepted',
    sqlStatus: mapWorkflowToSqlStatus('quote_accepted'),
    agreedAmount: mission.quote.amount,
    agreedCurrency: mission.quote.currency,
    acceptedAt: ts,
    updatedAt: ts,
    quote: acceptedQuote,
    quoteHistory: [...previousQuoteHistory, acceptedQuote],
    counterOffer: declinedCounter,
    ...(declinedCounter
      ? { counterOfferHistory: [...previousCounterHistory, declinedCounter] }
      : {}),
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'quote_accepted',
        actorRole: 'client',
        actorName: mission.client.fullName,
        label: 'Devis accepté — Mission confirmée',
        detail: formatMissionAmount(mission.quote.amount, mission.quote.currency),
        statusSnapshot: 'quote_accepted',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'provider',
      title: 'Devis accepté',
      body: `${mission.client.fullName} a accepté votre devis de ${formatMissionAmount(mission.quote.amount, mission.quote.currency)}.`,
      category: 'status',
      eventType: 'quote_accepted',
      timestamp: ts,
    }),
  };
}

export function declineMissionQuote(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  reason = '',
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'decline_quote', actorUserId);
  if (!guard.allowed || !mission.quote) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const ts = nowIso(timestamp);
  const cleanReason = reason.trim();
  const declinedQuote: MissionQuote = { ...mission.quote, status: 'declined', updatedAt: ts };
  const previousQuoteHistory = mission.quoteHistory ?? [mission.quote];

  const updated: MissionRecord = {
    ...mission,
    stage: 'awaiting_response',
    sqlStatus: mapWorkflowToSqlStatus('awaiting_response'),
    updatedAt: ts,
    quote: declinedQuote,
    quoteHistory: [...previousQuoteHistory, declinedQuote],
    counterOffer: null,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'quote_declined',
        actorRole: 'client',
        actorName: mission.client.fullName,
        label: 'Devis refusé',
        detail: cleanReason || 'Le client a demandé une nouvelle proposition.',
        statusSnapshot: 'awaiting_response',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'provider',
      title: 'Devis refusé',
      body: `${mission.client.fullName} a refusé votre devis pour « ${mission.title} ».`,
      category: 'quote',
      eventType: 'quote_declined',
      timestamp: ts,
    }),
  };
}

export function sendCounterOffer(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  input: CounterOfferInput,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'send_counter_offer', actorUserId);
  if (!guard.allowed || !mission.quote) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const validation = validateCounterOfferInput(input);
  if (!validation.isValid) {
    return {
      success: false,
      errorCode: 'INVALID_INPUT',
      error: Object.values(validation.errors)[0],
    };
  }

  const ts = nowIso(timestamp);
  const amount =
    typeof input.amount === 'number'
      ? input.amount
      : Number(String(input.amount).replace(',', '.').trim());
  const actorName = actorRole === 'client' ? mission.client.fullName : mission.provider.fullName;
  const targetRole: MissionActorRole = actorRole === 'client' ? 'provider' : 'client';
  const counterOffer = {
    id: buildId('co'),
    proposedBy: actorRole,
    amount,
    currency: input.currency,
    estimatedDelay: input.estimatedDelay.trim(),
    note: input.note.trim(),
    status: 'pending' as const,
    createdAt: ts,
  };
  const previousCounterHistory = mission.counterOfferHistory ?? [];

  const updated: MissionRecord = {
    ...mission,
    updatedAt: ts,
    quote: { ...mission.quote, status: 'counter_offered', updatedAt: ts },
    counterOffer,
    counterOfferHistory: [...previousCounterHistory, counterOffer],
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'counter_offer_sent',
        actorRole,
        actorName,
        label: 'Contre-offre envoyée',
        detail: `${formatMissionAmount(amount, input.currency)} · Délai : ${input.estimatedDelay.trim()}`,
        statusSnapshot: 'quote_sent',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole,
      title: 'Contre-offre reçue',
      body: `${actorName} propose ${formatMissionAmount(amount, input.currency)} pour « ${mission.title} ».`,
      category: 'quote',
      eventType: 'counter_offer_sent',
      timestamp: ts,
    }),
  };
}

export function acceptCounterOffer(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'accept_counter_offer', actorUserId);
  if (!guard.allowed || !mission.counterOffer) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const ts = nowIso(timestamp);
  const actorName = actorRole === 'client' ? mission.client.fullName : mission.provider.fullName;
  const targetRole: MissionActorRole = actorRole === 'client' ? 'provider' : 'client';
  const acceptedCounter = { ...mission.counterOffer, status: 'accepted' as const };
  const previousCounterHistory = mission.counterOfferHistory ?? [mission.counterOffer];
  const acceptedQuote: MissionQuote | null = mission.quote
    ? {
        ...mission.quote,
        amount: mission.counterOffer.amount,
        currency: mission.counterOffer.currency,
        estimatedDelay: mission.counterOffer.estimatedDelay,
        status: 'accepted',
        updatedAt: ts,
      }
    : null;
  const previousQuoteHistory = mission.quoteHistory ?? (mission.quote ? [mission.quote] : []);

  const updated: MissionRecord = {
    ...mission,
    stage: 'quote_accepted',
    sqlStatus: mapWorkflowToSqlStatus('quote_accepted'),
    agreedAmount: mission.counterOffer.amount,
    agreedCurrency: mission.counterOffer.currency,
    acceptedAt: ts,
    updatedAt: ts,
    quote: acceptedQuote,
    ...(acceptedQuote ? { quoteHistory: [...previousQuoteHistory, acceptedQuote] } : {}),
    counterOffer: acceptedCounter,
    counterOfferHistory: [...previousCounterHistory, acceptedCounter],
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'counter_offer_accepted',
        actorRole,
        actorName,
        label: 'Contre-offre acceptée',
        detail: formatMissionAmount(mission.counterOffer.amount, mission.counterOffer.currency),
        statusSnapshot: 'quote_accepted',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole,
      title: 'Contre-offre acceptée',
      body: `${actorName} a accepté votre contre-offre pour « ${mission.title} ».`,
      category: 'status',
      eventType: 'counter_offer_accepted',
      timestamp: ts,
    }),
  };
}

export function declineCounterOffer(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'decline_counter_offer', actorUserId);
  if (!guard.allowed || !mission.counterOffer) {
    return { success: false, errorCode: guard.errorCode, error: guard.reason };
  }

  const ts = nowIso(timestamp);
  const actorName = actorRole === 'client' ? mission.client.fullName : mission.provider.fullName;
  const targetRole: MissionActorRole = actorRole === 'client' ? 'provider' : 'client';
  const declinedCounter = { ...mission.counterOffer, status: 'declined' as const };
  const previousCounterHistory = mission.counterOfferHistory ?? [mission.counterOffer];

  const updated: MissionRecord = {
    ...mission,
    updatedAt: ts,
    quote: mission.quote ? { ...mission.quote, status: 'sent', updatedAt: ts } : null,
    counterOffer: declinedCounter,
    counterOfferHistory: [...previousCounterHistory, declinedCounter],
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'counter_offer_declined',
        actorRole,
        actorName,
        label: 'Contre-offre refusée',
        detail: 'Le devis précédent reste consultable.',
        statusSnapshot: 'quote_sent',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole,
      title: 'Contre-offre refusée',
      body: `${actorName} a refusé la contre-offre pour « ${mission.title} ».`,
      category: 'quote',
      eventType: 'counter_offer_declined',
      timestamp: ts,
    }),
  };
}

export function acceptMissionRequest(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'accept_request', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const ts = nowIso(timestamp);
  const updated: MissionRecord = {
    ...mission,
    stage: 'accepted',
    sqlStatus: 'accepted',
    acceptedAt: ts,
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'mission_accepted',
        actorRole: 'provider',
        actorName: mission.provider.fullName,
        label: 'Mission acceptée',
        detail: 'En attente de démarrage de l’intervention.',
        statusSnapshot: 'accepted',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'client',
      title: 'Mission acceptée',
      body: `${mission.provider.fullName} a accepté votre demande « ${mission.title} ».`,
      category: 'status',
      eventType: 'mission_accepted',
      timestamp: ts,
    }),
  };
}

export function declineMissionRequest(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  reason: string,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'decline_request', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const validation = validateCancelInput({ reason });
  if (!validation.isValid) {
    return { success: false, errorCode: 'INVALID_INPUT', error: validation.errors.reason };
  }

  const ts = nowIso(timestamp);
  const updated: MissionRecord = {
    ...mission,
    stage: 'cancelled',
    sqlStatus: 'cancelled',
    cancelledBy: 'provider',
    declinedByProvider: true,
    cancellationReason: reason.trim(),
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'mission_declined',
        actorRole: 'provider',
        actorName: mission.provider.fullName,
        label: 'Demande refusée par le prestataire',
        detail: reason.trim(),
        statusSnapshot: 'cancelled',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'client',
      title: 'Demande refusée',
      body: `${mission.provider.fullName} a refusé la demande « ${mission.title} ».`,
      category: 'status',
      eventType: 'mission_declined',
      timestamp: ts,
    }),
  };
}

export function startMissionWork(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'start_mission', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const ts = nowIso(timestamp);
  const updated: MissionRecord = {
    ...mission,
    stage: 'in_progress',
    sqlStatus: 'in_progress',
    startedAt: ts,
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'mission_started',
        actorRole: 'provider',
        actorName: mission.provider.fullName,
        label: 'Mission démarrée',
        detail: 'L’intervention est désormais en cours.',
        statusSnapshot: 'in_progress',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'client',
      title: 'Intervention démarrée',
      body: `${mission.provider.fullName} a démarré la mission « ${mission.title} ».`,
      category: 'status',
      eventType: 'mission_started',
      timestamp: ts,
    }),
  };
}

export function declareWorkCompleted(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'declare_completed', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const ts = nowIso(timestamp);
  const updated: MissionRecord = {
    ...mission,
    stage: 'work_declared_completed',
    sqlStatus: mapWorkflowToSqlStatus('work_declared_completed'),
    workDeclaredAt: ts,
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'work_declared_completed',
        actorRole: 'provider',
        actorName: mission.provider.fullName,
        label: 'Travail déclaré terminé',
        detail: 'En attente de confirmation finale du client.',
        statusSnapshot: 'work_declared_completed',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'client',
      title: 'Travail déclaré terminé',
      body: `Confirmez la bonne exécution de « ${mission.title} ».`,
      category: 'completion',
      eventType: 'work_declared_completed',
      timestamp: ts,
    }),
  };
}

export function confirmMissionCompleted(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'confirm_completed', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const ts = nowIso(timestamp);
  const updated: MissionRecord = {
    ...mission,
    stage: 'completed',
    sqlStatus: 'completed',
    completedAt: ts,
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'mission_confirmed_completed',
        actorRole: 'client',
        actorName: mission.client.fullName,
        label: 'Mission confirmée terminée',
        detail: 'Mission clôturée avec accord du client.',
        statusSnapshot: 'completed',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole: 'provider',
      title: 'Mission confirmée terminée',
      body: `${mission.client.fullName} a confirmé la clôture de « ${mission.title} ».`,
      category: 'completion',
      eventType: 'mission_confirmed_completed',
      timestamp: ts,
    }),
  };
}

export function cancelMission(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  input: CancelMissionInput,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'cancel', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const validation = validateCancelInput(input);
  if (!validation.isValid) {
    return { success: false, errorCode: 'INVALID_INPUT', error: validation.errors.reason };
  }

  const ts = nowIso(timestamp);
  const actorName = actorRole === 'client' ? mission.client.fullName : mission.provider.fullName;
  const targetRole: MissionActorRole = actorRole === 'client' ? 'provider' : 'client';

  const updated: MissionRecord = {
    ...mission,
    stage: 'cancelled',
    sqlStatus: 'cancelled',
    cancelledBy: actorRole,
    cancellationReason: input.reason.trim(),
    updatedAt: ts,
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'mission_cancelled',
        actorRole,
        actorName,
        label: 'Mission annulée',
        detail: input.reason.trim(),
        statusSnapshot: 'cancelled',
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole,
      title: 'Mission annulée',
      body: `${actorName} a annulé « ${mission.title} » (${input.reason.trim()}).`,
      category: 'status',
      eventType: 'mission_cancelled',
      timestamp: ts,
    }),
  };
}

export function reportMissionDispute(
  mission: MissionRecord,
  actorRole: MissionActorRole,
  input: ReportDisputeInput,
  timestamp?: string,
  actorUserId?: string,
): MissionOperationResult {
  const guard = canPerformMissionAction(mission, actorRole, 'report_dispute', actorUserId);
  if (!guard.allowed) return { success: false, errorCode: guard.errorCode, error: guard.reason };

  const validation = validateDisputeInput(input);
  if (!validation.isValid) {
    return {
      success: false,
      errorCode: 'INVALID_INPUT',
      error: Object.values(validation.errors)[0],
    };
  }

  const ts = nowIso(timestamp);
  const actorName = actorRole === 'client' ? mission.client.fullName : mission.provider.fullName;
  const targetRole: MissionActorRole = actorRole === 'client' ? 'provider' : 'client';
  const reasonLabel =
    MISSION_DISPUTE_REASONS.find((r) => r.id === input.reason)?.label ?? 'Autre motif';

  const entry = {
    id: buildId('dispute'),
    reportedBy: actorRole,
    reportedByName: actorName,
    reason: input.reason,
    reasonLabel,
    description: input.description.trim(),
    status: 'pending_resolution' as const,
    createdAt: ts,
  };

  const nextStage: MissionWorkflowStage =
    mission.stage === 'completed' ? 'completed' : 'disputed';

  const updated: MissionRecord = {
    ...mission,
    stage: nextStage,
    sqlStatus: mapWorkflowToSqlStatus(nextStage),
    updatedAt: ts,
    disputes: [...mission.disputes, entry],
    timeline: [
      ...mission.timeline,
      makeEvent({
        type: 'dispute_opened',
        actorRole,
        actorName,
        label: 'Problème signalé — En attente de résolution',
        detail: `${reasonLabel} : ${input.description.trim()}`,
        statusSnapshot: nextStage,
        timestamp: ts,
      }),
    ],
  };

  return {
    success: true,
    mission: updated,
    notification: makeNotification({
      mission: updated,
      targetRole,
      title: 'Problème signalé sur une mission',
      body: `${actorName} a signalé un problème sur « ${mission.title} » (en attente de résolution).`,
      category: 'dispute',
      eventType: 'dispute_opened',
      timestamp: ts,
    }),
  };
}

// ---------------------------------------------------------------------------
// Filtres & recherche (Client & Prestataire)
// ---------------------------------------------------------------------------

function matchesQuery(mission: MissionRecord, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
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
    .toLowerCase();
  return haystack.includes(q);
}

export function filterMissionsForClient(
  missions: readonly MissionRecord[],
  tab: ClientMissionFilterTab,
  query = '',
  stageFilter: MissionWorkflowStage | 'all' = 'all',
): MissionRecord[] {
  return missions
    .filter((m) => {
      if (stageFilter !== 'all' && m.stage !== stageFilter) return false;
      if (!matchesQuery(m, query)) return false;
      switch (tab) {
        case 'awaiting_quote':
          return m.stage === 'requested' || m.stage === 'awaiting_response';
        case 'quotes_received':
          return m.stage === 'quote_sent';
        case 'accepted':
          return m.stage === 'quote_accepted' || m.stage === 'accepted';
        case 'in_progress':
          return m.stage === 'in_progress' || m.stage === 'work_declared_completed' || m.stage === 'disputed';
        case 'completed':
          return m.stage === 'completed';
        case 'cancelled':
          return m.stage === 'cancelled';
        case 'history':
          return m.stage === 'completed' || m.stage === 'cancelled' || m.stage === 'disputed';
        case 'all':
        default:
          return true;
      }
    })
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function filterMissionsForProvider(
  missions: readonly MissionRecord[],
  tab: ProviderMissionFilterTab,
  query = '',
  stageFilter: MissionWorkflowStage | 'all' = 'all',
): MissionRecord[] {
  return missions
    .filter((m) => {
      if (stageFilter !== 'all' && m.stage !== stageFilter) return false;
      if (!matchesQuery(m, query)) return false;
      switch (tab) {
        case 'new_requests':
          return m.stage === 'requested';
        case 'pending':
          return m.stage === 'awaiting_response';
        case 'quotes_sent':
          return m.stage === 'quote_sent';
        case 'accepted':
          return m.stage === 'quote_accepted' || m.stage === 'accepted';
        case 'in_progress':
          return m.stage === 'in_progress' || m.stage === 'work_declared_completed' || m.stage === 'disputed';
        case 'completed':
          return m.stage === 'completed';
        case 'declined_cancelled':
          return m.stage === 'cancelled';
      }
    })
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function countActionableMissions(
  missions: readonly MissionRecord[],
  role: MissionActorRole,
): number {
  return missions.filter((m) => {
    if (role === 'client') {
      return (
        m.stage === 'quote_sent' ||
        m.stage === 'work_declared_completed' ||
        (m.counterOffer?.status === 'pending' && m.counterOffer.proposedBy === 'provider')
      );
    }
    return (
      m.stage === 'requested' ||
      m.stage === 'awaiting_response' ||
      m.stage === 'quote_accepted' ||
      m.stage === 'accepted' ||
      (m.counterOffer?.status === 'pending' && m.counterOffer.proposedBy === 'client')
    );
  }).length;
}

export interface MissionActivityMetrics {
  pending: number;
  inProgress: number;
  completed: number;
}

/**
 * Calcule uniquement les 3 indicateurs d'activité à partir des missions réelles :
 * En attente / En cours / Terminées.
 */
export function computeMissionSummaryMetrics(
  missions: readonly MissionRecord[],
): MissionActivityMetrics {
  let pending = 0;
  let inProgress = 0;
  let completed = 0;

  for (const m of missions) {
    if (
      m.stage === 'requested' ||
      m.stage === 'awaiting_response' ||
      m.stage === 'quote_sent'
    ) {
      pending += 1;
    } else if (
      m.stage === 'quote_accepted' ||
      m.stage === 'accepted' ||
      m.stage === 'in_progress' ||
      m.stage === 'work_declared_completed' ||
      m.stage === 'disputed'
    ) {
      inProgress += 1;
    } else if (m.stage === 'completed') {
      completed += 1;
    }
  }

  return { pending, inProgress, completed };
}

export function getMissionActionHint(
  mission: MissionRecord,
  role: MissionActorRole,
): string | null {
  if (
    mission.counterOffer?.status === 'pending' &&
    mission.counterOffer.proposedBy !== role
  ) {
    return 'Contre-offre à examiner';
  }
  if (role === 'client') {
    if (mission.stage === 'quote_sent') return 'Devis à consulter';
    if (mission.stage === 'work_declared_completed') return 'Fin à confirmer';
    return null;
  }
  if (mission.stage === 'requested') return 'Nouvelle demande';
  if (mission.stage === 'awaiting_response') return 'Réponse attendue';
  if (mission.stage === 'quote_accepted' || mission.stage === 'accepted') {
    return 'Prête à démarrer';
  }
  return null;
}

export function missionRequiresActorAction(
  mission: MissionRecord,
  role: MissionActorRole,
): boolean {
  return getMissionActionHint(mission, role) !== null;
}

export function sortMissionsByActionPriority(
  missions: readonly MissionRecord[],
  role: MissionActorRole,
): MissionRecord[] {
  return [...missions].sort((a, b) => {
    const aPriority = missionRequiresActorAction(a, role) ? 0 : 1;
    const bPriority = missionRequiresActorAction(b, role) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export interface MissionRowDisplayData {
  interlocutorName: string | null;
  professionLabel: string | null;
  amountLabel: string;
  dateLabel: string | null;
  actionHint: string | null;
}

export function resolveMissionDisplayData(
  mission: MissionRecord,
  role: MissionActorRole,
): MissionRowDisplayData {
  const counterparty = role === 'client' ? mission.provider : mission.client;
  const interlocutorName = counterparty.fullName?.trim() || null;
  const professionLabel =
    role === 'client' ? counterparty.profession?.trim() || null : null;

  const amountLabel =
    mission.agreedAmount !== null &&
    mission.agreedAmount !== undefined &&
    mission.agreedCurrency
      ? formatMissionAmount(mission.agreedAmount, mission.agreedCurrency)
      : mission.quote
        ? formatMissionAmount(mission.quote.amount, mission.quote.currency)
        : 'À définir';

  const rawDate = mission.preferredDate?.trim() || mission.updatedAt?.trim() || '';
  let dateLabel: string | null = null;
  if (rawDate) {
    const isoPart = rawDate.slice(0, 10);
    const parsed = new Date(isoPart.length === 10 ? `${isoPart}T00:00:00` : rawDate);
    dateLabel = Number.isNaN(parsed.getTime())
      ? null
      : parsed.toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'short',
        });
  }

  return {
    interlocutorName,
    professionLabel,
    amountLabel,
    dateLabel,
    actionHint: getMissionActionHint(mission, role),
  };
}

export interface MissionPrimaryActionDescriptor {
  action: 'accept_request' | 'start_mission' | 'declare_completed' | 'confirm_completed';
  label: string;
}

/**
 * Retourne au plus UNE action principale directe sur l'en-tête/pied de détail
 * (les actions de devis et négociation restent gérées dans le bloc Devis dédié).
 */
export function resolveMissionPrimaryAction(
  mission: MissionRecord,
  role: MissionActorRole,
): MissionPrimaryActionDescriptor | null {
  if (role === 'provider') {
    if (canPerformMissionAction(mission, role, 'start_mission').allowed) {
      return { action: 'start_mission', label: 'Démarrer l’intervention' };
    }
    if (canPerformMissionAction(mission, role, 'declare_completed').allowed) {
      return { action: 'declare_completed', label: 'Déclarer terminé' };
    }
    if (canPerformMissionAction(mission, role, 'accept_request').allowed) {
      return { action: 'accept_request', label: 'Accepter sans devis' };
    }
    return null;
  }

  if (canPerformMissionAction(mission, role, 'confirm_completed').allowed) {
    return { action: 'confirm_completed', label: 'Confirmer la fin' };
  }
  return null;
}

