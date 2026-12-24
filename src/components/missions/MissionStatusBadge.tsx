import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Send,
  Wrench,
  XCircle,
} from 'lucide-react';
import { MISSION_STAGE_META } from '../../missions/missionRules';
import { MissionWorkflowStage } from '../../missions/missionTypes';

interface MissionStatusBadgeProps {
  stage: MissionWorkflowStage;
  compact?: boolean;
  variant?: 'pill' | 'plain' | 'subtle';
}

const STAGE_TEXT_TONES: Record<MissionWorkflowStage, string> = {
  requested: 'text-[#C25A00] dark:text-[#FF9E44]',
  awaiting_response: 'text-[#5C5C5A] dark:text-[#BDBDBA]',
  quote_sent: 'text-[#3F3F3D] dark:text-[#D4D4D0]',
  quote_accepted: 'text-[#151515] dark:text-[#FFFFFF]',
  accepted: 'text-[#151515] dark:text-[#FFFFFF]',
  in_progress: 'text-[#D96500] dark:text-[#FF922E]',
  work_declared_completed: 'text-[#9E5300] dark:text-[#FFB36B]',
  completed: 'text-[#1D6B44] dark:text-[#6EE7A8]',
  cancelled: 'text-[#A6281E] dark:text-[#F89C95]',
  disputed: 'text-[#A6281E] dark:text-[#F89C95]',
};

const STAGE_SUBTLE_CLASSES: Record<MissionWorkflowStage, string> = {
  requested:
    'border-[#F0D3B8] bg-[#FFF8F1] text-[#B85400] dark:border-[#4D3018] dark:bg-[#241A12] dark:text-[#FF9E44]',
  awaiting_response:
    'border-[#E4E4E1] bg-[#F7F7F5] text-[#52524F] dark:border-[#32322F] dark:bg-[#212120] dark:text-[#D4D4D0]',
  quote_sent:
    'border-[#E0E0DC] bg-[#F7F7F5] text-[#151515] dark:border-[#333330] dark:bg-[#222220] dark:text-[#F2F2EE]',
  quote_accepted:
    'border-[#D6D6D2] bg-[#F4F4F2] text-[#151515] dark:border-[#383835] dark:bg-[#252523] dark:text-[#FFFFFF]',
  accepted:
    'border-[#D6D6D2] bg-[#F4F4F2] text-[#151515] dark:border-[#383835] dark:bg-[#252523] dark:text-[#FFFFFF]',
  in_progress:
    'border-[#F4CFA9] bg-[#FFF6EC] text-[#C85A00] dark:border-[#5C3616] dark:bg-[#291C12] dark:text-[#FF9838]',
  work_declared_completed:
    'border-[#EFD6B8] bg-[#FFF9F2] text-[#9E5300] dark:border-[#523919] dark:bg-[#261D13] dark:text-[#FFB36B]',
  completed:
    'border-[#CEE3D7] bg-[#F4FAF6] text-[#1B6440] dark:border-[#244233] dark:bg-[#15241C] dark:text-[#7CE8AF]',
  cancelled:
    'border-[#F0CBC8] bg-[#FDF5F4] text-[#A6281E] dark:border-[#4D2421] dark:bg-[#281615] dark:text-[#F89C95]',
  disputed:
    'border-[#EBABA6] bg-[#FDF2F1] text-[#9E1F16] dark:border-[#632622] dark:bg-[#2F1614] dark:text-[#FCA5A0]',
};

function getStageIcon(stage: MissionWorkflowStage) {
  switch (stage) {
    case 'requested':
    case 'awaiting_response':
      return Clock;
    case 'quote_sent':
      return FileText;
    case 'quote_accepted':
    case 'accepted':
    case 'completed':
      return CheckCircle2;
    case 'in_progress':
      return Wrench;
    case 'work_declared_completed':
      return Send;
    case 'cancelled':
      return XCircle;
    case 'disputed':
      return AlertTriangle;
  }
}

export const MissionStatusBadge: React.FC<MissionStatusBadgeProps> = ({
  stage,
  compact = false,
  variant = 'plain',
}) => {
  const meta = MISSION_STAGE_META[stage];
  const Icon = getStageIcon(stage);
  const label = compact ? meta.shortLabel : meta.label;

  if (variant === 'plain') {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap text-[0.75rem] font-semibold leading-none transition-colors duration-200 ${STAGE_TEXT_TONES[stage]}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[0.75rem] font-semibold leading-none transition-colors duration-200 ${STAGE_SUBTLE_CLASSES[stage]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
};

export const LocalDemoDataBadge: React.FC = () => (
  <span className="text-[0.75rem] font-medium text-[#666664] dark:text-[#A3A3A0]">
    Démo locale
  </span>
);
