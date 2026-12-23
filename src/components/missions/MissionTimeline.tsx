import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Send,
  Wrench,
  XCircle,
} from 'lucide-react';
import { MissionTimelineEvent } from '../../missions/missionTypes';

interface MissionTimelineProps {
  events: readonly MissionTimelineEvent[];
}

function getEventIcon(type: MissionTimelineEvent['type']) {
  switch (type) {
    case 'request_created':
    case 'marked_awaiting':
      return {
        Icon: Clock,
        tone: 'bg-[#F5F5F5] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF]',
      };
    case 'quote_sent':
    case 'quote_revised':
    case 'counter_offer_sent':
      return {
        Icon: FileText,
        tone: 'bg-[#FFF4EB] dark:bg-[#2B1C11] text-[#FF7A00]',
      };
    case 'quote_accepted':
    case 'counter_offer_accepted':
    case 'mission_accepted':
    case 'mission_confirmed_completed':
    case 'dispute_resolved':
      return {
        Icon: CheckCircle2,
        tone: 'bg-[#151515] dark:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#151515]',
      };
    case 'mission_started':
      return {
        Icon: Wrench,
        tone: 'bg-[#FF7A00] text-[#FFFFFF]',
      };
    case 'work_declared_completed':
      return {
        Icon: Send,
        tone: 'bg-[#FFF4EB] dark:bg-[#2B1C11] text-[#FF7A00]',
      };
    case 'dispute_opened':
      return {
        Icon: AlertCircle,
        tone: 'bg-[#FEF3F2] dark:bg-[#2D1615] text-[#B42318]',
      };
    case 'quote_declined':
    case 'counter_offer_declined':
    case 'mission_declined':
    case 'mission_cancelled':
      return {
        Icon: XCircle,
        tone: 'bg-[#FEF3F2] dark:bg-[#2D1615] text-[#B42318]',
      };
  }
}

export function formatMissionDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MissionTimeline: React.FC<MissionTimelineProps> = ({ events }) => {
  const ordered = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  if (ordered.length === 0) {
    return (
      <p className="py-2 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
        Aucun événement enregistré.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4">
      {ordered.map((event, idx) => {
        const { Icon, tone } = getEventIcon(event.type);
        const isLast = idx === ordered.length - 1;

        return (
          <li key={event.id} className="relative flex items-start gap-3">
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute top-6 bottom-[-1rem] start-[11px] w-px bg-[#E5E5E5] dark:bg-[#2E2E2E]"
              />
            ) : null}

            <span
              className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone}`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
            </span>

            <div className="min-w-0 flex-1 pb-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <p className="text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {event.label}
                </p>
                <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {formatMissionDateTime(event.timestamp)}
                </span>
              </div>
              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {event.actorName} · {event.actorRole === 'client' ? 'Client' : 'Prestataire'}
              </p>
              {event.detail ? (
                <p className="mt-1 text-[0.8125rem] leading-5 text-[#4A4A4A] dark:text-[#D4D4D4]">
                  {event.detail}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
