import { NOTIFICATIONS_TABLE } from './notificationService';
import {
  AppNotification,
  isValidNotificationUuid,
  mapSupabaseNotificationRow,
  NotificationRealtimeStatus,
} from './notificationTypes';

export interface NotificationRealtimeEvent {
  readonly eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  readonly notification: AppNotification;
}

export interface NotificationRealtimeChannelLike {
  on: (
    type: any,
    filter: any,
    callback: (payload: any) => void,
  ) => NotificationRealtimeChannelLike;
  subscribe: (callback?: (status: any, err?: any) => void) => NotificationRealtimeChannelLike;
}

export interface NotificationRealtimeClientLike {
  channel: (name: string) => NotificationRealtimeChannelLike;
  removeChannel: (channel: any) => Promise<unknown> | unknown;
}

export interface SubscribeToNotificationsOptions {
  readonly client: NotificationRealtimeClientLike;
  readonly userId: string;
  readonly onEvent: (event: NotificationRealtimeEvent) => void;
  readonly onStatusChange?: (status: NotificationRealtimeStatus, error?: string) => void;
  readonly maxReconnectAttempts?: number;
  readonly baseReconnectDelayMs?: number;
}

export interface NotificationRealtimeSubscription {
  readonly channelName: string;
  readonly unsubscribe: () => Promise<void>;
}

const MAX_DEDUPE_CACHE_SIZE = 200;

function makeDedupeKey(
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
  item: AppNotification,
): string {
  return `${eventType}:${item.id}:${item.readAt ?? ''}:${item.createdAt}`;
}

/**
 * Souscription unique Supabase Realtime sur `public.notifications` filtrée par `user_id`.
 * Gère : déduplication, isolation par compte, reconnexion bornée et nettoyage complet.
 */
export function subscribeToUserNotifications(
  options: SubscribeToNotificationsOptions,
): NotificationRealtimeSubscription {
  const {
    client,
    userId,
    onEvent,
    onStatusChange,
    maxReconnectAttempts = 5,
    baseReconnectDelayMs = 1500,
  } = options;

  const channelName = `sunga-notifications:${userId}`;

  if (!isValidNotificationUuid(userId)) {
    onStatusChange?.('disabled');
    return {
      channelName,
      unsubscribe: async () => {},
    };
  }

  let disposed = false;
  let activeChannel: NotificationRealtimeChannelLike | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;
  const seenKeys = new Set<string>();
  const seenOrder: string[] = [];

  const rememberKey = (key: string): boolean => {
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    seenOrder.push(key);
    while (seenOrder.length > MAX_DEDUPE_CACHE_SIZE) {
      const oldest = seenOrder.shift();
      if (oldest) seenKeys.delete(oldest);
    }
    return true;
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const detachCurrentChannel = async () => {
    const channelToRemove = activeChannel;
    activeChannel = null;
    if (channelToRemove) {
      try {
        await client.removeChannel(channelToRemove);
      } catch {
        // Ignorer les erreurs de fermeture sur un canal déjà détruit.
      }
    }
  };

  const scheduleReconnect = () => {
    if (disposed || reconnectAttempt >= maxReconnectAttempts) {
      if (!disposed) {
        onStatusChange?.('error', 'Connexion temps réel interrompue.');
      }
      return;
    }
    clearReconnectTimer();
    const delay = Math.min(baseReconnectDelayMs * Math.pow(2, reconnectAttempt), 30000);
    reconnectAttempt += 1;
    onStatusChange?.('reconnecting');
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!disposed) {
        void connect();
      }
    }, delay);
  };

  const handlePayload = (payload: any) => {
    if (disposed) return;
    const rawEventType = String(payload?.eventType ?? '').toUpperCase();
    if (rawEventType !== 'INSERT' && rawEventType !== 'UPDATE' && rawEventType !== 'DELETE') {
      return;
    }
    const rawRecord = rawEventType === 'DELETE' ? payload?.old : payload?.new;
    const mapped = mapSupabaseNotificationRow(rawRecord);
    if (!mapped) return;
    // Isolation stricte : ignore tout événement n'appartenant pas à l'utilisateur connecté.
    if (mapped.userId.toLowerCase() !== userId.toLowerCase()) return;

    const dedupeKey = makeDedupeKey(rawEventType, mapped);
    if (!rememberKey(dedupeKey)) return;

    onEvent({ eventType: rawEventType, notification: mapped });
  };

  const connect = async () => {
    if (disposed) return;
    await detachCurrentChannel();
    if (disposed) return;

    onStatusChange?.(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

    const channel = client.channel(channelName);
    activeChannel = channel;

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: NOTIFICATIONS_TABLE,
          filter: `user_id=eq.${userId}`,
        },
        handlePayload,
      )
      .subscribe((status, err) => {
        if (disposed || activeChannel !== channel) return;
        const normalized = String(status ?? '').toUpperCase();
        if (normalized === 'SUBSCRIBED') {
          reconnectAttempt = 0;
          onStatusChange?.('subscribed');
          return;
        }
        if (normalized === 'CLOSED') {
          onStatusChange?.('closed');
          return;
        }
        if (normalized === 'CHANNEL_ERROR' || normalized === 'TIMED_OUT') {
          const message =
            err instanceof Error ? err.message : 'Erreur sur le canal des notifications.';
          onStatusChange?.('error', message);
          scheduleReconnect();
        }
      });
  };

  void connect();

  return {
    channelName,
    unsubscribe: async () => {
      if (disposed) return;
      disposed = true;
      clearReconnectTimer();
      await detachCurrentChannel();
      seenKeys.clear();
      seenOrder.length = 0;
      onStatusChange?.('closed');
    },
  };
}
