export type ChatAttachmentKind = 'image' | 'video' | 'pdf' | 'word' | 'audio' | 'file';

export interface ChatAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  kind: ChatAttachmentKind;
  previewUrl?: string;
  persistedLocally: boolean;
}

export type ChatDeliveryStatus = 'sent_local' | 'read_local';

export type ChatDataSource = 'local_demo' | 'local_session';

export interface PersistedDemoConversationOverride {
  unreadCount?: number;
  isArchived?: boolean;
  isDeleted?: boolean;
  muted?: boolean;
  addedMessages?: readonly import('../data/sungaMockData').ChatMessage[];
  lastMessage?: string;
  lastTime?: string;
  updatedAt?: string;
}

export interface PersistedChatState {
  version: 1;
  sessionConversations: readonly import('../data/sungaMockData').DemoConversation[];
  demoOverrides: Record<string, PersistedDemoConversationOverride>;
}
