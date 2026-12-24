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
import { SungaListReveal } from './SungaMotion';

interface MissionTimelineProps {
  events: readonly MissionTimelineEvent[];
}

function getEventVisual(type: MissionTimelineEvent['type']) {
  switch (type) {
    case 'request_created':
    case 'marked_awaiting':
      return {
        Icon: Clock,
        nodeClass:
          'border-[#E2E2DE] bg-[#F8F8F7] text-[#3F3F3D] dark:border-[#343430] dark:bg-[#222220] dark:text-[#D4D4D0]',
      };
    case 'quote_sent':
    case 'quote_revised':
    case 'counter_offer_sent':
      return {
        Icon: FileText,
        nodeClass:
          'border-[#F0CFAF] bg-[#FFF6EC] text-[#C85A00] dark:border-[#5C3616] dark:bg-[#2B1D12] dark:text-[#FF9838]',
      };
    case 'quote_accepted':
    case 'counter_offer_accepted':
    case 'mission_accepted':
    case 'mission_confirmed_completed':
    case 'dispute_resolved':
      return {
        Icon: CheckCircle2,
        nodeClass:
          'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#151515]',
      };
    case 'mission_started':
      return {
        Icon: Wrench,
        nodeClass: 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]',
      };
    case 'work_declared_completed':
      return {
        Icon: Send,
        nodeClass:
          'border-[#F0CFAF] bg-[#FFF6EC] text-[#C85A00] dark:border-[#5C3616] dark:bg-[#2B1D12] dark:text-[#FF9838]',
      };
    case 'dispute_opened':
    case 'quote_declined':
    case 'counter_offer_declined':
    case 'mission_declined':
    case 'mission_cancelled':
      return {
        Icon: type === 'dispute_opened' ? AlertCircle : XCircle,
        nodeClass:
          'border-[#F0CBC8] bg-[#FDF5F4] text-[#A6281E] dark:border-[#4D2421] dark:bg-[#281615] dark:text-[#F89C95]',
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
      <p className="py-3 text-[0.875rem] text-[#666664] dark:text-[#A3A3A0]">
        Aucun événement enregistré pour cette mission.
      </p>
    );
  }

  return (
    <ol className="relative space-y-0">
      {ordered.map((event, idx) => {
        const { Icon, nodeClass } = getEventVisual(event.type);
        const isLast = idx === ordered.length - 1;

        return (
          <li key={event.id} className="relative">
            <SungaListReveal
              index={idx}
              className="relative flex items-start gap-3.5 pb-5 last:pb-0"
            >
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className="absolute top-7 bottom-0 start-[13px] w-px bg-[#E6E6E2] dark:bg-[#2C2C29]"
                />
              ) : null}

              <span
                className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${nodeClass}`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              </span>

              <div className={`min-w-0 flex-1 ${!isLast ? 'pb-1' : ''}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <p
                    className={`text-[0.875rem] leading-snug ${
                      isLast
                        ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                        : 'font-semibold text-[#2E2E2C] dark:text-[#E2E2DE]'
                    }`}
                  >
                    {event.label}
                  </p>
                  <time className="shrink-0 whitespace-nowrap text-[0.75rem] tabular-nums text-[#7A7A77] dark:text-[#91918D]">
                    {formatMissionDateTime(event.timestamp)}
                  </time>
                </div>

                <p className="mt-0.5 text-[0.75rem] font-medium text-[#666664] dark:text-[#A3A3A0]">
                  {event.actorName}
                  <span className="mx-1.5 text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
                    ·
                  </span>
                  {event.actorRole === 'client' ? 'Client' : 'Prestataire'}
                </p>

                {event.detail ? (
                  <p className="mt-1.5 rounded-xl bg-[#F8F8F7] px-3 py-2 text-[0.8125rem] leading-relaxed text-[#3F3F3D] dark:bg-[#1E1E1D] dark:text-[#D4D4D0]">
                    {event.detail}
                  </p>
                ) : null}
              </div>
            </SungaListReveal>
          </li>
        );
      })}
    </ol>
  );
};
