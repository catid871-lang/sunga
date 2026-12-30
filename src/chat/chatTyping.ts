import { isValidUuid } from './chatRules';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';

export const CHAT_TYPING_THROTTLE_MS = 1400;
export const CHAT_TYPING_STOP_DELAY_MS = 3200;
export const CHAT_TYPING_PEER_TTL_MS = 5500;

export interface ChatTypingBroadcastPayload {
  conversationId: string;
  userId: string;
  isTyping: boolean;
  senderName?: string;
  sentAt: number;
}

export interface ChatTypingChannelLike {
  on: (
    type: 'broadcast',
    filter: { event: string },
    callback: (msg: { payload?: unknown }) => void,
  ) => ChatTypingChannelLike;
  subscribe: (callback?: (status: string, err?: Error) => void) => ChatTypingChannelLike;
  send: (args: {
    type: 'broadcast';
    event: string;
    payload: ChatTypingBroadcastPayload;
  }) => Promise<unknown> | unknown;
}

export interface ChatTypingClientLike {
  channel: (
    name: string,
    opts?: { config?: { broadcast?: { self?: boolean } } },
  ) => ChatTypingChannelLike;
  removeChannel: (channel: ChatTypingChannelLike) => Promise<unknown> | unknown;
}

export interface ParsedPeerTypingState {
  userId: string;
  isTyping: boolean;
  senderName?: string;
  sentAt: number;
}

export function parseTypingBroadcastPayload(
  rawPayload: unknown,
  options: {
    conversationId: string;
    localUserId?: string | null;
    nowMs?: number;
  },
): ParsedPeerTypingState | null {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return null;
  }

  const record = rawPayload as Record<string, unknown>;
  const conversationId =
    typeof record.conversationId === 'string' ? record.conversationId.trim() : '';
  const userId = typeof record.userId === 'string' ? record.userId.trim() : '';

  if (!conversationId || conversationId !== options.conversationId.trim()) {
    return null;
  }
  if (!userId) {
    return null;
  }
  if (options.localUserId && userId === options.localUserId.trim()) {
    return null;
  }
  if (typeof record.isTyping !== 'boolean') {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const sentAt =
    typeof record.sentAt === 'number' && Number.isFinite(record.sentAt)
      ? record.sentAt
      : nowMs;

  if (record.isTyping && nowMs - sentAt > CHAT_TYPING_PEER_TTL_MS) {
    return null;
  }

  const senderName =
    typeof record.senderName === 'string' && record.senderName.trim().length > 0
      ? record.senderName.trim()
      : undefined;

  return {
    userId,
    isTyping: record.isTyping,
    senderName,
    sentAt,
  };
}

export interface ConversationTypingController {
  readonly isRemoteEnabled: boolean;
  readonly notifyLocalInput: (hasDraftText: boolean) => void;
  readonly notifyMessageSent: () => void;
  readonly clearPeerTyping: () => void;
  readonly dispose: () => void;
}

export interface CreateConversationTypingControllerOptions {
  conversationId: string;
  localUserId?: string | null;
  localSenderName?: string;
  isRemote: boolean;
  onPeerTypingChange: (isTyping: boolean, senderName?: string) => void;
  clientOverride?: ChatTypingClientLike | null;
  isConfiguredOverride?: boolean;
  now?: () => number;
}

export function createConversationTypingController(
  options: CreateConversationTypingControllerOptions,
): ConversationTypingController {
  const conversationId = options.conversationId.trim();
  const localUserId = options.localUserId?.trim() || '';
  const configured = options.isConfiguredOverride ?? isSupabaseConfigured();
  const canUseRemote =
    options.isRemote &&
    configured &&
    isValidUuid(conversationId) &&
    isValidUuid(localUserId);

  const client = canUseRemote
    ? (options.clientOverride ??
      (getSupabaseClient() as unknown as ChatTypingClientLike | null))
    : null;

  if (!client || typeof client.channel !== 'function') {
    return {
      isRemoteEnabled: false,
      notifyLocalInput: () => {},
      notifyMessageSent: () => {},
      clearPeerTyping: () => {},
      dispose: () => {},
    };
  }

  const getNow = options.now ?? (() => Date.now());
  let disposed = false;
  let subscribed = false;
  let localTypingActive = false;
  let lastBroadcastAt = 0;
  let localStopTimer: ReturnType<typeof setTimeout> | null = null;
  let peerExpiryTimer: ReturnType<typeof setTimeout> | null = null;

  const clearLocalStopTimer = () => {
    if (localStopTimer !== null) {
      clearTimeout(localStopTimer);
      localStopTimer = null;
    }
  };

  const clearPeerExpiryTimer = () => {
    if (peerExpiryTimer !== null) {
      clearTimeout(peerExpiryTimer);
      peerExpiryTimer = null;
    }
  };

  const emitPeerTyping = (isTyping: boolean, senderName?: string) => {
    if (disposed) return;
    options.onPeerTypingChange(isTyping, senderName);
  };

  const schedulePeerExpiry = () => {
    clearPeerExpiryTimer();
    peerExpiryTimer = setTimeout(() => {
      peerExpiryTimer = null;
      emitPeerTyping(false);
    }, CHAT_TYPING_PEER_TTL_MS);
  };

  const channel = client
    .channel(`sunga-chat-typing:${conversationId}`, {
      config: {
        broadcast: { self: false },
      },
    })
    .on('broadcast', { event: 'typing' }, (message) => {
      if (disposed) return;
      const parsed = parseTypingBroadcastPayload(message?.payload, {
        conversationId,
        localUserId,
        nowMs: getNow(),
      });
      if (!parsed) return;
      if (parsed.isTyping) {
        schedulePeerExpiry();
        emitPeerTyping(true, parsed.senderName);
      } else {
        clearPeerExpiryTimer();
        emitPeerTyping(false, parsed.senderName);
      }
    });

  channel.subscribe((status) => {
    if (disposed) return;
    subscribed = status === 'SUBSCRIBED';
  });

  const sendTypingSignal = (isTyping: boolean) => {
    if (!subscribed) return;
    try {
      void channel.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          conversationId,
          userId: localUserId,
          isTyping,
          senderName: options.localSenderName,
          sentAt: getNow(),
        },
      });
    } catch {
      // Ne jamais perturber la saisie si le canal Broadcast échoue
    }
  };

  const stopLocalTyping = () => {
    clearLocalStopTimer();
    if (!localTypingActive) return;
    localTypingActive = false;
    lastBroadcastAt = 0;
    sendTypingSignal(false);
  };

  return {
    isRemoteEnabled: true,

    notifyLocalInput(hasDraftText: boolean) {
      if (disposed) return;
      if (!hasDraftText) {
        stopLocalTyping();
        return;
      }

      const now = getNow();
      if (!localTypingActive || now - lastBroadcastAt >= CHAT_TYPING_THROTTLE_MS) {
        localTypingActive = true;
        lastBroadcastAt = now;
        sendTypingSignal(true);
      }

      clearLocalStopTimer();
      localStopTimer = setTimeout(() => {
        localStopTimer = null;
        stopLocalTyping();
      }, CHAT_TYPING_STOP_DELAY_MS);
    },

    notifyMessageSent() {
      if (disposed) return;
      stopLocalTyping();
    },

    clearPeerTyping() {
      clearPeerExpiryTimer();
      emitPeerTyping(false);
    },

    dispose() {
      if (disposed) return;
      stopLocalTyping();
      disposed = true;
      clearLocalStopTimer();
      clearPeerExpiryTimer();
      subscribed = false;
      try {
        void client.removeChannel(channel);
      } catch {
        // Ignorer les erreurs de nettoyage canal
      }
    },
  };
}
