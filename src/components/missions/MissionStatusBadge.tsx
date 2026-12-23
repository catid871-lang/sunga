import React from 'react';
import { MISSION_STAGE_META } from '../../missions/missionRules';
import { MissionWorkflowStage } from '../../missions/missionTypes';

interface MissionStatusBadgeProps {
  stage: MissionWorkflowStage;
  compact?: boolean;
  variant?: 'pill' | 'plain';
}

const STAGE_PILL_CLASSES: Record<MissionWorkflowStage, string> = {
  requested:
    'bg-[#FFF3E6] text-[#C85A00] border-[#FFD7AE] dark:bg-[#2E1E12] dark:text-[#FF9E44] dark:border-[#5C3618]',
  awaiting_response:
    'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7] dark:bg-[#262629] dark:text-[#D4D4D8] dark:border-[#3F3F46]',
  quote_sent:
    'bg-[#EBF4FF] text-[#1D5FBF] border-[#C9E0FF] dark:bg-[#16273B] dark:text-[#60A5FA] dark:border-[#244366]',
  quote_accepted:
    'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE] dark:bg-[#1F2340] dark:text-[#A5B4FC] dark:border-[#313866]',
  accepted:
    'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE] dark:bg-[#1F2340] dark:text-[#A5B4FC] dark:border-[#313866]',
  in_progress:
    'bg-[#FF7A00] text-[#FFFFFF] border-[#FF7A00] dark:bg-[#FF7A00] dark:text-[#FFFFFF] dark:border-[#FF7A00]',
  work_declared_completed:
    'bg-[#FFF6E5] text-[#A85F00] border-[#FDE2A8] dark:bg-[#2F2410] dark:text-[#FBBF24] dark:border-[#544018]',
  completed:
    'bg-[#E7F8F1] text-[#0E7A52] border-[#BCEAD5] dark:bg-[#122B22] dark:text-[#34D399] dark:border-[#1E4D3B]',
  cancelled:
    'bg-[#FEF2F2] text-[#B42318] border-[#FECACA] dark:bg-[#311717] dark:text-[#FCA5A5] dark:border-[#5A2424]',
  disputed:
    'bg-[#FEF2F2] text-[#B42318] border-[#F87171] dark:bg-[#3A1616] dark:text-[#FCA5A5] dark:border-[#991B1B]',
};

const STAGE_PLAIN_TEXT_CLASSES: Record<MissionWorkflowStage, string> = {
  requested: 'text-[#C85A00] dark:text-[#FF9E44]',
  awaiting_response: 'text-[#52525B] dark:text-[#D4D4D8]',
  quote_sent: 'text-[#1D5FBF] dark:text-[#60A5FA]',
  quote_accepted: 'text-[#4338CA] dark:text-[#A5B4FC]',
  accepted: 'text-[#4338CA] dark:text-[#A5B4FC]',
  in_progress: 'text-[#FF7A00] dark:text-[#FF9A3D]',
  work_declared_completed: 'text-[#A85F00] dark:text-[#FBBF24]',
  completed: 'text-[#0E7A52] dark:text-[#34D399]',
  cancelled: 'text-[#B42318] dark:text-[#FCA5A5]',
  disputed: 'text-[#B42318] dark:text-[#FCA5A5]',
};

export const MissionStatusBadge: React.FC<MissionStatusBadgeProps> = ({
  stage,
  compact = false,
  variant = 'pill',
}) => {
  const meta = MISSION_STAGE_META[stage];

  if (variant === 'plain') {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap text-[0.75rem] font-semibold leading-none ${STAGE_PLAIN_TEXT_CLASSES[stage]}`}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <span>{compact ? meta.shortLabel : meta.label}</span>
      </span>
    );
  }

  const colorClasses = STAGE_PILL_CLASSES[stage];

  if (compact) {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold leading-none ${colorClasses}`}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <span>{meta.shortLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[0.75rem] font-semibold leading-none ${colorClasses}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};

export const LocalDemoDataBadge: React.FC = () => (
  <span className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
    Démo locale
  </span>
);
