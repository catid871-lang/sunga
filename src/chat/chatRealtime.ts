import { isValidUuid } from './chatRules';
import {
  SupabaseConversationMemberRow,
  SupabaseConversationRow,
  SupabaseMessageAttachmentRow,
  SupabaseMessageRow,
  SupabaseMessageTranslationRow,
} from './chatTypes';

/**
 * ÉTAT DE SUPABASE REALTIME (Phase 2.3.3 — projet esmgbldyqkyqusyvdpdt) :
 * - Les 4 tables de messagerie sont présentes dans `supabase_realtime`.
 * - `REPLICA IDENTITY FULL` est configuré sur les 4 tables.
 * - Les privilèges `anon` et `TRUNCATE` pour `authenticated` ont été révoqués.
 * - La politique de mise à jour personnelle de `conversation_members` est en place.
 * - `public.create_direct_conversation(uuid)` appelle `app_private.create_direct_conversation(uuid)` (EXECUTE limité à `authenticated`).
 */
export const CHAT_REALTIME_PUBLICATION = 'supabase_realtime';
export const CHAT_REALTIME_CANDIDATE_TABLES = [
  'conversations',
  'conversation_members',
  'messages',
  'message_attachments',
] as const;

export const CHAT_REALTIME_VERIFIED_PRECONDITIONS = {
  publicationName: CHAT_REALTIME_PUBLICATION,
  tablesInPublication: CHAT_REALTIME_CANDIDATE_TABLES,
  replicaIdentityFullOnAllTables: true,
  anonPrivilegesRevoked: true,
  truncateRevokedForAuthenticated: true,
  conversationMembersSelfUpdatePolicyPresent: true,
  publicCreateDirectConversationRpcReady: true,
} as const;

export function verifyChatRealtimePreconditions(
  preconditions: {
    publicationName: string;
    tablesInPublication: readonly string[];
    replicaIdentityFullOnAllTables: boolean;
    anonPrivilegesRevoked: boolean;
    truncateRevokedForAuthenticated: boolean;
    conversationMembersSelfUpdatePolicyPresent: boolean;
    publicCreateDirectConversationRpcReady: boolean;
  } = CHAT_REALTIME_VERIFIED_PRECONDITIONS,
): boolean {
  if (preconditions.publicationName !== CHAT_REALTIME_PUBLICATION) {
    return false;
  }
  const tableSet = new Set(preconditions.tablesInPublication);
  const hasAllFourTables = CHAT_REALTIME_CANDIDATE_TABLES.every((t) => tableSet.has(t));
  return Boolean(
    hasAllFourTables &&
      preconditions.replicaIdentityFullOnAllTables &&
      preconditions.anonPrivilegesRevoked &&
      preconditions.truncateRevokedForAuthenticated &&
      preconditions.conversationMembersSelfUpdatePolicyPresent &&
      preconditions.publicCreateDirectConversationRpcReady,
  );
}

export const CHAT_REALTIME_PUBLICATION_CONFIRMED = verifyChatRealtimePreconditions();

export type ChatRealtimeTable = (typeof CHAT_REALTIME_CANDIDATE_TABLES)[number];
export type ChatRealtimeSubscriptionTable = ChatRealtimeTable | 'message_translations';

export type ChatRealtimeStatus =
  | 'disabled'
  | 'connecting'
  | 'subscribed'
  | 'reconnecting'
  | 'error'
  | 'closed';

export type ChatRealtimeEvent =
  | {
      table: 'messages';
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      record: SupabaseMessageRow;
    }
  | {
      table: 'message_attachments';
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      record: SupabaseMessageAttachmentRow;
    }
  | {
      table: 'conversation_members';
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      record: SupabaseConversationMemberRow;
    }
  | {
      table: 'conversations';
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      record: SupabaseConversationRow;
    };

export interface MessageTranslationRealtimeEvent {
  table: 'message_translations';
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  record: SupabaseMessageTranslationRow;
}

export interface ChatRealtimeChannelLike {
  on: (
    type: 'postgres_changes',
    filter: {
      event: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
      schema: 'public';
      table: ChatRealtimeSubscriptionTable;
      filter?: string;
    },
    callback: (payload: {
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
      commit_timestamp?: string;
    }) => void,
  ) => ChatRealtimeChannelLike;
  subscribe: (callback?: (status: string, err?: Error) => void) => ChatRealtimeChannelLike;
}

export interface ChatRealtimeClientLike {
  channel: (name: string) => ChatRealtimeChannelLike;
  removeChannel: (channel: ChatRealtimeChannelLike) => Promise<unknown> | unknown;
}

export interface ChatRealtimeSubscriptionOptions {
  conversationId: string;
  onEvent: (event: ChatRealtimeEvent) => void;
  onStatusChange?: (status: ChatRealtimeStatus, detail?: string) => void;
  /** Permet de désactiver explicitement la souscription si besoin. */
  isPublicationEnabled?: boolean;
  /** Nombre max de reconnexions automatiques après perte du canal. */
  maxReconnectAttempts?: number;
  reconnectBaseDelayMs?: number;
}

export interface ChatRealtimeSubscriptionHandle {
  readonly isActive: boolean;
  readonly status: ChatRealtimeStatus;
  readonly unsubscribe: () => void;
}

export interface MessageTranslationSubscriptionOptions {
  recipientId: string;
  onEvent: (event: MessageTranslationRealtimeEvent) => void;
  onStatusChange?: (status: ChatRealtimeStatus, detail?: string) => void;
  isPublicationEnabled?: boolean;
  maxReconnectAttempts?: number;
  reconnectBaseDelayMs?: number;
}

export interface ChatRealtimeAdapter {
  readonly mode: 'local_only' | 'supabase_realtime';
  readonly isPublicationVerified: boolean;
  subscribeToConversation: (
    options: ChatRealtimeSubscriptionOptions,
  ) => ChatRealtimeSubscriptionHandle;
  subscribeToMessageTranslations?: (
    options: MessageTranslationSubscriptionOptions,
  ) => ChatRealtimeSubscriptionHandle;
}

function buildDedupKey(
  table: ChatRealtimeTable,
  eventType: string,
  record: Record<string, unknown>,
  commitTimestamp?: string,
): string {
  const entityId = String(
    record.id ?? `${record.conversation_id ?? ''}:${record.user_id ?? ''}`,
  );
  const updatedMarker = [
    record.edited_at ?? '',
    record.deleted_at ?? '',
    record.last_read_at ?? '',
    record.is_muted !== undefined ? String(record.is_muted) : '',
    record.last_message_at ?? '',
    commitTimestamp ?? '',
  ].join('|');
  return `${table}:${eventType}:${entityId}:${updatedMarker}`;
}

export const localNoopChatRealtimeAdapter: ChatRealtimeAdapter = {
  mode: 'local_only',
  isPublicationVerified: false,
  subscribeToConversation(options) {
    options.onStatusChange?.(
      'disabled',
      'Mode local : aucun abonnement Realtime distant actif.',
    );
    return {
      isActive: false,
      status: 'disabled',
      unsubscribe: () => {},
    };
  },
  subscribeToMessageTranslations(options) {
    options.onStatusChange?.(
      'disabled',
      'Mode local : aucun abonnement de traductions distant actif.',
    );
    return {
      isActive: false,
      status: 'disabled',
      unsubscribe: () => {},
    };
  },
};

/**
 * Souscripteur Realtime sécurisé :
 * - Vérifie les prérequis de publication et la validité UUID de `conversationId`
 * - Filtre strictement les 4 tables par `conversation_id` (et `id` sur `conversations`)
 * - Empêche les doubles abonnements sur une même conversation
 * - Déduplique les événements reçus
 * - Protège contre les mises à jour après démontage (`disposed`)
 * - Gère la reconnexion bornée avec backoff exponentiel
 * - Nettoie systématiquement le canal via `removeChannel`
 * - Aucun fallback silencieux en cas d'indisponibilité client ou de publication non confirmée
 */
export function createSupabaseChatRealtimeAdapter(
  getClient: () => ChatRealtimeClientLike | null,
  adapterOptions?: { isPublicationVerified?: boolean },
): ChatRealtimeAdapter {
  const preconditionsOk = verifyChatRealtimePreconditions();
  const publicationVerified =
    adapterOptions?.isPublicationVerified !== undefined
      ? Boolean(adapterOptions.isPublicationVerified) && preconditionsOk
      : CHAT_REALTIME_PUBLICATION_CONFIRMED;

  const activeCleanupByConversation = new Map<string, () => void>();

  return {
    mode: 'supabase_realtime',
    isPublicationVerified: publicationVerified,

    subscribeToConversation(options) {
      const enabled =
        (options.isPublicationEnabled ?? publicationVerified) && preconditionsOk;
      if (!enabled) {
        options.onStatusChange?.(
          'disabled',
          'Realtime désactivé : vérifiez la publication supabase_realtime et la sécurité des tables.',
        );
        return {
          isActive: false,
          status: 'disabled',
          unsubscribe: () => {},
        };
      }

      const conversationId = options.conversationId.trim();
      if (!isValidUuid(conversationId)) {
        options.onStatusChange?.(
          'error',
          'Identifiant de conversation invalide pour la souscription Realtime.',
        );
        return {
          isActive: false,
          status: 'error',
          unsubscribe: () => {},
        };
      }

      const client = getClient();
      if (!client) {
        options.onStatusChange?.(
          'error',
          'Client Supabase indisponible pour la souscription Realtime.',
        );
        return {
          isActive: false,
          status: 'error',
          unsubscribe: () => {},
        };
      }

      // Éviter tout double abonnement actif pour la même conversation
      const existingCleanup = activeCleanupByConversation.get(conversationId);
      if (existingCleanup) {
        existingCleanup();
        activeCleanupByConversation.delete(conversationId);
      }

      const maxRetries = options.maxReconnectAttempts ?? 3;
      const baseDelayMs = options.reconnectBaseDelayMs ?? 1000;
      let disposed = false;
      let currentStatus: ChatRealtimeStatus = 'connecting';
      let currentChannel: ChatRealtimeChannelLike | null = null;
      let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
      let attempts = 0;
      const seenKeys = new Set<string>();

      const emitStatus = (next: ChatRealtimeStatus, detail?: string) => {
        if (disposed && next !== 'closed') return;
        currentStatus = next;
        options.onStatusChange?.(next, detail);
      };

      const dispatchIfValid = (
        table: ChatRealtimeTable,
        payload: {
          eventType: 'INSERT' | 'UPDATE' | 'DELETE';
          new?: Record<string, unknown>;
          old?: Record<string, unknown>;
          commit_timestamp?: string;
        },
      ) => {
        if (disposed) return;
        const record =
          payload.eventType === 'DELETE'
            ? (payload.old ?? payload.new)
            : (payload.new ?? payload.old);
        if (!record || typeof record !== 'object') return;

        // Garde défensive : s'assurer que l'événement concerne bien la conversation filtrée
        const recordConvId =
          table === 'conversations'
            ? String(record.id ?? '')
            : String(record.conversation_id ?? '');
        if (recordConvId && recordConvId !== conversationId) {
          return;
        }

        const key = buildDedupKey(table, payload.eventType, record, payload.commit_timestamp);
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        if (seenKeys.size > 500) {
          const oldest = seenKeys.values().next().value;
          if (typeof oldest === 'string') seenKeys.delete(oldest);
        }

        if (table === 'messages') {
          options.onEvent({
            table,
            eventType: payload.eventType,
            record: record as unknown as SupabaseMessageRow,
          });
        } else if (table === 'message_attachments') {
          options.onEvent({
            table,
            eventType: payload.eventType,
            record: record as unknown as SupabaseMessageAttachmentRow,
          });
        } else if (table === 'conversation_members') {
          options.onEvent({
            table,
            eventType: payload.eventType,
            record: record as unknown as SupabaseConversationMemberRow,
          });
        } else if (table === 'conversations') {
          options.onEvent({
            table,
            eventType: payload.eventType,
            record: record as unknown as SupabaseConversationRow,
          });
        }
      };

      const cleanupChannel = () => {
        if (currentChannel) {
          const toRemove = currentChannel;
          currentChannel = null;
          void client.removeChannel(toRemove);
        }
      };

      const scheduleReconnect = (reason: string) => {
        if (disposed) return;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        if (attempts >= maxRetries) {
          emitStatus('error', reason);
          return;
        }
        attempts += 1;
        const delay = baseDelayMs * 2 ** (attempts - 1);
        emitStatus('reconnecting', `Tentative ${attempts}/${maxRetries}`);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (!disposed) {
            openChannel();
          }
        }, delay);
      };

      const openChannel = () => {
        if (disposed) return;
        cleanupChannel();
        const channelName = `sunga-chat:${conversationId}`;
        const convFilter = `conversation_id=eq.${conversationId}`;

        const ch = client
          .channel(channelName)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'messages', filter: convFilter },
            (payload) => dispatchIfValid('messages', payload),
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'message_attachments', filter: convFilter },
            (payload) => dispatchIfValid('message_attachments', payload),
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'conversation_members', filter: convFilter },
            (payload) => dispatchIfValid('conversation_members', payload),
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'conversations',
              filter: `id=eq.${conversationId}`,
            },
            (payload) => dispatchIfValid('conversations', payload),
          );

        currentChannel = ch;
        emitStatus('connecting');

        ch.subscribe((status, err) => {
          if (disposed) return;
          if (status === 'SUBSCRIBED') {
            attempts = 0;
            emitStatus('subscribed');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            scheduleReconnect(err?.message || `Statut Realtime : ${status}`);
          } else if (status === 'CLOSED') {
            emitStatus('closed');
          }
        });
      };

      const handle: ChatRealtimeSubscriptionHandle = {
        get isActive() {
          return !disposed && currentStatus === 'subscribed';
        },
        get status() {
          return currentStatus;
        },
        unsubscribe() {
          if (disposed) return;
          disposed = true;
          if (activeCleanupByConversation.get(conversationId) === handle.unsubscribe) {
            activeCleanupByConversation.delete(conversationId);
          }
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          cleanupChannel();
          currentStatus = 'closed';
          options.onStatusChange?.('closed');
        },
      };

      activeCleanupByConversation.set(conversationId, handle.unsubscribe);
      openChannel();

      return handle;
    },

    subscribeToMessageTranslations(options) {
      const enabled = options.isPublicationEnabled ?? publicationVerified;
      if (!enabled) {
        options.onStatusChange?.(
          'disabled',
          'Realtime traductions désactivé.',
        );
        return {
          isActive: false,
          status: 'disabled',
          unsubscribe: () => {},
        };
      }

      const recipientId = options.recipientId.trim();
      if (!isValidUuid(recipientId)) {
        options.onStatusChange?.(
          'error',
          'Identifiant utilisateur invalide pour les traductions Realtime.',
        );
        return {
          isActive: false,
          status: 'error',
          unsubscribe: () => {},
        };
      }

      const client = getClient();
      if (!client) {
        options.onStatusChange?.(
          'error',
          'Client Supabase indisponible pour les traductions Realtime.',
        );
        return {
          isActive: false,
          status: 'error',
          unsubscribe: () => {},
        };
      }

      const dedupKey = `translations:${recipientId}`;
      const existingCleanup = activeCleanupByConversation.get(dedupKey);
      if (existingCleanup) {
        existingCleanup();
        activeCleanupByConversation.delete(dedupKey);
      }

      const maxRetries = options.maxReconnectAttempts ?? 2;
      const baseDelayMs = options.reconnectBaseDelayMs ?? 1500;
      let disposed = false;
      let currentStatus: ChatRealtimeStatus = 'connecting';
      let currentChannel: ChatRealtimeChannelLike | null = null;
      let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
      let attempts = 0;
      const seenKeys = new Set<string>();

      const emitStatus = (next: ChatRealtimeStatus, detail?: string) => {
        if (disposed && next !== 'closed') return;
        currentStatus = next;
        options.onStatusChange?.(next, detail);
      };

      const cleanupChannel = () => {
        if (currentChannel) {
          const toRemove = currentChannel;
          currentChannel = null;
          void client.removeChannel(toRemove);
        }
      };

      const scheduleReconnect = (reason: string) => {
        if (disposed) return;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        if (attempts >= maxRetries) {
          emitStatus('error', reason);
          return;
        }
        attempts += 1;
        const delay = baseDelayMs * 2 ** (attempts - 1);
        emitStatus('reconnecting', `Tentative ${attempts}/${maxRetries}`);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (!disposed) {
            openChannel();
          }
        }, delay);
      };

      const openChannel = () => {
        if (disposed) return;
        cleanupChannel();
        const ch = client
          .channel(`sunga-lingua:${recipientId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'message_translations',
              filter: `recipient_id=eq.${recipientId}`,
            },
            (payload) => {
              if (disposed) return;
              const record =
                payload.eventType === 'DELETE'
                  ? (payload.old ?? payload.new)
                  : (payload.new ?? payload.old);
              if (!record || typeof record !== 'object') return;
              if (record.recipient_id && String(record.recipient_id) !== recipientId) {
                return;
              }
              const key = `message_translations:${payload.eventType}:${String(record.message_id ?? '')}:${String(record.target_language ?? '')}:${String(record.created_at ?? '')}:${String(record.translated_body ?? '')}:${payload.commit_timestamp ?? ''}`;
              if (seenKeys.has(key)) return;
              seenKeys.add(key);
              if (seenKeys.size > 500) {
                const oldest = seenKeys.values().next().value;
                if (typeof oldest === 'string') seenKeys.delete(oldest);
              }
              options.onEvent({
                table: 'message_translations',
                eventType: payload.eventType,
                record: record as unknown as SupabaseMessageTranslationRow,
              });
            },
          );

        currentChannel = ch;
        emitStatus('connecting');

        ch.subscribe((status, err) => {
          if (disposed) return;
          if (status === 'SUBSCRIBED') {
            attempts = 0;
            emitStatus('subscribed');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            scheduleReconnect(err?.message || `Statut Realtime : ${status}`);
          } else if (status === 'CLOSED') {
            emitStatus('closed');
          }
        });
      };

      const handle: ChatRealtimeSubscriptionHandle = {
        get isActive() {
          return !disposed && currentStatus === 'subscribed';
        },
        get status() {
          return currentStatus;
        },
        unsubscribe() {
          if (disposed) return;
          disposed = true;
          if (activeCleanupByConversation.get(dedupKey) === handle.unsubscribe) {
            activeCleanupByConversation.delete(dedupKey);
          }
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          cleanupChannel();
          currentStatus = 'closed';
          options.onStatusChange?.('closed');
        },
      };

      activeCleanupByConversation.set(dedupKey, handle.unsubscribe);
      openChannel();

      return handle;
    },
  };
}
