import React, { useEffect, useState } from 'react';
import {
  BellOff,
  BellRing,
  Briefcase,
  CheckCheck,
  MapPin,
  MessageCircle,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { formatParticipantRoleLabel } from '../../chat/chatRules';
import { DemoConversation } from '../../data/sungaMockData';
import { UserDisplayName } from '../UserDisplayName';

interface ChatClientProfileModalProps {
  isOpen: boolean;
  conversation: DemoConversation;
  onClose: () => void;
  onToggleMute?: (conversationId: string) => void;
  onMarkAsRead?: (conversationId: string) => void;
}

/**
 * Affiche le profil public non sensible d'un correspondant (notamment Client)
 * directement depuis l'en-tête de discussion :
 * - Photo réelle (`avatar_path`) ou initiales
 * - Nom public sans mention générique si résolu
 * - Type de compte (`Client` / `Prestataire`)
 * - Badge vérifié conditionnel selon statut/expiration
 * - Zone d'activité / commune sans jamais exposer e-mail ni téléphone.
 */
export const ChatClientProfileModal: React.FC<ChatClientProfileModalProps> = ({
  isOpen,
  conversation,
  onClose,
  onToggleMute,
  onMarkAsRead,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const normalizedType = conversation.participantAccountType;
  const formattedRole = formatParticipantRoleLabel(conversation.participantRole);
  const accountTypeLabel =
    normalizedType === 'provider'
      ? 'Prestataire'
      : normalizedType === 'client'
        ? 'Client'
        : formattedRole || 'Membre SUNGA';
  const isProvider = normalizedType === 'provider' || formattedRole.toLowerCase() === 'prestataire';
  const isMuted = Boolean(conversation.muted);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Profil public de ${conversation.participantName}`}
        className="flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[#EAEAE8] bg-[#FFFFFF] text-[#151515] shadow-2xl dark:border-[#2A2A28] dark:bg-[#151515] dark:text-[#FFFFFF] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE8] px-4 py-3 dark:border-[#2A2A28] sm:px-5">
          <h2 className="text-[1rem] font-bold">Profil public</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le profil"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F4] text-[#151515] hover:bg-[#EAEAE8] focus-visible:outline-[3px] focus-visible:outline-[#b85c17] dark:bg-[#242422] dark:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-[#FF7A00]/30 bg-[#171514] text-[1.75rem] font-extrabold text-[#FFFFFF] shadow-sm dark:bg-[#2A2623]">
              {conversation.avatarUrl && !avatarFailed ? (
                <img
                  src={conversation.avatarUrl}
                  alt={conversation.participantName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{conversation.initials}</span>
              )}
            </div>

            <div className="mt-4 flex flex-col items-center gap-1.5">
              <UserDisplayName
                name={conversation.participantName}
                isVerified={conversation.isVerified === true}
                size="lg"
                nameClassName="text-[1.25rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]"
              />

              <div className="flex flex-wrap items-center justify-center gap-2 text-[0.8125rem] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF4EB] px-3 py-1 text-[#b85c17] dark:bg-[#2B1D12] dark:text-[#ffad5c]">
                  {isProvider ? (
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{accountTypeLabel}</span>
                </span>

                {conversation.isVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1D9BF0]/12 px-2.5 py-1 text-[#1D9BF0]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Vérifié</span>
                  </span>
                ) : null}
              </div>

              {conversation.locationLabel ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-[0.875rem] text-[#5f554d] dark:text-[#BDB5AE]">
                  <MapPin className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                  <span>{conversation.locationLabel}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EAEAE8] pt-4 dark:border-[#2A2A28]">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] focus-visible:outline-[3px] focus-visible:outline-[#b85c17]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Revenir à la discussion</span>
            </button>

            {onMarkAsRead && conversation.unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => onMarkAsRead(conversation.id)}
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#EAEAE8] bg-[#FFFFFF] px-4 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                <CheckCheck className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Marquer comme lu</span>
              </button>
            ) : null}

            {onToggleMute ? (
              <button
                type="button"
                onClick={() => onToggleMute(conversation.id)}
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#EAEAE8] bg-[#FFFFFF] px-4 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                {isMuted ? (
                  <BellRing className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                ) : (
                  <BellOff className="h-4 w-4 text-[#5f554d] dark:text-[#BDB5AE]" aria-hidden="true" />
                )}
                <span>{isMuted ? 'Réactiver les sons' : 'Couper les sons'}</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
