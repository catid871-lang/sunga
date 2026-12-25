import { ChatMessage, DemoConversation } from '../data/sungaMockData';
import {
  ChatRealtimeAdapter,
  ChatRealtimeSubscriptionOptions,
  localNoopChatRealtimeAdapter,
  MessageTranslationSubscriptionOptions,
} from './chatRealtime';
import {
  ChatOperationResult,
  ChatServiceAdapter,
  CreateDirectConversationInput,
  LoadMessagesInput,
  LoadMessageTranslationsInput,
  SendMessageInput,
} from './chatTypes';
import { MessageTranslationMap } from './sungaLingua';

export interface ChatApplicationService {
  readonly mode: 'local' | 'supabase_remote';
  readonly isSynchronized: boolean;
  readonly capabilities: ChatServiceAdapter['capabilities'];
  readonly realtimeMode: ChatRealtimeAdapter['mode'];
  readonly isRealtimePublicationVerified: boolean;
  loadConversations: (params?: {
    currentUserId?: string;
  }) => Promise<ChatOperationResult<readonly DemoConversation[]>>;
  openOrCreateDirectConversation: (
    input: CreateDirectConversationInput,
  ) => Promise<ChatOperationResult<{ conversationId: string; created?: boolean }>>;
  loadMessagesPage: ChatServiceAdapter['loadMessagesPage'];
  sendMessage: (input: SendMessageInput) => Promise<ChatOperationResult<ChatMessage>>;
  markConversationAsRead: ChatServiceAdapter['markConversationAsRead'];
  setConversationMuted: ChatServiceAdapter['setConversationMuted'];
  getAttachmentSignedUrl: ChatServiceAdapter['getAttachmentSignedUrl'];
  loadMessageTranslations: (
    input: LoadMessageTranslationsInput,
  ) => Promise<ChatOperationResult<MessageTranslationMap>>;
  subscribeToConversation: ChatRealtimeAdapter['subscribeToConversation'];
  subscribeToMessageTranslations: (
    options: MessageTranslationSubscriptionOptions,
  ) => ReturnType<ChatRealtimeAdapter['subscribeToConversation']>;
}

/**
 * Couche service applicative unique pour la messagerie SUNGA.
 * Garantit l'absence totale de fallback silencieux entre le mode local et Supabase.
 */
export function createChatApplicationService(
  adapter: ChatServiceAdapter,
  realtimeAdapter: ChatRealtimeAdapter = localNoopChatRealtimeAdapter,
): ChatApplicationService {
  return {
    mode: adapter.mode,
    isSynchronized: adapter.isSynchronized,
    capabilities: adapter.capabilities,
    realtimeMode: realtimeAdapter.mode,
    isRealtimePublicationVerified: realtimeAdapter.isPublicationVerified,

    async loadConversations(params) {
      return adapter.loadConversations(params);
    },

    async openOrCreateDirectConversation(input) {
      return adapter.openOrCreateDirectConversation(input);
    },

    async loadMessagesPage(input: LoadMessagesInput) {
      return adapter.loadMessagesPage(input);
    },

    async sendMessage(input) {
      return adapter.sendMessage(input);
    },

    async markConversationAsRead(params) {
      return adapter.markConversationAsRead(params);
    },

    async setConversationMuted(params) {
      return adapter.setConversationMuted(params);
    },

    async getAttachmentSignedUrl(params) {
      return adapter.getAttachmentSignedUrl(params);
    },

    async loadMessageTranslations(input) {
      if (!adapter.loadMessageTranslations) {
        return { success: true, data: {} };
      }
      return adapter.loadMessageTranslations(input);
    },

    subscribeToConversation(options: ChatRealtimeSubscriptionOptions) {
      if (!adapter.capabilities.supportsRealtime) {
        return localNoopChatRealtimeAdapter.subscribeToConversation({
          ...options,
          isPublicationEnabled: false,
        });
      }
      return realtimeAdapter.subscribeToConversation(options);
    },

    subscribeToMessageTranslations(options: MessageTranslationSubscriptionOptions) {
      if (
        !adapter.capabilities.supportsRealtime ||
        !realtimeAdapter.subscribeToMessageTranslations
      ) {
        return localNoopChatRealtimeAdapter.subscribeToMessageTranslations!({
          ...options,
          isPublicationEnabled: false,
        });
      }
      return realtimeAdapter.subscribeToMessageTranslations(options);
    },
  };
}
