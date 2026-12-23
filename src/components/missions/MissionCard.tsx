import React from 'react';
import {
  BriefcaseBusiness,
  KeyRound,
  Laptop,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  missionRequiresActorAction,
  resolveMissionDisplayData,
} from '../../missions/missionRules';
import { MissionActorRole, MissionRecord } from '../../missions/missionTypes';
import { MissionStatusBadge } from './MissionStatusBadge';

interface MissionCardProps {
  mission: MissionRecord;
  role: MissionActorRole;
  onOpen: (mission: MissionRecord) => void;
  showDivider?: boolean;
}

interface TradeVisual {
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  circleClass: string;
}

function getTradeVisual(profession?: string, title?: string): TradeVisual {
  const hay = `${profession ?? ''} ${title ?? ''}`.toLowerCase();
  if (
    hay.includes('électric') ||
    hay.includes('electric') ||
    hay.includes('disjonct') ||
    hay.includes('led')
  ) {
    return {
      Icon: Zap,
      circleClass:
        'bg-[#FFF6E5] text-[#C87A00] dark:bg-[#2F2410] dark:text-[#FBBF24]',
    };
  }
  if (hay.includes('serrur') || hay.includes('portail') || hay.includes('verrou')) {
    return {
      Icon: KeyRound,
      circleClass:
        'bg-[#F1ECFE] text-[#6B3FD9] dark:bg-[#231A38] dark:text-[#A78BFA]',
    };
  }
  if (hay.includes('ménag') || hay.includes('nettoy') || hay.includes('entretien')) {
    return {
      Icon: Sparkles,
      circleClass:
        'bg-[#E7F8F1] text-[#0E8A5C] dark:bg-[#122B22] dark:text-[#34D399]',
    };
  }
  if (
    hay.includes('informati') ||
    hay.includes('wi-fi') ||
    hay.includes('réseau') ||
    hay.includes('routeur')
  ) {
    return {
      Icon: Laptop,
      circleClass:
        'bg-[#E6F6FA] text-[#0B7D96] dark:bg-[#102930] dark:text-[#38BDF8]',
    };
  }
  if (
    hay.includes('plomb') ||
    hay.includes('frigor') ||
    hay.includes('climat') ||
    hay.includes('fuite')
  ) {
    return {
      Icon: Wrench,
      circleClass:
        'bg-[#EBF4FF] text-[#1D6FE2] dark:bg-[#16273B] dark:text-[#60A5FA]',
    };
  }
  return {
    Icon: BriefcaseBusiness,
    circleClass:
      'bg-[#FFF4EB] text-[#D96500] dark:bg-[#2E1E12] dark:text-[#FF9A3D]',
  };
}

function extractFirstName(fullName?: string | null): string | null {
  const trimmed = fullName?.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0] ?? null;
}

export const MissionCard: React.FC<MissionCardProps> = ({
  mission,
  role,
  onOpen,
  showDivider = false,
}) => {
  const display = resolveMissionDisplayData(mission, role);
  const needsAction = missionRequiresActorAction(mission, role);
  const { Icon: TradeIcon, circleClass } = getTradeVisual(
    mission.provider.profession,
    mission.title,
  );
  const firstName = extractFirstName(display.interlocutorName);
  const isUnpriced = display.amountLabel === 'À définir';

  return (
    <button
      type="button"
      onClick={() => onOpen(mission)}
      className="group relative flex w-full cursor-pointer items-center gap-3 bg-transparent px-4 py-4 text-start transition-colors duration-100 hover:bg-[#FAFAFA] active:bg-[#F0F0F0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#1C1C1C] dark:active:bg-[#242424]"
    >
      <div
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${circleClass}`}
      >
        <TradeIcon className="h-[18px] w-[18px]" aria-hidden={true} />
        {needsAction ? (
          <span
            className="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FFFFFF] bg-[#FF7A00] dark:border-[#151515]"
            aria-label="Action requise"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[15px] font-semibold leading-snug text-[#151515] transition-colors group-hover:text-[#FF7A00] dark:text-[#FFFFFF]">
          {mission.title}
        </h3>

        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-[#6E6E6E] dark:text-[#A3A3A3]">
          {firstName ? <span className="truncate">{firstName}</span> : null}
          {firstName && display.dateLabel ? (
            <span aria-hidden="true">·</span>
          ) : null}
          {display.dateLabel ? <span className="shrink-0">{display.dateLabel}</span> : null}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-end justify-center gap-1 ps-1">
        <span
          className={`whitespace-nowrap text-[14px] tabular-nums leading-none ${
            isUnpriced
              ? 'font-medium text-[#7A7A7A] dark:text-[#A3A3A3]'
              : 'font-bold text-[#151515] dark:text-[#FFFFFF]'
          }`}
        >
          {display.amountLabel}
        </span>
        <MissionStatusBadge stage={mission.stage} compact variant="plain" />
      </div>

      {showDivider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 start-[68px] end-4 h-px bg-[#ECECEC] dark:bg-[#2A2A2A]"
        />
      ) : null}
    </button>
  );
};
