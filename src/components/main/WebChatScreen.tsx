import React, { useMemo, useState } from 'react';
import { ArrowLeft, MessageCircle, Search, Send } from 'lucide-react';
import { DemoConversation } from '../../data/sungaMockData';
import { filterConversations } from '../../utils/sungaLogic';
import { WebConversationItem } from './WebConversationItem';
import { WebMessageBubble } from './WebMessageBubble';

interface WebChatScreenProps {
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
}

export const WebChatScreen: React.FC<WebChatScreenProps> = ({
  conversations,
  activeConversationId,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');
  const [draftMessage, setDraftMessage] = useState('');

  const filteredConversations = useMemo(
    () => filterConversations(conversations, searchQuery, filterTab),
    [conversations, filterTab, searchQuery],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draftMessage.trim()) return;
    onSendMessage(activeConversation.id, draftMessage);
    setDraftMessage('');
  };

  const renderThread = (conv: DemoConversation) => (
    <div className="flex h-[min(70dvh,560px)] flex-col overflow-hidden rounded-[22px] border border-[#343B5C] bg-[#05091F]/90 backdrop-blur-xl">
      {/* En-tête discussion */}
      <div className="flex items-center gap-3 border-b border-[#343B5C]/75 bg-[#05091F] px-3.5 py-3">
        <button
          type="button"
          onClick={onCloseConversation}
          aria-label="Retour aux messages"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#F5F7FF] hover:bg-[#343B5C]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1426A8] text-[14px] font-bold text-[#F5F7FF]">
          {conv.initials}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15.5px] font-bold text-[#F5F7FF]">
            {conv.participantName}
          </h2>
          <p className="truncate text-[12px] text-[#087FF5]">
            {conv.isOnline
              ? 'En ligne (démonstration locale)'
              : 'Messagerie de démonstration'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCloseConversation}
          className="hidden min-h-[38px] cursor-pointer items-center rounded-xl border border-[#343B5C] px-3 text-[12.5px] font-medium text-[#F5F7FF]/80 hover:border-[#087FF5] hover:text-[#F5F7FF] lg:inline-flex"
        >
          Fermer
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        <div className="rounded-xl border border-[#087FF5]/35 bg-[#087FF5]/[0.1] px-3 py-2 text-center text-[12px] text-[#F5F7FF]/75">
          Conversation locale en mémoire : les messages ne sont pas envoyés à de vrais
          utilisateurs.
        </div>

        {conv.messages.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[#F5F7FF]/55">
            Démarrez cette conversation de démonstration ci-dessous.
          </p>
        ) : (
          conv.messages.map((msg) => <WebMessageBubble key={msg.id} message={msg} />)
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-end gap-2.5 border-t border-[#343B5C]/75 bg-[#05091F] p-3"
      >
        <input
          type="text"
          value={draftMessage}
          onChange={(e) => setDraftMessage(e.target.value)}
          placeholder="Écrire un message de démonstration..."
          aria-label="Écrire un message de démonstration"
          className="min-h-[44px] flex-1 rounded-xl border border-[#343B5C] bg-black/40 px-3.5 text-[14px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/45 focus:border-[#087FF5] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draftMessage.trim()}
          aria-label="Envoyer le message"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#087FF5] text-[#F5F7FF] transition-opacity hover:bg-[#087FF5]/90 disabled:cursor-not-allowed disabled:bg-[#343B5C]/50 disabled:opacity-50"
        >
          <Send className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </form>
    </div>
  );

  return (
    <div className="space-y-4 pb-4">
      <header>
        <h1 className="text-[23px] font-bold text-[#F5F7FF] sm:text-[26px]">Messages</h1>
        <p className="mt-1 text-[13.5px] text-[#F5F7FF]/70">
          Messagerie locale de démonstration (aucun envoi serveur).
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Liste des conversations (masquée sur mobile si une discussion est ouverte) */}
        <div
          className={`space-y-3 lg:col-span-5 ${
            activeConversation ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-[#343B5C] bg-[#05091F]/80 px-3.5 backdrop-blur-xl focus-within:border-[#087FF5]">
            <Search className="h-[18px] w-[18px] shrink-0 text-[#F5F7FF]/55" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une conversation..."
              aria-label="Rechercher une conversation"
              className="min-h-[42px] w-full flex-1 bg-transparent text-[14px] text-[#F5F7FF] placeholder:text-[#F5F7FF]/45 focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`min-h-[40px] cursor-pointer rounded-xl border px-4 text-[13px] font-medium transition-colors ${
                filterTab === 'all'
                  ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
                  : 'border-[#343B5C] bg-[#05091F]/75 text-[#F5F7FF]/75 hover:border-[#087FF5]/60'
              }`}
            >
              Tous
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('unread')}
              className={`min-h-[40px] cursor-pointer rounded-xl border px-4 text-[13px] font-medium transition-colors ${
                filterTab === 'unread'
                  ? 'border-[#087FF5] bg-[#087FF5] text-[#F5F7FF]'
                  : 'border-[#343B5C] bg-[#05091F]/75 text-[#F5F7FF]/75 hover:border-[#087FF5]/60'
              }`}
            >
              Non lus
            </button>
          </div>

          <div className="space-y-2.5">
            {filteredConversations.length === 0 ? (
              <div className="rounded-2xl border border-[#343B5C] bg-[#05091F]/75 p-6 text-center text-[13.5px] text-[#F5F7FF]/65">
                Aucune conversation ne correspond à ce filtre.
              </div>
            ) : (
              filteredConversations.map((conv) => (
                <WebConversationItem
                  key={conv.id}
                  conversation={conv}
                  active={conv.id === activeConversationId}
                  onSelect={(item) => onOpenConversation(item.id)}
                />
              ))
            )}
          </div>
        </div>

        {/* Fil de discussion actif */}
        <div
          className={`lg:col-span-7 ${
            activeConversation ? 'block' : 'hidden lg:block'
          }`}
        >
          {activeConversation ? (
            renderThread(activeConversation)
          ) : (
            <div className="flex h-[420px] flex-col items-center justify-center rounded-[22px] border border-[#343B5C]/80 bg-[#05091F]/70 p-6 text-center backdrop-blur-xl">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#087FF5]/40 bg-[#087FF5]/[0.12] text-[#087FF5]">
                <MessageCircle className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-[17px] font-bold text-[#F5F7FF]">
                Sélectionnez une conversation
              </h2>
              <p className="mt-1.5 max-w-xs text-[13.5px] text-[#F5F7FF]/65">
                Choisissez un échange à gauche pour consulter l&apos;historique de
                démonstration ou envoyer un message local.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
