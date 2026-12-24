import {
  MissionAdapterCapabilities,
  MissionBackendDependency,
  MissionNotification,
  MissionOperationResult,
  MissionParticipant,
  MissionRecord,
  MissionServiceAdapter,
  SqlMissionStatus,
} from './missionTypes';
import { AccountType } from '../utils/authValidation';

/**
 * Contrat d'architecture strictement conforme au schéma SQL local :
 * `supabase/migrations/20261213_security_and_rls_hardening.sql`.
 *
 * Aucun appel réseau n'est effectué pendant la Phase 2.2.
 * Aucune table, colonne ou RPC inexistante n'est supposée ou simulée.
 */
export const NOT_CONNECTED_ERROR =
  'Supabase est actuellement déconnecté : aucune opération distante sur les missions n’est exécutée.';

/**
 * Représentation exacte d'une ligne `public.missions` confirmée localement.
 */
export interface SupabaseMissionRow {
  id: string;
  client_id: string;
  provider_id: string;
  status: SqlMissionStatus;
  title: string;
  description: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Représentation exacte d'une ligne `public.mission_participant_profiles` confirmée localement.
 */
export interface SupabaseMissionParticipantProfileRow {
  mission_id: string;
  mission_status: SqlMissionStatus;
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  commune: string | null;
  neighborhood: string | null;
  avatar_path: string | null;
  account_type: AccountType | null;
  role_in_mission: 'client' | 'provider' | 'other';
}

/**
 * Inventaire vérifié des RPC SQL locales relatives aux missions.
 */
export const VERIFIED_MISSION_RPCS = {
  accept_mission: {
    name: 'accept_mission',
    args: ['p_mission_id'] as const,
    returns: 'boolean',
    allowedRole: 'provider' as const,
    fromStatus: 'requested' as const,
    toStatus: 'accepted' as const,
  },
  start_mission: {
    name: 'start_mission',
    args: ['p_mission_id'] as const,
    returns: 'boolean',
    allowedRole: 'provider' as const,
    fromStatus: 'accepted' as const,
    toStatus: 'in_progress' as const,
  },
  complete_mission: {
    name: 'complete_mission',
    args: ['p_mission_id'] as const,
    returns: 'boolean',
    allowedRole: 'provider' as const,
    fromStatus: 'in_progress' as const,
    toStatus: 'completed' as const,
    limitation:
      'Clôture directement en completed côté prestataire sans étape de confirmation client distincte.',
  },
  cancel_mission: {
    name: 'cancel_mission',
    args: ['p_mission_id', 'p_reason'] as const,
    returns: 'boolean',
    allowedRole: 'participant' as const,
    fromStatus: ['requested', 'accepted'] as const,
    toStatus: 'cancelled' as const,
    limitation:
      'Accepte p_reason (text DEFAULT \'\') mais ne le persiste pas faute de colonne cancellation_reason sur public.missions.',
  },
} as const;

export const SUPABASE_MISSION_ADAPTER_CAPABILITIES: MissionAdapterCapabilities = {
  supportsQuotes: false,
  supportsCounterOffers: false,
  supportsDisputes: false,
  supportsTimeline: false,
  supportsClientCompletionConfirmation: false,
  supportsCancellationReasonPersistence: false,
  supportsRealtimeNotifications: false,
  supportsAttachments: false,
};

/**
 * Dépendances SQL manquantes (absentes des migrations locales actuelles).
 * À concevoir et valider lors d'une future phase migrations dédiée.
 */
export const MISSING_MISSION_BACKEND_DEPENDENCIES: readonly MissionBackendDependency[] = [
  {
    id: 'missions_extended_columns',
    kind: 'column',
    target: 'public.missions',
    reason:
      'La table actuelle ne stocke ni référence métier, ni localisation, ni date souhaitée, ni budget indicatif, ni motif d’annulation, ni horodatages intermédiaires.',
    expectedStructure:
      'reference text UNIQUE, service_category text, location_label text, preferred_date date, indicative_budget numeric, indicative_budget_currency text CHECK (USD|FC), agreed_amount numeric, agreed_currency text CHECK (USD|FC), accepted_at timestamptz, started_at timestamptz, work_declared_at timestamptz, cancelled_by uuid REFERENCES public.profiles(id), cancellation_reason text, declined_by_provider boolean DEFAULT false',
    blockingFeatures: [
      'Métier et budget indicatif sur la demande',
      'Localisation et date souhaitée',
      'Persistance du motif d’annulation / refus',
      'Horodatages intermédiaires exacts',
    ],
  },
  {
    id: 'mission_quotes_table',
    kind: 'table',
    target: 'public.mission_quotes',
    reason: 'Aucune table de devis ni d’historique de versions de devis n’existe en SQL local.',
    expectedStructure:
      'id uuid PK, mission_id uuid FK -> public.missions(id) ON DELETE CASCADE, provider_id uuid FK -> public.provider_profiles(user_id), version integer NOT NULL, amount numeric NOT NULL CHECK (amount > 0), currency text CHECK (USD|FC), description text NOT NULL, estimated_delay text NOT NULL, conditions text, status text CHECK (sent|revised|accepted|declined|counter_offered), created_at timestamptz, updated_at timestamptz + index unique sur devis accepté par mission + RLS participants uniquement',
    blockingFeatures: [
      'Envoi et révision de devis',
      'Acceptation / refus de devis',
      'Historique des versions de devis',
    ],
  },
  {
    id: 'mission_counter_offers_table',
    kind: 'table',
    target: 'public.mission_counter_offers',
    reason: 'Aucune table de contre-propositions client/prestataire n’existe en SQL local.',
    expectedStructure:
      'id uuid PK, mission_id uuid FK -> public.missions(id), quote_id uuid FK -> public.mission_quotes(id), proposed_by uuid FK -> public.profiles(id), proposed_by_role text CHECK (client|provider), amount numeric CHECK (amount > 0), currency text CHECK (USD|FC), estimated_delay text, note text, status text CHECK (pending|accepted|declined), created_at timestamptz + contrainte anti auto-validation côté RPC',
    blockingFeatures: ['Contre-propositions et négociation tarifaire'],
  },
  {
    id: 'mission_disputes_table',
    kind: 'table',
    target: 'public.mission_disputes',
    reason: 'Aucune table de litiges ni de résolution modérateur/admin n’existe en SQL local.',
    expectedStructure:
      'id uuid PK, mission_id uuid FK -> public.missions(id), reported_by uuid FK -> public.profiles(id), reason text CHECK (quality_issue|delay_exceeded|pricing_mismatch|no_show|communication_issue|other), description text NOT NULL, status text CHECK (pending_resolution|resolved), resolution_note text, resolved_by uuid REFERENCES auth.users(id), resolved_at timestamptz, created_at timestamptz + RLS participants/modérateurs',
    blockingFeatures: ['Ouverture, suivi et résolution des litiges'],
  },
  {
    id: 'mission_events_table',
    kind: 'table',
    target: 'public.mission_events',
    reason: 'Aucun journal d’événements immuable n’existe pour tracer l’historique d’une mission.',
    expectedStructure:
      'id uuid PK, mission_id uuid FK -> public.missions(id) ON DELETE CASCADE, event_type text NOT NULL, actor_id uuid FK -> public.profiles(id), actor_role text CHECK (client|provider|system), label text NOT NULL, detail text, status_snapshot text, created_at timestamptz NOT NULL DEFAULT now() (insertion par triggers/RPC SECURITY DEFINER uniquement)',
    blockingFeatures: ['Historique chronologique certifié de la mission'],
  },
  {
    id: 'mission_client_completion_confirmation',
    kind: 'rpc',
    target: 'public.declare_mission_work_completed / public.confirm_mission_completed',
    reason:
      'La RPC complete_mission(uuid) actuelle clôture directement la mission côté prestataire sans étape de confirmation client distincte.',
    expectedStructure:
      'Étendre le CHECK de public.missions.status avec work_declared_completed (et éventuellement disputed), créer declare_mission_work_completed(p_mission_id uuid) réservée au prestataire et confirm_mission_completed(p_mission_id uuid) réservée au client.',
    blockingFeatures: ['Double validation fin de mission (prestataire puis client)'],
  },
  {
    id: 'mission_notifications_realtime',
    kind: 'realtime',
    target: 'public.mission_notifications + Supabase Realtime publication',
    reason: 'Aucune table de notifications persistées ni publication temps réel dédiée aux missions.',
    expectedStructure:
      'id uuid PK, mission_id uuid FK, recipient_id uuid FK -> public.profiles(id), event_type text, title text, body text, category text, is_read boolean DEFAULT false, created_at timestamptz + publication supabase_realtime + RLS recipient_id = auth.uid()',
    blockingFeatures: ['Notifications persistantes et temps réel multi-appareils'],
  },
  {
    id: 'mission_attachments_storage',
    kind: 'storage',
    target: 'storage.buckets (sunga-mission-attachments) + public.mission_attachments',
    reason: 'Aucun bucket privé ni table de métadonnées pour les pièces jointes de demande/devis.',
    expectedStructure:
      'Bucket privé avec RLS restreinte aux participants de mission_id, table de métadonnées (id, mission_id, uploaded_by, storage_path, mime_type, size_bytes, created_at).',
    blockingFeatures: ['Pièces jointes sécurisées sur les demandes et devis'],
  },
];

function buildInitials(firstName: string | null, lastName: string | null): string {
  const f = (firstName ?? '').trim().slice(0, 1);
  const l = (lastName ?? '').trim().slice(0, 1);
  return `${f}${l}`.toUpperCase() || '';
}

function mapParticipantRow(
  id: string,
  row?: SupabaseMissionParticipantProfileRow,
): MissionParticipant {
  if (!row) {
    // Aucun nom fictif n'est inventé si le profil contrepartie n'est pas fourni.
    return {
      id,
      fullName: '',
      initials: '',
      commune: '',
    };
  }
  const fullName = [row.first_name, row.last_name]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ');
  return {
    id: row.user_id,
    fullName,
    initials: buildInitials(row.first_name, row.last_name),
    commune: row.commune ?? '',
    quartier: row.neighborhood ?? undefined,
  };
}

/**
 * Convertit strictement une ligne SQL `public.missions` confirmée en `MissionRecord`.
 * Ne mélange jamais de données de démonstration et n'invente jamais d'historique fictif.
 */
export function mapSupabaseMissionRowToRecord(
  row: SupabaseMissionRow,
  participants: readonly SupabaseMissionParticipantProfileRow[] = [],
): MissionRecord {
  const clientProfile = participants.find(
    (p) => p.mission_id === row.id && p.user_id === row.client_id,
  );
  const providerProfile = participants.find(
    (p) => p.mission_id === row.id && p.user_id === row.provider_id,
  );

  return {
    id: row.id,
    reference: row.id,
    clientId: row.client_id,
    providerId: row.provider_id,
    sqlStatus: row.status,
    stage: row.status,
    title: row.title,
    description: row.description ?? '',
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDemo: false,
    dataSource: 'supabase_remote',
    client: mapParticipantRow(row.client_id, clientProfile),
    provider: mapParticipantRow(row.provider_id, providerProfile),
    disputes: [],
    timeline: [],
  };
}

export interface SupabaseMissionRpcExecutor {
  selectMissions: () => Promise<{ data: SupabaseMissionRow[] | null; error: { message: string } | null }>;
  selectParticipants?: (
    missionIds: readonly string[],
  ) => Promise<{
    data: SupabaseMissionParticipantProfileRow[] | null;
    error: { message: string } | null;
  }>;
  callRpc?: (
    fnName: keyof typeof VERIFIED_MISSION_RPCS,
    params: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

/**
 * Fabrique isolée de l'adaptateur Supabase Missions.
 * Sans client explicitement injecté, aucun appel réseau n'est tenté et aucun fallback démo n'est effectué.
 */
export function createSupabaseMissionAdapter(
  getExecutor?: () => SupabaseMissionRpcExecutor | null,
): MissionServiceAdapter & {
  executeMissingDependencyOperation: (dependencyId: string) => MissionOperationResult;
} {
  return {
    mode: 'supabase_remote',
    isSynchronized: false,
    capabilities: SUPABASE_MISSION_ADAPTER_CAPABILITIES,

    async loadMissions(): Promise<readonly MissionRecord[]> {
      const executor = getExecutor?.() ?? null;
      if (!executor) {
        return [];
      }
      const res = await executor.selectMissions();
      if (res.error || !Array.isArray(res.data)) {
        throw new Error(res.error?.message || 'Impossible de charger les missions distantes.');
      }
      const missionIds = res.data.map((r) => r.id);
      let participants: SupabaseMissionParticipantProfileRow[] = [];
      if (executor.selectParticipants && missionIds.length > 0) {
        const partRes = await executor.selectParticipants(missionIds);
        if (!partRes.error && Array.isArray(partRes.data)) {
          participants = partRes.data;
        }
      }
      return res.data.map((row) => mapSupabaseMissionRowToRecord(row, participants));
    },

    async saveMissions(): Promise<void> {
      throw new Error(
        'Écriture directe en masse interdite sur Supabase : les transitions doivent passer par les RPC dédiées.',
      );
    },

    async loadNotifications(): Promise<readonly MissionNotification[]> {
      return [];
    },

    async saveNotifications(): Promise<void> {
      throw new Error(NOT_CONNECTED_ERROR);
    },

    executeMissingDependencyOperation(dependencyId: string): MissionOperationResult {
      const dep = MISSING_MISSION_BACKEND_DEPENDENCIES.find((d) => d.id === dependencyId);
      return {
        success: false,
        requiresBackend: true,
        errorCode: 'MISSING_BACKEND_DEPENDENCY',
        missingDependency: dep?.target ?? dependencyId,
        error: dep
          ? `Dépendance backend manquante (${dep.target}) : ${dep.reason}`
          : NOT_CONNECTED_ERROR,
      };
    },
  };
}

export const supabaseMissionAdapterPlaceholder: MissionServiceAdapter = {
  mode: 'supabase_remote',
  isSynchronized: false,
  capabilities: SUPABASE_MISSION_ADAPTER_CAPABILITIES,

  async loadMissions(): Promise<readonly MissionRecord[]> {
    return [];
  },

  async saveMissions(): Promise<void> {
    throw new Error(NOT_CONNECTED_ERROR);
  },

  async loadNotifications(): Promise<readonly MissionNotification[]> {
    return [];
  },

  async saveNotifications(): Promise<void> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
};

export function createUnavailableSupabaseOperation(
  missingDependency?: string,
): MissionOperationResult {
  return {
    success: false,
    requiresBackend: true,
    errorCode: missingDependency ? 'MISSING_BACKEND_DEPENDENCY' : 'BACKEND_DISCONNECTED',
    ...(missingDependency ? { missingDependency } : {}),
    error: NOT_CONNECTED_ERROR,
  };
}
