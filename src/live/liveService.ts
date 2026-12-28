import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import {
  CreateLiveSessionInput,
  LiveServiceResult,
  LiveSessionStatus,
  LiveStreamingProviderAdapter,
  LiveVisibility,
  ProviderLiveSession,
  UNCONFIGURED_STREAMING_ADAPTER,
  UpdateLiveSessionInput,
} from './liveTypes';

export const LIVE_SESSIONS_TABLE = 'provider_live_sessions';
export const MAX_LIVE_TITLE_LENGTH = 100;
export const MAX_LIVE_DESCRIPTION_LENGTH = 600;

interface LiveQueryError {
  message: string;
  code?: string;
}

/**
 * Interface Supabase minimale injectable pour tester les règles d'accès et de propriété en unitaire.
 */
export interface LiveSupabaseClientLike {
  auth: {
    getSession: () => Promise<{
      data: { session: { user: { id: string } } | null };
      error: LiveQueryError | null;
    }>;
  };
  from: (table: string) => unknown;
}

interface SelectChain<T> {
  select: (cols: string) => SelectChain<T>;
  eq: (col: string, val: string | boolean) => SelectChain<T>;
  in: (col: string, vals: readonly string[]) => SelectChain<T>;
  order: (col: string, opts?: { ascending?: boolean }) => SelectChain<T>;
  limit: (count: number) => Promise<{ data: T[] | null; error: LiveQueryError | null }>;
  maybeSingle: () => Promise<{ data: T | null; error: LiveQueryError | null }>;
}

interface MutationChain<T> {
  insert: (payload: Record<string, unknown>) => {
    select: (cols: string) => {
      single: () => Promise<{ data: T | null; error: LiveQueryError | null }>;
    };
  };
  update: (payload: Record<string, unknown>) => {
    eq: (col: string, val: string) => {
      eq: (col2: string, val2: string) => {
        select: (cols: string) => {
          single: () => Promise<{ data: T | null; error: LiveQueryError | null }>;
        };
      };
    };
  };
  delete: () => {
    eq: (col: string, val: string) => {
      eq: (col2: string, val2: string) => Promise<{ error: LiveQueryError | null }>;
    };
  };
}

let activeStreamingAdapter: LiveStreamingProviderAdapter = UNCONFIGURED_STREAMING_ADAPTER;

export function registerLiveStreamingAdapter(adapter: LiveStreamingProviderAdapter): void {
  activeStreamingAdapter = adapter;
}

export function getLiveStreamingAdapter(): LiveStreamingProviderAdapter {
  return activeStreamingAdapter;
}

export function isExternalStreamingConfigured(): boolean {
  return activeStreamingAdapter.isConfigured;
}

function getClient(override?: LiveSupabaseClientLike | null): LiveSupabaseClientLike | null {
  if (override !== undefined) return override;
  if (!isSupabaseConfigured()) return null;
  return getSupabaseClient() as unknown as LiveSupabaseClientLike | null;
}

function isMissingTableOrColumn(err: LiveQueryError | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

const VALID_STATUSES: ReadonlySet<LiveSessionStatus> = new Set([
  'draft',
  'scheduled',
  'waiting',
  'live',
  'ended',
  'cancelled',
]);

const VALID_VISIBILITIES: ReadonlySet<LiveVisibility> = new Set([
  'public',
  'followers',
  'private',
]);

function normalizeStatus(value: unknown): LiveSessionStatus {
  const s = String(value ?? 'draft').trim().toLowerCase() as LiveSessionStatus;
  return VALID_STATUSES.has(s) ? s : 'draft';
}

function normalizeVisibility(value: unknown): LiveVisibility {
  const v = String(value ?? 'public').trim().toLowerCase() as LiveVisibility;
  return VALID_VISIBILITIES.has(v) ? v : 'public';
}

function mapLiveSessionRow(row: Record<string, unknown>): ProviderLiveSession {
  const now = new Date().toISOString();
  return {
    id: String(row.id ?? ''),
    providerId: String(row.provider_id ?? ''),
    providerName: typeof row.provider_name === 'string' ? row.provider_name : undefined,
    providerAvatarUrl:
      typeof row.provider_avatar_url === 'string' ? row.provider_avatar_url : null,
    providerIsVerified: Boolean(row.provider_is_verified),
    title: String(row.title ?? ''),
    description: typeof row.description === 'string' ? row.description : '',
    visibility: normalizeVisibility(row.visibility),
    status: normalizeStatus(row.status),
    scheduledFor: typeof row.scheduled_for === 'string' ? row.scheduled_for : null,
    startedAt: typeof row.started_at === 'string' ? row.started_at : null,
    endedAt: typeof row.ended_at === 'string' ? row.ended_at : null,
    streamingProvider:
      typeof row.streaming_provider === 'string' ? row.streaming_provider : null,
    externalRoomId: typeof row.external_room_id === 'string' ? row.external_room_id : null,
    createdAt: typeof row.created_at === 'string' ? row.created_at : now,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : now,
  };
}

export function validateLiveSessionInput(input: {
  title: string;
  description?: string;
  visibility: LiveVisibility;
}): { valid: boolean; error?: string; title: string; description: string } {
  const title = input.title.trim();
  const description = (input.description ?? '').trim();

  if (title.length < 3) {
    return {
      valid: false,
      error: 'Le titre du live doit contenir au moins 3 caractères.',
      title,
      description,
    };
  }
  if (title.length > MAX_LIVE_TITLE_LENGTH) {
    return {
      valid: false,
      error: `Le titre ne peut pas dépasser ${MAX_LIVE_TITLE_LENGTH} caractères.`,
      title,
      description,
    };
  }
  if (description.length > MAX_LIVE_DESCRIPTION_LENGTH) {
    return {
      valid: false,
      error: `La description ne peut pas dépasser ${MAX_LIVE_DESCRIPTION_LENGTH} caractères.`,
      title,
      description,
    };
  }
  if (!VALID_VISIBILITIES.has(input.visibility)) {
    return {
      valid: false,
      error: 'Visibilité invalide.',
      title,
      description,
    };
  }
  return { valid: true, title, description };
}

/**
 * Transitions autorisées d'une session Live afin d'empêcher les états incohérents.
 */
const ALLOWED_STATUS_TRANSITIONS: Record<LiveSessionStatus, readonly LiveSessionStatus[]> = {
  draft: ['draft', 'scheduled', 'waiting', 'cancelled'],
  scheduled: ['draft', 'scheduled', 'waiting', 'live', 'cancelled'],
  waiting: ['scheduled', 'waiting', 'live', 'ended', 'cancelled'],
  live: ['live', 'ended'],
  ended: ['ended'],
  cancelled: ['cancelled', 'draft'],
};

export function canTransitionLiveStatus(
  from: LiveSessionStatus,
  to: LiveSessionStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

const LIVE_SELECT_COLUMNS =
  'id, provider_id, title, description, visibility, status, scheduled_for, started_at, ended_at, streaming_provider, external_room_id, created_at, updated_at';

/**
 * Charge la liste des lives publics visibles (programmés, en salle d'attente ou en direct).
 * Ne génère jamais de faux live ni de faux flux vidéo.
 */
export async function fetchPublicLiveSessions(
  clientOverride?: LiveSupabaseClientLike | null,
): Promise<LiveServiceResult<ProviderLiveSession[]>> {
  const client = getClient(clientOverride);
  if (!client) {
    return {
      success: false,
      data: [],
      error: 'Supabase non configuré.',
      errorCode: 'NOT_CONFIGURED',
    };
  }

  try {
    const chain = client.from(LIVE_SESSIONS_TABLE) as SelectChain<Record<string, unknown>>;
    const res = await chain
      .select(LIVE_SELECT_COLUMNS)
      .eq('visibility', 'public')
      .in('status', ['live', 'waiting', 'scheduled'])
      .order('created_at', { ascending: false })
      .limit(30);

    if (res.error) {
      const missing = isMissingTableOrColumn(res.error);
      return {
        success: false,
        data: [],
        error: missing
          ? 'La table des lives n’est pas encore déployée sur Supabase.'
          : res.error.message,
        errorCode: missing ? 'TABLE_MISSING' : 'NETWORK_ERROR',
        tableMissing: missing,
      };
    }

    const sessions = (res.data ?? [])
      .map(mapLiveSessionRow)
      .filter((s) => s.id && s.visibility === 'public' && s.status !== 'draft');
    return { success: true, data: sessions };
  } catch {
    return {
      success: false,
      data: [],
      error: 'Erreur réseau lors du chargement des lives publics.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}

/**
 * Charge les sessions Live appartenant au prestataire connecté.
 */
export async function fetchProviderOwnLiveSessions(
  providerId: string,
  clientOverride?: LiveSupabaseClientLike | null,
): Promise<LiveServiceResult<ProviderLiveSession[]>> {
  const client = getClient(clientOverride);
  if (!client) {
    return {
      success: false,
      data: [],
      error: 'Supabase non configuré.',
      errorCode: 'NOT_CONFIGURED',
    };
  }

  try {
    const sessionRes = await client.auth.getSession();
    const uid = sessionRes.data.session?.user.id ?? null;
    if (!uid) {
      return {
        success: false,
        data: [],
        error: 'Connectez-vous pour gérer vos lives.',
        errorCode: 'UNAUTHENTICATED',
      };
    }
    if (uid !== providerId) {
      return {
        success: false,
        data: [],
        error: 'Accès refusé : vous ne pouvez gérer que vos propres sessions Live.',
        errorCode: 'NOT_OWNER',
      };
    }

    const chain = client.from(LIVE_SESSIONS_TABLE) as SelectChain<Record<string, unknown>>;
    const res = await chain
      .select(LIVE_SELECT_COLUMNS)
      .eq('provider_id', uid)
      .order('created_at', { ascending: false })
      .limit(30);

    if (res.error) {
      const missing = isMissingTableOrColumn(res.error);
      return {
        success: false,
        data: [],
        error: missing
          ? 'La table des lives n’est pas encore déployée sur Supabase.'
          : res.error.message,
        errorCode: missing ? 'TABLE_MISSING' : 'NETWORK_ERROR',
        tableMissing: missing,
      };
    }

    return { success: true, data: (res.data ?? []).map(mapLiveSessionRow) };
  } catch {
    return {
      success: false,
      data: [],
      error: 'Erreur réseau lors du chargement de vos sessions Live.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}

/**
 * Crée une session Live préparatoire (brouillon ou programmée).
 * Règle stricte : seuls les comptes prestataires peuvent créer une session Live.
 */
export async function createProviderLiveSession(params: {
  accountType: 'provider' | 'client' | 'visitor' | string;
  input: CreateLiveSessionInput;
  client?: LiveSupabaseClientLike | null;
}): Promise<LiveServiceResult<ProviderLiveSession>> {
  if (params.accountType !== 'provider') {
    return {
      success: false,
      error: 'Seuls les prestataires SUNGA peuvent préparer ou lancer un Live.',
      errorCode: 'FORBIDDEN_ROLE',
    };
  }

  const check = validateLiveSessionInput(params.input);
  if (!check.valid) {
    return {
      success: false,
      error: check.error,
      errorCode: 'VALIDATION_ERROR',
    };
  }

  const client = getClient(params.client);
  if (!client) {
    return {
      success: false,
      error: 'Supabase non configuré.',
      errorCode: 'NOT_CONFIGURED',
    };
  }

  try {
    const sessionRes = await client.auth.getSession();
    const uid = sessionRes.data.session?.user.id ?? null;
    if (!uid) {
      return {
        success: false,
        error: 'Session expirée. Veuillez vous reconnecter.',
        errorCode: 'UNAUTHENTICATED',
      };
    }

    const status: 'draft' | 'scheduled' =
      params.input.status === 'scheduled' ? 'scheduled' : 'draft';
    const scheduledFor =
      status === 'scheduled' && params.input.scheduledFor
        ? params.input.scheduledFor
        : null;

    const payload: Record<string, unknown> = {
      provider_id: uid,
      title: check.title,
      description: check.description,
      visibility: params.input.visibility,
      status,
      scheduled_for: scheduledFor,
      streaming_provider: activeStreamingAdapter.isConfigured
        ? activeStreamingAdapter.providerName
        : null,
    };

    const chain = client.from(LIVE_SESSIONS_TABLE) as MutationChain<Record<string, unknown>>;
    const res = await chain.insert(payload).select(LIVE_SELECT_COLUMNS).single();

    if (res.error || !res.data) {
      const missing = isMissingTableOrColumn(res.error);
      return {
        success: false,
        error: missing
          ? 'La table provider_live_sessions n’est pas encore disponible.'
          : res.error?.message || 'Impossible de créer la session Live.',
        errorCode: missing ? 'TABLE_MISSING' : 'NETWORK_ERROR',
        tableMissing: missing,
      };
    }

    return { success: true, data: mapLiveSessionRow(res.data) };
  } catch {
    return {
      success: false,
      error: 'Erreur réseau lors de la création de la session Live.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}

/**
 * Met à jour une session Live appartenant au prestataire connecté (contrôle strict de propriété).
 */
export async function updateProviderLiveSession(params: {
  sessionId: string;
  currentSession: Pick<ProviderLiveSession, 'id' | 'providerId' | 'status'>;
  patch: UpdateLiveSessionInput;
  client?: LiveSupabaseClientLike | null;
}): Promise<LiveServiceResult<ProviderLiveSession>> {
  const client = getClient(params.client);
  if (!client) {
    return {
      success: false,
      error: 'Supabase non configuré.',
      errorCode: 'NOT_CONFIGURED',
    };
  }

  try {
    const sessionRes = await client.auth.getSession();
    const uid = sessionRes.data.session?.user.id ?? null;
    if (!uid) {
      return {
        success: false,
        error: 'Session expirée. Veuillez vous reconnecter.',
        errorCode: 'UNAUTHENTICATED',
      };
    }

    if (params.currentSession.providerId !== uid) {
      return {
        success: false,
        error: 'Accès refusé : vous ne pouvez modifier que vos propres sessions Live.',
        errorCode: 'NOT_OWNER',
      };
    }

    if (
      params.patch.status &&
      !canTransitionLiveStatus(params.currentSession.status, params.patch.status)
    ) {
      return {
        success: false,
        error: 'Changement de statut de Live non autorisé.',
        errorCode: 'VALIDATION_ERROR',
      };
    }

    if (params.patch.status === 'live' && !activeStreamingAdapter.isConfigured) {
      return {
        success: false,
        error:
          'Aucun fournisseur de diffusion vidéo (LiveKit, Mux, Agora…) n’est configuré pour démarrer le flux en direct.',
        errorCode: 'STREAMING_PROVIDER_UNAVAILABLE',
      };
    }

    const updatePayload: Record<string, unknown> = {};
    if (params.patch.title !== undefined) {
      const check = validateLiveSessionInput({
        title: params.patch.title,
        description: params.patch.description ?? '',
        visibility: params.patch.visibility ?? 'public',
      });
      if (!check.valid) {
        return { success: false, error: check.error, errorCode: 'VALIDATION_ERROR' };
      }
      updatePayload.title = check.title;
    }
    if (params.patch.description !== undefined) {
      updatePayload.description = params.patch.description.trim().slice(0, MAX_LIVE_DESCRIPTION_LENGTH);
    }
    if (params.patch.visibility !== undefined) {
      updatePayload.visibility = params.patch.visibility;
    }
    if (params.patch.scheduledFor !== undefined) {
      updatePayload.scheduled_for = params.patch.scheduledFor;
    }
    if (params.patch.status !== undefined) {
      updatePayload.status = params.patch.status;
      if (params.patch.status === 'live') {
        updatePayload.started_at = new Date().toISOString();
      } else if (params.patch.status === 'ended') {
        updatePayload.ended_at = new Date().toISOString();
      }
    }

    const chain = client.from(LIVE_SESSIONS_TABLE) as MutationChain<Record<string, unknown>>;
    const res = await chain
      .update(updatePayload)
      .eq('id', params.sessionId)
      .eq('provider_id', uid)
      .select(LIVE_SELECT_COLUMNS)
      .single();

    if (res.error || !res.data) {
      const missing = isMissingTableOrColumn(res.error);
      return {
        success: false,
        error: missing
          ? 'La table provider_live_sessions n’est pas encore disponible.'
          : res.error?.message || 'Impossible de mettre à jour cette session Live.',
        errorCode: missing ? 'TABLE_MISSING' : 'NETWORK_ERROR',
        tableMissing: missing,
      };
    }

    return { success: true, data: mapLiveSessionRow(res.data) };
  } catch {
    return {
      success: false,
      error: 'Erreur réseau lors de la mise à jour de la session Live.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}

/**
 * Supprime un brouillon ou une session Live appartenant au prestataire connecté.
 */
export async function deleteProviderLiveSession(params: {
  sessionId: string;
  ownerProviderId: string;
  client?: LiveSupabaseClientLike | null;
}): Promise<LiveServiceResult<void>> {
  const client = getClient(params.client);
  if (!client) {
    return {
      success: false,
      error: 'Supabase non configuré.',
      errorCode: 'NOT_CONFIGURED',
    };
  }

  try {
    const sessionRes = await client.auth.getSession();
    const uid = sessionRes.data.session?.user.id ?? null;
    if (!uid) {
      return {
        success: false,
        error: 'Session expirée. Veuillez vous reconnecter.',
        errorCode: 'UNAUTHENTICATED',
      };
    }
    if (params.ownerProviderId !== uid) {
      return {
        success: false,
        error: 'Accès refusé : vous ne pouvez supprimer que vos propres sessions Live.',
        errorCode: 'NOT_OWNER',
      };
    }

    const chain = client.from(LIVE_SESSIONS_TABLE) as MutationChain<Record<string, unknown>>;
    const res = await chain
      .delete()
      .eq('id', params.sessionId)
      .eq('provider_id', uid);

    if (res.error) {
      return {
        success: false,
        error: res.error.message,
        errorCode: 'NETWORK_ERROR',
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: 'Erreur réseau lors de la suppression.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}
