import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthoritativeSpaceRole } from '../spaces/shared/roleAccess';
import {
  computeCayoAiStats,
  createDefaultCayoAiProfile,
  createDefaultCayoAiSettings,
  resolveConversationCayoAiState,
} from './cayoAiRules';
import {
  createCayoAiGroup,
  createCayoAiKnowledgeItem,
  deleteCayoAiGroup,
  deleteCayoAiKnowledgeItem,
  fetchCayoAiSnapshot,
  saveCayoAiProfile,
  saveCayoAiSettings,
  setCayoAiGroupConversations,
  submitCayoAiFeedback,
  toggleConversationInCayoAiGroup,
  updateCayoAiGroup,
  updateCayoAiKnowledgeItem,
  upsertCayoAiConversationSetting,
} from './cayoAiService';
import {
  CayoAiActionResult,
  CayoAiConversationMode,
  CayoAiConversationSetting,
  CayoAiFeedbackItem,
  CayoAiFeedbackRating,
  CayoAiGroup,
  CayoAiGroupConversationLink,
  CayoAiKnowledgeCategory,
  CayoAiKnowledgeItem,
  CayoAiProfile,
  CayoAiResolvedConversationState,
  CayoAiRunItem,
  CayoAiSettings,
  CayoAiStatsSummary,
  CayoAiTableIssue,
} from './cayoAiTypes';

export interface UseCayoAiParams {
  role: AuthoritativeSpaceRole | null;
  authUserId?: string | null;
  isVisitor?: boolean;
}

export interface UseCayoAiReturn {
  profile: CayoAiProfile;
  settings: CayoAiSettings;
  groups: CayoAiGroup[];
  groupLinks: CayoAiGroupConversationLink[];
  conversationSettings: CayoAiConversationSetting[];
  knowledge: CayoAiKnowledgeItem[];
  feedback: CayoAiFeedbackItem[];
  runs: CayoAiRunItem[];
  issues: CayoAiTableIssue[];
  isLoading: boolean;
  isRemoteConnected: boolean;
  stats: CayoAiStatsSummary;
  runsByMessageId: Record<string, CayoAiRunItem>;
  feedbackByMessageId: Record<string, CayoAiFeedbackItem>;
  handoffConversations: CayoAiConversationSetting[];
  getConversationState: (conversationId: string) => CayoAiResolvedConversationState;
  refresh: () => Promise<void>;
  saveProfile: (
    input: Omit<CayoAiProfile, 'providerId' | 'updatedAt'>,
  ) => Promise<CayoAiActionResult<CayoAiProfile>>;
  toggleGlobalActive: (nextActive: boolean) => Promise<CayoAiActionResult<CayoAiProfile>>;
  saveSettings: (defaultNewConversations: boolean) => Promise<CayoAiActionResult<CayoAiSettings>>;
  createGroup: (input: {
    name: string;
    isEnabled: boolean;
  }) => Promise<CayoAiActionResult<CayoAiGroup>>;
  updateGroup: (
    groupId: string,
    patch: { name?: string; isEnabled?: boolean },
  ) => Promise<CayoAiActionResult<CayoAiGroup>>;
  deleteGroup: (groupId: string) => Promise<CayoAiActionResult>;
  replaceGroupConversations: (
    groupId: string,
    conversationIds: readonly string[],
  ) => Promise<CayoAiActionResult>;
  toggleConversationInGroup: (
    groupId: string,
    conversationId: string,
    assigned: boolean,
  ) => Promise<CayoAiActionResult>;
  setConversationMode: (
    conversationId: string,
    mode: CayoAiConversationMode,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  setConversationExcluded: (
    conversationId: string,
    excluded: boolean,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  setConversationTakeover: (
    conversationId: string,
    takeover: boolean,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  clearConversationHandoff: (
    conversationId: string,
  ) => Promise<CayoAiActionResult<CayoAiConversationSetting>>;
  createKnowledge: (input: {
    category: CayoAiKnowledgeCategory;
    title: string;
    content: string;
    isActive: boolean;
  }) => Promise<CayoAiActionResult<CayoAiKnowledgeItem>>;
  updateKnowledge: (
    itemId: string,
    patch: {
      category?: CayoAiKnowledgeCategory;
      title?: string;
      content?: string;
      isActive?: boolean;
    },
  ) => Promise<CayoAiActionResult<CayoAiKnowledgeItem>>;
  deleteKnowledge: (itemId: string) => Promise<CayoAiActionResult>;
  submitFeedback: (input: {
    conversationId: string | null;
    messageId: string | null;
    runId?: string | null;
    rating: CayoAiFeedbackRating;
    originalResponse?: string | null;
    correctedResponse?: string | null;
    explanation?: string | null;
  }) => Promise<CayoAiActionResult<CayoAiFeedbackItem>>;
}

export function useCayoAi({
  role,
  authUserId,
  isVisitor = false,
}: UseCayoAiParams): UseCayoAiReturn {
  const providerId = String(authUserId ?? '').trim();
  const [profile, setProfile] = useState<CayoAiProfile>(() =>
    createDefaultCayoAiProfile(providerId),
  );
  const [settings, setSettings] = useState<CayoAiSettings>(() =>
    createDefaultCayoAiSettings(providerId),
  );
  const [groups, setGroups] = useState<CayoAiGroup[]>([]);
  const [groupLinks, setGroupLinks] = useState<CayoAiGroupConversationLink[]>([]);
  const [conversationSettings, setConversationSettings] = useState<CayoAiConversationSetting[]>([]);
  const [knowledge, setKnowledge] = useState<CayoAiKnowledgeItem[]>([]);
  const [feedback, setFeedback] = useState<CayoAiFeedbackItem[]>([]);
  const [runs, setRuns] = useState<CayoAiRunItem[]>([]);
  const [issues, setIssues] = useState<CayoAiTableIssue[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRemoteConnected, setIsRemoteConnected] = useState<boolean>(false);

  const deps = useMemo(
    () => ({ role, authUserId: providerId || null, isVisitor }),
    [role, providerId, isVisitor],
  );

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const snapshot = await fetchCayoAiSnapshot(deps);
      setProfile(snapshot.profile);
      setSettings(snapshot.settings);
      setGroups(snapshot.groups);
      setGroupLinks(snapshot.groupLinks);
      setConversationSettings(snapshot.conversationSettings);
      setKnowledge(snapshot.knowledge);
      setFeedback(snapshot.feedback);
      setRuns(snapshot.runs);
      setIssues(snapshot.issues);
      setIsRemoteConnected(snapshot.isRemoteConnected);
    } finally {
      setIsLoading(false);
    }
  }, [deps]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsertLocalConvSetting = useCallback(
    (conversationId: string, next: CayoAiConversationSetting) => {
      setConversationSettings((prev) => {
        const exists = prev.some((item) => item.conversationId === conversationId);
        if (exists) {
          return prev.map((item) =>
            item.conversationId === conversationId ? next : item,
          );
        }
        return [...prev, next];
      });
    },
    [],
  );

  const handleSaveProfile = useCallback(
    async (input: Omit<CayoAiProfile, 'providerId' | 'updatedAt'>) => {
      const res = await saveCayoAiProfile(deps, input);
      if (res.ok && res.data) {
        setProfile(res.data);
        setIssues((prev) => prev.filter((i) => i.table !== 'cayo_ai_profiles'));
      }
      return res;
    },
    [deps],
  );

  const handleToggleGlobalActive = useCallback(
    async (nextActive: boolean) => {
      const res = await saveCayoAiProfile(deps, {
        isActive: nextActive,
        agent_name: profile.agent_name,
        tone: profile.tone,
        language: profile.language,
        customInstructions: profile.customInstructions,
        welcomeMessage: profile.welcomeMessage,
        handoffMessage: profile.handoffMessage,
      });
      if (res.ok && res.data) {
        setProfile(res.data);
        setIssues((prev) => prev.filter((i) => i.table !== 'cayo_ai_profiles'));
      }
      return res;
    },
    [deps, profile],
  );

  const handleSaveSettings = useCallback(
    async (defaultNewConversations: boolean) => {
      const nextSince = defaultNewConversations
        ? settings.default_new_conversations
          ? settings.default_new_conversations_since ?? new Date().toISOString()
          : new Date().toISOString()
        : null;
      const res = await saveCayoAiSettings(deps, {
        default_new_conversations: defaultNewConversations,
        default_new_conversations_since: nextSince,
      });
      if (res.ok && res.data) {
        setSettings(res.data);
        setIssues((prev) => prev.filter((i) => i.table !== 'cayo_ai_settings'));
      }
      return res;
    },
    [deps, settings.default_new_conversations, settings.default_new_conversations_since],
  );

  const handleCreateGroup = useCallback(
    async (input: { name: string; isEnabled: boolean }) => {
      const res = await createCayoAiGroup(deps, input);
      if (res.ok && res.data) {
        setGroups((prev) => [...prev, res.data!]);
      }
      return res;
    },
    [deps],
  );

  const handleUpdateGroup = useCallback(
    async (groupId: string, patch: { name?: string; isEnabled?: boolean }) => {
      const res = await updateCayoAiGroup(deps, groupId, patch);
      if (res.ok && res.data) {
        setGroups((prev) => prev.map((g) => (g.id === groupId ? res.data! : g)));
      }
      return res;
    },
    [deps],
  );

  const handleDeleteGroup = useCallback(
    async (groupId: string) => {
      const res = await deleteCayoAiGroup(deps, groupId);
      if (res.ok) {
        setGroups((prev) => prev.filter((g) => g.id !== groupId));
        setGroupLinks((prev) => prev.filter((l) => l.groupId !== groupId));
      }
      return res;
    },
    [deps],
  );

  const handleReplaceGroupConversations = useCallback(
    async (groupId: string, conversationIds: readonly string[]) => {
      const res = await setCayoAiGroupConversations(deps, groupId, conversationIds);
      if (res.ok) {
        const uniqueIds = Array.from(new Set(conversationIds));
        setGroupLinks((prev) => [
          ...prev.filter((l) => l.groupId !== groupId),
          ...uniqueIds.map((conversationId) => ({
            providerId,
            groupId,
            conversationId,
            createdAt: new Date().toISOString(),
          })),
        ]);
      }
      return res;
    },
    [deps, providerId],
  );

  const handleToggleConversationInGroup = useCallback(
    async (groupId: string, conversationId: string, assigned: boolean) => {
      const res = await toggleConversationInCayoAiGroup(
        deps,
        groupId,
        conversationId,
        assigned,
      );
      if (res.ok) {
        setGroupLinks((prev) => {
          const filtered = prev.filter(
            (l) => !(l.groupId === groupId && l.conversationId === conversationId),
          );
          if (!assigned) return filtered;
          return [
            ...filtered,
            {
              providerId,
              groupId,
              conversationId,
              createdAt: new Date().toISOString(),
            },
          ];
        });
      }
      return res;
    },
    [deps, providerId],
  );

  const handleSetConversationMode = useCallback(
    async (conversationId: string, mode: CayoAiConversationMode) => {
      const isEnabled =
        mode === 'enabled' ? true : mode === 'disabled' ? false : undefined;
      const res = await upsertCayoAiConversationSetting(deps, conversationId, {
        mode,
        isEnabled,
        ...(mode === 'enabled' ? { excludedFromGroup: false, humanTakeover: false } : {}),
      });
      if (res.ok && res.data) {
        if (mode === 'auto') {
          setConversationSettings((prev) =>
            prev.filter((item) => item.conversationId !== conversationId),
          );
        } else {
          upsertLocalConvSetting(conversationId, res.data);
        }
      }
      return res;
    },
    [deps, upsertLocalConvSetting],
  );

  const handleSetConversationExcluded = useCallback(
    async (conversationId: string, excluded: boolean) => {
      const res = await upsertCayoAiConversationSetting(deps, conversationId, {
        isEnabled: !excluded,
        mode: excluded ? 'disabled' : 'auto',
        excludedFromGroup: excluded,
      });
      if (res.ok && res.data) {
        upsertLocalConvSetting(conversationId, {
          ...res.data,
          excludedFromGroup: excluded,
        });
      }
      return res;
    },
    [deps, upsertLocalConvSetting],
  );

  const handleSetConversationTakeover = useCallback(
    async (conversationId: string, takeover: boolean) => {
      const res = await upsertCayoAiConversationSetting(deps, conversationId, {
        isEnabled: !takeover,
        mode: takeover ? 'disabled' : 'enabled',
        humanTakeover: takeover,
        ...(takeover
          ? { handoffReason: 'manual_request' }
          : { handoffRequired: false, handoffReason: null }),
      });
      if (res.ok && res.data) {
        upsertLocalConvSetting(conversationId, {
          ...res.data,
          humanTakeover: takeover,
        });
      }
      return res;
    },
    [deps, upsertLocalConvSetting],
  );

  const handleClearConversationHandoff = useCallback(
    async (conversationId: string) => {
      const res = await upsertCayoAiConversationSetting(deps, conversationId, {
        isEnabled: true,
        mode: 'enabled',
        handoffRequired: false,
        handoffReason: null,
        humanTakeover: false,
      });
      if (res.ok && res.data) {
        upsertLocalConvSetting(conversationId, {
          ...res.data,
          handoffRequired: false,
          handoffReason: null,
          humanTakeover: false,
        });
      }
      return res;
    },
    [deps, upsertLocalConvSetting],
  );

  const handleCreateKnowledge = useCallback(
    async (input: {
      category: CayoAiKnowledgeCategory;
      title: string;
      content: string;
      isActive: boolean;
    }) => {
      const res = await createCayoAiKnowledgeItem(deps, input);
      if (res.ok && res.data) {
        setKnowledge((prev) => [res.data!, ...prev]);
      }
      return res;
    },
    [deps],
  );

  const handleUpdateKnowledge = useCallback(
    async (
      itemId: string,
      patch: {
        category?: CayoAiKnowledgeCategory;
        title?: string;
        content?: string;
        isActive?: boolean;
      },
    ) => {
      const res = await updateCayoAiKnowledgeItem(deps, itemId, patch);
      if (res.ok && res.data) {
        setKnowledge((prev) => prev.map((item) => (item.id === itemId ? res.data! : item)));
      }
      return res;
    },
    [deps],
  );

  const handleDeleteKnowledge = useCallback(
    async (itemId: string) => {
      const res = await deleteCayoAiKnowledgeItem(deps, itemId);
      if (res.ok) {
        setKnowledge((prev) => prev.filter((item) => item.id !== itemId));
      }
      return res;
    },
    [deps],
  );

  const handleSubmitFeedback = useCallback(
    async (input: {
      conversationId: string | null;
      messageId: string | null;
      runId?: string | null;
      rating: CayoAiFeedbackRating;
      originalResponse?: string | null;
      correctedResponse?: string | null;
      explanation?: string | null;
    }) => {
      const res = await submitCayoAiFeedback(deps, input);
      if (res.ok && res.data) {
        setFeedback((prev) => [res.data!, ...prev]);
      }
      return res;
    },
    [deps],
  );

  const getConversationState = useCallback(
    (conversationId: string) =>
      resolveConversationCayoAiState({
        conversationId,
        profile,
        settings,
        groups,
        groupLinks,
        conversationSettings,
      }),
    [profile, settings, groups, groupLinks, conversationSettings],
  );

  const runsAvailable = useMemo(
    () => isRemoteConnected && !issues.some((i) => i.table === 'cayo_ai_runs'),
    [isRemoteConnected, issues],
  );

  const stats = useMemo(
    () =>
      computeCayoAiStats({
        runs,
        feedback,
        runsAvailable,
      }),
    [runs, feedback, runsAvailable],
  );

  const runsByMessageId = useMemo(() => {
    const map: Record<string, CayoAiRunItem> = {};
    for (const run of runs) {
      if (run.messageId) {
        map[run.messageId] = run;
      }
    }
    return map;
  }, [runs]);

  const feedbackByMessageId = useMemo(() => {
    const map: Record<string, CayoAiFeedbackItem> = {};
    for (const item of feedback) {
      if (item.messageId && !map[item.messageId]) {
        map[item.messageId] = item;
      }
    }
    return map;
  }, [feedback]);

  const handoffConversations = useMemo(
    () => conversationSettings.filter((c) => c.handoffRequired),
    [conversationSettings],
  );

  return {
    profile,
    settings,
    groups,
    groupLinks,
    conversationSettings,
    knowledge,
    feedback,
    runs,
    issues,
    isLoading,
    isRemoteConnected,
    stats,
    runsByMessageId,
    feedbackByMessageId,
    handoffConversations,
    getConversationState,
    refresh,
    saveProfile: handleSaveProfile,
    toggleGlobalActive: handleToggleGlobalActive,
    saveSettings: handleSaveSettings,
    createGroup: handleCreateGroup,
    updateGroup: handleUpdateGroup,
    deleteGroup: handleDeleteGroup,
    replaceGroupConversations: handleReplaceGroupConversations,
    toggleConversationInGroup: handleToggleConversationInGroup,
    setConversationMode: handleSetConversationMode,
    setConversationExcluded: handleSetConversationExcluded,
    setConversationTakeover: handleSetConversationTakeover,
    clearConversationHandoff: handleClearConversationHandoff,
    createKnowledge: handleCreateKnowledge,
    updateKnowledge: handleUpdateKnowledge,
    deleteKnowledge: handleDeleteKnowledge,
    submitFeedback: handleSubmitFeedback,
  };
}
