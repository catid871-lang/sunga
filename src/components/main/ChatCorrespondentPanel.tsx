import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  BellOff,
  BellRing,
  Briefcase,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  FileText,
  MapPin,
  Plus,
  UserCheck,
  X,
} from 'lucide-react';
import { DemoConversation, DemoProvider, DEMO_PROVIDERS } from '../../data/sungaMockData';
import { useMissions } from '../../missions/MissionContext';
import { formatMissionDualAmount } from '../../missions/missionRules';
import { formatParticipantRoleLabel } from '../../chat/chatRules';
import { MissionStatusBadge } from '../missions/MissionStatusBadge';
import { UserDisplayName } from '../UserDisplayName';

interface ChatCorrespondentPanelProps {
  isOpen: boolean;
  conversation: DemoConversation;
  onClose: () => void;
  onOpenProviderProfile?: (provider: DemoProvider) => void;
  onOpenClientProfile?: () => void;
  onOpenMissionDetail?: (missionId: string) => void;
  onRequestMissionQuote?: (provider: DemoProvider) => void;
  onToggleArchive: (conversationId: string, archived: boolean) => void;
  onToggleMute: (conversationId: string) => void;
  onMarkAsRead: (conversationId: string) => void;
}

export const ChatCorrespondentPanel: React.FC<ChatCorrespondentPanelProps> = ({
  isOpen,
  conversation,
  onClose,
  onOpenProviderProfile,
  onOpenClientProfile,
  onOpenMissionDetail,
  onRequestMissionQuote,
  onToggleArchive,
  onToggleMute,
  onMarkAsRead,
}) => {
  const { missions } = useMissions();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  const isRemote = conversation.dataSource === 'supabase_remote';
  const roleLabel = formatParticipantRoleLabel(conversation.participantRole);
  const isClientPeer =
    conversation.participantAccountType === 'client' ||
    (!conversation.participantAccountType && roleLabel.toLowerCase() === 'client');

  const matchedProvider: DemoProvider | null = useMemo(() => {
    // Séparation stricte : ne jamais mélanger DEMO_PROVIDERS dans une conversation Supabase réelle.
    if (!isRemote) {
      if (conversation.providerId) {
        const found = DEMO_PROVIDERS.find((p) => p.id === conversation.providerId);
        if (found) return found;
      }
      const byName = DEMO_PROVIDERS.find(
        (p) => p.fullName.toLowerCase() === conversation.participantName.toLowerCase(),
      );
      if (byName) return byName;
    }

    return {
      id: conversation.participantUserId || conversation.providerId || conversation.id,
      fullName: conversation.participantName,
      initials: conversation.initials,
      accentShade: '#151515',
      profession: conversation.participantRole || 'Prestataire SUNGA',
      categoryId: 'autres',
      commune: conversation.locationLabel?.split(',')[0]?.trim() || 'Kinshasa',
      quartier: conversation.locationLabel?.split(',')[1]?.trim() || '',
      rating: 0,
      reviewCount: 0,
      basePriceFc: 0,
      priceLabel: 'Sur devis',
      isVerified: conversation.isVerified === true,
      isAvailableNow: Boolean(conversation.isOnline),
      isRecommended: false,
      yearsExperience: 0,
      skills: [],
      bio: '',
      shortDescription: conversation.participantRole,
      portfolioPlaceholders: [],
      videoDemoTitle: '',
      avatarMediaUrl: conversation.avatarUrl || '',
      realisationGallery: [],
      interventionZone: conversation.locationLabel || 'Kinshasa',
      availabilitySchedule: '',
      demoReviews: [],
      isDemo: Boolean(conversation.isDemo),
      hasRating: false,
      hasBasePrice: false,
      availabilityKnown: Boolean(conversation.availabilityKnown),
      yearsExperienceKnown: false,
      categoryKnown: false,
    };
  }, [conversation, isRemote]);

  const linkedMissions = useMemo(() => {
    const nameLower = conversation.participantName.toLowerCase();
    return missions.filter(
      (m) =>
        (conversation.providerId && m.providerId === conversation.providerId) ||
        m.provider.fullName.toLowerCase() === nameLower,
    );
  }, [missions, conversation.providerId, conversation.participantName]);

  if (!isOpen) return null;

  const isArchived = Boolean(conversation.isArchived);
  const isMuted = Boolean(conversation.muted);
  const showAvailability = conversation.availabilityKnown === true;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#151515]/55"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Informations sur ${conversation.participantName}`}
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-[#E5E5E5] bg-[#FFFFFF] text-[#151515] shadow-2xl dark:border-[#2A2A2A] dark:bg-[#151515] dark:text-[#FFFFFF]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E5E5E5] px-4 py-3.5 sm:px-5 dark:border-[#2A2A2A]">
          <h2 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF]">Correspondant</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les informations"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] bg-[#F6F6F6] text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#242424] dark:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Identité */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#E5E5E5] bg-[#F6F6F6] p-4 dark:border-[#2A2A2A] dark:bg-[#1E1E1E]">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFFFFF] bg-[#151515] text-[1.125rem] font-bold text-[#FFFFFF] shadow-sm dark:border-[#333333] dark:bg-[#2A2A2A]">
              {conversation.avatarUrl && !imgFailed ? (
                <img
                  src={conversation.avatarUrl}
                  alt={conversation.participantName}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{conversation.initials}</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <UserDisplayName
                name={conversation.participantName}
                isVerified={conversation.isVerified === true}
                size="md"
                nameClassName="font-extrabold text-[#151515] dark:text-[#FFFFFF]"
              />
              {roleLabel ? (
                <p className="mt-0.5 flex items-center gap-1.5 text-[0.875rem] font-semibold text-[#FF7A00]">
                  <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{roleLabel}</span>
                </p>
              ) : null}
              {conversation.locationLabel ? (
                <p className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-[#4A4A4A] dark:text-[#BDBDBD]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6E6E6E] dark:text-[#9E9E9E]" aria-hidden="true" />
                  <span className="truncate">{conversation.locationLabel}</span>
                </p>
              ) : null}
              {showAvailability ? (
                <p className="mt-1 flex items-center gap-1.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#E5E5E5]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      conversation.isOnline ? 'bg-[#FF7A00]' : 'bg-[#9E9E9E]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{conversation.isOnline ? 'Disponible' : 'Hors ligne'}</span>
                </p>
              ) : null}
            </div>
          </div>

          {/* Profil public (prestataire ou client) */}
          {((!isClientPeer && onOpenProviderProfile && matchedProvider) ||
            (isClientPeer && onOpenClientProfile)) ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (!isClientPeer && onOpenProviderProfile && matchedProvider) {
                  onOpenProviderProfile(matchedProvider);
                } else {
                  onOpenClientProfile?.();
                }
              }}
              className="flex min-h-[46px] w-full cursor-pointer items-center justify-between rounded-xl bg-[#151515] px-4 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#2B2B2B] dark:bg-[#FF7A00] dark:hover:bg-[#E56D00]"
            >
              <span className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#FF7A00] dark:text-[#FFFFFF]" aria-hidden="true" />
                <span>Voir le profil public</span>
              </span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}

          {/* Missions & Devis associés (masqué côté client) */}
          {onOpenMissionDetail || onRequestMissionQuote ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  <ClipboardList className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                  <span>Missions associées ({linkedMissions.length})</span>
                </h3>

                {!isClientPeer && onRequestMissionQuote && matchedProvider ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestMissionQuote(matchedProvider);
                    }}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-[#FF7A00] px-2.5 py-1 text-[0.75rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Demander un devis</span>
                  </button>
                ) : null}
              </div>

              {linkedMissions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E5E5E5] bg-[#F6F6F6] p-3.5 text-[0.8125rem] text-[#4A4A4A] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#BDBDBD]">
                  Aucune mission associée pour le moment.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {linkedMissions.map((mission) => (
                    <li
                      key={mission.id}
                      className="rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] p-3 dark:border-[#2E2E2E] dark:bg-[#1E1E1E]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[0.72rem] font-bold text-[#6E6E6E] dark:text-[#A3A3A3]">
                          {mission.reference}
                        </span>
                        <MissionStatusBadge stage={mission.stage} />
                      </div>
                      <p className="mt-1 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                        {mission.title}
                      </p>
                      {mission.quote ? (
                        <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-[#FFF4EB] px-2.5 py-1 text-[0.75rem] font-semibold text-[#151515] dark:bg-[#2B1D12] dark:text-[#FFFFFF]">
                          <FileText className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                          <span>
                            Devis :{' '}
                            {formatMissionDualAmount(
                              mission.quote.amount,
                              mission.quote.currency,
                            )}
                          </span>
                        </div>
                      ) : null}
                      {onOpenMissionDetail ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenMissionDetail(mission.id);
                          }}
                          className="mt-2.5 inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-[#F6F6F6] px-3 text-[0.8125rem] font-bold text-[#151515] hover:border-[#FF7A00] hover:text-[#FF7A00] dark:border-[#333333] dark:bg-[#262626] dark:text-[#FFFFFF]"
                        >
                          <span>Voir le détail de la mission</span>
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {/* Actions sur la discussion */}
          <section className="space-y-2 border-t border-[#E5E5E5] pt-4 dark:border-[#2A2A2A]">
            <h3 className="text-[0.8125rem] font-bold uppercase tracking-wide text-[#6E6E6E] dark:text-[#A3A3A3]">
              Discussion
            </h3>

            {conversation.unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => onMarkAsRead(conversation.id)}
                className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                <CheckCheck className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Marquer comme lu</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onToggleMute(conversation.id)}
              className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
            >
              {isMuted ? (
                <BellRing className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              ) : (
                <BellOff className="h-4 w-4 text-[#4A4A4A] dark:text-[#A3A3A3]" aria-hidden="true" />
              )}
              <span>{isMuted ? 'Réactiver les sons' : 'Couper les sons'}</span>
            </button>

            {!isRemote ? (
              <button
                type="button"
                onClick={() => {
                  onToggleArchive(conversation.id, !isArchived);
                  onClose();
                }}
                className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
              >
                {isArchived ? (
                  <ArchiveRestore className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                ) : (
                  <Archive className="h-4 w-4 text-[#4A4A4A] dark:text-[#A3A3A3]" aria-hidden="true" />
                )}
                <span>{isArchived ? 'Désarchiver la discussion' : 'Archiver la discussion'}</span>
              </button>
            ) : null}
          </section>
        </div>
      </aside>
    </div>
  );
};
