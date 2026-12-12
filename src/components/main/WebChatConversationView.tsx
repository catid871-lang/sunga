import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  MoreVertical,
  Paperclip,
  Phone,
  Send,
  Video,
} from 'lucide-react';
import { DemoConversation } from '../../data/sungaMockData';
import { WebMessageBubble } from './WebMessageBubble';

interface WebChatConversationViewProps {
  conversation: DemoConversation;
  onBack: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
}

/**
 * Interface de conversation WhatsApp-style en plein écran :
 * - En-tête fixe avec avatar, nom, statut en ligne, boutons d'appel et menu 3 points
 * - Zone de message défilante occupant toute la hauteur
 * - Barre de saisie fixée en bas avec pièce jointe et bouton d'envoi orange
 * - S'affiche en plein écran en masquant la navigation principale
 */
export const WebChatConversationView: React.FC<WebChatConversationViewProps> = ({
  conversation,
  onBack,
  onSendMessage,
}) => {
  const [draftMessage, setDraftMessage] = useState('');
  const [showMenuDropdown, setShowMenuDropdown] = useState(false);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);

  const messageCount = conversation.messages.length;

  useEffect(() => {
    if (!messagesScrollRef.current) return;
    messagesScrollRef.current.scrollTop = messagesScrollRef.current.scrollHeight;
  }, [conversation.id, messageCount]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed) return;
    onSendMessage(conversation.id, trimmed);
    setDraftMessage('');
  };

  const handleAudioCall = () => {
    window.alert(`Appel audio simulé (démo) avec ${conversation.participantName}.`);
  };

  const handleVideoCall = () => {
    window.alert(`Appel vidéo simulé (démo) avec ${conversation.participantName}.`);
  };

  return (
    <div
      role="region"
      aria-label={`Conversation avec ${conversation.participantName}`}
      className="fixed inset-0 z-40 flex flex-col justify-between bg-[#FFFFFF] text-[#000000] lg:static lg:h-[calc(100vh-140px)] lg:rounded-[24px] lg:border-[1.5px] lg:border-[#D9D9D9] lg:shadow-md"
    >
      {/* En-tête horizontal fixe WhatsApp-style */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#D9D9D9] bg-[#FFFFFF] px-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour à la liste des conversations"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#000000] text-[1rem] font-bold text-[#FFFFFF]"
            aria-hidden="true"
          >
            {conversation.initials}
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-[1.125rem] font-bold text-[#000000]">
              {conversation.participantName}
            </h2>
            <p className="truncate text-[0.8125rem] font-medium text-[#FF7900]">
              {conversation.isOnline ? 'En ligne' : 'Vu récemment'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={handleAudioCall}
            aria-label={`Appel audio avec ${conversation.participantName}`}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
          >
            <Phone className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleVideoCall}
            aria-label={`Appel vidéo avec ${conversation.participantName}`}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
          >
            <Video className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMenuDropdown((prev) => !prev)}
              aria-label="Options de la conversation"
              aria-expanded={showMenuDropdown}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#FFFFFF] text-[#000000] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
            >
              <MoreVertical className="h-5 w-5" aria-hidden="true" />
            </button>

            {showMenuDropdown ? (
              <div className="absolute right-0 top-12 z-30 w-48 rounded-2xl border border-[#D9D9D9] bg-[#FFFFFF] p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenuDropdown(false);
                    window.alert('Informations du profil prestataire (démo).');
                  }}
                  className="w-full cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[0.875rem] font-medium text-[#000000] hover:bg-[#F2F2F2]"
                >
                  Voir le profil
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenuDropdown(false);
                    window.alert('Notifications de la discussion désactivées (démo).');
                  }}
                  className="w-full cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[0.875rem] font-medium text-[#000000] hover:bg-[#F2F2F2]"
                >
                  Couper les sons
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Zone de discussion défilante (remplit tout l'espace disponible) */}
      <div
        ref={messagesScrollRef}
        className="flex-1 space-y-3.5 overflow-y-auto bg-[#FFFFFF] px-4 py-5 sm:px-6"
      >
        <div className="mx-auto max-w-md rounded-2xl border border-[#FF7900]/40 bg-[#FF7900]/[0.08] px-4 py-3 text-center text-[0.875rem] leading-5 text-[#000000]">
          Conversation locale de démonstration chiffrée (démo). Les messages s&apos;affichent immédiatement en mémoire.
        </div>

        {conversation.messages.length === 0 ? (
          <div className="py-12 text-center text-[0.9375rem] text-[#737373]">
            Aucun message dans cet échange. Écrivez le premier message ci-dessous.
          </div>
        ) : (
          conversation.messages.map((msg) => (
            <WebMessageBubble key={msg.id} message={msg} />
          ))
        )}
      </div>

      {/* Barre de saisie fixée en bas */}
      <form
        onSubmit={handleSend}
        className="sticky bottom-0 z-20 flex items-end gap-2.5 border-t border-[#D9D9D9] bg-[#FFFFFF] px-4 py-3.5 sm:px-6"
      >
        <button
          type="button"
          onClick={() => window.alert('Pièce jointe (démo locale).')}
          aria-label="Joindre un fichier"
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] text-[#4D4D4D] transition-colors hover:border-[#FF7900] hover:text-[#FF7900]"
        >
          <Paperclip className="h-5 w-5" aria-hidden="true" />
        </button>

        <textarea
          value={draftMessage}
          onChange={(e) => setDraftMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend(e);
            }
          }}
          placeholder="Écrire un message..."
          aria-label="Écrire un message"
          rows={1}
          className="max-h-32 min-h-[48px] flex-1 resize-none rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] px-3.5 py-3 text-[1rem] text-[#000000] placeholder:text-[#737373] focus:border-[#FF7900] focus:bg-[#FFFFFF] focus:outline-none"
        />

        <button
          type="submit"
          disabled={!draftMessage.trim()}
          aria-label="Envoyer le message"
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#FF7900] bg-[#FF7900] text-[#FFFFFF] shadow-sm transition-colors hover:border-[#FF922E] hover:bg-[#FF922E] disabled:cursor-not-allowed disabled:border-[#D9D9D9] disabled:bg-[#F2F2F2] disabled:text-[#737373]"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
};
