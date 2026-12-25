import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { ChatAttachment, ChatReplyPreview } from '../../chat/chatTypes';
import {
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
} from '../../chat/sungaGuard';
import { MessageTranslationMap } from '../../chat/sungaLingua';
import { useSungaI18n } from '../../i18n';
import {
  DEMO_PROVIDERS,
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
import { WebConversationItem } from './WebConversationItem';
import { SungaLoadBoundary } from '../SungaLoader';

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
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
  onMarkAsRead: (conversationId: string) => void;
  onToggleArchive: (conversationId: string, archived: boolean) => void;
  onDeleteConversation?: (conversationId: string) => void;
  onToggleMute: (conversationId: string) => void;
  onStartChatWithProvider?: (provider: DemoProvider) => void;
  onOpenProviderProfile?: (provider: DemoProvider) => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onRequestMissionQuote?: (provider: DemoProvider) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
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
  onOpenProviderProfile,
  onOpenMissionDetail,
  onRequestMissionQuote,
  onRequestSignedUrl,
}) => {
  const { t } = useSungaI18n();
  const pickerContacts = availableContacts ?? (isRemoteMode ? [] : DEMO_PROVIDERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<ChatFilterTab>('all');
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [pendingDeleteConv, setPendingDeleteConv] = useState<DemoConversation | null>(
    null,
  );

  const unreadThreadsCount = useMemo(
    () => conversations.filter((c) => !c.isArchived && c.unreadCount > 0).length,
    [conversations],
  );

  const archivedCount = useMemo(
    () => conversations.filter((c) => Boolean(c.isArchived)).length,
    [conversations],
  );

  const filteredConversations = useMemo(
    () => filterConversations(conversations, searchQuery, filterTab),
    [conversations, filterTab, searchQuery],
  );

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
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl pb-6">
      <header className="flex items-center justify-between gap-2 pb-2.5">
        <h1 className="text-[1.25rem] font-bold tracking-tight text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
          Messages
        </h1>

        {onStartChatWithProvider && pickerContacts.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowNewChatPicker(true)}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full bg-[#FF7A00] px-3 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nouveau</span>
          </button>
        ) : null}
      </header>

      <div className="space-y-2.5 pb-2">
        <div className="flex min-h-[40px] min-w-0 items-center gap-2 rounded-full bg-[#F6F6F6] dark:bg-[#1E1E1E] pl-3.5 pr-1.5 transition-colors focus-within:ring-1 focus-within:ring-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#242424]">
          <Search
            className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.chat.searchPlaceholder}
            aria-label={t.chat.searchPlaceholder}
            className="min-h-[38px] min-w-0 flex-1 bg-transparent text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#6E6E6E] dark:placeholder:text-[#A3A3A3] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t.ui.clear}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#E5E5E5] dark:hover:bg-[#2E2E2E]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label={t.chat.title}
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'all'}
            onClick={() => setFilterTab('all')}
            className={`inline-flex min-h-[32px] cursor-pointer items-center rounded-full px-3 text-[0.78rem] font-semibold transition-colors ${
              filterTab === 'all'
                ? 'bg-[#FF7A00] text-[#FFFFFF]'
                : 'bg-[#F6F6F6] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EBEBEB] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            {t.common.all}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'unread'}
            onClick={() => setFilterTab('unread')}
            className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[0.78rem] font-semibold transition-colors ${
              filterTab === 'unread'
                ? 'bg-[#FF7A00] text-[#FFFFFF]'
                : 'bg-[#F6F6F6] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EBEBEB] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            <span>{t.chat.unreadTab}</span>
            {unreadThreadsCount > 0 ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] leading-none font-bold ${
                  filterTab === 'unread'
                    ? 'bg-[#FFFFFF]/25 text-[#FFFFFF]'
                    : 'bg-[#FF7A00] text-[#FFFFFF]'
                }`}
              >
                {unreadThreadsCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'archived'}
            onClick={() => setFilterTab('archived')}
            className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[0.78rem] font-semibold transition-colors ${
              filterTab === 'archived'
                ? 'bg-[#FF7A00] text-[#FFFFFF]'
                : 'bg-[#F6F6F6] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EBEBEB] dark:hover:bg-[#2A2A2A]'
            }`}
          >
            <span>{t.ui.chatArchivedTab}</span>
            {archivedCount > 0 ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[0.6875rem] leading-none font-bold ${
                  filterTab === 'archived'
                    ? 'bg-[#FFFFFF]/25 text-[#FFFFFF]'
                    : 'bg-[#E5E5E5] dark:bg-[#2E2E2E] text-[#151515] dark:text-[#FFFFFF]'
                }`}
              >
                {archivedCount}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {actionError && screenState !== 'error' ? (
        <div
          role="alert"
          className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#FF7A00]/35 bg-[#FFF4EB] dark:bg-[#241B14] px-3 py-2 text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span className="break-words">{actionError}</span>
          </div>
          {onDismissActionError ? (
            <button
              type="button"
              onClick={onDismissActionError}
              aria-label="Fermer l’alerte"
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#E5E5E5] dark:text-[#FFFFFF] dark:hover:bg-[#333333]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <SungaLoadBoundary loading={screenState === 'loading'} mode="screen">
        {screenState === 'error' ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <AlertCircle className="mb-2.5 h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Impossible d’afficher vos messages
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {loadError}
          </p>
          {onRetryLoad ? (
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-4 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Réessayer</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {screenState === 'empty_search' ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <Search className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun résultat pour « {searchQuery.trim()} »
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Essayez un autre nom ou métier.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 cursor-pointer text-[0.8125rem] font-semibold text-[#FF7A00] hover:underline"
          >
            Réinitialiser la recherche
          </button>
        </div>
      ) : null}

      {screenState === 'empty_unread' ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <MessageCircle className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun message non lu
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Toutes vos discussions sont à jour.
          </p>
        </div>
      ) : null}

      {screenState === 'empty_archived' ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <Archive className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucune conversation archivée
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Archivez une discussion depuis le menu d’une ligne pour la retrouver ici.
          </p>
        </div>
      ) : null}

      {screenState === 'empty_all' ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <MessageCircle className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucune conversation
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Démarrez un échange avec un prestataire SUNGA.
          </p>
          {onStartChatWithProvider ? (
            <button
              type="button"
              onClick={() => setShowNewChatPicker(true)}
              className="mt-4 inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nouveau</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {screenState === 'list' ? (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {filteredConversations.map((conv, index) => (
            <WebConversationItem
              key={conv.id}
              conversation={conv}
              active={conv.id === activeConversationId}
              menuOpenUpward={
                filteredConversations.length > 2 &&
                index >= filteredConversations.length - 1
              }
              onSelect={(item) => onOpenConversation(item.id)}
              onMarkAsRead={onMarkAsRead}
              onToggleArchive={onToggleArchive}
              onRequestDelete={
                onDeleteConversation ? (item) => setPendingDeleteConv(item) : undefined
              }
            />
          ))}
        </div>
      ) : null}
      </SungaLoadBoundary>

      {pendingDeleteConv && onDeleteConversation ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/55 p-4"
          onClick={() => setPendingDeleteConv(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-conv-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-conv-title"
              className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
            >
              {t.ui.chatDeleteTitle}
            </h2>
            <p className="mt-1.5 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              {t.ui.chatDeleteConfirm} ({pendingDeleteConv.participantName})
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteConv(null)}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] px-4 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:bg-[#EBEBEB] dark:hover:bg-[#333333]"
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
                className="min-h-[38px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
              >
                {t.ui.deleteLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showNewChatPicker && onStartChatWithProvider ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
          onClick={() => setShowNewChatPicker(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Nouvelle discussion"
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 text-[#151515] dark:text-[#FFFFFF] shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[1.0625rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Nouvelle discussion
              </h2>
              <button
                type="button"
                onClick={() => setShowNewChatPicker(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#2A2A2A] text-[#151515] dark:text-[#FFFFFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ul className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E] overflow-y-auto pr-1">
              {pickerContacts.map((prov) => (
                <li key={prov.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewChatPicker(false);
                      onStartChatWithProvider(prov);
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#242424]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#151515] dark:bg-[#2A2A2A] text-[0.8125rem] font-bold text-[#FFFFFF]">
                      {prov.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <UserDisplayName
                        name={prov.fullName}
                        isVerified={prov.isVerified === true}
                        size="sm"
                      />
                      <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {prov.profession} · {prov.commune}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FF7A00] px-3 py-1 text-[0.75rem] font-bold text-[#FFFFFF]">
                      Écrire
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
