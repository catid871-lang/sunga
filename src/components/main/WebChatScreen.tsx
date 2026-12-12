import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DemoConversation } from '../../data/sungaMockData';
import { filterConversations } from '../../utils/sungaLogic';
import { WebChatConversationView } from './WebChatConversationView';
import { WebConversationItem } from './WebConversationItem';

interface WebChatScreenProps {
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
}

/**
 * Écran Messages :
 * - Affiche la liste des conversations avec recherche et filtres Tous/Non lus lorsque aucune conversation n'est active.
 * - Bascule automatiquement en mode plein écran (masquant le titre de liste et la navigation principale) dès qu'une conversation est sélectionnée.
 */
export const WebChatScreen: React.FC<WebChatScreenProps> = ({
  conversations,
  activeConversationId,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');

  const filteredConversations = useMemo(
    () => filterConversations(conversations, searchQuery, filterTab),
    [conversations, filterTab, searchQuery],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  // Situation B : Conversation ouverte (plein écran, sans titres superflus)
  if (activeConversation) {
    return (
      <WebChatConversationView
        conversation={activeConversation}
        onBack={onCloseConversation}
        onSendMessage={onSendMessage}
      />
    );
  }

  // Situation A : Liste des conversations
  return (
    <div className="space-y-4 pb-6">
      <header>
        <h1 className="text-[1.75rem] font-bold text-[#000000] sm:text-[2rem]">Messages</h1>
        <p className="mt-1 text-[1rem] leading-6 text-[#4D4D4D]">
          Messagerie locale de démonstration (aucun envoi serveur).
        </p>
      </header>

      {/* Barre de recherche */}
      <div className="flex min-h-[52px] items-center gap-2.5 rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] px-3.5 focus-within:border-[#FF7900]">
        <Search className="h-5 w-5 shrink-0 text-[#4D4D4D]" aria-hidden="true" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher une conversation..."
          aria-label="Rechercher une conversation"
          className="min-h-[46px] w-full flex-1 bg-transparent text-[1rem] text-[#000000] placeholder:text-[#737373] focus:outline-none"
        />
      </div>

      {/* Filtres Tous / Non lus */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={filterTab === 'all'}
          onClick={() => setFilterTab('all')}
          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] px-4 text-[0.9375rem] font-bold transition-colors ${
            filterTab === 'all'
              ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
              : 'border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] hover:border-[#FF7900]'
          }`}
        >
          <span>Tous</span>
        </button>
        <button
          type="button"
          aria-pressed={filterTab === 'unread'}
          onClick={() => setFilterTab('unread')}
          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] px-4 text-[0.9375rem] font-bold transition-colors ${
            filterTab === 'unread'
              ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
              : 'border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] hover:border-[#FF7900]'
          }`}
        >
          <span>Non lus</span>
        </button>
      </div>

      {/* Liste */}
      <div className="space-y-3">
        {filteredConversations.length === 0 ? (
          <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-6 text-center text-[0.9375rem] text-[#4D4D4D]">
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
  );
};
