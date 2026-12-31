import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileUp,
  FolderPlus,
  Hand,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CAYO_AI_FUTURE_FEATURES,
  CAYO_AI_HANDOFF_REASONS,
  CAYO_AI_KNOWLEDGE_CATEGORIES,
  CAYO_AI_LANGUAGES,
  CAYO_AI_TONES,
  getHandoffReasonLabel,
  getKnowledgeCategoryMeta,
  normalizeCayoAiResponseLanguage,
  normalizeCayoAiTone,
} from '../cayoAiRules';
import {
  CayoAiGroup,
  CayoAiKnowledgeCategory,
  CayoAiKnowledgeItem,
  CayoAiLanguage,
  CayoAiProviderConversationSummary,
  CayoAiTabId,
  CayoAiTone,
} from '../cayoAiTypes';
import { UseCayoAiReturn } from '../useCayoAi';
import { CayoAiFeedbackSheet } from './CayoAiFeedbackSheet';
import { useSungaI18n } from '../../i18n';
import { getCayoAiCopy } from '../../i18n/locales/cayoAi25';
import { getCayoAiCenterExtraCopy } from '../../i18n/locales/cayoAiCenter25';
import { normalizeUserFacingError } from '../../i18n/errorNormalizer';

export interface CayoAiControlCenterProps {
  cayoAi: UseCayoAiReturn;
  conversations: readonly CayoAiProviderConversationSummary[];
  initialTab?: CayoAiTabId;
  onBack: () => void;
  onOpenConversation: (conversationId: string) => void;
}

export const CayoAiControlCenter: React.FC<CayoAiControlCenterProps> = ({
  cayoAi,
  conversations,
  initialTab = 'overview',
  onBack,
  onOpenConversation,
}) => {
  const { language: appLanguage, formatDate } = useSungaI18n();
  const cayoCopy = getCayoAiCopy(appLanguage);
  const cx = getCayoAiCenterExtraCopy(appLanguage);
  const TABS: ReadonlyArray<{ id: CayoAiTabId; label: string }> = [
    { id: 'overview', label: cx.tabAssistant },
    { id: 'conversations', label: cayoCopy.tabConversations },
    { id: 'knowledge', label: cayoCopy.tabKnowledge },
    { id: 'handoffs', label: cx.tabHandoffs },
    { id: 'feedback', label: cayoCopy.tabFeedback },
    { id: 'stats', label: cx.tabStats },
    { id: 'roadmap', label: cx.tabRoadmap },
  ];
  const getToneLabel = (id: CayoAiTone, fallback: string) => {
    if (id === 'professional_friendly') return cayoCopy.toneProfessionalFriendly;
    if (id === 'formal') return cayoCopy.toneFormal;
    if (id === 'warm') return cayoCopy.toneWarm;
    if (id === 'concise') return cayoCopy.toneConcise;
    return fallback;
  };
  const safeErr = (err?: string | null, fallback?: string) =>
    err
      ? normalizeUserFacingError(err, { language: appLanguage }).message
      : (fallback ?? cayoCopy.actionUnavailable);
  const [activeTab, setActiveTab] = useState<CayoAiTabId>(initialTab);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Form state — profile (`public.cayo_ai_profiles`)
  const [agentName, setAgentName] = useState(cayoAi.profile.agent_name);
  const [tone, setTone] = useState<CayoAiTone>(() =>
    normalizeCayoAiTone(cayoAi.profile.tone),
  );
  const [language, setLanguage] = useState<CayoAiLanguage>(() =>
    normalizeCayoAiResponseLanguage(cayoAi.profile.language),
  );
  const [customInstructions, setCustomInstructions] = useState(
    cayoAi.profile.customInstructions,
  );
  const [welcomeMessage, setWelcomeMessage] = useState(cayoAi.profile.welcomeMessage);
  const [handoffMessage, setHandoffMessage] = useState(cayoAi.profile.handoffMessage);

  // Groups CRUD modals
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CayoAiGroup | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupEnabledDraft, setGroupEnabledDraft] = useState(true);
  const [assigningGroup, setAssigningGroup] = useState<CayoAiGroup | null>(null);
  const [selectedConvIdsForGroup, setSelectedConvIdsForGroup] = useState<string[]>([]);

  // Knowledge CRUD modal
  const [selectedKnowledgeFilter, setSelectedKnowledgeFilter] = useState<
    CayoAiKnowledgeCategory | 'all'
  >('all');
  const [showKnowledgeModal, setShowKnowledgeModal] = useState(false);
  const [editingKnowledge, setEditingKnowledge] = useState<CayoAiKnowledgeItem | null>(null);
  const [knowledgeCategory, setKnowledgeCategory] =
    useState<CayoAiKnowledgeCategory>('business_info');
  const [knowledgeTitle, setKnowledgeTitle] = useState('');
  const [knowledgeContent, setKnowledgeContent] = useState('');
  const [knowledgeActive, setKnowledgeActive] = useState(true);

  // Feedback modal
  const [feedbackTarget, setFeedbackTarget] = useState<{
    conversationId: string | null;
    messageId: string | null;
    runId: string | null;
    originalResponse: string;
    initialRating: 'helpful' | 'not_helpful';
  } | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setAgentName(cayoAi.profile.agent_name);
    setTone(normalizeCayoAiTone(cayoAi.profile.tone));
    setLanguage(normalizeCayoAiResponseLanguage(cayoAi.profile.language));
    setCustomInstructions(cayoAi.profile.customInstructions);
    setWelcomeMessage(cayoAi.profile.welcomeMessage);
    setHandoffMessage(cayoAi.profile.handoffMessage);
  }, [
    cayoAi.profile.agent_name,
    cayoAi.profile.tone,
    cayoAi.profile.language,
    cayoAi.profile.customInstructions,
    cayoAi.profile.welcomeMessage,
    cayoAi.profile.handoffMessage,
  ]);

  const showBanner = (toneType: 'ok' | 'err', text: string) => {
    setFeedbackBanner({ tone: toneType, text });
  };

  const conversationMap = useMemo(
    () => new Map(conversations.map((c) => [c.id, c])),
    [conversations],
  );

  const filteredKnowledge = useMemo(() => {
    if (selectedKnowledgeFilter === 'all') return cayoAi.knowledge;
    return cayoAi.knowledge.filter((item) => item.category === selectedKnowledgeFilter);
  }, [cayoAi.knowledge, selectedKnowledgeFilter]);

  const handleToggleGlobal = async () => {
    setBusyKey('global-toggle');
    setFeedbackBanner(null);
    const next = !cayoAi.profile.isActive;
    const res = await cayoAi.toggleGlobalActive(next);
    setBusyKey(null);
    if (res.ok) {
      showBanner('ok', next ? cayoCopy.enabledGlobal : cayoCopy.disabledGlobal);
    } else {
      showBanner('err', safeErr(res.error));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save-profile');
    setFeedbackBanner(null);
    const res = await cayoAi.saveProfile({
      isActive: cayoAi.profile.isActive,
      agent_name: agentName,
      tone,
      language,
      customInstructions,
      welcomeMessage,
      handoffMessage,
    });
    setBusyKey(null);
    if (res.ok) {
      showBanner('ok', cayoCopy.saved);
    } else {
      showBanner('err', safeErr(res.error));
    }
  };

  const openCreateGroupModal = () => {
    setEditingGroup(null);
    setGroupNameDraft('');
    setGroupEnabledDraft(true);
    setShowGroupModal(true);
  };

  const openRenameGroupModal = (group: CayoAiGroup) => {
    setEditingGroup(group);
    setGroupNameDraft(group.name);
    setGroupEnabledDraft(group.isEnabled);
    setShowGroupModal(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save-group');
    const res = editingGroup
      ? await cayoAi.updateGroup(editingGroup.id, {
          name: groupNameDraft,
          isEnabled: groupEnabledDraft,
        })
      : await cayoAi.createGroup({
          name: groupNameDraft,
          isEnabled: groupEnabledDraft,
        });
    setBusyKey(null);
    if (res.ok) {
      setShowGroupModal(false);
      showBanner(
        'ok',
        editingGroup ? cx.groupUpdated : cx.groupCreated,
      );
    } else {
      showBanner('err', safeErr(res.error));
    }
  };

  const openAssignConversations = (group: CayoAiGroup) => {
    setAssigningGroup(group);
    const currentIds = cayoAi.groupLinks
      .filter((l) => l.groupId === group.id)
      .map((l) => l.conversationId);
    setSelectedConvIdsForGroup(currentIds);
  };

  const handleSaveGroupAssignments = async () => {
    if (!assigningGroup) return;
    setBusyKey('save-group-links');
    const res = await cayoAi.replaceGroupConversations(
      assigningGroup.id,
      selectedConvIdsForGroup,
    );
    setBusyKey(null);
    if (res.ok) {
      setAssigningGroup(null);
      showBanner('ok', cx.groupAssignedTpl.replace('{name}', assigningGroup.name));
    } else {
      showBanner('err', safeErr(res.error));
    }
  };

  const openCreateKnowledge = () => {
    setEditingKnowledge(null);
    setKnowledgeCategory(
      selectedKnowledgeFilter === 'all' ? 'business_info' : selectedKnowledgeFilter,
    );
    setKnowledgeTitle('');
    setKnowledgeContent('');
    setKnowledgeActive(true);
    setShowKnowledgeModal(true);
  };

  const openEditKnowledge = (item: CayoAiKnowledgeItem) => {
    setEditingKnowledge(item);
    setKnowledgeCategory(item.category);
    setKnowledgeTitle(item.title);
    setKnowledgeContent(item.content);
    setKnowledgeActive(item.isActive);
    setShowKnowledgeModal(true);
  };

  const handleSaveKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('save-knowledge');
    const res = editingKnowledge
      ? await cayoAi.updateKnowledge(editingKnowledge.id, {
          category: knowledgeCategory,
          title: knowledgeTitle,
          content: knowledgeContent,
          isActive: knowledgeActive,
        })
      : await cayoAi.createKnowledge({
          category: knowledgeCategory,
          title: knowledgeTitle,
          content: knowledgeContent,
          isActive: knowledgeActive,
        });
    setBusyKey(null);
    if (res.ok) {
      setShowKnowledgeModal(false);
      showBanner(
        'ok',
        editingKnowledge ? cx.knowledgeUpdated : cx.knowledgeAdded,
      );
    } else {
      showBanner('err', safeErr(res.error));
    }
  };

  const handoffCount = cayoAi.handoffConversations.length;
  const activeIssuesCount = cayoAi.issues.length;
  const selectedKnowledgeMeta = getKnowledgeCategoryMeta(knowledgeCategory);

  return (
    <div
      className="mx-auto w-full max-w-4xl pb-12 font-['Inter',sans-serif] text-[#151515] dark:text-[#FFFFFF]"
      data-testid="cayo-ai-control-center"
    >
      {/* En-tête minimaliste */}
      <header className="flex items-center justify-between gap-3 pt-0.5 pb-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label={cayoCopy.closeControls}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] text-[#151515] transition-colors hover:bg-[#EAEAE6] dark:bg-[#232321] dark:text-[#FFFFFF] dark:hover:bg-[#2E2E2B]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-['Manrope',sans-serif] text-[1.375rem] font-extrabold leading-tight tracking-[-0.025em]">
              {cayoCopy.controlCenterTitle}
            </h1>
            <p className="truncate text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
              {cayoCopy.controlCenterSubtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            data-testid="cayo-ai-status-pill"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.75rem] font-semibold ${
              cayoAi.profile.isActive
                ? 'bg-[#FFF4EB] text-[#D96500] dark:bg-[#2D2014] dark:text-[#FF9E44]'
                : 'bg-[#F3F3F0] text-[#5E5E5B] dark:bg-[#242422] dark:text-[#B8B8B3]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                cayoAi.profile.isActive ? 'bg-[#FF7A00]' : 'bg-[#9E9E99]'
              }`}
              aria-hidden="true"
            />
            <span>{cayoAi.profile.isActive ? cayoCopy.active : cayoCopy.inactive}</span>
          </span>

          <button
            type="button"
            onClick={() => void cayoAi.refresh()}
            disabled={cayoAi.isLoading}
            aria-label={cayoCopy.retry}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#5E5E5B] transition-colors hover:bg-[#F5F5F3] hover:text-[#151515] disabled:opacity-50 dark:text-[#B5B5B0] dark:hover:bg-[#252523]"
          >
            <RefreshCw
              className={`h-4 w-4 ${cayoAi.isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      {/* Navigation par onglets soulignés — pas de surcharge visuelle */}
      <nav
        aria-label={cx.sectionsAria}
        className="flex items-center gap-5 overflow-x-auto border-b border-[#ECECE9] pb-px [scrollbar-width:none] dark:border-[#292927]"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`cayo-ai-tab-${tab.id}`}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedbackBanner(null);
              }}
              className={`relative inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-0.5 text-[0.875rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
                isActive
                  ? 'font-semibold text-[#151515] dark:text-[#FFFFFF]'
                  : 'font-medium text-[#73736F] hover:text-[#151515] dark:text-[#9E9E99] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'handoffs' && handoffCount > 0 ? (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[10px] font-bold leading-none text-[#FFFFFF]">
                  {handoffCount}
                </span>
              ) : null}
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#FF7A00]"
                />
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* État backend honnête si table manquante / non configuré / RLS */}
      {activeIssuesCount > 0 ? (
        <div
          role="status"
          data-testid="cayo-ai-backend-notice"
          className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#FFF7F0] px-4 py-3 text-[0.8125rem] leading-relaxed text-[#7A3B00] dark:bg-[#241B13] dark:text-[#FFBF85]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">
              {cayoCopy.historyError}
            </p>
            <p className="text-[0.75rem] opacity-90">
              {Array.from(
                new Set(
                  cayoAi.issues.map((i) =>
                    normalizeUserFacingError(i.message, { language: appLanguage }).message,
                  ),
                ),
              )
                .slice(0, 2)
                .join(' · ')}
            </p>
          </div>
        </div>
      ) : null}

      {feedbackBanner ? (
        <div
          role="status"
          className={`mt-4 flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-[0.8125rem] font-medium ${
            feedbackBanner.tone === 'ok'
              ? 'bg-[#FFF4EB] text-[#C95C00] dark:bg-[#2A1E13] dark:text-[#FFA44F]'
              : 'bg-[#FDECEC] text-[#B42318] dark:bg-[#2F1A1A] dark:text-[#F87171]'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label={cx.dismissMessage}
            className="cursor-pointer rounded-full p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Contenu par onglet */}
      <div className="mt-6">
        {/* 1. ASSISTANT / PROFIL */}
        {activeTab === 'overview' ? (
          <div className="space-y-8">
            {/* Activation globale */}
            <div className="flex items-center justify-between gap-4 border-b border-[#ECECE9] pb-6 dark:border-[#292927]">
              <div className="min-w-0">
                <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold tracking-[-0.015em]">
                  {cayoAi.profile.agent_name || 'Cayo AI'}
                </h2>
                <p className="mt-1 text-[0.875rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cayoAi.profile.isActive ? cayoCopy.enabledGlobal : cayoCopy.disabledGlobal}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cayoAi.profile.isActive}
                aria-label={cayoCopy.controlCenterTitle}
                data-testid="cayo-ai-global-toggle"
                disabled={busyKey === 'global-toggle'}
                onClick={() => void handleToggleGlobal()}
                className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] disabled:opacity-60 ${
                  cayoAi.profile.isActive ? 'bg-[#FF7A00]' : 'bg-[#D6D6D1] dark:bg-[#3A3A36]'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-[#FFFFFF] shadow-sm transition-transform ${
                    cayoAi.profile.isActive ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Formulaire profil (cayo_ai_profiles) */}
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-6">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cayo-name"
                    className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    {cayoCopy.agentNameLabel}
                  </label>
                  <input
                    id="cayo-name"
                    name="agent_name"
                    type="text"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="Cayo AI"
                    className="min-h-[46px] w-full rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#1E1E1C]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="cayo-language"
                    className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    {cayoCopy.languageLabel}
                  </label>
                  <select
                    id="cayo-language"
                    value={language}
                    onChange={(e) =>
                      setLanguage(normalizeCayoAiResponseLanguage(e.target.value))
                    }
                    className="min-h-[46px] w-full rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#1E1E1C]"
                  >
                    {CAYO_AI_LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.id === 'customer_language' ? cayoCopy.langCustomer : lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {cayoCopy.toneLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  {CAYO_AI_TONES.map((option) => {
                    const active = tone === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setTone(option.id)}
                        className={`min-h-[38px] cursor-pointer rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors ${
                          active
                            ? 'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FF7A00] dark:bg-[#FF7A00]'
                            : 'border-[#E6E6E2] bg-[#FFFFFF] text-[#4A4A47] hover:border-[#FF7A00] dark:border-[#32322F] dark:bg-[#1C1C1B] dark:text-[#C8C8C4]'
                        }`}
                      >
                        {getToneLabel(option.id, option.label)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cayo-instructions"
                  className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                >
                  {cayoCopy.instructionsLabel}
                </label>
                <textarea
                  id="cayo-instructions"
                  rows={4}
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder={cayoCopy.instructionsLabel}
                  className="w-full resize-y rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-3 text-[0.875rem] leading-relaxed focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#1E1E1C]"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cayo-welcome"
                    className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    {cayoCopy.greetingLabel}
                  </label>
                  <textarea
                    id="cayo-welcome"
                    rows={3}
                    value={welcomeMessage}
                    onChange={(e) => setWelcomeMessage(e.target.value)}
                    placeholder={cayoCopy.greetingLabel}
                    className="w-full resize-none rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-2.5 text-[0.875rem] leading-relaxed focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#1E1E1C]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="cayo-handoff"
                    className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    {cayoCopy.handoffLabel}
                  </label>
                  <textarea
                    id="cayo-handoff"
                    rows={3}
                    value={handoffMessage}
                    onChange={(e) => setHandoffMessage(e.target.value)}
                    placeholder={cayoCopy.handoffLabel}
                    className="w-full resize-none rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-2.5 text-[0.875rem] leading-relaxed focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#1E1E1C]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-[0.75rem] text-[#7A7A76] dark:text-[#969692]">
                  {cayoAi.profile.updatedAt
                    ? formatDate(cayoAi.profile.updatedAt)
                    : cayoCopy.inactive}
                </span>
                <button
                  type="submit"
                  disabled={busyKey === 'save-profile'}
                  className="inline-flex min-h-[46px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-6 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:opacity-60"
                >
                  {busyKey === 'save-profile' ? cayoCopy.saving : cayoCopy.saveProfile}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* 2. CONVERSATIONS & GROUPES */}
        {activeTab === 'conversations' ? (
          <div className="space-y-8">
            {/* Activation par défaut pour les nouvelles conversations (`cayo_ai_settings`) */}
            <div className="flex items-center justify-between gap-4 border-b border-[#ECECE9] pb-5 dark:border-[#292927]">
              <div className="min-w-0">
                <h2 className="font-['Manrope',sans-serif] text-[1rem] font-bold">
                  {cayoCopy.defaultNewConvsTitle}
                </h2>
                <p className="mt-0.5 text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cayoCopy.defaultNewConvsDesc}
                </p>
                {cayoAi.settings.default_new_conversations &&
                cayoAi.settings.default_new_conversations_since ? (
                  <p className="mt-1 text-[0.75rem] text-[#7A7A76] dark:text-[#969692]">
                    {formatDate(cayoAi.settings.default_new_conversations_since)}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cayoAi.settings.default_new_conversations}
                aria-label={cayoCopy.defaultNewConvsTitle}
                data-testid="cayo-ai-default-new-toggle"
                onClick={() => {
                  const next = !cayoAi.settings.default_new_conversations;
                  void cayoAi.saveSettings(next).then((res) => {
                    showBanner(
                      res.ok ? 'ok' : 'err',
                      res.ok
                        ? next
                          ? cayoCopy.enabledGlobal
                          : cayoCopy.disabledGlobal
                        : safeErr(res.error),
                    );
                  });
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  cayoAi.settings.default_new_conversations
                    ? 'bg-[#FF7A00]'
                    : 'bg-[#D6D6D1] dark:bg-[#3A3A36]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#FFFFFF] shadow-sm transition-transform ${
                    cayoAi.settings.default_new_conversations ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Groupes (`cayo_ai_groups` + `cayo_ai_group_conversations`) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Manrope',sans-serif] text-[1rem] font-bold">
                    {cx.groupsTitle}
                  </h2>
                  <p className="text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                    {cx.groupsSubtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateGroupModal}
                  data-testid="cayo-ai-create-group-btn"
                  className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#151515] px-4 text-[0.8125rem] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2A2A28] dark:bg-[#FF7A00] dark:hover:bg-[#E86E00]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{cx.newBtn}</span>
                </button>
              </div>

              {cayoAi.groups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DFDFDA] px-4 py-6 text-center text-[0.875rem] text-[#6E6E6A] dark:border-[#32322F] dark:text-[#A3A3A0]">
                  {cx.noGroupsYet}
                </div>
              ) : (
                <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                  {cayoAi.groups.map((group) => {
                    const count = cayoAi.groupLinks.filter(
                      (l) => l.groupId === group.id,
                    ).length;
                    return (
                      <li
                        key={group.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.9375rem] font-semibold">
                            {group.name}
                          </p>
                          <p className="text-[0.75rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                            {count} {count <= 1 ? cx.convSingular : cx.convPlural} ·{' '}
                            {group.isEnabled ? cx.groupAiOn : cx.groupAiOff}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAssignConversations(group)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full bg-[#F5F5F3] px-3 text-[0.75rem] font-semibold text-[#151515] hover:bg-[#EAEAE6] dark:bg-[#242422] dark:text-[#FFFFFF]"
                          >
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{cx.discussionsBtn}</span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={group.isEnabled}
                            aria-label={cx.toggleGroupAria.replace('{name}', group.name)}
                            onClick={() =>
                              void cayoAi
                                .updateGroup(group.id, { isEnabled: !group.isEnabled })
                                .then((res) => {
                                  if (!res.ok) {
                                    showBanner('err', safeErr(res.error));
                                  }
                                })
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              group.isEnabled
                                ? 'bg-[#FF7A00]'
                                : 'bg-[#D6D6D1] dark:bg-[#3A3A36]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-[#FFFFFF] transition-transform ${
                                group.isEnabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => openRenameGroupModal(group)}
                            aria-label={cx.renameAria.replace('{name}', group.name)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6E6E6A] hover:bg-[#F5F5F3] hover:text-[#151515] dark:hover:bg-[#262624]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void cayoAi.deleteGroup(group.id).then((res) => {
                                showBanner(
                                  res.ok ? 'ok' : 'err',
                                  res.ok ? cx.groupDeleted : safeErr(res.error),
                                );
                              })
                            }
                            aria-label={cx.deleteAria.replace('{name}', group.name)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6E6E6A] hover:bg-[#FDECEC] hover:text-[#B42318] dark:hover:bg-[#2F1A1A]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Priorité & contrôle individuel (`cayo_ai_conversation_settings`) */}
            <section className="space-y-3">
              <div>
                <h2 className="font-['Manrope',sans-serif] text-[1rem] font-bold">
                  {cx.individualTitle}
                </h2>
                <p className="text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cx.individualPriority}
                </p>
              </div>

              {conversations.length === 0 ? (
                <p className="py-6 text-center text-[0.875rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cx.noActiveConversations}
                </p>
              ) : (
                <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                  {conversations.map((conv) => {
                    const st = cayoAi.getConversationState(conv.id);
                    const convSetting = cayoAi.conversationSettings.find(
                      (item) => item.conversationId === conv.id,
                    );
                    const hasExplicitEnable =
                      convSetting?.mode === 'enabled' || convSetting?.isEnabled === true;
                    const hasExplicitDisable =
                      convSetting?.mode === 'disabled' || convSetting?.isEnabled === false;
                    const isIndividuallyEnabled = hasExplicitEnable
                      ? true
                      : hasExplicitDisable
                        ? false
                        : st.isAiActiveForConversation;
                    const nextMode = isIndividuallyEnabled ? 'disabled' : 'enabled';
                    return (
                      <li
                        key={conv.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenConversation(conv.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#151515] text-[0.8125rem] font-bold text-[#FFFFFF] dark:bg-[#2A2A27]">
                            {conv.avatarUrl ? (
                              <img
                                src={conv.avatarUrl}
                                alt={conv.participantName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              conv.initials
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[0.9375rem] font-semibold">
                                {conv.participantName}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  st.effectiveStatus === 'active'
                                    ? 'bg-[#FFF4EB] text-[#D96500] dark:bg-[#2A1E13] dark:text-[#FFA24C]'
                                    : st.effectiveStatus === 'handoff_required'
                                      ? 'bg-[#FF7A00] text-[#FFFFFF]'
                                      : 'bg-[#F3F3F0] text-[#5E5E5B] dark:bg-[#242422] dark:text-[#B8B8B3]'
                                }`}
                              >
                                {st.label}
                              </span>
                            </span>
                            <span className="block truncate text-[0.75rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                              {st.detail}
                            </span>
                          </span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void cayoAi
                                .setConversationMode(conv.id, nextMode)
                                .then((res) => {
                                  if (!res.ok) {
                                    showBanner('err', safeErr(res.error));
                                  } else {
                                    showBanner(
                                      'ok',
                                      nextMode === 'enabled'
                                        ? cayoCopy.enabledToast
                                        : cayoCopy.disabledToast,
                                    );
                                  }
                                })
                            }
                            className="min-h-[34px] cursor-pointer rounded-full border border-[#E6E6E2] px-3 text-[0.75rem] font-semibold hover:border-[#FF7A00] hover:text-[#FF7A00] dark:border-[#32322F]"
                          >
                            {isIndividuallyEnabled ? cx.disableBtn : cx.enableBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void cayoAi
                                .setConversationExcluded(conv.id, !st.excludedFromGroup)
                                .then((res) => {
                                  if (!res.ok) {
                                    showBanner('err', safeErr(res.error));
                                  }
                                })
                            }
                            className={`min-h-[34px] cursor-pointer rounded-full px-3 text-[0.75rem] font-semibold ${
                              st.excludedFromGroup
                                ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00]'
                                : 'bg-[#F5F5F3] text-[#4A4A47] dark:bg-[#242422] dark:text-[#C8C8C4]'
                            }`}
                          >
                            {st.excludedFromGroup ? cx.excludedBtn : cx.excludeBtn}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}

        {/* 3. BASE DE CONNAISSANCES (`public.cayo_ai_knowledge`) */}
        {activeTab === 'knowledge' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold">
                  {cx.knowledgeTitle}
                </h2>
                <p className="text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cx.knowledgeSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateKnowledge}
                data-testid="cayo-ai-add-knowledge-btn"
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{cayoCopy.add}</span>
              </button>
            </div>

            {/* Filtres de catégories */}
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              <button
                type="button"
                onClick={() => setSelectedKnowledgeFilter('all')}
                className={`min-h-[36px] shrink-0 cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors ${
                  selectedKnowledgeFilter === 'all'
                    ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00]'
                    : 'bg-[#F5F5F3] text-[#4A4A47] dark:bg-[#242422] dark:text-[#C8C8C4]'
                }`}
              >
                {cx.allCountTpl.replace('{count}', String(cayoAi.knowledge.length))}
              </button>
              {CAYO_AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedKnowledgeFilter(cat.id)}
                  className={`min-h-[36px] shrink-0 cursor-pointer rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors ${
                    selectedKnowledgeFilter === cat.id
                      ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00]'
                      : 'bg-[#F5F5F3] text-[#4A4A47] dark:bg-[#242422] dark:text-[#C8C8C4]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Mention explicite : pas d'import PDF / image actif */}
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#F7F7F5] px-4 py-3 text-[0.8125rem] text-[#5E5E5B] dark:bg-[#20201E] dark:text-[#B8B8B3]">
              <FileUp className="mt-0.5 h-4 w-4 shrink-0 text-[#7A7A76]" aria-hidden="true" />
              <p>
                {cx.manualImportNote}
              </p>
            </div>

            {filteredKnowledge.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DFDFDA] px-4 py-10 text-center text-[0.875rem] text-[#6E6E6A] dark:border-[#32322F] dark:text-[#A3A3A0]">
                <BookOpen className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
                <p>{cx.noKnowledgeInCategory}</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                {filteredKnowledge.map((item) => {
                  const catMeta = getKnowledgeCategoryMeta(item.category);
                  return (
                    <li key={item.id} className="space-y-2 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.05em] text-[#FF7A00]">
                              {catMeta.label}
                            </span>
                            {!item.isActive ? (
                              <span className="text-[0.6875rem] font-medium text-[#7A7A76]">
                                {cx.deactivatedTag}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-0.5 font-['Manrope',sans-serif] text-[0.9375rem] font-bold">
                            {item.title}
                          </h3>
                          <p className="mt-1 whitespace-pre-wrap text-[0.875rem] leading-relaxed text-[#5E5E5B] dark:text-[#B8B8B3]">
                            {item.content}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditKnowledge(item)}
                            aria-label={`${cayoCopy.edit} ${item.title}`}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6E6E6A] hover:bg-[#F5F5F3] hover:text-[#151515] dark:hover:bg-[#262624]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void cayoAi.deleteKnowledge(item.id).then((res) => {
                                showBanner(
                                  res.ok ? 'ok' : 'err',
                                  res.ok ? cx.knowledgeDeleted : safeErr(res.error),
                                );
                              })
                            }
                            aria-label={cx.deleteAria.replace('{name}', item.title)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6E6E6A] hover:bg-[#FDECEC] hover:text-[#B42318] dark:hover:bg-[#2F1A1A]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {/* 4. TRANSFERTS HUMAINS */}
        {activeTab === 'handoffs' ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold">
                {cx.handoffsTitle}
              </h2>
              <p className="mt-1 text-[0.875rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                {cx.handoffsSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {CAYO_AI_HANDOFF_REASONS.filter((r) => r.id !== 'manual_request' && r.id !== 'other').map((reason) => (
                <span
                  key={reason.id}
                  className="rounded-full bg-[#F5F5F3] px-3 py-1 text-[0.75rem] font-medium text-[#4A4A47] dark:bg-[#232321] dark:text-[#C8C8C4]"
                >
                  {reason.label}
                </span>
              ))}
            </div>

            {cayoAi.handoffConversations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DFDFDA] px-4 py-10 text-center text-[0.875rem] text-[#6E6E6A] dark:border-[#32322F] dark:text-[#A3A3A0]">
                <Hand className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
                <p>{cx.noHandoffs}</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                {cayoAi.handoffConversations.map((item) => {
                  const conv = conversationMap.get(item.conversationId);
                  return (
                    <li
                      key={item.conversationId}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <AlertTriangle
                            className="h-4 w-4 shrink-0 text-[#FF7A00]"
                            aria-hidden="true"
                          />
                          <p className="truncate font-['Manrope',sans-serif] text-[0.9375rem] font-bold">
                            {conv?.participantName ?? cx.conversationFallbackTpl.replace('{id}', item.conversationId.slice(0, 8))}
                          </p>
                          <span className="rounded-full bg-[#FFF4EB] px-2.5 py-0.5 text-[0.6875rem] font-semibold text-[#D96500] dark:bg-[#2A1E13] dark:text-[#FFA24C]">
                            {getHandoffReasonLabel(item.handoffReason)}
                          </span>
                        </div>
                        {item.handoffNote ? (
                          <p className="text-[0.8125rem] text-[#5E5E5B] dark:text-[#B8B8B3]">
                            {item.handoffNote}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenConversation(item.conversationId)}
                          className="min-h-[38px] cursor-pointer rounded-full bg-[#151515] px-4 text-[0.8125rem] font-semibold text-[#FFFFFF] hover:bg-[#2A2A28] dark:bg-[#FF7A00]"
                        >
                          {cx.openBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void cayoAi
                              .clearConversationHandoff(item.conversationId)
                              .then((res) => {
                                showBanner(
                                  res.ok ? 'ok' : 'err',
                                  res.ok ? cx.handoffResolved : safeErr(res.error),
                                );
                              })
                          }
                          className="min-h-[38px] cursor-pointer rounded-full border border-[#E6E6E2] px-3.5 text-[0.8125rem] font-semibold text-[#4A4A47] hover:border-[#FF7A00] dark:border-[#32322F] dark:text-[#C8C8C4]"
                        >
                          {cx.resolveBtn}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {/* 5. ÉVALUATIONS */}
        {activeTab === 'feedback' ? (
          <div className="space-y-8">
            <section className="space-y-3">
              <div>
                <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold">
                  {cx.feedbackSectionTitle}
                </h2>
                <p className="text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  {cx.feedbackSectionSubtitle}
                </p>
              </div>

              {cayoAi.runs.filter((r) => Boolean(r.responseText)).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DFDFDA] px-4 py-8 text-center text-[0.875rem] text-[#6E6E6A] dark:border-[#32322F] dark:text-[#A3A3A0]">
                  {cx.noGeneratedReplies}
                </div>
              ) : (
                <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                  {cayoAi.runs
                    .filter((r) => Boolean(r.responseText))
                    .slice(0, 15)
                    .map((run) => {
                      const existingFb = run.messageId
                        ? cayoAi.feedbackByMessageId[run.messageId]
                        : undefined;
                      return (
                        <li key={run.id} className="space-y-2 py-4">
                          <p className="whitespace-pre-wrap text-[0.875rem] leading-relaxed">
                            {run.responseText}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[0.75rem] text-[#7A7A76]">
                              {run.createdAt
                                ? formatDate(run.createdAt)
                                : cx.recentRun}
                            </span>
                            <div className="flex items-center gap-2">
                              {existingFb ? (
                                <span className="text-[0.75rem] font-semibold text-[#D96500]">
                                  {existingFb.rating === 'helpful' ? cx.ratedHelpful : cx.ratedNeedsFix}
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  setFeedbackTarget({
                                    conversationId: run.conversationId,
                                    messageId: run.messageId,
                                    runId: run.id,
                                    originalResponse: run.responseText ?? '',
                                    initialRating: 'helpful',
                                  })
                                }
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-[#F5F5F3] px-3 text-[0.75rem] font-semibold text-[#151515] hover:bg-[#FFF4EB] hover:text-[#D96500] dark:bg-[#242422] dark:text-[#FFFFFF]"
                              >
                                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{cayoCopy.feedbackHelpful}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setFeedbackTarget({
                                    conversationId: run.conversationId,
                                    messageId: run.messageId,
                                    runId: run.id,
                                    originalResponse: run.responseText ?? '',
                                    initialRating: 'not_helpful',
                                  })
                                }
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-[#F5F5F3] px-3 text-[0.75rem] font-semibold text-[#151515] hover:bg-[#151515] hover:text-[#FFFFFF] dark:bg-[#242422] dark:text-[#FFFFFF]"
                              >
                                <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{cx.correctBtn}</span>
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </section>

            {cayoAi.feedback.length > 0 ? (
              <section className="space-y-3">
                <h3 className="font-['Manrope',sans-serif] text-[0.9375rem] font-bold">
                  {cx.feedbackHistoryTitleTpl.replace('{count}', String(cayoAi.feedback.length))}
                </h3>
                <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
                  {cayoAi.feedback.map((fb) => (
                    <li key={fb.id} className="space-y-1 py-3.5 text-[0.875rem]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#D96500] dark:text-[#FFA24C]">
                          {fb.rating === 'helpful' ? cayoCopy.feedbackHelpful : cayoCopy.feedbackNotHelpful}
                        </span>
                        <span className="text-[0.75rem] text-[#7A7A76]">
                          {fb.createdAt
                            ? formatDate(fb.createdAt)
                            : ''}
                        </span>
                      </div>
                      {fb.correctedResponse ? (
                        <p className="text-[#151515] dark:text-[#FFFFFF]">
                          {cx.correctionPrefix} {fb.correctedResponse}
                        </p>
                      ) : null}
                      {fb.explanation ? (
                        <p className="text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                          {fb.explanation}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : null}

        {/* 6. STATISTIQUES */}
        {activeTab === 'stats' ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold">
                {cx.statsTitle}
              </h2>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                {cx.statsSubtitle}
              </p>
            </div>

            {!cayoAi.stats.hasData ? (
              <div
                data-testid="cayo-ai-stats-empty"
                className="rounded-2xl border border-dashed border-[#DFDFDA] px-4 py-10 text-center text-[0.875rem] text-[#6E6E6A] dark:border-[#32322F] dark:text-[#A3A3A0]"
              >
                <BarChart3 className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
                <p className="font-medium text-[#151515] dark:text-[#FFFFFF]">
                  {cx.statsEmptyTitle}
                </p>
                <p className="mt-1 text-[0.8125rem]">
                  {cx.statsEmptyDesc}
                </p>
              </div>
            ) : (
              <div
                data-testid="cayo-ai-stats-grid"
                className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-b border-[#ECECE9] py-5 sm:grid-cols-3 dark:border-[#292927]"
              >
                {[
                  { label: cx.statsGenerated, value: cayoAi.stats.responsesGenerated },
                  { label: cx.statsHandled, value: cayoAi.stats.conversationsHandled },
                  { label: cx.statsHandoffs, value: cayoAi.stats.handoffsToProvider },
                  { label: cx.statsEvaluated, value: cayoAi.stats.responsesEvaluated },
                  { label: cx.statsFailures, value: cayoAi.stats.processingFailures },
                ].map((metric) => (
                  <div key={metric.label}>
                    <p className="text-[0.75rem] font-medium text-[#6E6E6A] dark:text-[#A3A3A0]">
                      {metric.label}
                    </p>
                    <p className="mt-1 font-['Manrope',sans-serif] text-[1.75rem] font-extrabold leading-none tabular-nums tracking-[-0.03em]">
                      {metric.value ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* 7. FONCTIONS FUTURES */}
        {activeTab === 'roadmap' ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-['Manrope',sans-serif] text-[1.0625rem] font-bold">
                {cx.roadmapTitle}
              </h2>
              <p className="mt-1 text-[0.8125rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                {cx.roadmapSubtitle}
              </p>
            </div>

            <ul className="divide-y divide-[#ECECE9] border-t border-b border-[#ECECE9] dark:divide-[#292927] dark:border-[#292927]">
              {CAYO_AI_FUTURE_FEATURES.map((feat) => (
                <li
                  key={feat.id}
                  className="flex items-start justify-between gap-4 py-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F3] text-[#6E6E6A] dark:bg-[#242422] dark:text-[#A3A3A0]">
                      {feat.id === 'appointments_validation' ? (
                        <CalendarClock className="h-4 w-4" aria-hidden="true" />
                      ) : feat.id === 'document_import' ? (
                        <FileUp className="h-4 w-4" aria-hidden="true" />
                      ) : feat.id === 'daily_briefing' ? (
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      ) : feat.id === 'selected_history_learning' ? (
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      ) : feat.id === 'sales_qualification' ? (
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-['Manrope',sans-serif] text-[0.9375rem] font-bold">
                        {feat.title}
                      </h3>
                      <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#6E6E6A] dark:text-[#A3A3A0]">
                        {feat.description}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F5F5F3] px-2.5 py-1 text-[0.6875rem] font-semibold text-[#6E6E6A] dark:bg-[#242422] dark:text-[#A3A3A0]">
                    {cx.comingSoon}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Modale Création / Renommage groupe */}
      {showGroupModal ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setShowGroupModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveGroup(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl bg-[#FFFFFF] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#151515] shadow-2xl sm:rounded-3xl sm:pb-5 dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-['Manrope',sans-serif] text-[1.0625rem] font-extrabold">
                <FolderPlus className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>{editingGroup ? cx.editGroupTitle : cx.newGroupTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                aria-label={cayoCopy.close}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] dark:bg-[#2A2A27]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cayo-group-name" className="block text-[0.8125rem] font-semibold">
                {cx.groupNameLabel}
              </label>
              <input
                id="cayo-group-name"
                type="text"
                value={groupNameDraft}
                onChange={(e) => setGroupNameDraft(e.target.value)}
                placeholder={cx.groupNamePlaceholder}
                className="min-h-[46px] w-full rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[0.9375rem] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321]"
              />
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[0.875rem] font-medium">
              <span>{cayoCopy.enableHere}</span>
              <input
                type="checkbox"
                checked={groupEnabledDraft}
                onChange={(e) => setGroupEnabledDraft(e.target.checked)}
                className="h-4 w-4 accent-[#FF7A00]"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                className="min-h-[42px] cursor-pointer rounded-full px-4 text-[0.875rem] font-semibold text-[#5E5E5B]"
              >
                {cayoCopy.cancel}
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-group'}
                className="min-h-[42px] cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                {busyKey === 'save-group' ? cayoCopy.saving : cayoCopy.save}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Modale Sélection multiple de conversations pour un groupe */}
      {assigningGroup ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setAssigningGroup(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-3xl bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl sm:rounded-3xl dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-['Manrope',sans-serif] text-[1.0625rem] font-extrabold">
                {cx.assignToGroupTpl.replace('{name}', assigningGroup.name)}
              </h3>
              <button
                type="button"
                onClick={() => setAssigningGroup(null)}
                aria-label={cayoCopy.close}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] dark:bg-[#2A2A27]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {conversations.length === 0 ? (
              <p className="py-6 text-center text-[0.875rem] text-[#6E6E6A]">
                {cx.noAvailableConversations}
              </p>
            ) : (
              <ul className="flex-1 divide-y divide-[#ECECE9] overflow-y-auto dark:divide-[#292927]">
                {conversations.map((conv) => {
                  const checked = selectedConvIdsForGroup.includes(conv.id);
                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedConvIdsForGroup((prev) =>
                            checked
                              ? prev.filter((id) => id !== conv.id)
                              : [...prev, conv.id],
                          )
                        }
                        className="flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.875rem] font-semibold">
                            {conv.participantName}
                          </span>
                          <span className="block truncate text-[0.75rem] text-[#6E6E6A]">
                            {conv.lastMessage || cx.noMessageYet}
                          </span>
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
                              : 'border-[#D1D1CC] dark:border-[#42423E]'
                          }`}
                        >
                          {checked ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssigningGroup(null)}
                className="min-h-[42px] cursor-pointer rounded-full px-4 text-[0.875rem] font-semibold text-[#5E5E5B]"
              >
                {cayoCopy.cancel}
              </button>
              <button
                type="button"
                disabled={busyKey === 'save-group-links'}
                onClick={() => void handleSaveGroupAssignments()}
                className="min-h-[42px] cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF]"
              >
                {cx.confirmCountTpl.replace('{count}', String(selectedConvIdsForGroup.length))}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modale Base de connaissances */}
      {showKnowledgeModal ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setShowKnowledgeModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveKnowledge(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl bg-[#FFFFFF] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#151515] shadow-2xl sm:rounded-3xl sm:pb-5 dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-['Manrope',sans-serif] text-[1.0625rem] font-extrabold">
                {editingKnowledge ? cx.editKnowledgeTitle : cx.addKnowledgeTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowKnowledgeModal(false)}
                aria-label={cayoCopy.close}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] dark:bg-[#2A2A27]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cayo-kn-cat" className="block text-[0.8125rem] font-semibold">
                {cx.categoryLabel}
              </label>
              <select
                id="cayo-kn-cat"
                value={knowledgeCategory}
                onChange={(e) => setKnowledgeCategory(e.target.value as CayoAiKnowledgeCategory)}
                className="min-h-[44px] w-full rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321]"
              >
                {CAYO_AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cayo-kn-title" className="block text-[0.8125rem] font-semibold">
                {cx.knowledgeTitleLabel}
              </label>
              <input
                id="cayo-kn-title"
                type="text"
                value={knowledgeTitle}
                onChange={(e) => setKnowledgeTitle(e.target.value)}
                placeholder={selectedKnowledgeMeta.placeholderTitle}
                className="min-h-[44px] w-full rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cayo-kn-content" className="block text-[0.8125rem] font-semibold">
                {cx.knowledgeContentLabel}
              </label>
              <textarea
                id="cayo-kn-content"
                rows={4}
                value={knowledgeContent}
                onChange={(e) => setKnowledgeContent(e.target.value)}
                placeholder={selectedKnowledgeMeta.placeholderContent}
                className="w-full resize-none rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-2.5 text-[0.875rem] leading-relaxed focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321]"
              />
            </div>

            <label className="flex min-h-[40px] cursor-pointer items-center justify-between text-[0.875rem]">
              <span>{cayoCopy.active}</span>
              <input
                type="checkbox"
                checked={knowledgeActive}
                onChange={(e) => setKnowledgeActive(e.target.checked)}
                className="h-4 w-4 accent-[#FF7A00]"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowKnowledgeModal(false)}
                className="min-h-[42px] cursor-pointer rounded-full px-4 text-[0.875rem] font-semibold text-[#5E5E5B]"
              >
                {cayoCopy.cancel}
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-knowledge'}
                className="min-h-[42px] cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF]"
              >
                {busyKey === 'save-knowledge' ? cayoCopy.saving : cayoCopy.save}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Évaluation des réponses */}
      <CayoAiFeedbackSheet
        isOpen={Boolean(feedbackTarget)}
        originalResponse={feedbackTarget?.originalResponse ?? ''}
        conversationId={feedbackTarget?.conversationId ?? null}
        messageId={feedbackTarget?.messageId ?? null}
        runId={feedbackTarget?.runId ?? null}
        initialRating={feedbackTarget?.initialRating ?? 'not_helpful'}
        onClose={() => setFeedbackTarget(null)}
        onSubmit={cayoAi.submitFeedback}
      />

      {/* Lien discret vers la documentation de priorité */}
      {activeTab === 'overview' && handoffCount > 0 ? (
        <button
          type="button"
          onClick={() => setActiveTab('handoffs')}
          className="mt-8 flex min-h-[48px] w-full cursor-pointer items-center justify-between rounded-2xl bg-[#FFF4EB] px-4 text-left text-[0.875rem] font-semibold text-[#C95C00] dark:bg-[#2A1E13] dark:text-[#FFA24C]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>
              {(handoffCount <= 1 ? cx.handoffPendingOneTpl : cx.handoffPendingManyTpl).replace(
                '{count}',
                String(handoffCount),
              )}
            </span>
          </span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};
