import { isValidUuid } from './chatRules';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';

/**
 * SUNGA Pulse — Indicateurs d'activité temps réel par conversation (Sécurité V2).
 *
 * Alignement strict avec la migration Supabase
 * `sunga_pulse_require_private_realtime_messages_v2` :
 * - Canal Supabase Realtime obligatoirement privé (`private: true`) et isolé :
 *   `sunga-pulse:<conversation-uuid>`
 * - Utilisateur authentifié et non anonyme vérifié avant souscription via
 *   `auth.getSession()` + synchronisation du token `realtime.setAuth(access_token)`.
 * - Suivi `auth.onAuthStateChange()` pour arrêter proprement les canaux à la
 *   déconnexion, expiration ou changement d'utilisateur.
 * - Combinaison **Presence** (détection fiable des déconnexions/coupures) et
 *   **Broadcast** (transitions instantanées à faible latence, zéro table SQL).
 * - Protection client renforcée contre l'usurpation, les payloads malformés ou
 *   volumineux, les horodatages futurs anormaux, le rejeu et les événements anciens.
 * - Limite d'architecture : la vérification serveur de l'appartenance et du token
 *   repose sur Supabase Auth et RLS (`app_private.is_conversation_member()`).
 *   Dans une enveloppe Broadcast standard, le client ne reçoit pas de preuve
 *   cryptographique serveur de l'auteur de chaque message au sein d'un canal partagé.
 * - Aucun contenu de brouillon, nom de fichier ou donnée sensible ne transite.
 * - `preparing` (« prépare une réponse… ») n'est JAMAIS déduit d'une simple saisie.
 */

export type SungaPulseActivity = 'idle' | 'typing' | 'preparing';

export type SungaPulsePrepareReason = 'reply' | 'attachment' | 'upload' | 'action';

export type SungaPulseConnectionState =
  | 'disabled'
  | 'connecting'
  | 'connected'
  | 'offline'
  | 'reconnecting'
  | 'closed';

export const SUNGA_PULSE_TYPING_THROTTLE_MS = 1400;
export const SUNGA_PULSE_PREPARE_HEARTBEAT_MS = 3500;
export const SUNGA_PULSE_TYPING_STOP_DELAY_MS = 3000;
export const SUNGA_PULSE_TYPING_TTL_MS = 5500;
export const SUNGA_PULSE_PREPARING_TTL_MS = 12000;

export const SUNGA_PULSE_CHANNEL_PRIVATE = true as const;
export const SUNGA_PULSE_EVENT_NAME = 'pulse';
export const SUNGA_PULSE_CHANNEL_PREFIX = 'sunga-pulse:';
export const SUNGA_PULSE_MAX_CLOCK_SKEW_MS = 2000;
export const SUNGA_PULSE_MAX_SEQ = 1_000_000_000;
export const SUNGA_PULSE_MAX_PAYLOAD_BYTES = 512;
export const SUNGA_PULSE_MAX_PAYLOAD_KEYS = 8;
export const SUNGA_PULSE_BROADCAST_GRACE_MS = 2500;
export const SUNGA_PULSE_REMOVAL_TIMEOUT_MS = 1500;

const SUNGA_PULSE_TOPIC_PATTERN =
  /^sunga-pulse:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Suit les suppressions asynchrones de canaux Realtime par client et par topic afin
// d'éviter qu'un ré-abonnement immédiat (StrictMode, résolution auth, réouverture rapide)
// ne réutilise un canal encore en cours de démontage dans RealtimeClient.channels.
const pendingChannelRemovalsByClient = new WeakMap<
  object,
  Map<string, Promise<unknown>>
>();

function getPendingRemovalsMap(client: object): Map<string, Promise<unknown>> {
  let map = pendingChannelRemovalsByClient.get(client);
  if (!map) {
    map = new Map<string, Promise<unknown>>();
    pendingChannelRemovalsByClient.set(client, map);
  }
  return map;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

function waitWithTimeout(promise: Promise<unknown>, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    promise.then(done, done);
  });
}

export interface SungaPulsePayload {
  conversationId: string;
  userId: string;
  activity: SungaPulseActivity;
  reason?: SungaPulsePrepareReason;
  updatedAt: number;
  seq: number;
}

export interface SungaPulsePeerState {
  conversationId: string;
  userId: string;
  activity: SungaPulseActivity;
  reason?: SungaPulsePrepareReason;
  updatedAt: number;
  seq: number;
}

export interface SungaPulseAuthSessionLike {
  access_token?: string | null;
  expires_at?: number | null;
  user?: {
    id?: string | null;
    is_anonymous?: boolean | null;
  } | null;
}

export interface SungaPulseChannelConfig {
  config: {
    private: true;
    broadcast: { self: false };
    presence: { key: string };
  };
}

export interface SungaPulseChannelLike {
  on: (
    type: 'broadcast' | 'presence',
    filter: { event: string },
    callback: (payload: {
      payload?: unknown;
      key?: string;
      newPresences?: readonly Record<string, unknown>[];
      leftPresences?: readonly Record<string, unknown>[];
    }) => void,
  ) => SungaPulseChannelLike;
  subscribe: (callback?: (status: string, err?: Error) => void) => SungaPulseChannelLike;
  send: (args: {
    type: 'broadcast';
    event: string;
    payload: SungaPulsePayload;
  }) => Promise<unknown> | unknown;
  track?: (payload: SungaPulsePayload) => Promise<unknown> | unknown;
  untrack?: () => Promise<unknown> | unknown;
  presenceState?: () => Record<string, readonly Record<string, unknown>[]>;
}

export interface SungaPulseClientLike {
  channel: (
    name: string,
    opts?: {
      config?: {
        private?: boolean;
        broadcast?: { self?: boolean };
        presence?: { key?: string };
      };
    },
  ) => SungaPulseChannelLike;
  removeChannel: (channel: SungaPulseChannelLike) => Promise<unknown> | unknown;
  realtime?: {
    setAuth?: (token?: string | null) => Promise<unknown> | unknown;
  };
  auth?: {
    getSession?: () => Promise<{
      data: { session: SungaPulseAuthSessionLike | null };
      error?: { message: string } | null;
    }>;
    onAuthStateChange?: (
      callback: (event: string, session: SungaPulseAuthSessionLike | null) => void,
    ) => {
      data: { subscription: { unsubscribe: () => void } };
    };
  };
}

function normalizeUuid(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isValidSungaPulseTopic(topic: string | null | undefined): boolean {
  if (typeof topic !== 'string') return false;
  return SUNGA_PULSE_TOPIC_PATTERN.test(topic.trim());
}

export function getSungaPulseChannelName(conversationId: string): string {
  return `${SUNGA_PULSE_CHANNEL_PREFIX}${normalizeUuid(conversationId)}`;
}

export function getSungaPulseChannelConfig(localUserId: string): SungaPulseChannelConfig {
  return {
    config: {
      private: SUNGA_PULSE_CHANNEL_PRIVATE,
      broadcast: { self: false },
      presence: { key: normalizeUuid(localUserId) },
    },
  };
}

export function getSungaPulseTtlMs(activity: SungaPulseActivity): number {
  if (activity === 'preparing') return SUNGA_PULSE_PREPARING_TTL_MS;
  if (activity === 'typing') return SUNGA_PULSE_TYPING_TTL_MS;
  return 0;
}

function isValidPulseActivity(value: unknown): value is SungaPulseActivity {
  return value === 'idle' || value === 'typing' || value === 'preparing';
}

function isValidPrepareReason(value: unknown): value is SungaPulsePrepareReason {
  return (
    value === 'reply' ||
    value === 'attachment' ||
    value === 'upload' ||
    value === 'action'
  );
}

/**
 * Vérifie qu'une session Supabase Auth est présente, non anonyme, non expirée
 * et correspond à l'utilisateur attendu si fourni.
 */
export function isValidPulseAuthSession(
  session: SungaPulseAuthSessionLike | null | undefined,
  expectedUserId?: string | null,
  nowMs: number = Date.now(),
): session is SungaPulseAuthSessionLike & {
  access_token: string;
  user: { id: string; is_anonymous?: boolean | null };
} {
  if (!session || typeof session !== 'object') return false;
  const token = typeof session.access_token === 'string' ? session.access_token.trim() : '';
  if (!token) return false;

  const user = session.user;
  if (!user || typeof user !== 'object') return false;
  if (user.is_anonymous === true) return false;

  const sessionUserId = normalizeUuid(user.id);
  if (!isValidUuid(sessionUserId)) return false;

  if (typeof session.expires_at === 'number') {
    if (!Number.isFinite(session.expires_at) || session.expires_at * 1000 <= nowMs) {
      return false;
    }
  }

  const expectedNormalized = normalizeUuid(expectedUserId);
  if (expectedNormalized && sessionUserId !== expectedNormalized) {
    return false;
  }

  return true;
}

function getSerializedByteLength(value: Record<string, unknown>): number | null {
  try {
    const json = JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length;
  } catch {
    return null;
  }
}

function isAuthFailureError(err: Error | undefined): boolean {
  if (!err || typeof err.message !== 'string') return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('unauthorized') ||
    msg.includes('forbidden') ||
    msg.includes('permission') ||
    msg.includes('rls') ||
    msg.includes('jwt') ||
    msg.includes('401') ||
    msg.includes('403')
  );
}

/**
 * Validation stricte d'un événement SUNGA Pulse entrant (Broadcast ou Presence).
 * - Rejette les payloads malformés, trop volumineux ou dépassant la limite de champs.
 * - Rejette tout UUID de conversation invalide ou différent de la conversation active.
 * - Rejette l'auto-usurpation (id de l'utilisateur courant) et les identifiants inconnus.
 * - Exige un `presenceKey` cohérent avec `userId` lorsqu'un événement vient de Presence.
 * - Rejette les horodatages absents, invalides ou anormalement futurs, et borne le
 *   timestamp effectif à `nowMs` pour empêcher toute prolongation artificielle du TTL.
 * - Borne les séquences (`1..SUNGA_PULSE_MAX_SEQ`).
 * - Ne propage jamais de champ inconnu (aucun brouillon / nom / senderId arbitraire).
 */
export function parseSungaPulsePayload(
  rawPayload: unknown,
  options: {
    conversationId: string;
    localUserId?: string | null;
    allowedParticipantIds?: readonly string[];
    presenceKey?: string | null;
    nowMs?: number;
  },
): SungaPulsePeerState | null {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return null;
  }

  const record = rawPayload as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0 || keys.length > SUNGA_PULSE_MAX_PAYLOAD_KEYS) {
    return null;
  }

  const byteLength = getSerializedByteLength(record);
  if (byteLength === null || byteLength > SUNGA_PULSE_MAX_PAYLOAD_BYTES) {
    return null;
  }

  const expectedConversationId = normalizeUuid(options.conversationId);
  if (!isValidUuid(expectedConversationId)) {
    return null;
  }

  const conversationId =
    typeof record.conversationId === 'string' ? normalizeUuid(record.conversationId) : '';
  if (!isValidUuid(conversationId) || conversationId !== expectedConversationId) {
    return null;
  }

  const userId = typeof record.userId === 'string' ? normalizeUuid(record.userId) : '';
  if (!isValidUuid(userId)) {
    return null;
  }

  const localUserId = normalizeUuid(options.localUserId);
  if (localUserId && userId === localUserId) {
    return null;
  }

  if (options.presenceKey !== undefined && options.presenceKey !== null) {
    const normalizedPresenceKey = normalizeUuid(options.presenceKey);
    if (!isValidUuid(normalizedPresenceKey) || normalizedPresenceKey !== userId) {
      return null;
    }
  }

  if (options.allowedParticipantIds !== undefined) {
    const allowedSet = new Set(
      options.allowedParticipantIds
        .map((id) => normalizeUuid(id))
        .filter((id) => isValidUuid(id) && id !== localUserId),
    );
    if (!allowedSet.has(userId)) {
      return null;
    }
  }

  if (!isValidPulseActivity(record.activity)) {
    return null;
  }

  if (
    typeof record.updatedAt !== 'number' ||
    !Number.isFinite(record.updatedAt) ||
    record.updatedAt <= 0
  ) {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  if (record.updatedAt > nowMs + SUNGA_PULSE_MAX_CLOCK_SKEW_MS) {
    return null;
  }

  // Empêche une avance d'horloge tolérée d'allonger artificiellement le TTL effectif.
  const effectiveUpdatedAt = Math.min(record.updatedAt, nowMs);
  const ttl = getSungaPulseTtlMs(record.activity);
  if (record.activity !== 'idle' && ttl > 0 && nowMs - effectiveUpdatedAt > ttl) {
    return null;
  }

  if (
    typeof record.seq !== 'number' ||
    !Number.isSafeInteger(record.seq) ||
    record.seq < 1 ||
    record.seq > SUNGA_PULSE_MAX_SEQ
  ) {
    return null;
  }

  const reason =
    record.activity === 'preparing' && isValidPrepareReason(record.reason)
      ? record.reason
      : undefined;

  return {
    conversationId,
    userId,
    activity: record.activity,
    ...(reason ? { reason } : {}),
    updatedAt: effectiveUpdatedAt,
    seq: record.seq,
  };
}

/**
 * Résout l'état affiché à partir des états actifs des interlocuteurs autorisés.
 * `typing` est prioritaire sur `preparing` lorsque l'autre participant saisit
 * activement du texte.
 */
export function selectDominantPeerPulse(
  statesByUser: ReadonlyMap<string, SungaPulsePeerState>,
  nowMs: number = Date.now(),
): SungaPulsePeerState | null {
  let best: SungaPulsePeerState | null = null;
  for (const state of statesByUser.values()) {
    if (state.activity === 'idle') continue;
    const ttl = getSungaPulseTtlMs(state.activity);
    if (ttl > 0 && nowMs - state.updatedAt > ttl) continue;
    if (!best) {
      best = state;
      continue;
    }
    if (state.activity === 'typing' && best.activity !== 'typing') {
      best = state;
    } else if (state.activity === best.activity && state.updatedAt > best.updatedAt) {
      best = state;
    }
  }
  return best;
}

/**
 * Registre léger permettant de suivre simultanément plusieurs conversations
 * sans jamais mélanger leurs états.
 */
export interface SungaPulseRegistry {
  readonly setConversationState: (
    conversationId: string,
    peerState: SungaPulsePeerState | null,
  ) => void;
  readonly getConversationActivity: (conversationId: string, nowMs?: number) => SungaPulseActivity;
  readonly getSnapshot: (nowMs?: number) => Readonly<Record<string, SungaPulseActivity>>;
  readonly clearConversation: (conversationId: string) => void;
  readonly clearAll: () => void;
  readonly subscribe: (listener: (snapshot: Readonly<Record<string, SungaPulseActivity>>) => void) => () => void;
}

export function createSungaPulseRegistry(): SungaPulseRegistry {
  const byConversation = new Map<string, SungaPulsePeerState>();
  const listeners = new Set<(snapshot: Readonly<Record<string, SungaPulseActivity>>) => void>();

  const pruneExpired = (nowMs: number) => {
    let removed = false;
    byConversation.forEach((state, convId) => {
      const ttl = getSungaPulseTtlMs(state.activity);
      if (state.activity === 'idle' || (ttl > 0 && nowMs - state.updatedAt > ttl)) {
        byConversation.delete(convId);
        removed = true;
      }
    });
    return removed;
  };

  const buildSnapshot = (nowMs: number = Date.now()): Readonly<Record<string, SungaPulseActivity>> => {
    pruneExpired(nowMs);
    const out: Record<string, SungaPulseActivity> = {};
    byConversation.forEach((state, convId) => {
      if (state.activity !== 'idle') {
        out[convId] = state.activity;
      }
    });
    return out;
  };

  const emit = () => {
    const snap = buildSnapshot();
    listeners.forEach((fn) => fn(snap));
  };

  return {
    setConversationState(conversationId, peerState) {
      const id = normalizeUuid(conversationId);
      if (!isValidUuid(id)) return;
      const prev = byConversation.get(id);
      if (!peerState || peerState.activity === 'idle') {
        if (!prev) return;
        byConversation.delete(id);
        emit();
        return;
      }

      // Empêche tout mélange inter-conversation dans le registre partagé.
      if (normalizeUuid(peerState.conversationId) !== id) {
        return;
      }

      // Ignore un événement ancien ou identique pour le même utilisateur dans la fenêtre de rejeu.
      // Après expiration du TTL max (ex. rechargement de page du pair), autorise la reprise de seq.
      const isReplayWindowExpired =
        prev !== undefined &&
        peerState.updatedAt > prev.updatedAt + SUNGA_PULSE_PREPARING_TTL_MS;
      if (
        prev &&
        !isReplayWindowExpired &&
        normalizeUuid(prev.userId) === normalizeUuid(peerState.userId) &&
        (peerState.seq < prev.seq ||
          (peerState.seq === prev.seq &&
            prev.activity === peerState.activity &&
            prev.reason === peerState.reason))
      ) {
        return;
      }

      byConversation.set(id, {
        ...peerState,
        conversationId: id,
        userId: normalizeUuid(peerState.userId),
      });
      emit();
    },

    getConversationActivity(conversationId, nowMs: number = Date.now()) {
      const id = normalizeUuid(conversationId);
      const entry = byConversation.get(id);
      if (!entry || entry.activity === 'idle') return 'idle';
      const ttl = getSungaPulseTtlMs(entry.activity);
      if (ttl > 0 && nowMs - entry.updatedAt > ttl) {
        byConversation.delete(id);
        return 'idle';
      }
      return entry.activity;
    },

    getSnapshot: buildSnapshot,

    clearConversation(conversationId) {
      if (byConversation.delete(normalizeUuid(conversationId))) {
        emit();
      }
    },

    clearAll() {
      if (byConversation.size === 0) return;
      byConversation.clear();
      emit();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface SungaPulseController {
  readonly isRemoteEnabled: boolean;
  readonly getConnectionState: () => SungaPulseConnectionState;
  readonly notifyTyping: (hasDraftText: boolean) => void;
  readonly notifyPreparing: (isPreparing: boolean, reason?: SungaPulsePrepareReason) => void;
  readonly notifyMessageSent: () => void;
  readonly clearPeerActivity: (userId?: string) => void;
  readonly setNetworkOnline: (online: boolean) => void;
  readonly dispose: () => void;
}

export interface CreateSungaPulseControllerOptions {
  conversationId: string;
  localUserId?: string | null;
  allowedParticipantIds?: readonly string[];
  isRemote: boolean;
  onPeerStateChange: (peerState: SungaPulsePeerState | null) => void;
  onConnectionStateChange?: (state: SungaPulseConnectionState) => void;
  clientOverride?: SungaPulseClientLike | null;
  isConfiguredOverride?: boolean;
  now?: () => number;
  attachNetworkListeners?: boolean;
  typingStopDelayMs?: number;
  typingThrottleMs?: number;
  prepareHeartbeatMs?: number;
}

function createDisabledController(
  onConnectionStateChange?: (state: SungaPulseConnectionState) => void,
): SungaPulseController {
  onConnectionStateChange?.('disabled');
  return {
    isRemoteEnabled: false,
    getConnectionState: () => 'disabled',
    notifyTyping: () => {},
    notifyPreparing: () => {},
    notifyMessageSent: () => {},
    clearPeerActivity: () => {},
    setNetworkOnline: () => {},
    dispose: () => {},
  };
}

/**
 * Contrôleur SUNGA Pulse dédié à une seule conversation (canal privé V2).
 *
 * - Canal isolé et obligatoirement privé `sunga-pulse:<conversation-uuid>` avec `private: true`.
 * - En production (ou dès que `client.auth.getSession` est disponible), vérifie la session
 *   Supabase Auth non anonyme et synchronise `realtime.setAuth(access_token)` avant toute
 *   souscription, et démonte proprement le canal sur déconnexion/expiration.
 * - Refuse en fail-closed toute liste de participants autorisés vide ou invalide.
 * - Empêche les événements anciens ou dupliqués d'écraser un état plus récent ou
 *   d'allonger artificiellement les TTL (5,5s typing / 12s preparing).
 */
export function createSungaPulseController(
  options: CreateSungaPulseControllerOptions,
): SungaPulseController {
  const conversationId = normalizeUuid(options.conversationId);
  const requestedLocalUserId = normalizeUuid(options.localUserId);
  const configured = options.isConfiguredOverride ?? isSupabaseConfigured();

  const normalizedAllowedList = (options.allowedParticipantIds ?? [])
    .map((id) => normalizeUuid(id))
    .filter((id) => isValidUuid(id) && id !== requestedLocalUserId);
  const hasAllowedPeers = normalizedAllowedList.length > 0;

  const canUseRemote =
    options.isRemote &&
    configured &&
    isValidUuid(conversationId) &&
    isValidUuid(requestedLocalUserId) &&
    hasAllowedPeers;

  const client = canUseRemote
    ? (options.clientOverride ??
      (getSupabaseClient() as unknown as SungaPulseClientLike | null))
    : null;

  if (!client || typeof client.channel !== 'function') {
    return createDisabledController(options.onConnectionStateChange);
  }

  const hasAuthGetSession = typeof client.auth?.getSession === 'function';
  // En production (sans clientOverride de test), la présence de auth.getSession est obligatoire.
  if (!hasAuthGetSession && !options.clientOverride) {
    return createDisabledController(options.onConnectionStateChange);
  }

  const getNow = options.now ?? (() => Date.now());
  const typingStopDelayMs = options.typingStopDelayMs ?? SUNGA_PULSE_TYPING_STOP_DELAY_MS;
  const typingThrottleMs = options.typingThrottleMs ?? SUNGA_PULSE_TYPING_THROTTLE_MS;
  const prepareHeartbeatMs = options.prepareHeartbeatMs ?? SUNGA_PULSE_PREPARE_HEARTBEAT_MS;

  let disposed = false;
  let subscribed = false;
  let authFailedOrSignedOut = false;
  let authenticatedUserId = hasAuthGetSession ? '' : requestedLocalUserId;
  const allowedParticipantSet = new Set(normalizedAllowedList);

  let isOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;
  let connectionState: SungaPulseConnectionState = isOnline ? 'connecting' : 'offline';

  let channel: SungaPulseChannelLike | null = null;
  let authSubscription: { unsubscribe: () => void } | null = null;

  let seq = 0;
  let localTypingActive = false;
  let lastTypingSentAt = 0;
  let localPreparingActive = false;
  let localPrepareReason: SungaPulsePrepareReason | undefined;
  let lastEmittedActivity: SungaPulseActivity = 'idle';

  let typingStopTimer: ReturnType<typeof setTimeout> | null = null;
  let prepareHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  const peerStates = new Map<string, SungaPulsePeerState>();
  const peerStateMeta = new Map<
    string,
    { source: 'broadcast' | 'presence'; receivedAt: number }
  >();
  const peerExpiryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastSeenSeqByUser = new Map<string, number>();
  const lastSeenUpdatedAtByUser = new Map<string, number>();
  const topicName = getSungaPulseChannelName(conversationId);

  const setConnectionState = (next: SungaPulseConnectionState) => {
    if (connectionState === next) return;
    connectionState = next;
    if (!disposed || next === 'closed' || next === 'disabled') {
      options.onConnectionStateChange?.(next);
    }
  };

  const clearTypingStopTimer = () => {
    if (typingStopTimer !== null) {
      clearTimeout(typingStopTimer);
      typingStopTimer = null;
    }
  };

  const clearPrepareHeartbeat = () => {
    if (prepareHeartbeatTimer !== null) {
      clearInterval(prepareHeartbeatTimer);
      prepareHeartbeatTimer = null;
    }
  };

  const clearPeerExpiryTimer = (userId: string) => {
    const existing = peerExpiryTimers.get(userId);
    if (existing !== undefined) {
      clearTimeout(existing);
      peerExpiryTimers.delete(userId);
    }
  };

  const clearAllPeerTimers = () => {
    peerExpiryTimers.forEach((timer) => clearTimeout(timer));
    peerExpiryTimers.clear();
  };

  const emitDominantPeerState = () => {
    if (disposed) return;
    options.onPeerStateChange(selectDominantPeerPulse(peerStates, getNow()));
  };

  const clearPeerState = (userId?: string, resetReplayWindow = false) => {
    if (userId) {
      const normalized = normalizeUuid(userId);
      clearPeerExpiryTimer(normalized);
      peerStateMeta.delete(normalized);
      if (resetReplayWindow) {
        lastSeenSeqByUser.delete(normalized);
        lastSeenUpdatedAtByUser.delete(normalized);
      }
      if (peerStates.delete(normalized)) {
        emitDominantPeerState();
      }
      return;
    }
    clearAllPeerTimers();
    peerStateMeta.clear();
    if (resetReplayWindow) {
      lastSeenSeqByUser.clear();
      lastSeenUpdatedAtByUser.clear();
    }
    if (peerStates.size > 0) {
      peerStates.clear();
      emitDominantPeerState();
    } else {
      options.onPeerStateChange(null);
    }
  };

  const detachActiveChannel = () => {
    subscribed = false;
    const current = channel;
    channel = null;
    if (current) {
      try {
        const result = client.removeChannel(current);
        if (isThenable(result)) {
          const pendingMap = getPendingRemovalsMap(client);
          const removalPromise = Promise.resolve(result).catch(() => undefined);
          pendingMap.set(topicName, removalPromise);
          void removalPromise.finally(() => {
            if (pendingMap.get(topicName) === removalPromise) {
              pendingMap.delete(topicName);
            }
          });
        }
      } catch {
        // Ignorer les erreurs de fermeture de canal
      }
    }
  };

  const applyIncomingPeerState = (
    parsed: SungaPulsePeerState,
    source: 'broadcast' | 'presence',
  ) => {
    if (disposed || !isOnline || authFailedOrSignedOut) return;
    if (parsed.userId === authenticatedUserId) return;
    if (!allowedParticipantSet.has(parsed.userId)) return;

    const prevSeq = lastSeenSeqByUser.get(parsed.userId);
    const prevUpdatedAt = lastSeenUpdatedAtByUser.get(parsed.userId);
    const isReplayWindowExpired =
      prevUpdatedAt !== undefined &&
      parsed.updatedAt > prevUpdatedAt + SUNGA_PULSE_PREPARING_TTL_MS;

    // Rejette strictement tout événement ancien ou dupliqué dans la fenêtre de rejeu
    // (empêche le rejeu & la prolongation de TTL), mais autorise la remise à zéro de
    // seq après expiration complète (rechargement / reconnexion du pair sans leave).
    if (!isReplayWindowExpired) {
      if (prevSeq !== undefined && parsed.seq <= prevSeq) {
        return;
      }
      if (prevUpdatedAt !== undefined && parsed.updatedAt < prevUpdatedAt) {
        return;
      }
    }

    lastSeenSeqByUser.set(parsed.userId, parsed.seq);
    lastSeenUpdatedAtByUser.set(parsed.userId, parsed.updatedAt);

    if (parsed.activity === 'idle') {
      clearPeerState(parsed.userId, false);
      return;
    }

    const nowMs = getNow();
    const ttl = getSungaPulseTtlMs(parsed.activity);
    const remainingMs = Math.max(0, Math.min(ttl, ttl - (nowMs - parsed.updatedAt)));
    if (ttl > 0 && remainingMs <= 0) {
      clearPeerState(parsed.userId, false);
      return;
    }

    peerStates.set(parsed.userId, parsed);
    peerStateMeta.set(parsed.userId, { source, receivedAt: nowMs });
    clearPeerExpiryTimer(parsed.userId);
    if (ttl > 0) {
      const timer = setTimeout(() => {
        peerExpiryTimers.delete(parsed.userId);
        peerStateMeta.delete(parsed.userId);
        if (peerStates.delete(parsed.userId)) {
          emitDominantPeerState();
        }
      }, remainingMs);
      peerExpiryTimers.set(parsed.userId, timer);
    }
    emitDominantPeerState();
  };

  const resolveLocalActivity = (): {
    activity: SungaPulseActivity;
    reason?: SungaPulsePrepareReason;
  } => {
    if (localTypingActive) {
      return { activity: 'typing' };
    }
    if (localPreparingActive) {
      return { activity: 'preparing', reason: localPrepareReason ?? 'action' };
    }
    return { activity: 'idle' };
  };

  const sendPayload = (
    activity: SungaPulseActivity,
    reason?: SungaPulsePrepareReason,
  ) => {
    if (
      disposed ||
      !subscribed ||
      !isOnline ||
      !channel ||
      authFailedOrSignedOut ||
      !isValidUuid(authenticatedUserId)
    ) {
      return;
    }
    if (seq >= SUNGA_PULSE_MAX_SEQ) {
      return;
    }
    seq += 1;
    const payload: SungaPulsePayload = {
      conversationId,
      userId: authenticatedUserId,
      activity,
      ...(activity === 'preparing' && reason ? { reason } : {}),
      updatedAt: getNow(),
      seq,
    };
    lastEmittedActivity = activity;

    try {
      void channel.send({
        type: 'broadcast',
        event: SUNGA_PULSE_EVENT_NAME,
        payload,
      });
    } catch {
      // Ne jamais perturber la messagerie en cas d'erreur Broadcast
    }

    try {
      if (activity === 'idle') {
        void channel.untrack?.();
      } else {
        void channel.track?.(payload);
      }
    } catch {
      // Tolère les adaptateurs sans Presence
    }
  };

  const syncLocalActivity = (force = false) => {
    const resolved = resolveLocalActivity();
    if (!force && resolved.activity === lastEmittedActivity && resolved.activity === 'idle') {
      return;
    }
    if (force || resolved.activity !== lastEmittedActivity) {
      sendPayload(resolved.activity, resolved.reason);
    }
  };

  const syncFromPresenceState = () => {
    if (disposed || !isOnline || authFailedOrSignedOut || !channel) return;
    if (typeof channel.presenceState !== 'function') return;
    const presence = channel.presenceState();
    const activeUserIds = new Set<string>();
    const nowMs = getNow();
    const allowedArray = Array.from(allowedParticipantSet);

    Object.entries(presence).forEach(([presenceKey, entries]) => {
      const normalizedKey = normalizeUuid(presenceKey);
      if (!isValidUuid(normalizedKey) || normalizedKey === authenticatedUserId) return;
      if (!allowedParticipantSet.has(normalizedKey)) return;

      entries.forEach((entry) => {
        const parsed = parseSungaPulsePayload(entry, {
          conversationId,
          localUserId: authenticatedUserId,
          allowedParticipantIds: allowedArray,
          presenceKey: normalizedKey,
          nowMs,
        });
        if (!parsed || parsed.activity === 'idle') return;
        activeUserIds.add(parsed.userId);
        applyIncomingPeerState(parsed, 'presence');
      });
    });

    // Nettoyer les états Presence disparus, sans effacer un Broadcast tout juste reçu
    // pendant la courte fenêtre de synchronisation CRDT Presence.
    Array.from(peerStates.keys()).forEach((uid) => {
      if (activeUserIds.has(uid)) return;
      const meta = peerStateMeta.get(uid);
      const inBroadcastGrace =
        meta?.source === 'broadcast' &&
        nowMs - meta.receivedAt < SUNGA_PULSE_BROADCAST_GRACE_MS;
      if (!inBroadcastGrace) {
        clearPeerState(uid, false);
      }
    });
  };

  const revokeAuthAndStop = () => {
    authFailedOrSignedOut = true;
    clearTypingStopTimer();
    clearPrepareHeartbeat();
    localTypingActive = false;
    localPreparingActive = false;
    localPrepareReason = undefined;
    lastTypingSentAt = 0;
    lastEmittedActivity = 'idle';
    detachActiveChannel();
    clearPeerState(undefined, true);
    setConnectionState('disabled');
  };

  const mountAndSubscribeChannel = (verifiedUserId: string) => {
    if (disposed || authFailedOrSignedOut || channel) return;
    authenticatedUserId = normalizeUuid(verifiedUserId);
    allowedParticipantSet.delete(authenticatedUserId);

    if (allowedParticipantSet.size === 0) {
      revokeAuthAndStop();
      return;
    }

    const topic = topicName;
    if (!isValidSungaPulseTopic(topic)) {
      revokeAuthAndStop();
      return;
    }

    const createAndSubscribe = () => {
      if (disposed || authFailedOrSignedOut || channel) return;
      const allowedArray = Array.from(allowedParticipantSet);
      const activeChannel = client
        .channel(topic, getSungaPulseChannelConfig(authenticatedUserId))
        .on('broadcast', { event: SUNGA_PULSE_EVENT_NAME }, (message) => {
          if (disposed || !isOnline || authFailedOrSignedOut) return;
          const parsed = parseSungaPulsePayload(message?.payload, {
            conversationId,
            localUserId: authenticatedUserId,
            allowedParticipantIds: allowedArray,
            nowMs: getNow(),
          });
          if (!parsed) return;
          applyIncomingPeerState(parsed, 'broadcast');
        })
      .on('presence', { event: 'sync' }, () => {
        syncFromPresenceState();
      })
      .on('presence', { event: 'leave' }, (event) => {
        if (disposed) return;
        const key = normalizeUuid(typeof event?.key === 'string' ? event.key : '');
        if (key && key !== authenticatedUserId && allowedParticipantSet.has(key)) {
          // Déconnexion confirmée par Presence : autorise un redémarrage propre de seq à la reconnexion.
          clearPeerState(key, true);
        }
        event?.leftPresences?.forEach((item) => {
          const uid = normalizeUuid(typeof item?.userId === 'string' ? item.userId : '');
          if (!uid || uid === authenticatedUserId || !allowedParticipantSet.has(uid)) {
            return;
          }
          if (!key || key === uid) {
            clearPeerState(uid, true);
          }
        });
      });

    channel = activeChannel;
    activeChannel.subscribe((status, err) => {
      if (disposed || channel !== activeChannel) return;
      if (status === 'SUBSCRIBED') {
        subscribed = true;
        setConnectionState(isOnline ? 'connected' : 'offline');
        if (isOnline && (localTypingActive || localPreparingActive)) {
          syncLocalActivity(true);
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        subscribed = false;
        clearPeerState(undefined, false);
        if (isAuthFailureError(err)) {
          revokeAuthAndStop();
          return;
        }
        setConnectionState(isOnline ? 'reconnecting' : 'offline');
      } else if (status === 'CLOSED') {
        subscribed = false;
        clearPeerState(undefined, false);
        setConnectionState(authFailedOrSignedOut ? 'disabled' : 'closed');
      }
    });
    };

    const pendingRemoval = getPendingRemovalsMap(client).get(topic);
    if (pendingRemoval) {
      void waitWithTimeout(pendingRemoval, SUNGA_PULSE_REMOVAL_TIMEOUT_MS).then(() => {
        createAndSubscribe();
      });
    } else {
      createAndSubscribe();
    }
  };

  if (typeof client.auth?.onAuthStateChange === 'function') {
    const authListener = client.auth.onAuthStateChange((event, session) => {
      if (disposed) return;
      if (event === 'INITIAL_SESSION' && session === null) {
        // Attendre la résolution explicite de getSession() plutôt que d'arrêter Pulse
        // définitivement sur un état initial transitoire.
        return;
      }
      if (event === 'SIGNED_OUT' || !isValidPulseAuthSession(session, undefined, getNow())) {
        void client.realtime?.setAuth?.(null);
        revokeAuthAndStop();
        return;
      }

      const nextSessionUserId = normalizeUuid(session.user.id);
      if (authenticatedUserId && nextSessionUserId !== authenticatedUserId) {
        // Ne jamais réutiliser un canal privé pour un autre utilisateur.
        void client.realtime?.setAuth?.(null);
        revokeAuthAndStop();
        return;
      }

      void client.realtime?.setAuth?.(session.access_token);
    });
    authSubscription = authListener?.data?.subscription ?? null;
  }

  if (hasAuthGetSession) {
    void client.auth!
      .getSession!()
      .then(async ({ data, error }) => {
        if (disposed) return;
        if (error || !isValidPulseAuthSession(data?.session, requestedLocalUserId, getNow())) {
          revokeAuthAndStop();
          return;
        }
        const session = data.session;
        try {
          if (typeof client.realtime?.setAuth === 'function') {
            await client.realtime.setAuth(session.access_token);
          }
        } catch {
          revokeAuthAndStop();
          return;
        }
        if (disposed || authFailedOrSignedOut) return;
        mountAndSubscribeChannel(session.user.id);
      })
      .catch(() => {
        if (!disposed) {
          revokeAuthAndStop();
        }
      });
  } else {
    mountAndSubscribeChannel(requestedLocalUserId);
  }

  const stopTypingLocal = (shouldBroadcast = true) => {
    clearTypingStopTimer();
    if (!localTypingActive) return;
    localTypingActive = false;
    lastTypingSentAt = 0;
    if (shouldBroadcast) {
      syncLocalActivity(true);
    }
  };

  const ensurePrepareHeartbeat = () => {
    if (prepareHeartbeatTimer !== null) return;
    prepareHeartbeatTimer = setInterval(() => {
      if (disposed || !isOnline || !subscribed || authFailedOrSignedOut) return;
      if (localPreparingActive && !localTypingActive) {
        sendPayload('preparing', localPrepareReason ?? 'action');
      }
    }, prepareHeartbeatMs);
  };

  const setNetworkOnline = (online: boolean) => {
    if (disposed || authFailedOrSignedOut || isOnline === online) return;
    isOnline = online;
    if (!online) {
      clearPeerState(undefined, true);
      setConnectionState('offline');
      return;
    }
    setConnectionState(subscribed ? 'connected' : 'connecting');
    if (subscribed) {
      syncFromPresenceState();
      if (localTypingActive || localPreparingActive) {
        syncLocalActivity(true);
      }
    }
  };

  const shouldAttachNetwork =
    options.attachNetworkListeners ?? (typeof window !== 'undefined');
  const handleOnline = () => setNetworkOnline(true);
  const handleOffline = () => setNetworkOnline(false);

  if (shouldAttachNetwork && typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  options.onConnectionStateChange?.(connectionState);

  return {
    isRemoteEnabled: true,

    getConnectionState: () => connectionState,

    notifyTyping(hasDraftText: boolean) {
      if (disposed || authFailedOrSignedOut) return;
      if (!hasDraftText) {
        stopTypingLocal(true);
        return;
      }

      const now = getNow();
      if (!localTypingActive || now - lastTypingSentAt >= typingThrottleMs) {
        localTypingActive = true;
        lastTypingSentAt = now;
        sendPayload('typing');
      }

      clearTypingStopTimer();
      typingStopTimer = setTimeout(() => {
        typingStopTimer = null;
        stopTypingLocal(true);
      }, typingStopDelayMs);
    },

    notifyPreparing(isPreparing: boolean, reason: SungaPulsePrepareReason = 'action') {
      if (disposed || authFailedOrSignedOut) return;
      if (!isPreparing) {
        clearPrepareHeartbeat();
        if (!localPreparingActive) return;
        localPreparingActive = false;
        localPrepareReason = undefined;
        if (!localTypingActive) {
          syncLocalActivity(true);
        }
        return;
      }

      const changed = !localPreparingActive || localPrepareReason !== reason;
      localPreparingActive = true;
      localPrepareReason = reason;
      ensurePrepareHeartbeat();
      if (changed && !localTypingActive) {
        sendPayload('preparing', reason);
      }
    },

    notifyMessageSent() {
      if (disposed || authFailedOrSignedOut) return;
      clearTypingStopTimer();
      clearPrepareHeartbeat();
      const hadActivity =
        localTypingActive || localPreparingActive || lastEmittedActivity !== 'idle';
      localTypingActive = false;
      localPreparingActive = false;
      localPrepareReason = undefined;
      lastTypingSentAt = 0;
      if (hadActivity) {
        sendPayload('idle');
      }
    },

    clearPeerActivity(userId?: string) {
      if (disposed) return;
      clearPeerState(userId, false);
    },

    setNetworkOnline,

    dispose() {
      if (disposed) return;
      clearTypingStopTimer();
      clearPrepareHeartbeat();
      if (
        !authFailedOrSignedOut &&
        (localTypingActive || localPreparingActive || lastEmittedActivity !== 'idle')
      ) {
        sendPayload('idle');
      }
      disposed = true;
      localTypingActive = false;
      localPreparingActive = false;
      localPrepareReason = undefined;
      subscribed = false;
      clearAllPeerTimers();
      peerStates.clear();
      peerStateMeta.clear();
      lastSeenSeqByUser.clear();
      lastSeenUpdatedAtByUser.clear();
      if (authSubscription) {
        try {
          authSubscription.unsubscribe();
        } catch {
          // Ignorer les erreurs de désabonnement auth
        }
        authSubscription = null;
      }
      if (shouldAttachNetwork && typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      setConnectionState('closed');
      detachActiveChannel();
    },
  };
}
