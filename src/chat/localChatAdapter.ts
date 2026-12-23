import { ChatMessage, DemoConversation } from '../data/sungaMockData';
import { AsyncStorage } from '../utils/asyncStorage';
import {
  ChatAdapterCapabilities,
  PersistedChatState,
  PersistedDemoConversationOverride,
} from './chatTypes';

export const CHAT_STORAGE_KEY = '@sunga_local_chat_session_v1';

export const LOCAL_CHAT_ADAPTER_CAPABILITIES: ChatAdapterCapabilities = {
  mode: 'local_session',
  supportsRemotePersistence: false,
  supportsDirectConversationRpc: false,
  supportsPagination: false,
  supportsReplies: true,
  supportsReadReceipts: false,
  supportsDeliveryReceipts: false,
  supportsAttachments: true,
  supportsSignedUrls: false,
  supportsMutePersistence: true,
  supportsArchivePersistence: true,
  supportsDeletePersistence: true,
  supportsRealtime: false,
};

function sanitizeAttachmentForStorage(att: NonNullable<ChatMessage['attachments']>[number]) {
  // Ne jamais persister d'URL blob:// temporaire qui deviendrait invalide après rechargement
  const canKeepPreview =
    att.persistedLocally &&
    typeof att.previewUrl === 'string' &&
    att.previewUrl.startsWith('data:');

  return {
    ...att,
    previewUrl: canKeepPreview ? att.previewUrl : undefined,
    persistedLocally: canKeepPreview,
  };
}

function sanitizeMessageForStorage(msg: ChatMessage): ChatMessage {
  if (!msg.attachments || msg.attachments.length === 0) {
    return msg;
  }
  return {
    ...msg,
    attachments: msg.attachments.map(sanitizeAttachmentForStorage),
  };
}

/**
 * Extrait uniquement les données locales créées/modifiées pendant la session,
 * en gardant une séparation stricte vis-à-vis de `DEMO_CONVERSATIONS`.
 */
export function extractPersistedChatState(
  conversations: readonly DemoConversation[],
  demoSeed: readonly DemoConversation[],
): PersistedChatState {
  const demoMap = new Map(demoSeed.map((d) => [d.id, d]));
  const sessionConversations: DemoConversation[] = [];
  const demoOverrides: Record<string, PersistedDemoConversationOverride> = {};

  for (const conv of conversations) {
    // Séparation stricte : ne jamais persister des données distantes Supabase dans localStorage.
    if (conv.dataSource === 'supabase_remote') {
      continue;
    }
    const baseDemo = demoMap.get(conv.id);
    if (!baseDemo) {
      sessionConversations.push({
        ...conv,
        isDemo: false,
        dataSource: 'local_session',
        messages: conv.messages.map(sanitizeMessageForStorage),
      });
      continue;
    }

    const addedMessages = conv.messages
      .slice(baseDemo.messages.length)
      .map(sanitizeMessageForStorage);
    const hasUnreadDiff = conv.unreadCount !== baseDemo.unreadCount;
    const hasArchiveDiff = Boolean(conv.isArchived) !== Boolean(baseDemo.isArchived);
    const hasMuteDiff = Boolean(conv.muted) !== Boolean(baseDemo.muted);
    const hasLastDiff =
      conv.lastMessage !== baseDemo.lastMessage || conv.lastTime !== baseDemo.lastTime;

    if (addedMessages.length > 0 || hasUnreadDiff || hasArchiveDiff || hasMuteDiff || hasLastDiff) {
      demoOverrides[conv.id] = {
        ...(hasUnreadDiff ? { unreadCount: conv.unreadCount } : {}),
        ...(hasArchiveDiff ? { isArchived: Boolean(conv.isArchived) } : {}),
        ...(hasMuteDiff ? { muted: Boolean(conv.muted) } : {}),
        ...(addedMessages.length > 0 ? { addedMessages } : {}),
        ...(hasLastDiff
          ? { lastMessage: conv.lastMessage, lastTime: conv.lastTime }
          : {}),
        ...(conv.updatedAt ? { updatedAt: conv.updatedAt } : {}),
      };
    }
  }

  const activeIds = new Set(conversations.map((c) => c.id));
  for (const baseDemo of demoSeed) {
    if (!activeIds.has(baseDemo.id)) {
      demoOverrides[baseDemo.id] = { isDeleted: true };
    }
  }

  return {
    version: 1,
    sessionConversations,
    demoOverrides,
  };
}

/**
 * Fusionne le jeu de démonstration immuable avec la session locale persistée.
 */
export function mergeChatState(
  demoSeed: readonly DemoConversation[],
  persisted: PersistedChatState | null,
): DemoConversation[] {
  const baseMerged: DemoConversation[] = demoSeed.flatMap((demo) => {
    const override = persisted?.demoOverrides?.[demo.id];
    if (override?.isDeleted) {
      return [];
    }
    const taggedBase: DemoConversation = {
      ...demo,
      isDemo: true,
      dataSource: 'local_demo',
      availabilityKnown: demo.availabilityKnown ?? true,
      isArchived: Boolean(demo.isArchived),
      muted: Boolean(demo.muted),
    };
    if (!override) return [taggedBase];

    const added = Array.isArray(override.addedMessages) ? override.addedMessages : [];
    return [
      {
        ...taggedBase,
        unreadCount:
          typeof override.unreadCount === 'number'
            ? override.unreadCount
            : taggedBase.unreadCount,
        isArchived:
          typeof override.isArchived === 'boolean'
            ? override.isArchived
            : taggedBase.isArchived,
        muted:
          typeof override.muted === 'boolean'
            ? override.muted
            : taggedBase.muted,
        lastMessage:
          typeof override.lastMessage === 'string'
            ? override.lastMessage
            : taggedBase.lastMessage,
        lastTime:
          typeof override.lastTime === 'string'
            ? override.lastTime
            : taggedBase.lastTime,
        updatedAt: override.updatedAt ?? taggedBase.updatedAt,
        messages: [...taggedBase.messages, ...added],
      },
    ];
  });

  const sessionList: DemoConversation[] = Array.isArray(persisted?.sessionConversations)
    ? persisted!.sessionConversations
        .filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            item.dataSource !== 'supabase_remote',
        )
        .map((item) => ({
          ...item,
          isDemo: false,
          dataSource: 'local_session' as const,
          isArchived: Boolean(item.isArchived),
          muted: Boolean(item.muted),
          messages: Array.isArray(item.messages) ? item.messages : [],
        }))
    : [];

  return [...sessionList, ...baseMerged];
}

export const localDemoChatAdapter = {
  async loadConversations(
    demoSeed: readonly DemoConversation[],
  ): Promise<DemoConversation[]> {
    try {
      const raw = await AsyncStorage.getItem(CHAT_STORAGE_KEY);
      if (!raw) {
        return mergeChatState(demoSeed, null);
      }
      const parsed = JSON.parse(raw) as PersistedChatState;
      if (!parsed || parsed.version !== 1) {
        return mergeChatState(demoSeed, null);
      }
      return mergeChatState(demoSeed, parsed);
    } catch {
      return mergeChatState(demoSeed, null);
    }
  },

  async saveConversations(
    conversations: readonly DemoConversation[],
    demoSeed: readonly DemoConversation[],
  ): Promise<{ persisted: boolean; warning?: string }> {
    const payload = extractPersistedChatState(conversations, demoSeed);
    try {
      await AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(payload));
      return { persisted: true };
    } catch {
      // Si localStorage est plein à cause d'une pièce jointe encodée, retirer les aperçus inline lourds et réessayer
      try {
        const compactPayload: PersistedChatState = {
          version: 1,
          sessionConversations: payload.sessionConversations.map((conv) => ({
            ...conv,
            messages: conv.messages.map((m) => ({
              ...m,
              attachments: m.attachments?.map((att) => ({
                ...att,
                previewUrl: undefined,
                persistedLocally: false,
              })),
            })),
          })),
          demoOverrides: Object.fromEntries(
            Object.entries(payload.demoOverrides).map(([k, ov]) => [
              k,
              {
                ...ov,
                addedMessages: ov.addedMessages?.map((m) => ({
                  ...m,
                  attachments: m.attachments?.map((att) => ({
                    ...att,
                    previewUrl: undefined,
                    persistedLocally: false,
                  })),
                })),
              },
            ]),
          ),
        };
        await AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compactPayload));
        return {
          persisted: true,
          warning: 'Historique sauvegardé localement sans certains aperçus de fichiers volumineux.',
        };
      } catch {
        return {
          persisted: false,
          warning: 'Stockage local saturé : certaines modifications restent limitées à la session.',
        };
      }
    }
  },

  async clearSession(): Promise<void> {
    await AsyncStorage.removeItem(CHAT_STORAGE_KEY);
  },
};
