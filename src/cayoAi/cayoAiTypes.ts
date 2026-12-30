export type CayoAiTone =
  | 'professional_friendly'
  | 'formal'
  | 'warm'
  | 'concise';

export type CayoAiLanguage =
  | 'customer_language'
  | 'fr'
  | 'en'
  | 'ln'
  | 'sw'
  | 'kg'
  | 'lua';

export type CayoAiKnowledgeCategory =
  | 'business_info'
  | 'services'
  | 'faq'
  | 'pricing_conditions'
  | 'special_instructions';

export type CayoAiConversationMode = 'auto' | 'enabled' | 'disabled';

export type CayoAiHandoffReason =
  | 'dispute'
  | 'payment'
  | 'complaint'
  | 'urgent'
  | 'unauthorized_commitment'
  | 'manual_request'
  | 'other';

export type CayoAiFeedbackRating = 'helpful' | 'not_helpful';

export type CayoAiRunStatus =
  | 'completed'
  | 'generated'
  | 'handoff'
  | 'failed'
  | 'skipped';

export interface CayoAiProfile {
  providerId: string;
  isActive: boolean;
  agent_name: string;
  tone: CayoAiTone;
  language: CayoAiLanguage;
  customInstructions: string;
  welcomeMessage: string;
  handoffMessage: string;
  updatedAt: string | null;
}

export interface CayoAiSettings {
  providerId: string;
  default_new_conversations: boolean;
  default_new_conversations_since: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CayoAiGroup {
  id: string;
  providerId: string;
  name: string;
  isEnabled: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CayoAiGroupConversationLink {
  id?: string;
  providerId: string;
  groupId: string;
  conversationId: string;
  createdAt: string | null;
}

export interface CayoAiConversationSetting {
  id?: string;
  providerId: string;
  conversationId: string;
  mode: CayoAiConversationMode;
  isEnabled?: boolean;
  excludedFromGroup: boolean;
  humanTakeover: boolean;
  handoffRequired: boolean;
  handoffReason: CayoAiHandoffReason | string | null;
  handoffNote: string | null;
  createdAt?: string | null;
  updatedAt: string | null;
}

export interface CayoAiKnowledgeItem {
  id: string;
  providerId: string;
  category: CayoAiKnowledgeCategory;
  title: string;
  content: string;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CayoAiFeedbackItem {
  id: string;
  providerId: string;
  conversationId: string | null;
  messageId: string | null;
  runId: string | null;
  rating: CayoAiFeedbackRating;
  originalResponse: string | null;
  correctedResponse: string | null;
  explanation: string | null;
  createdAt: string | null;
}

export interface CayoAiRunItem {
  id: string;
  providerId: string;
  conversationId: string | null;
  messageId: string | null;
  status: CayoAiRunStatus | string;
  handoffReason: string | null;
  responseText: string | null;
  errorMessage: string | null;
  createdAt: string | null;
}

export type CayoAiEffectiveStatus =
  | 'active'
  | 'inactive'
  | 'excluded'
  | 'handoff_required'
  | 'manual_takeover';

export type CayoAiStatusSource =
  | 'global_inactive'
  | 'handoff'
  | 'manual_takeover'
  | 'conversation_override'
  | 'conversation_excluded'
  | 'group'
  | 'default_new'
  | 'none';

export interface CayoAiResolvedConversationState {
  effectiveStatus: CayoAiEffectiveStatus;
  isAiActiveForConversation: boolean;
  source: CayoAiStatusSource;
  label: string;
  detail: string;
  groupIds: string[];
  enabledGroupNames: string[];
  excludedFromGroup: boolean;
  humanTakeover: boolean;
  handoffRequired: boolean;
  handoffReason: CayoAiHandoffReason | string | null;
}

export interface CayoAiStatsSummary {
  hasData: boolean;
  responsesGenerated: number | null;
  conversationsHandled: number | null;
  handoffsToProvider: number | null;
  responsesEvaluated: number | null;
  processingFailures: number | null;
}

export interface CayoAiFutureFeature {
  id: string;
  title: string;
  description: string;
  status: 'planned';
  backendStatusLabel: string;
}

export type CayoAiBackendErrorCode =
  | 'unconfigured'
  | 'unauthenticated'
  | 'forbidden_role'
  | 'cross_provider_denied'
  | 'missing_table'
  | 'missing_column'
  | 'rls_denied'
  | 'network_error'
  | 'unknown_error';

export interface CayoAiTableIssue {
  table: string;
  code: CayoAiBackendErrorCode;
  message: string;
  rawCode?: string;
}

export interface CayoAiActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  errorCode?: CayoAiBackendErrorCode;
  rawCode?: string;
}

export interface CayoAiSnapshot {
  profile: CayoAiProfile;
  settings: CayoAiSettings;
  groups: CayoAiGroup[];
  groupLinks: CayoAiGroupConversationLink[];
  conversationSettings: CayoAiConversationSetting[];
  knowledge: CayoAiKnowledgeItem[];
  feedback: CayoAiFeedbackItem[];
  runs: CayoAiRunItem[];
  isRemoteConnected: boolean;
  issues: CayoAiTableIssue[];
  loadedAt: string | null;
}

export interface CayoAiProviderConversationSummary {
  id: string;
  participantName: string;
  lastMessage: string;
  lastTime: string;
  unreadCount: number;
  avatarUrl?: string;
  initials: string;
}

export type CayoAiTabId =
  | 'overview'
  | 'conversations'
  | 'knowledge'
  | 'handoffs'
  | 'feedback'
  | 'stats'
  | 'roadmap';

export interface CayoAiChatIntegration {
  isGlobalActive: boolean;
  agent_name: string;
  isLoading: boolean;
  groups: readonly CayoAiGroup[];
  handoffsCount: number;
  runsByMessageId: Record<string, CayoAiRunItem>;
  feedbackByMessageId: Record<string, CayoAiFeedbackItem>;
  getConversationState: (conversationId: string) => CayoAiResolvedConversationState;
  onOpenControlCenter: (tab?: CayoAiTabId) => void;
  onSetConversationMode: (
    conversationId: string,
    mode: CayoAiConversationMode,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  onSetConversationExcluded: (
    conversationId: string,
    excluded: boolean,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  onTakeOverConversation: (
    conversationId: string,
    takeover: boolean,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  onClearHandoff: (
    conversationId: string,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  onToggleConversationInGroup: (
    groupId: string,
    conversationId: string,
    assigned: boolean,
  ) => Promise<CayoAiActionResult>;
  onSubmitFeedback: (input: {
    conversationId: string | null;
    messageId: string | null;
    runId?: string | null;
    rating: CayoAiFeedbackRating;
    originalResponse?: string | null;
    correctedResponse?: string | null;
    explanation?: string | null;
  }) => Promise<CayoAiActionResult<CayoAiFeedbackItem>>;
}
