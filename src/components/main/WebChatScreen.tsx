import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Bot,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChatAttachment,
  ChatReplyPreview,
  SendMessageInput,
} from '../../chat/chatTypes';
import { SungaPulseActivity, SungaPulsePeerState } from '../../chat/sungaPulse';
import {
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
} from '../../chat/sungaGuard';
import { MessageTranslationMap } from '../../chat/sungaLingua';
import { useSungaI18n } from '../../i18n';
import { getChatScreenExtraCopy } from '../../i18n/locales/chatSearchProfile25';
import { normalizeUserFacingError } from '../../i18n/errorNormalizer';
import {
  DemoConversation,
  DemoProvider,
} from '../../data/sungaMockData';
import {
  ChatFilterTab,
  filterConversations,
  resolveMessagesScreenState,
} from '../../utils/sungaLogic';
import { UserDisplayName } from '../UserDisplayName';
import { WebChatConversationView } from './WebChatConversationView';
import { ConversationCayoAiBadge, WebConversationItem } from './WebConversationItem';
import { SungaLoadBoundary } from '../SungaLoader';
import { CayoAiChatIntegration } from '../../cayoAi';

interface WebChatScreenProps {
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  isRemoteMode?: boolean;
  availableContacts?: readonly DemoProvider[];
  hasMoreMessages?: boolean;
  isLoadingOlder?: boolean;
  onLoadOlderMessages?: () => void;
  isLoading?: boolean;
  loadError?: string | null;
  actionError?: string | null;
  translationsByMessageId?: MessageTranslationMap;
  activeSuspension?: SungaGuardSuspensionInfo | null;
  onSuspensionExpired?: () => void;
  onDismissActionError?: () => void;
  onRetryLoad?: () => void;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    attachments?: readonly ChatAttachment[],
    replyTo?: ChatReplyPreview | null,
    rawFiles?: readonly File[],
    clientRequestId?: string,
    sendOptions?: Pick<
      SendMessageInput,
      'signal' | 'onUploadProgress' | 'resumeUploads' | 'onUploadCheckpoint'
    >,
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
  onMarkAsRead: (conversationId: string) => void;
  onToggleArchive: (conversationId: string, archived: boolean) => void;
  onDeleteConversation?: (conversationId: string) => void;
  onToggleMute: (conversationId: string) => void;
  onStartChatWithProvider?: (provider: DemoProvider) => void;
  onFindProvider?: () => void;
  onOpenProviderProfile?: (provider: DemoProvider) => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onRequestMissionQuote?: (provider: DemoProvider) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
  cayoAi?: CayoAiChatIntegration;
  typingConversationIds?: Readonly<Record<string, boolean>>;
  pulseByConversationId?: Readonly<Record<string, SungaPulseActivity>>;
  onPeerPulseChange?: (conversationId: string, state: SungaPulsePeerState | null) => void;
  currentUserId?: string | null;
}

export const WebChatScreen: React.FC<WebChatScreenProps> = ({
  conversations,
  activeConversationId,
  isRemoteMode = false,
  availableContacts,
  hasMoreMessages = false,
  isLoadingOlder = false,
  onLoadOlderMessages,
  isLoading = false,
  loadError = null,
  actionError = null,
  translationsByMessageId,
  activeSuspension = null,
  onSuspensionExpired,
  onDismissActionError,
  onRetryLoad,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
  onMarkAsRead,
  onToggleArchive,
  onDeleteConversation,
  onToggleMute,
  onStartChatWithProvider,
  onFindProvider,
  onOpenProviderProfile,
  onOpenMissionDetail,
  onRequestMissionQuote,
  onRequestSignedUrl,
  cayoAi,
  typingConversationIds,
  pulseByConversationId,
  onPeerPulseChange,
  currentUserId = null,
}) => {
  const { t, language } = useSungaI18n();
  const cx = getChatScreenExtraCopy(language);
  const pickerContacts = availableContacts ?? [];
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<ChatFilterTab>('all');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [contextMenuConv, setContextMenuConv] = useState<DemoConversation | null>(null);
  const [pendingDeleteConv, setPendingDeleteConv] = useState<DemoConversation | null>(
    null,
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  useEffect(() => {
    if (!contextMenuConv) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextMenuConv(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenuConv]);

  useEffect(() => {
    if (!cayoAi || !selectedGroupId) return;
    if (!cayoAi.groups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(null);
    }
  }, [cayoAi, selectedGroupId]);

  const archivedCount = useMemo(
    () => conversations.filter((c) => Boolean(c.isArchived)).length,
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const base = filterConversations(conversations, searchQuery, filterTab);
    if (!cayoAi || !selectedGroupId) return base;
    return base.filter((conv) =>
      cayoAi.getConversationState(conv.id).groupIds.includes(selectedGroupId),
    );
  }, [cayoAi, conversations, filterTab, searchQuery, selectedGroupId]);

  const screenState = resolveMessagesScreenState({
    isLoading,
    loadError,
    searchQuery,
    filterTab,
    filteredCount: filteredConversations.length,
  });

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  const handleCloseSearch = () => {
    setSearchQuery('');
    setIsSearchOpen(false);
  };

  const handleToggleSearch = () => {
    if (isSearchOpen) {
      handleCloseSearch();
    } else {
      setIsSearchOpen(true);
    }
  };

  if (activeConversation) {
    return (
      <WebChatConversationView
        conversation={activeConversation}
        hasMoreMessages={hasMoreMessages}
        isLoadingOlder={isLoadingOlder}
        externalNotice={actionError}
        translationsByMessageId={translationsByMessageId}
        activeSuspension={activeSuspension}
        onSuspensionExpired={onSuspensionExpired}
        onLoadOlderMessages={onLoadOlderMessages}
        onBack={onCloseConversation}
        onSendMessage={onSendMessage}
        onMarkAsRead={onMarkAsRead}
        onToggleArchive={onToggleArchive}
        onToggleMute={onToggleMute}
        onOpenProviderProfile={onOpenProviderProfile}
        onOpenMissionDetail={onOpenMissionDetail}
        onRequestMissionQuote={onRequestMissionQuote}
        onRequestSignedUrl={onRequestSignedUrl}
        cayoAi={cayoAi}
        currentUserId={currentUserId}
        isPeerTyping={Boolean(typingConversationIds?.[activeConversation.id])}
        peerPulseActivity={pulseByConversationId?.[activeConversation.id]}
        onPeerPulseChange={onPeerPulseChange}
      />
    );
  }

  const showArchivedRow =
    filterTab === 'all' &&
    archivedCount > 0 &&
    !searchQuery.trim() &&
    screenState !== 'loading' &&
    screenState !== 'error';

  const latestContextConv = contextMenuConv
    ? (conversations.find((c) => c.id === contextMenuConv.id) ?? contextMenuConv)
    : null;

  return (
    <div className="sunga-messages-shell mx-auto w-full max-w-4xl bg-[#FFFFFF] pb-6 dark:bg-[#151515]">
      <header className="flex items-center justify-between gap-3 px-4 pt-3 pb-2 sm:px-5 sm:pt-2">
        <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF]">
          {cx.messagesTitle}
        </h1>

        <button
          type="button"
          onClick={handleToggleSearch}
          aria-label={isSearchOpen ? cx.closeSearch : cx.searchPlaceholder}
          aria-expanded={isSearchOpen}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F3F3F2] active:bg-[#EAEAE8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:text-[#FFFFFF] dark:hover:bg-[#222221] dark:active:bg-[#2A2A28]"
        >
          <Search className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      {isSearchOpen ? (
        <div className="px-4 pb-2.5 sm:px-5">
          <div className="flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl bg-[#F5F5F4] px-3.5 transition-colors focus-within:ring-1 focus-within:ring-[#FF7A00] dark:bg-[#222221]">
            <Search
              className="h-4 w-4 shrink-0 text-[#6E6E6C] dark:text-[#A3A3A0]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  handleCloseSearch();
                }
              }}
              placeholder={cx.searchPlaceholder}
              aria-label={cx.searchPlaceholder}
              className="min-h-[42px] min-w-0 flex-1 bg-transparent text-[16px] text-[#151515] placeholder:text-[#737370] focus:outline-none dark:text-[#FFFFFF] dark:placeholder:text-[#9E9E9B]"
            />
            <button
              type="button"
              onClick={() => {
                if (searchQuery) {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                } else {
                  handleCloseSearch();
                }
              }}
              aria-label={searchQuery ? t.ui.clear : cx.closeSearch}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6E6E6C] hover:bg-[#E7E7E5] hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:bg-[#2E2E2B] dark:hover:text-[#FFFFFF]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="flex items-center gap-6 border-b border-[#ECECE9] px-4 sm:px-5 dark:border-[#262624]"
        role="tablist"
        aria-label={t.chat.title}
      >
        <button
          type="button"
          role="tab"
          aria-selected={filterTab === 'all'}
          onClick={() => setFilterTab('all')}
          className={`relative inline-flex min-h-[44px] cursor-pointer items-center pb-0.5 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
            filterTab === 'all'
              ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
              : 'font-medium text-[#737370] hover:text-[#151515] dark:text-[#9E9E9B] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <span>{cx.allTab}</span>
          {filterTab === 'all' ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#FF7A00]"
            />
          ) : null}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={filterTab === 'unread'}
          onClick={() => setFilterTab('unread')}
          className={`relative inline-flex min-h-[44px] cursor-pointer items-center pb-0.5 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
            filterTab === 'unread'
              ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
              : 'font-medium text-[#737370] hover:text-[#151515] dark:text-[#9E9E9B] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <span>{cx.unreadTab}</span>
          {filterTab === 'unread' ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#FF7A00]"
            />
          ) : null}
        </button>
      </div>

      {cayoAi ? (
        <div
          data-testid="provider-chat-cayo-ai-strip"
          className="border-b border-[#ECECE9] bg-[#FAFAF8] px-4 py-2 sm:px-5 dark:border-[#262624] dark:bg-[#1A1A18]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              <Bot
                className={`h-4 w-4 shrink-0 ${
                  cayoAi.isGlobalActive ? 'text-[#FF7A00]' : 'text-[#737370] dark:text-[#9E9E9B]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">
                {cayoAi.agent_name} ·{' '}
                <span
                  className={
                    cayoAi.isGlobalActive
                      ? 'text-[#D96500] dark:text-[#FF9E42]'
                      : 'text-[#6E6E6C] dark:text-[#A3A3A0]'
                  }
                >
                  {cayoAi.isGlobalActive ? cx.cayoActive : cx.cayoInactive}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {cayoAi.handoffsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => cayoAi.onOpenControlCenter('handoffs')}
                  className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-full bg-[#FFF4EB] px-2.5 text-[12px] font-semibold text-[#C95C00] hover:bg-[#FFE8D4] dark:bg-[#2E2012] dark:text-[#FFAB5E]"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {(cayoAi.handoffsCount > 1 ? cx.handoffManyTpl : cx.handoffOneTpl).replace(
                      '{count}',
                      String(cayoAi.handoffsCount),
                    )}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => cayoAi.onOpenControlCenter('overview')}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-full border border-[#E6E6E2] bg-[#FFFFFF] px-2.5 text-[12px] font-semibold text-[#151515] hover:border-[#FF7A00] hover:text-[#FF7A00] dark:border-[#32322F] dark:bg-[#222220] dark:text-[#FFFFFF]"
              >
                <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{cx.manageBtn}</span>
              </button>
            </div>
          </div>

          {cayoAi.groups.length > 0 ? (
            <div
              className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5"
              role="group"
              aria-label={cx.filterByGroupAria}
            >
              <button
                type="button"
                onClick={() => setSelectedGroupId(null)}
                aria-pressed={selectedGroupId === null}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                  selectedGroupId === null
                    ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00]'
                    : 'bg-[#FFFFFF] text-[#5E5E5B] border border-[#E6E6E2] hover:border-[#151515] dark:bg-[#232321] dark:text-[#D4D4D0] dark:border-[#32322F]'
                }`}
              >
                {cx.allGroups}
              </button>
              {cayoAi.groups.map((group) => {
                const isSelected = selectedGroupId === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setSelectedGroupId(isSelected ? null : group.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00]'
                        : 'bg-[#FFFFFF] text-[#5E5E5B] border border-[#E6E6E2] hover:border-[#FF7A00] dark:bg-[#232321] dark:text-[#D4D4D0] dark:border-[#32322F]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        group.isEnabled ? 'bg-[#FF7A00]' : 'bg-[#A3A3A0]'
                      }`}
                    />
                    <span>{group.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {actionError && screenState !== 'error' ? (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#FF7A00]/35 bg-[#FFF4EB] px-3 py-2 text-[13px] font-medium text-[#151515] sm:mx-5 dark:bg-[#241B14] dark:text-[#FFFFFF]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span className="break-words">
              {normalizeUserFacingError(actionError, { language }).message}
            </span>
          </div>
          {onDismissActionError ? (
            <button
              type="button"
              onClick={onDismissActionError}
              aria-label={cx.dismissAlert}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#E5E5E5] dark:text-[#FFFFFF] dark:hover:bg-[#333333]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <SungaLoadBoundary loading={screenState === 'loading'} mode="screen">
        {filterTab === 'archived' && screenState !== 'loading' && screenState !== 'error' ? (
          <div className="border-b border-[#ECECE9] dark:border-[#262624]">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className="flex min-h-[46px] w-full cursor-pointer items-center gap-2 bg-[#FFFFFF] px-4 py-2 text-left text-[14px] font-semibold text-[#151515] transition-colors hover:bg-[#FAFAFA] active:bg-[#F2F2F0] sm:px-5 dark:bg-[#151515] dark:text-[#FFFFFF] dark:hover:bg-[#1A1A19] dark:active:bg-[#222220]"
            >
              <ChevronLeft className="h-4 w-4 text-[#FF7A00] rtl:rotate-180" aria-hidden="true" />
              <span>{cx.archivedTitleCountTpl.replace('{count}', String(archivedCount))}</span>
            </button>
          </div>
        ) : null}

        {showArchivedRow ? (
          <div>
            <button
              type="button"
              onClick={() => setFilterTab('archived')}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 bg-[#FFFFFF] px-4 py-2.5 text-left transition-colors hover:bg-[#FAFAFA] active:bg-[#F2F2F0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-5 dark:bg-[#151515] dark:hover:bg-[#1A1A19] dark:active:bg-[#222220]"
            >
              <span className="flex items-center gap-3.5 text-[15px] font-medium text-[#6E6E6C] dark:text-[#A3A3A0]">
                <span className="flex h-6 w-14 shrink-0 items-center justify-center">
                  <Archive
                    className="h-[18px] w-[18px] text-[#737370] dark:text-[#9E9E9B]"
                    aria-hidden="true"
                  />
                </span>
                <span>{cx.archivedLabel}</span>
              </span>
              <span className="flex items-center gap-1 text-[13px] font-semibold tabular-nums text-[#737370] dark:text-[#9E9E9B]">
                <span>{archivedCount}</span>
                <ChevronRight className="h-4 w-4 opacity-70 rtl:rotate-180" aria-hidden="true" />
              </span>
            </button>
            <div
              aria-hidden="true"
              className="ml-[86px] h-px bg-[#ECECE9] sm:ml-[90px] dark:bg-[#262624]"
            />
          </div>
        ) : null}

        {screenState === 'error' ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
            <p className="text-[16px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {cx.loadErrorTitle}
            </p>
            <p className="mt-1 max-w-xs text-[14px] text-[#6E6E6C] dark:text-[#A3A3A0]">
              {loadError ? normalizeUserFacingError(loadError, { language }).message : ''}
            </p>
            {onRetryLoad ? (
              <button
                type="button"
                onClick={onRetryLoad}
                className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 py-2 text-[14px] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{cx.retryBtn}</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {screenState === 'empty_search' ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <p className="text-[16px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {cx.emptySearchTpl.replace('{q}', searchQuery.trim())}
            </p>
            <p className="mt-1 text-[14px] text-[#6E6E6C] dark:text-[#A3A3A0]">
              {cx.emptySearchHint}
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 min-h-[44px] cursor-pointer px-4 text-[14px] font-semibold text-[#FF7A00] hover:underline"
            >
              {cx.resetSearch}
            </button>
          </div>
        ) : null}

        {screenState === 'empty_unread' ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <p className="text-[16px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {cx.emptyUnreadTitle}
            </p>
            <p className="mt-1 text-[14px] text-[#6E6E6C] dark:text-[#A3A3A0]">
              {cx.emptyUnreadHint}
            </p>
          </div>
        ) : null}

        {screenState === 'empty_archived' ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <p className="text-[16px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {cx.emptyArchivedTitle}
            </p>
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className="mt-4 min-h-[44px] cursor-pointer px-4 text-[14px] font-semibold text-[#FF7A00] hover:underline"
            >
              {cx.backToChats}
            </button>
          </div>
        ) : null}

        {screenState === 'empty_all' ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <p className="text-[17px] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {cx.emptyAllTitle}
            </p>
            <button
              type="button"
              onClick={() => {
                if (onFindProvider) {
                  onFindProvider();
                } else if (onStartChatWithProvider && pickerContacts.length > 0) {
                  setShowNewChatPicker(true);
                }
              }}
              className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-6 py-2.5 text-[15px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] active:bg-[#D96500] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              {cx.findProviderBtn}
            </button>
          </div>
        ) : null}

        {screenState === 'list' ? (
          <div>
            {filteredConversations.map((conv, index) => {
              let cayoAiBadge: ConversationCayoAiBadge | null = null;
              if (cayoAi) {
                const convState = cayoAi.getConversationState(conv.id);
                if (convState.effectiveStatus === 'handoff_required') {
                  cayoAiBadge = { label: cx.badgeHandoff, tone: 'handoff' };
                } else if (convState.effectiveStatus === 'manual_takeover') {
                  cayoAiBadge = { label: cx.badgeManual, tone: 'muted' };
                } else if (convState.effectiveStatus === 'active') {
                  cayoAiBadge = { label: 'Cayo AI', tone: 'active' };
                } else if (convState.effectiveStatus === 'excluded') {
                  cayoAiBadge = { label: cx.badgeExcluded, tone: 'muted' };
                }
              }
              return (
                <WebConversationItem
                  key={conv.id}
                  conversation={conv}
                  active={conv.id === activeConversationId}
                  showDivider={index < filteredConversations.length - 1}
                  isTyping={Boolean(typingConversationIds?.[conv.id])}
                  pulseActivity={pulseByConversationId?.[conv.id]}
                  cayoAiBadge={cayoAiBadge}
                  onSelect={(item) => onOpenConversation(item.id)}
                  onOpenContextMenu={(item) => setContextMenuConv(item)}
                />
              );
            })}
          </div>
        ) : null}
      </SungaLoadBoundary>

      {latestContextConv && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="sunga-backdrop-enter sunga-messages-shell fixed inset-0 z-[100] flex items-end justify-center bg-[#151515]/45 p-0 sm:items-center sm:p-4"
              onClick={() => setContextMenuConv(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={cx.optionsForTpl.replace('{name}', latestContextConv.participantName)}
                className="sunga-sheet-enter w-full max-w-sm rounded-t-3xl bg-[#FFFFFF] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#151515] shadow-2xl sm:rounded-2xl sm:pb-4 dark:border dark:border-[#282826] dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD9] sm:hidden dark:bg-[#3A3A37]" />
                <p className="truncate px-2 pb-2.5 text-[15px] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  {latestContextConv.participantName}
                </p>
                <div className="divide-y divide-[#ECECE9] dark:divide-[#282826]">
                  {latestContextConv.unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = latestContextConv.id;
                        setContextMenuConv(null);
                        onMarkAsRead(targetId);
                      }}
                      className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[15px] font-medium text-[#151515] transition-colors hover:bg-[#F5F5F4] active:bg-[#ECECE9] dark:text-[#FFFFFF] dark:hover:bg-[#262624] dark:active:bg-[#2E2E2B]"
                    >
                      <CheckCheck className="h-[18px] w-[18px] shrink-0 text-[#FF7A00]" aria-hidden="true" />
                      <span>{cx.markAsRead}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      const targetId = latestContextConv.id;
                      const nextArchived = !latestContextConv.isArchived;
                      setContextMenuConv(null);
                      onToggleArchive(targetId, nextArchived);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[15px] font-medium text-[#151515] transition-colors hover:bg-[#F5F5F4] active:bg-[#ECECE9] dark:text-[#FFFFFF] dark:hover:bg-[#262624] dark:active:bg-[#2E2E2B]"
                  >
                    {latestContextConv.isArchived ? (
                      <ArchiveRestore className="h-[18px] w-[18px] shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                    ) : (
                      <Archive className="h-[18px] w-[18px] shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                    )}
                    <span>{latestContextConv.isArchived ? cx.unarchive : cx.archive}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const targetId = latestContextConv.id;
                      setContextMenuConv(null);
                      onToggleMute(targetId);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[15px] font-medium text-[#151515] transition-colors hover:bg-[#F5F5F4] active:bg-[#ECECE9] dark:text-[#FFFFFF] dark:hover:bg-[#262624] dark:active:bg-[#2E2E2B]"
                  >
                    {latestContextConv.muted ? (
                      <Bell className="h-[18px] w-[18px] shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                    ) : (
                      <BellOff className="h-[18px] w-[18px] shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                    )}
                    <span>
                      {latestContextConv.muted ? cx.unmute : cx.mute}
                    </span>
                  </button>

                  {onDeleteConversation ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = latestContextConv;
                        setContextMenuConv(null);
                        setPendingDeleteConv(target);
                      }}
                      className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[15px] font-medium text-[#D93025] transition-colors hover:bg-[#FCEBEC] active:bg-[#F8D7DA] dark:text-[#F87171] dark:hover:bg-[#2D1A1A] dark:active:bg-[#3A2020]"
                    >
                      <Trash2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span>{cx.deleteBtn}</span>
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setContextMenuConv(null)}
                  className="mt-2 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-[#F5F5F4] text-[15px] font-semibold text-[#151515] transition-colors hover:bg-[#ECECE9] dark:bg-[#262624] dark:text-[#FFFFFF] dark:hover:bg-[#2E2E2B]"
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}

      {pendingDeleteConv && onDeleteConversation && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="sunga-messages-shell fixed inset-0 z-[100] flex items-center justify-center bg-[#151515]/55 p-4"
              onClick={() => setPendingDeleteConv(null)}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="delete-conv-title"
                className="w-full max-w-sm rounded-2xl border border-[#ECECE9] bg-[#FFFFFF] p-5 text-[#151515] shadow-xl dark:border-[#282826] dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
                onClick={(e) => e.stopPropagation()}
              >
                <h2
                  id="delete-conv-title"
                  className="text-[17px] font-bold text-[#151515] dark:text-[#FFFFFF]"
                >
                  {t.ui.chatDeleteTitle}
                </h2>
                <p className="mt-1.5 text-[14px] text-[#6E6E6C] dark:text-[#A3A3A0]">
                  {t.ui.chatDeleteConfirm} ({pendingDeleteConv.participantName})
                </p>
                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDeleteConv(null)}
                    className="min-h-[40px] cursor-pointer rounded-full bg-[#F5F5F4] px-4 py-1.5 text-[14px] font-semibold text-[#151515] hover:bg-[#ECECE9] dark:bg-[#2A2A28] dark:text-[#FFFFFF] dark:hover:bg-[#333330]"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = pendingDeleteConv.id;
                      setPendingDeleteConv(null);
                      onDeleteConversation(targetId);
                    }}
                    className="min-h-[40px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[14px] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                  >
                    {t.ui.deleteLabel}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {showNewChatPicker && onStartChatWithProvider ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setShowNewChatPicker(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={cx.newChatTitle}
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-[#ECECE9] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl sm:rounded-3xl dark:border-[#282826] dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {cx.newChatTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowNewChatPicker(false)}
                aria-label={cx.closeBtn}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] text-[#151515] dark:bg-[#2A2A28] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ul className="divide-y divide-[#ECECE9] overflow-y-auto pr-1 dark:divide-[#282826]">
              {pickerContacts.map((prov) => (
                <li key={prov.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewChatPicker(false);
                      onStartChatWithProvider(prov);
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-colors hover:bg-[#F5F5F4]/70 dark:hover:bg-[#242422]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#151515] text-[13px] font-bold text-[#FFFFFF] dark:bg-[#2A2A28]">
                      {prov.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <UserDisplayName
                        name={prov.fullName}
                        isVerified={prov.isVerified === true}
                        size="sm"
                      />
                      <p className="truncate text-[13px] text-[#6E6E6C] dark:text-[#A3A3A0]">
                        {prov.profession} · {prov.commune}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FF7A00] px-3 py-1 text-[13px] font-bold text-[#FFFFFF]">
                      {cx.writeBtn}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
};
