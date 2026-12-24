import React from 'react';
import {
  BriefcaseBusiness,
  ChevronRight,
  KeyRound,
  Laptop,
  MapPin,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  canPerformMissionAction,
  missionRequiresActorAction,
  resolveMissionDisplayData,
} from '../../missions/missionRules';
import { MissionActorRole, MissionRecord } from '../../missions/missionTypes';
import { MissionStatusBadge } from './MissionStatusBadge';

export interface MissionCardProps {
  mission: MissionRecord;
  role: MissionActorRole;
  onOpen: (mission: MissionRecord) => void;
  showDivider?: boolean;
}

function getTradeIcon(profession?: string | null, title?: string) {
  const hay = `${profession ?? ''} ${title ?? ''}`.toLowerCase();
  if (
    hay.includes('électric') ||
    hay.includes('electric') ||
    hay.includes('disjonct') ||
    hay.includes('led')
  ) {
    return Zap;
  }
  if (hay.includes('serrur') || hay.includes('portail') || hay.includes('verrou')) {
    return KeyRound;
  }
  if (hay.includes('ménag') || hay.includes('nettoy') || hay.includes('entretien')) {
    return Sparkles;
  }
  if (
    hay.includes('informati') ||
    hay.includes('wi-fi') ||
    hay.includes('réseau') ||
    hay.includes('routeur')
  ) {
    return Laptop;
  }
  if (
    hay.includes('plomb') ||
    hay.includes('frigor') ||
    hay.includes('climat') ||
    hay.includes('fuite')
  ) {
    return Wrench;
  }
  return BriefcaseBusiness;
}

export function resolveMissionRowActionLabel(
  mission: MissionRecord,
  role: MissionActorRole,
): { label: string; emphasized: boolean } {
  if (role === 'provider') {
    if (
      mission.counterOffer?.status === 'pending' &&
      mission.counterOffer.proposedBy === 'client'
    ) {
      return { label: 'Examiner l’offre', emphasized: true };
    }
    if (canPerformMissionAction(mission, role, 'send_quote').allowed) {
      return { label: 'Proposer un devis', emphasized: true };
    }
    if (canPerformMissionAction(mission, role, 'start_mission').allowed) {
      return { label: 'Démarrer', emphasized: true };
    }
    if (canPerformMissionAction(mission, role, 'declare_completed').allowed) {
      return { label: 'Déclarer terminé', emphasized: false };
    }
    return { label: 'Voir le détail', emphasized: false };
  }

  if (
    mission.counterOffer?.status === 'pending' &&
    mission.counterOffer.proposedBy === 'provider'
  ) {
    return { label: 'Examiner l’offre', emphasized: true };
  }
  if (mission.stage === 'quote_sent') {
    return { label: 'Consulter le devis', emphasized: true };
  }
  if (canPerformMissionAction(mission, role, 'confirm_completed').allowed) {
    return { label: 'Confirmer la fin', emphasized: true };
  }
  return { label: 'Voir le détail', emphasized: false };
}

export const MissionCard: React.FC<MissionCardProps> = ({
  mission,
  role,
  onOpen,
  showDivider = false,
}) => {
  const display = resolveMissionDisplayData(mission, role);
  const needsAction = missionRequiresActorAction(mission, role);
  const TradeIcon = getTradeIcon(
    mission.serviceCategory || mission.provider.profession,
    mission.title,
  );
  const actionMeta = resolveMissionRowActionLabel(mission, role);
  const categoryLabel =
    mission.serviceCategory?.trim() || mission.provider.profession?.trim() || null;
  const locationText =
    mission.locationLabel?.trim() ||
    [mission.client.commune, mission.client.quartier].filter(Boolean).join(', ') ||
    null;
  const isUnpriced = display.amountLabel === 'À définir';

  const secondaryMetaParts = [
    categoryLabel,
    display.interlocutorName,
    display.dateLabel,
  ].filter((part): part is string => Boolean(part && part.trim()));

  return (
    <button
      type="button"
      onClick={() => onOpen(mission)}
      className="sunga-pressable group relative flex w-full cursor-pointer items-start gap-3.5 bg-transparent px-4 py-4 text-start hover:bg-[#F9F9F8] active:bg-[#F3F3F1] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#1B1B1A] dark:active:bg-[#222220] sm:px-5 sm:py-4.5"
    >
      {/* Icône métier épurée — neutre par défaut, accent sobre si action attendue */}
      <span
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
          needsAction
            ? 'bg-[#FFF3E8] text-[#D96500] dark:bg-[#2B1D12] dark:text-[#FF9838]'
            : 'bg-[#F3F3F1] text-[#3F3F3D] group-hover:bg-[#ECECE9] dark:bg-[#222220] dark:text-[#D4D4D0] dark:group-hover:bg-[#2A2A27]'
        }`}
      >
        <TradeIcon className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden="true" />
      </span>

      {/* Corps éditorial */}
      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Ligne 1 : Titre + Montant desktop */}
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-[0.96875rem] font-bold leading-snug tracking-[-0.012em] text-[#151515] transition-colors duration-150 group-hover:text-[#FF7A00] dark:text-[#FFFFFF] sm:text-[1rem]">
            {mission.title}
          </h3>

          <span
            className={`hidden shrink-0 whitespace-nowrap text-[0.9375rem] tabular-nums leading-snug sm:inline ${
              isUnpriced
                ? 'font-medium text-[#7A7A77] dark:text-[#8E8E8A]'
                : 'font-extrabold text-[#151515] dark:text-[#FFFFFF]'
            }`}
          >
            {display.amountLabel}
          </span>
        </div>

        {/* Ligne 2 : Catégorie · Client · Date (métadonnées nues sans pills) */}
        {secondaryMetaParts.length > 0 ? (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8125rem] leading-snug text-[#666664] dark:text-[#A3A3A0]">
            {secondaryMetaParts.map((part, index) => (
              <React.Fragment key={`${part}-${index}`}>
                {index > 0 ? (
                  <span className="text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
                    ·
                  </span>
                ) : null}
                <span className={index === 0 ? 'font-medium text-[#3F3F3D] dark:text-[#D4D4D0]' : ''}>
                  {part}
                </span>
              </React.Fragment>
            ))}
          </p>
        ) : null}

        {/* Ligne 3 : Localisation + montant mobile */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[0.75rem] text-[#7A7A77] dark:text-[#91918D]">
          {locationText ? (
            <span className="inline-flex min-w-0 items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9A9A96] dark:text-[#6E6E6A]" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{locationText}</span>
            </span>
          ) : (
            <span />
          )}

          <span
            className={`whitespace-nowrap text-[0.875rem] tabular-nums leading-none sm:hidden ${
              isUnpriced
                ? 'font-medium text-[#7A7A77] dark:text-[#8E8E8A]'
                : 'font-extrabold text-[#151515] dark:text-[#FFFFFF]'
            }`}
          >
            {display.amountLabel}
          </span>
        </div>

        {/* Ligne 4 : Statut sobre + action contextuelle */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <MissionStatusBadge stage={mission.stage} compact variant="plain" />

          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.75rem] font-semibold transition-colors duration-150 ${
              actionMeta.emphasized
                ? 'text-[#D96500] group-hover:text-[#FF7A00] dark:text-[#FF9838]'
                : 'text-[#6E6E6A] group-hover:text-[#151515] dark:text-[#8E8E8A] dark:group-hover:text-[#FFFFFF]'
            }`}
          >
            <span>{actionMeta.label}</span>
            <ChevronRight
              className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </span>
        </div>
      </div>

      {showDivider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 start-4 end-4 h-px bg-[#ECECE9] dark:bg-[#262624] sm:start-[74px] sm:end-5"
        />
      ) : null}
    </button>
  );
};
