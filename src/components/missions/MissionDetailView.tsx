import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  MapPin,
  MoreVertical,
  Star,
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
import { SungaActionFeedback, SungaPressButton } from './SungaMotion';
import { formatMissionDateTime, MissionTimeline } from './MissionTimeline';
import { MissionReviewModal } from '../../video';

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
  currentUserId?: string | null;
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
  currentUserId = null,
}) => {
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
    detail?: string;
  } | null>(null);
  const [cancelModalMode, setCancelModalMode] = useState<'cancel' | 'decline' | null>(null);
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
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

  const runAction = (
    fn: () => MissionOperationResult,
    successMessage: string,
    successDetail?: string,
  ) => {
    setFeedback(null);
    const res = fn();
    if (!res.success) {
      setFeedback({
        tone: 'error',
        message: res.error ?? 'Opération refusée.',
      });
      return;
    }
    setFeedback({
      tone: 'success',
      message: successMessage,
      detail: successDetail,
    });
  };

  const handlePrimaryAction = () => {
    if (!primaryAction) return;
    switch (primaryAction.action) {
      case 'accept_request':
        runAction(
          onAcceptRequest,
          'Mission acceptée',
          'Le client a été informé. Vous pouvez maintenant démarrer l’intervention.',
        );
        break;
      case 'start_mission':
        runAction(
          onStartMission,
          'Intervention démarrée',
          'La mission est désormais enregistrée comme en cours.',
        );
        break;
      case 'declare_completed':
        runAction(
          onDeclareCompleted,
          'Travail déclaré terminé',
          'En attente de confirmation finale du client.',
        );
        break;
      case 'confirm_completed':
        runAction(
          onConfirmCompleted,
          'Mission clôturée',
          'La fin de l’intervention est confirmée.',
        );
        break;
    }
  };

  const categoryLabel =
    mission.serviceCategory?.trim() || mission.provider.profession?.trim() || null;

  return (
    <article className="divide-y divide-[#ECECE9] dark:divide-[#262624]">
      {/* 1. Statut et référence */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour aux missions"
            className="sunga-pressable inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full pe-3 ps-2 text-[0.875rem] font-semibold text-[#151515] hover:bg-[#F4F4F2] dark:text-[#FFFFFF] dark:hover:bg-[#222220]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={1.8} aria-hidden="true" />
            <span>Missions</span>
          </button>

          <span className="truncate font-mono text-[0.75rem] font-medium tabular-nums text-[#7A7A77] dark:text-[#91918D]">
            {mission.reference}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <MissionStatusBadge stage={mission.stage} variant="subtle" compact />

          {hasSecondaryActions ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowMenu((prev) => !prev)}
                aria-label="Actions secondaires"
                aria-expanded={showMenu}
                aria-haspopup="menu"
                className="sunga-pressable flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#151515] hover:bg-[#F4F4F2] dark:text-[#FFFFFF] dark:hover:bg-[#222220]"
              >
                <MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </button>

              {showMenu ? (
                <div
                  role="menu"
                  aria-label="Actions secondaires sur la mission"
                  className="sunga-panel-enter absolute end-0 top-[44px] z-30 w-56 rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] py-1.5 shadow-xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B]"
                >
                  {canDeclineReq ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMenu(false);
                        setCancelModalMode('decline');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#A6281E] hover:bg-[#FDF5F4] dark:text-[#F89C95] dark:hover:bg-[#281615]"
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
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#A6281E] hover:bg-[#FDF5F4] dark:text-[#F89C95] dark:hover:bg-[#281615]"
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
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-start text-[0.875rem] font-medium text-[#151515] hover:bg-[#F6F6F4] dark:text-[#FFFFFF] dark:hover:bg-[#252523]"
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

      {/* 2. Titre et description */}
      <section className="space-y-3.5 py-6">
        <div className="space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8125rem] font-medium text-[#666664] dark:text-[#A3A3A0]">
            {categoryLabel ? (
              <span className="font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {categoryLabel}
              </span>
            ) : null}
            {categoryLabel && mission.createdAt ? (
              <span className="text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
                ·
              </span>
            ) : null}
            {mission.createdAt ? (
              <span className="tabular-nums">
                Créée le {formatMissionDateTime(mission.createdAt)}
              </span>
            ) : null}
            {mission.isDemo ? (
              <>
                <span className="text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
                  ·
                </span>
                <span>Démo locale</span>
              </>
            ) : null}
          </p>

          <h1 className="text-balance text-[1.4375rem] font-extrabold leading-tight tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.75rem]">
            {mission.title}
          </h1>
        </div>

        <p className="max-w-[68ch] text-[0.9375rem] leading-[1.68] text-[#3A3A38] dark:text-[#D4D4D0]">
          {mission.description}
        </p>

        {feedback ? (
          <SungaActionFeedback
            tone={feedback.tone}
            message={feedback.message}
            detail={feedback.detail}
            onDismiss={() => setFeedback(null)}
          />
        ) : null}

        {mission.stage === 'cancelled' && mission.cancellationReason ? (
          <div className="rounded-2xl border border-[#F0CBC8] bg-[#FDF5F4] p-4 dark:border-[#4D2421] dark:bg-[#281615]">
            <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-[#9A2218] dark:text-[#F89C95]">
              <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {mission.declinedByProvider
                  ? 'Demande refusée par le prestataire'
                  : `Mission annulée (${mission.cancelledBy === 'provider' ? 'prestataire' : 'client'})`}
              </span>
            </p>
            <p className="mt-1.5 text-[0.875rem] leading-relaxed text-[#151515] dark:text-[#F5F5F2]">
              {mission.cancellationReason}
            </p>
          </div>
        ) : null}
      </section>

      {/* 3. Informations client (et interlocuteur prestataire) */}
      <section aria-label="Participants" className="grid grid-cols-1 gap-5 py-6 sm:grid-cols-2">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F3F1] text-[0.875rem] font-bold text-[#151515] dark:bg-[#232321] dark:text-[#FFFFFF]">
            {mission.client.initials || 'CL'}
          </span>
          <div className="min-w-0">
            <p className="text-[0.75rem] font-medium text-[#7A7A77] dark:text-[#91918D]">Client</p>
            <p className="truncate text-[0.96875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {mission.client.fullName}
            </p>
            {[mission.client.commune, mission.client.quartier].filter(Boolean).length > 0 ? (
              <p className="truncate text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
                {[mission.client.commune, mission.client.quartier].filter(Boolean).join(', ')}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E8] text-[0.875rem] font-bold text-[#C85A00] dark:bg-[#2B1D12] dark:text-[#FF9838]">
            {mission.provider.initials || 'PR'}
          </span>
          <div className="min-w-0">
            <p className="text-[0.75rem] font-medium text-[#7A7A77] dark:text-[#91918D]">
              Prestataire
            </p>
            <p className="truncate text-[0.96875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {mission.provider.fullName}
            </p>
            {[mission.provider.profession, mission.provider.commune].filter(Boolean).length > 0 ? (
              <p className="truncate text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
                {[mission.provider.profession, mission.provider.commune]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* 4. Localisation et date souhaitée */}
      {mission.locationLabel || mission.preferredDate || hasAgreedAmount ? (
        <section
          aria-label="Lieu et planification"
          className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-3"
        >
          {mission.locationLabel ? (
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[#7A7A77] dark:text-[#91918D]">
                <MapPin className="h-3.5 w-3.5 text-[#FF7A00]" strokeWidth={1.85} aria-hidden="true" />
                <span>Localisation</span>
              </p>
              <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {mission.locationLabel}
              </p>
            </div>
          ) : null}

          {mission.preferredDate ? (
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[#7A7A77] dark:text-[#91918D]">
                <Calendar className="h-3.5 w-3.5 text-[#666664] dark:text-[#A3A3A0]" strokeWidth={1.85} aria-hidden="true" />
                <span>Date souhaitée</span>
              </p>
              <p className="text-[0.9375rem] font-semibold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                {mission.preferredDate}
              </p>
            </div>
          ) : null}

          {hasAgreedAmount ? (
            <div className="space-y-1">
              <p className="text-[0.75rem] font-medium text-[#7A7A77] dark:text-[#91918D]">
                Montant convenu
              </p>
              <p className="text-[0.9375rem] font-extrabold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
                {formatMissionDualAmount(mission.agreedAmount!, mission.agreedCurrency!)}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 5. Budget et proposition commerciale */}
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
        <section className="space-y-3 py-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[1rem] font-bold text-[#9A2218] dark:text-[#F89C95]">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <span>Litige signalé ({mission.disputes.length})</span>
            </h2>
            <span className="text-[0.75rem] font-semibold text-[#9A2218] dark:text-[#F89C95]">
              En attente de résolution
            </span>
          </div>
          <ul className="space-y-2.5">
            {mission.disputes.map((entry) => (
              <li
                key={entry.id}
                className="rounded-2xl border border-[#F0CBC8] bg-[#FDF5F4] p-4 dark:border-[#4D2421] dark:bg-[#281615]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    {entry.reasonLabel}
                  </p>
                  <time className="text-[0.75rem] tabular-nums text-[#666664] dark:text-[#A3A3A0]">
                    {formatMissionDateTime(entry.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-[#3F3F3D] dark:text-[#D4D4D0]">
                  {entry.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 6. Historique chronologique */}
      <section className="py-6">
        <button
          type="button"
          onClick={() => setShowTimeline((prev) => !prev)}
          aria-expanded={showTimeline}
          className="flex w-full cursor-pointer items-center justify-between py-1 text-start"
        >
          <span className="flex items-center gap-2 text-[1rem] font-bold tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
            <History className="h-4 w-4 text-[#FF7A00]" strokeWidth={1.85} aria-hidden="true" />
            <span>Historique chronologique</span>
            <span className="text-[0.8125rem] font-semibold tabular-nums text-[#7A7A77] dark:text-[#91918D]">
              {mission.timeline.length}
            </span>
          </span>
          {showTimeline ? (
            <ChevronUp className="h-4 w-4 text-[#666664]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#666664]" aria-hidden="true" />
          )}
        </button>

        {showTimeline ? (
          <div className="pt-5">
            <MissionTimeline events={mission.timeline} />
          </div>
        ) : null}

        <div className="mt-5 border-t border-[#EFEFEB] pt-4 dark:border-[#262624]">
          <button
            type="button"
            onClick={() => setShowDates((prev) => !prev)}
            aria-expanded={showDates}
            className="flex w-full cursor-pointer items-center justify-between py-1 text-start text-[0.8125rem] font-semibold text-[#666664] transition-colors hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:text-[#FFFFFF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Repères de dates</span>
            </span>
            {showDates ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showDates ? (
            <dl className="sunga-panel-enter mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[0.8125rem] sm:grid-cols-3">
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

      {/* 7. Actions possibles */}
      {primaryAction || canDeclineReq || canCancel || (role === 'client' && mission.stage === 'completed' && !mission.isDemo && Boolean(currentUserId) && !reviewSubmitted) ? (
        <section aria-label="Actions disponibles" className="flex flex-col gap-2.5 pt-6 sm:flex-row sm:items-center">
          {role === 'client' && mission.stage === 'completed' && !mission.isDemo && currentUserId && !reviewSubmitted ? (
            <SungaPressButton
              variant="primary"
              size="lg"
              onClick={() => setShowReviewModal(true)}
              className="flex-1"
            >
              <Star className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              <span>Évaluer la prestation</span>
            </SungaPressButton>
          ) : null}

          {primaryAction ? (
            <SungaPressButton
              variant={primaryAction.action === 'confirm_completed' ? 'dark' : 'primary'}
              size="lg"
              onClick={handlePrimaryAction}
              className="flex-1"
            >
              <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              <span>{primaryAction.label}</span>
            </SungaPressButton>
          ) : null}

          {canDeclineReq ? (
            <SungaPressButton
              variant="outline"
              size="lg"
              onClick={() => setCancelModalMode('decline')}
              className="text-[#A6281E] hover:bg-[#FDF5F4] dark:text-[#F89C95] dark:hover:bg-[#281615]"
            >
              Refuser la demande
            </SungaPressButton>
          ) : canCancel ? (
            <SungaPressButton
              variant="outline"
              size="lg"
              onClick={() => setCancelModalMode('cancel')}
              className="text-[#A6281E] hover:bg-[#FDF5F4] dark:text-[#F89C95] dark:hover:bg-[#281615]"
            >
              Annuler la mission
            </SungaPressButton>
          ) : null}
        </section>
      ) : null}

      <CancelMissionModal
        isOpen={cancelModalMode !== null}
        mode={cancelModalMode ?? 'cancel'}
        missionTitle={mission.title}
        onClose={() => setCancelModalMode(null)}
        onConfirm={(reason) => {
          const isDecline = cancelModalMode === 'decline';
          const res = isDecline ? onDeclineRequest(reason) : onCancel({ reason });
          if (res.success) {
            setFeedback({
              tone: 'info',
              message: isDecline ? 'Demande refusée' : 'Mission annulée',
              detail: 'Le motif a été enregistré dans l’historique.',
            });
          }
          return res;
        }}
      />

      <DisputeMissionModal
        isOpen={showDisputeModal}
        missionTitle={mission.title}
        onClose={() => setShowDisputeModal(false)}
        onSubmit={(payload) => {
          const res = onReportDispute(payload);
          if (res.success) {
            setFeedback({
              tone: 'info',
              message: 'Problème signalé',
              detail: 'Le signalement est enregistré en attente de résolution.',
            });
          }
          return res;
        }}
      />

      {role === 'client' && currentUserId ? (
        <MissionReviewModal
          isOpen={showReviewModal}
          missionId={mission.id}
          missionTitle={mission.title}
          clientId={currentUserId}
          providerId={mission.provider.id}
          providerName={mission.provider.fullName}
          onClose={() => setShowReviewModal(false)}
          onSubmitted={(result) => {
            setReviewSubmitted(true);
            setFeedback({
              tone: 'success',
              message: 'Avis enregistré',
              detail:
                result.status === 'pending'
                  ? `Votre note (${result.rating}/5) est en attente de validation.`
                  : `Merci pour votre note de ${result.rating}/5.`,
            });
          }}
        />
      ) : null}
    </article>
  );
};

const DateItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <dt className="text-[0.75rem] text-[#7A7A77] dark:text-[#91918D]">{label}</dt>
    <dd className="mt-0.5 font-semibold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
      {value}
    </dd>
  </div>
);
