import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BriefcaseBusiness,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  History,
  MapPin,
  MoreVertical,
  User,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  canPerformMissionAction,
  formatMissionDualAmount,
  resolveMissionPrimaryAction,
} from '../../missions/missionRules';
import {
  CancelMissionInput,
  CounterOfferInput,
  MissionActorRole,
  MissionOperationResult,
  MissionRecord,
  ReportDisputeInput,
  SubmitQuoteInput,
} from '../../missions/missionTypes';
import { CancelMissionModal, DisputeMissionModal } from './MissionModals';
import { MissionQuotePanel } from './MissionQuotePanel';
import { MissionStatusBadge } from './MissionStatusBadge';
import { formatMissionDateTime, MissionTimeline } from './MissionTimeline';

interface MissionDetailViewProps {
  mission: MissionRecord;
  role: MissionActorRole;
  onBack: () => void;
  onSubmitQuote: (input: SubmitQuoteInput) => MissionOperationResult;
  onAcceptQuote: () => MissionOperationResult;
  onDeclineQuote: (reason?: string) => MissionOperationResult;
  onSendCounterOffer: (input: CounterOfferInput) => MissionOperationResult;
  onAcceptCounterOffer: () => MissionOperationResult;
  onDeclineCounterOffer: () => MissionOperationResult;
  onAcceptRequest: () => MissionOperationResult;
  onDeclineRequest: (reason: string) => MissionOperationResult;
  onStartMission: () => MissionOperationResult;
  onDeclareCompleted: () => MissionOperationResult;
  onConfirmCompleted: () => MissionOperationResult;
  onCancel: (input: CancelMissionInput) => MissionOperationResult;
  onReportDispute: (input: ReportDisputeInput) => MissionOperationResult;
}

export const MissionDetailView: React.FC<MissionDetailViewProps> = ({
  mission,
  role,
  onBack,
  onSubmitQuote,
  onAcceptQuote,
  onDeclineQuote,
  onSendCounterOffer,
  onAcceptCounterOffer,
  onDeclineCounterOffer,
  onAcceptRequest,
  onDeclineRequest,
  onStartMission,
  onDeclareCompleted,
  onConfirmCompleted,
  onCancel,
  onReportDispute,
}) => {
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelModalMode, setCancelModalMode] = useState<'cancel' | 'decline' | null>(null);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showDates, setShowDates] = useState(false);
  const [showTimeline, setShowTimeline] = useState(true);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showMenu]);

  const canDeclineReq = canPerformMissionAction(mission, role, 'decline_request').allowed;
  const canCancel = canPerformMissionAction(mission, role, 'cancel').allowed;
  const canDispute = canPerformMissionAction(mission, role, 'report_dispute').allowed;
  const hasSecondaryActions = canDeclineReq || canCancel || canDispute;

  const primaryAction = resolveMissionPrimaryAction(mission, role);

  const hasAgreedAmount =
    mission.agreedAmount !== null &&
    mission.agreedAmount !== undefined &&
    Boolean(mission.agreedCurrency);

  const runAction = (fn: () => MissionOperationResult) => {
    setActionError(null);
    const res = fn();
    if (!res.success) {
      setActionError(res.error ?? 'Opération refusée.');
    }
  };

  const handlePrimaryAction = () => {
    if (!primaryAction) return;
    switch (primaryAction.action) {
      case 'accept_request':
        runAction(onAcceptRequest);
        break;
      case 'start_mission':
        runAction(onStartMission);
        break;
      case 'declare_completed':
        runAction(onDeclareCompleted);
        break;
      case 'confirm_completed':
        runAction(onConfirmCompleted);
        break;
    }
  };

  return (
    <div className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
      {/* A. EN-TÊTE */}
      <header className="flex items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour aux missions"
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full pe-3 ps-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F5F5F5] dark:hover:bg-[#242424]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            <span>Missions</span>
          </button>
          <span className="truncate text-[0.75rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
            {mission.reference}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <MissionStatusBadge stage={mission.stage} compact />

          {hasSecondaryActions ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowMenu((prev) => !prev)}
                aria-label="Actions secondaires"
                aria-expanded={showMenu}
                aria-haspopup="menu"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#242424]"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {showMenu ? (
                <div
                  role="menu"
                  aria-label="Actions secondaires sur la mission"
                  className="absolute end-0 top-[42px] z-30 w-56 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] py-1.5 shadow-xl"
                >
                  {canDeclineReq ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMenu(false);
                        setCancelModalMode('decline');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2 text-start text-[0.875rem] font-medium text-[#B42318] hover:bg-[#FEF3F2] dark:hover:bg-[#2D1615]"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Refuser la demande</span>
                    </button>
                  ) : null}

                  {canCancel ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMenu(false);
                        setCancelModalMode('cancel');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2 text-start text-[0.875rem] font-medium text-[#B42318] hover:bg-[#FEF3F2] dark:hover:bg-[#2D1615]"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Annuler la mission</span>
                    </button>
                  ) : null}

                  {canDispute ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMenu(false);
                        setShowDisputeModal(true);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2 text-start text-[0.875rem] font-medium text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#2A2A2A]"
                    >
                      <AlertCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                      <span>Signaler un problème</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {/* B. TITRE & C. DESCRIPTION */}
      <section className="space-y-3 py-4">
        <div>
          <h1 className="text-[1.25rem] font-extrabold leading-snug text-[#151515] dark:text-[#FFFFFF] sm:text-[1.375rem]">
            {mission.title}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {mission.provider.profession ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#151515] dark:text-[#FFFFFF]">
                <BriefcaseBusiness className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                <span>{mission.provider.profession}</span>
              </span>
            ) : null}
            {mission.createdAt ? (
              <>
                {mission.provider.profession ? <span aria-hidden="true">·</span> : null}
                <span>Créée le {formatMissionDateTime(mission.createdAt)}</span>
              </>
            ) : null}
            {mission.isDemo ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Démo locale</span>
              </>
            ) : null}
          </p>
        </div>

        <p className="text-[0.9375rem] leading-[1.6] text-[#3A3A3A] dark:text-[#D4D4D4]">
          {mission.description}
        </p>

        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[#B42318]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        ) : null}

        {mission.stage === 'cancelled' && mission.cancellationReason ? (
          <div className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-3.5">
            <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-[#B42318]">
              <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {mission.declinedByProvider
                  ? 'Refusée par le prestataire'
                  : `Annulée (${mission.cancelledBy === 'provider' ? 'prestataire' : 'client'})`}
              </span>
            </p>
            <p className="mt-1 text-[0.8125rem] text-[#151515]">{mission.cancellationReason}</p>
          </div>
        ) : null}
      </section>

      {/* D. CLIENT ET PRESTATAIRE & E. LOCALISATION */}
      <section className="space-y-2.5 py-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <User className="mt-0.5 h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Client
              </p>
              <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {mission.client.fullName}
              </p>
              {[mission.client.commune, mission.client.quartier].filter(Boolean).length > 0 ? (
                <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {[mission.client.commune, mission.client.quartier].filter(Boolean).join(', ')}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                Prestataire
              </p>
              <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {mission.provider.fullName}
              </p>
              {[mission.provider.profession, mission.provider.commune].filter(Boolean).length > 0 ? (
                <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {[mission.provider.profession, mission.provider.commune]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {mission.locationLabel || mission.preferredDate || hasAgreedAmount ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-[0.8125rem] text-[#4A4A4A] dark:text-[#D4D4D4]">
            {mission.locationLabel ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                <span>{mission.locationLabel}</span>
              </span>
            ) : null}
            {mission.preferredDate ? (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#6E6E6E]" aria-hidden="true" />
                <span>Intervention souhaitée : {mission.preferredDate}</span>
              </span>
            ) : null}
            {hasAgreedAmount ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#151515] dark:text-[#FFFFFF]">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                <span>
                  Montant convenu :{' '}
                  {formatMissionDualAmount(mission.agreedAmount!, mission.agreedCurrency!)}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* F. MONTANT ET DEVIS */}
      <MissionQuotePanel
        mission={mission}
        role={role}
        onSubmitQuote={onSubmitQuote}
        onAcceptQuote={onAcceptQuote}
        onDeclineQuote={onDeclineQuote}
        onSendCounterOffer={onSendCounterOffer}
        onAcceptCounterOffer={onAcceptCounterOffer}
        onDeclineCounterOffer={onDeclineCounterOffer}
        onDeclineRequest={canDeclineReq ? () => setCancelModalMode('decline') : undefined}
      />

      {/* Signalements éventuels */}
      {mission.disputes.length > 0 ? (
        <section className="space-y-2 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[0.9375rem] font-bold text-[#B42318]">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <span>Litige signalé ({mission.disputes.length})</span>
            </h2>
            <span className="rounded-full bg-[#FEF3F2] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#B42318]">
              En attente de résolution
            </span>
          </div>
          <ul className="space-y-2">
            {mission.disputes.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[0.875rem] font-semibold text-[#151515]">
                    {entry.reasonLabel}
                  </p>
                  <span className="text-[0.75rem] text-[#6E6E6E]">
                    {formatMissionDateTime(entry.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-[0.8125rem] text-[#4A4A4A]">{entry.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* G. HISTORIQUE & DATES CLÉS */}
      <section className="py-3">
        <button
          type="button"
          onClick={() => setShowTimeline((prev) => !prev)}
          aria-expanded={showTimeline}
          className="flex w-full cursor-pointer items-center justify-between py-1.5 text-start"
        >
          <span className="flex items-center gap-2 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            <History className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>Historique ({mission.timeline.length})</span>
          </span>
          {showTimeline ? (
            <ChevronUp className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
          )}
        </button>

        {showTimeline ? (
          <div className="pt-3">
            <MissionTimeline events={mission.timeline} />
          </div>
        ) : null}

        <div className="mt-3 border-t border-[#EFEFEF] dark:border-[#2A2A2A] pt-3">
          <button
            type="button"
            onClick={() => setShowDates((prev) => !prev)}
            aria-expanded={showDates}
            className="flex w-full cursor-pointer items-center justify-between py-1 text-start text-[0.8125rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dates clés</span>
            </span>
            {showDates ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showDates ? (
            <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-[0.8125rem] sm:grid-cols-3">
              <DateItem label="Créée le" value={formatMissionDateTime(mission.createdAt)} />
              <DateItem label="Date souhaitée" value={mission.preferredDate || '—'} />
              <DateItem label="Acceptée le" value={formatMissionDateTime(mission.acceptedAt)} />
              <DateItem label="Démarrée le" value={formatMissionDateTime(mission.startedAt)} />
              <DateItem
                label="Déclarée terminée"
                value={formatMissionDateTime(mission.workDeclaredAt)}
              />
              <DateItem label="Clôturée le" value={formatMissionDateTime(mission.completedAt)} />
            </dl>
          ) : null}
        </div>
      </section>

      {/* H. ACTION PRINCIPALE UNIQUE (SELON STATUT & RÔLE) */}
      {primaryAction ? (
        <div className="pt-4">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className={`flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[0.9375rem] font-bold transition-colors ${
              primaryAction.action === 'confirm_completed'
                ? 'bg-[#151515] text-[#FFFFFF] hover:bg-[#2C2C2C] dark:bg-[#FFFFFF] dark:text-[#151515]'
                : 'bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E56D00]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{primaryAction.label}</span>
          </button>
        </div>
      ) : null}

      <CancelMissionModal
        isOpen={cancelModalMode !== null}
        mode={cancelModalMode ?? 'cancel'}
        missionTitle={mission.title}
        onClose={() => setCancelModalMode(null)}
        onConfirm={(reason) =>
          cancelModalMode === 'decline' ? onDeclineRequest(reason) : onCancel({ reason })
        }
      />

      <DisputeMissionModal
        isOpen={showDisputeModal}
        missionTitle={mission.title}
        onClose={() => setShowDisputeModal(false)}
        onSubmit={onReportDispute}
      />
    </div>
  );
};

const DateItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <dt className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">{label}</dt>
    <dd className="font-semibold text-[#151515] dark:text-[#FFFFFF]">{value}</dd>
  </div>
);
