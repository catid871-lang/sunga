import { isValidUuid } from './chatRules';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';

/**
 * SUNGA Pulse — Indicateurs d'activité temps réel par conversation.
 *
 * Architecture :
 * - Canal Supabase Realtime isolé par conversation : `sunga-pulse:<conversationId>`
 * - Combinaison **Presence** (détection fiable des déconnexions/coupures) et
 *   **Broadcast** (transitions instantanées à faible latence, zéro table SQL).
 * - Aucun contenu de brouillon, nom de fichier ou donnée sensible ne transite.
 * - `preparing` (« prépare une réponse… ») n'est JAMAIS déduit d'une simple saisie :
 *   il requiert une action distincte réelle (sélection de réponse, pièce jointe,
 *   envoi/upload en cours ou événement dédié).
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

export const SUNGA_PULSE_EVENT_NAME = 'pulse';
export const SUNGA_PULSE_CHANNEL_PREFIX = 'sunga-pulse:';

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
        broadcast?: { self?: boolean };
        presence?: { key?: string };
      };
    },
  ) => SungaPulseChannelLike;
  removeChannel: (channel: SungaPulseChannelLike) => Promise<unknown> | unknown;
}

export function getSungaPulseChannelName(conversationId: string): string {
  return `${SUNGA_PULSE_CHANNEL_PREFIX}${conversationId.trim()}`;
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
 * Validation stricte d'un événement SUNGA Pulse entrant (Broadcast ou Presence).
 * Garantit l'isolation par conversation, l'exclusion de soi-même, la vérification
 * des membres autorisés et l'expiration des états obsolètes.
 */
export function parseSungaPulsePayload(
  rawPayload: unknown,
  options: {
    conversationId: string;
    localUserId?: string | null;
    allowedParticipantIds?: readonly string[];
    nowMs?: number;
  },
): SungaPulsePeerState | null {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return null;
  }

  const record = rawPayload as Record<string, unknown>;
  const conversationId =
    typeof record.conversationId === 'string' ? record.conversationId.trim() : '';
  const userId = typeof record.userId === 'string' ? record.userId.trim() : '';
  const expectedConversationId = options.conversationId.trim();

  if (!conversationId || conversationId !== expectedConversationId) {
    return null;
  }
  if (!userId || !isValidUuid(userId)) {
    return null;
  }
  if (options.localUserId && userId === options.localUserId.trim()) {
    return null;
  }
  if (
    options.allowedParticipantIds &&
    options.allowedParticipantIds.length > 0 &&
    !options.allowedParticipantIds.includes(userId)
  ) {
    return null;
  }
  if (!isValidPulseActivity(record.activity)) {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const updatedAt =
    typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
      ? record.updatedAt
      : nowMs;

  const ttl = getSungaPulseTtlMs(record.activity);
  if (record.activity !== 'idle' && ttl > 0 && nowMs - updatedAt > ttl) {
    return null;
  }

  const seq =
    typeof record.seq === 'number' && Number.isFinite(record.seq) && record.seq >= 0
      ? Math.floor(record.seq)
      : 0;

  const reason =
    record.activity === 'preparing' && isValidPrepareReason(record.reason)
      ? record.reason
      : undefined;

  return {
    conversationId,
    userId,
    activity: record.activity,
    ...(reason ? { reason } : {}),
    updatedAt,
    seq,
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
  readonly getConversationActivity: (conversationId: string) => SungaPulseActivity;
  readonly getSnapshot: () => Readonly<Record<string, SungaPulseActivity>>;
  readonly clearConversation: (conversationId: string) => void;
  readonly clearAll: () => void;
  readonly subscribe: (listener: (snapshot: Readonly<Record<string, SungaPulseActivity>>) => void) => () => void;
}

export function createSungaPulseRegistry(): SungaPulseRegistry {
  const byConversation = new Map<string, SungaPulsePeerState>();
  const listeners = new Set<(snapshot: Readonly<Record<string, SungaPulseActivity>>) => void>();

  const buildSnapshot = (): Readonly<Record<string, SungaPulseActivity>> => {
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
      const id = conversationId.trim();
      if (!id) return;
      const prev = byConversation.get(id);
      if (!peerState || peerState.activity === 'idle') {
        if (!prev) return;
        byConversation.delete(id);
        emit();
        return;
      }
      if (
        prev &&
        prev.userId === peerState.userId &&
        prev.activity === peerState.activity &&
        prev.reason === peerState.reason &&
        prev.seq === peerState.seq
      ) {
        return;
      }
      byConversation.set(id, peerState);
      emit();
    },

    getConversationActivity(conversationId) {
      return byConversation.get(conversationId.trim())?.activity ?? 'idle';
    },

    getSnapshot: buildSnapshot,

    clearConversation(conversationId) {
      if (byConversation.delete(conversationId.trim())) {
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

/**
 * Contrôleur SUNGA Pulse dédié à une seule conversation.
 *
 * - Canal isolé `sunga-pulse:<conversationId>`
 * - Tracking Presence (`track` / `untrack` / `leave`) pour effacer immédiatement
 *   les indicateurs lors d'une coupure ou fermeture d'onglet.
 * - Broadcast instantané avec anti-rebond et numéro de séquence monotone.
 * - Gestion propre de la perte et du retour du réseau.
 * - Aucun état fictif : `preparing` n'est émis que sur appel explicite lié à une
 *   action réelle (réponse sélectionnée, pièce jointe, upload en cours).
 */
export function createSungaPulseController(
  options: CreateSungaPulseControllerOptions,
): SungaPulseController {
  const conversationId = options.conversationId.trim();
  const localUserId = options.localUserId?.trim() || '';
  const allowedParticipantIds = options.allowedParticipantIds
    ?.map((id) => id.trim())
    .filter((id) => isValidUuid(id));
  const configured = options.isConfiguredOverride ?? isSupabaseConfigured();
  const canUseRemote =
    options.isRemote &&
    configured &&
    isValidUuid(conversationId) &&
    isValidUuid(localUserId);

  const client = canUseRemote
    ? (options.clientOverride ??
      (getSupabaseClient() as unknown as SungaPulseClientLike | null))
    : null;

  if (!client || typeof client.channel !== 'function') {
    options.onConnectionStateChange?.('disabled');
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

  const getNow = options.now ?? (() => Date.now());
  const typingStopDelayMs = options.typingStopDelayMs ?? SUNGA_PULSE_TYPING_STOP_DELAY_MS;
  const typingThrottleMs = options.typingThrottleMs ?? SUNGA_PULSE_TYPING_THROTTLE_MS;
  const prepareHeartbeatMs = options.prepareHeartbeatMs ?? SUNGA_PULSE_PREPARE_HEARTBEAT_MS;

  let disposed = false;
  let subscribed = false;
  let isOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;
  let connectionState: SungaPulseConnectionState = isOnline ? 'connecting' : 'offline';

  let seq = 0;
  let localTypingActive = false;
  let lastTypingSentAt = 0;
  let localPreparingActive = false;
  let localPrepareReason: SungaPulsePrepareReason | undefined;
  let lastEmittedActivity: SungaPulseActivity = 'idle';

  let typingStopTimer: ReturnType<typeof setTimeout> | null = null;
  let prepareHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  const peerStates = new Map<string, SungaPulsePeerState>();
  const peerExpiryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastSeenSeqByUser = new Map<string, number>();

  const setConnectionState = (next: SungaPulseConnectionState) => {
    if (connectionState === next) return;
    connectionState = next;
    if (!disposed || next === 'closed') {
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

  const clearPeerState = (userId?: string) => {
    if (userId) {
      clearPeerExpiryTimer(userId);
      if (peerStates.delete(userId)) {
        emitDominantPeerState();
      }
      return;
    }
    clearAllPeerTimers();
    if (peerStates.size > 0) {
      peerStates.clear();
      emitDominantPeerState();
    } else {
      options.onPeerStateChange(null);
    }
  };

  const applyIncomingPeerState = (parsed: SungaPulsePeerState) => {
    if (disposed || !isOnline) return;

    const prevSeq = lastSeenSeqByUser.get(parsed.userId);
    if (prevSeq !== undefined && parsed.seq > 0 && parsed.seq < prevSeq) {
      return;
    }
    if (parsed.seq > 0) {
      lastSeenSeqByUser.set(parsed.userId, parsed.seq);
    }

    if (parsed.activity === 'idle') {
      clearPeerState(parsed.userId);
      return;
    }

    const ttl = getSungaPulseTtlMs(parsed.activity);
    peerStates.set(parsed.userId, parsed);
    clearPeerExpiryTimer(parsed.userId);
    if (ttl > 0) {
      const timer = setTimeout(() => {
        peerExpiryTimers.delete(parsed.userId);
        if (peerStates.delete(parsed.userId)) {
          emitDominantPeerState();
        }
      }, ttl);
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
    if (disposed || !subscribed || !isOnline) return;
    seq += 1;
    const payload: SungaPulsePayload = {
      conversationId,
      userId: localUserId,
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
    if (disposed || !isOnline || typeof channel.presenceState !== 'function') return;
    const presence = channel.presenceState();
    const activeUserIds = new Set<string>();
    const nowMs = getNow();

    Object.entries(presence).forEach(([, entries]) => {
      entries.forEach((entry) => {
        const parsed = parseSungaPulsePayload(entry, {
          conversationId,
          localUserId,
          allowedParticipantIds,
          nowMs,
        });
        if (!parsed || parsed.activity === 'idle') return;
        activeUserIds.add(parsed.userId);
        applyIncomingPeerState(parsed);
      });
    });

    // Nettoyer les états Presence disparus
    Array.from(peerStates.keys()).forEach((uid) => {
      if (!activeUserIds.has(uid)) {
        clearPeerState(uid);
      }
    });
  };

  const channel = client
    .channel(getSungaPulseChannelName(conversationId), {
      config: {
        broadcast: { self: false },
        presence: { key: localUserId },
      },
    })
    .on('broadcast', { event: SUNGA_PULSE_EVENT_NAME }, (message) => {
      if (disposed || !isOnline) return;
      const parsed = parseSungaPulsePayload(message?.payload, {
        conversationId,
        localUserId,
        allowedParticipantIds,
        nowMs: getNow(),
      });
      if (!parsed) return;
      applyIncomingPeerState(parsed);
    })
    .on('presence', { event: 'sync' }, () => {
      syncFromPresenceState();
    })
    .on('presence', { event: 'leave' }, (event) => {
      if (disposed) return;
      const key = typeof event?.key === 'string' ? event.key.trim() : '';
      if (key && key !== localUserId) {
        clearPeerState(key);
      }
      event?.leftPresences?.forEach((item) => {
        const uid = typeof item?.userId === 'string' ? item.userId.trim() : '';
        if (uid && uid !== localUserId) {
          clearPeerState(uid);
        }
      });
    });

  channel.subscribe((status) => {
    if (disposed) return;
    if (status === 'SUBSCRIBED') {
      subscribed = true;
      setConnectionState(isOnline ? 'connected' : 'offline');
      if (isOnline && (localTypingActive || localPreparingActive)) {
        syncLocalActivity(true);
      }
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      subscribed = false;
      clearPeerState();
      setConnectionState(isOnline ? 'reconnecting' : 'offline');
    } else if (status === 'CLOSED') {
      subscribed = false;
      clearPeerState();
      setConnectionState('closed');
    }
  });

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
      if (disposed || !isOnline || !subscribed) return;
      if (localPreparingActive && !localTypingActive) {
        sendPayload('preparing', localPrepareReason ?? 'action');
      }
    }, prepareHeartbeatMs);
  };

  const setNetworkOnline = (online: boolean) => {
    if (disposed || isOnline === online) return;
    isOnline = online;
    if (!online) {
      clearPeerState();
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
      if (disposed) return;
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
      if (disposed) return;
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
      if (disposed) return;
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
      clearPeerState(userId);
    },

    setNetworkOnline,

    dispose() {
      if (disposed) return;
      clearTypingStopTimer();
      clearPrepareHeartbeat();
      if (localTypingActive || localPreparingActive || lastEmittedActivity !== 'idle') {
        sendPayload('idle');
      }
      disposed = true;
      localTypingActive = false;
      localPreparingActive = false;
      localPrepareReason = undefined;
      subscribed = false;
      clearAllPeerTimers();
      peerStates.clear();
      lastSeenSeqByUser.clear();
      if (shouldAttachNetwork && typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      setConnectionState('closed');
      try {
        void client.removeChannel(channel);
      } catch {
        // Ignorer les erreurs de fermeture de canal
      }
    },
  };
}
