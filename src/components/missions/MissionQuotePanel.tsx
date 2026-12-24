import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  FileText,
  Send,
  Wallet,
  X,
} from 'lucide-react';
import {
  canPerformMissionAction,
  formatMissionAmount,
  formatMissionDualAmount,
  validateCounterOfferInput,
  validateQuoteInput,
} from '../../missions/missionRules';
import {
  CounterOfferInput,
  MissionActorRole,
  MissionCurrency,
  MissionOperationResult,
  MissionRecord,
  SubmitQuoteInput,
} from '../../missions/missionTypes';
import { formatMissionDateTime } from './MissionTimeline';
import { SungaActionFeedback, SungaPressButton } from './SungaMotion';

interface MissionQuotePanelProps {
  mission: MissionRecord;
  role: MissionActorRole;
  onSubmitQuote: (input: SubmitQuoteInput) => MissionOperationResult;
  onAcceptQuote: () => MissionOperationResult;
  onDeclineQuote: (reason?: string) => MissionOperationResult;
  onSendCounterOffer: (input: CounterOfferInput) => MissionOperationResult;
  onAcceptCounterOffer: () => MissionOperationResult;
  onDeclineCounterOffer: () => MissionOperationResult;
  onDeclineRequest?: () => void;
}

export const MissionQuotePanel: React.FC<MissionQuotePanelProps> = ({
  mission,
  role,
  onSubmitQuote,
  onAcceptQuote,
  onDeclineQuote,
  onSendCounterOffer,
  onAcceptCounterOffer,
  onDeclineCounterOffer,
  onDeclineRequest,
}) => {
  const canSendQuote = canPerformMissionAction(mission, role, 'send_quote').allowed;
  const canEditQuote = canPerformMissionAction(mission, role, 'edit_quote').allowed;
  const canAcceptQuote = canPerformMissionAction(mission, role, 'accept_quote').allowed;
  const canDeclineQuote = canPerformMissionAction(mission, role, 'decline_quote').allowed;
  const canCounter = canPerformMissionAction(mission, role, 'send_counter_offer').allowed;
  const canAcceptCO = canPerformMissionAction(mission, role, 'accept_counter_offer').allowed;
  const canDeclineCO = canPerformMissionAction(mission, role, 'decline_counter_offer').allowed;

  const [isEditingQuote, setIsEditingQuote] = useState(canSendQuote);
  const [showQuoteDetails, setShowQuoteDetails] = useState(
    mission.stage === 'quote_sent' || Boolean(mission.counterOffer),
  );
  const [amount, setAmount] = useState(mission.quote ? String(mission.quote.amount) : '');
  const [currency, setCurrency] = useState<MissionCurrency>(mission.quote?.currency ?? 'USD');
  const [description, setDescription] = useState(mission.quote?.description ?? '');
  const [estimatedDelay, setEstimatedDelay] = useState(mission.quote?.estimatedDelay ?? '');
  const [conditions, setConditions] = useState(mission.quote?.conditions ?? '');
  const [quoteErrors, setQuoteErrors] = useState<Record<string, string>>({});

  const [showCounterForm, setShowCounterForm] = useState(false);
  const [coAmount, setCoAmount] = useState(mission.quote ? String(mission.quote.amount) : '');
  const [coCurrency, setCoCurrency] = useState<MissionCurrency>(mission.quote?.currency ?? 'USD');
  const [coDelay, setCoDelay] = useState(mission.quote?.estimatedDelay ?? '');
  const [coNote, setCoNote] = useState('');
  const [coErrors, setCoErrors] = useState<Record<string, string>>({});

  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [panelFeedback, setPanelFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
    detail?: string;
  } | null>(null);

  const counterHistoryEvents = useMemo(
    () =>
      mission.timeline.filter(
        (evt) =>
          evt.type === 'quote_sent' ||
          evt.type === 'quote_revised' ||
          evt.type === 'counter_offer_sent' ||
          evt.type === 'counter_offer_accepted' ||
          evt.type === 'counter_offer_declined' ||
          evt.type === 'quote_accepted' ||
          evt.type === 'quote_declined',
      ),
    [mission.timeline],
  );

  const parsedPreviewAmount = useMemo(() => {
    const n = Number(String(amount).replace(',', '.').trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [amount]);

  const hasIndicativeBudget =
    mission.indicativeBudget !== null &&
    mission.indicativeBudget !== undefined &&
    Boolean(mission.indicativeBudgetCurrency);

  const handleQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelFeedback(null);
    const check = validateQuoteInput({ amount, currency, description, estimatedDelay, conditions });
    if (!check.isValid) {
      setQuoteErrors(check.errors);
      return;
    }
    setQuoteErrors({});
    const wasUpdate = Boolean(mission.quote);
    const res = onSubmitQuote({ amount, currency, description, estimatedDelay, conditions });
    if (!res.success) {
      setPanelFeedback({
        tone: 'error',
        message: res.error ?? 'Impossible d’enregistrer le devis.',
      });
      return;
    }
    setIsEditingQuote(false);
    setShowQuoteDetails(true);
    setPanelFeedback({
      tone: 'success',
      message: wasUpdate ? 'Devis mis à jour' : 'Devis envoyé',
      detail: `${formatMissionAmount(Number(String(amount).replace(',', '.').trim()), currency)} · En attente de réponse du client.`,
    });
  };

  const handleCounterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelFeedback(null);
    const check = validateCounterOfferInput({
      amount: coAmount,
      currency: coCurrency,
      estimatedDelay: coDelay,
      note: coNote,
    });
    if (!check.isValid) {
      setCoErrors(check.errors);
      return;
    }
    setCoErrors({});
    const res = onSendCounterOffer({
      amount: coAmount,
      currency: coCurrency,
      estimatedDelay: coDelay,
      note: coNote,
    });
    if (!res.success) {
      setPanelFeedback({
        tone: 'error',
        message: res.error ?? 'Impossible d’envoyer la contre-offre.',
      });
      return;
    }
    setShowCounterForm(false);
    setCoNote('');
    setPanelFeedback({
      tone: 'success',
      message: 'Contre-proposition envoyée',
      detail: 'Votre interlocuteur a été notifié de votre proposition.',
    });
  };

  const quoteStatusLabel = mission.quote
    ? mission.quote.status === 'accepted'
      ? 'Accepté'
      : mission.quote.status === 'declined'
        ? 'Refusé'
        : mission.quote.status === 'counter_offered'
          ? 'Contre-proposition'
          : 'En attente de réponse'
    : null;

  return (
    <section aria-labelledby="mission-quote-heading" className="space-y-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="mission-quote-heading"
          className="flex items-center gap-2 text-[1rem] font-bold tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]"
        >
          <Wallet className="h-4 w-4 text-[#FF7A00]" strokeWidth={1.85} aria-hidden="true" />
          <span>Budget et proposition commerciale</span>
        </h2>

        {mission.quote ? (
          <span className="text-[0.75rem] font-semibold tabular-nums text-[#666664] dark:text-[#A3A3A0]">
            Version {mission.quote.version}
            <span className="mx-1.5 text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
              ·
            </span>
            {quoteStatusLabel}
          </span>
        ) : null}
      </div>

      {/* Budget indicatif transmis par le client */}
      {hasIndicativeBudget ? (
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFEFEB] pb-3 text-[0.8125rem] dark:border-[#262624]">
          <span className="text-[#666664] dark:text-[#A3A3A0]">Budget indicatif du client</span>
          <span className="font-bold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
            {formatMissionDualAmount(mission.indicativeBudget!, mission.indicativeBudgetCurrency!)}
          </span>
        </div>
      ) : null}

      {panelFeedback ? (
        <SungaActionFeedback
          tone={panelFeedback.tone}
          message={panelFeedback.message}
          detail={panelFeedback.detail}
          onDismiss={() => setPanelFeedback(null)}
        />
      ) : null}

      {/* Synthèse du devis actif */}
      {mission.quote && !isEditingQuote ? (
        <div className="sunga-panel-enter space-y-3 rounded-2xl border border-[#EAEAE8] bg-[#F8F8F7] p-4 dark:border-[#2A2A28] dark:bg-[#1B1B1A] sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[0.75rem] font-medium text-[#666664] dark:text-[#A3A3A0]">
                Montant proposé
              </p>
              <p className="mt-0.5 text-[1.375rem] font-extrabold tabular-nums leading-tight tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF]">
                {formatMissionAmount(mission.quote.amount, mission.quote.currency)}
              </p>
              <p className="mt-0.5 text-[0.75rem] tabular-nums text-[#666664] dark:text-[#A3A3A0]">
                {formatMissionDualAmount(mission.quote.amount, mission.quote.currency)}
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[#3F3F3D] dark:text-[#D4D4D0]">
              <Clock className="h-3.5 w-3.5 text-[#FF7A00]" strokeWidth={1.85} aria-hidden="true" />
              <span>{mission.quote.estimatedDelay}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E6E2] pt-3 dark:border-[#2A2A28]">
            <button
              type="button"
              onClick={() => setShowQuoteDetails((prev) => !prev)}
              aria-expanded={showQuoteDetails}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[0.8125rem] font-semibold text-[#D96500] transition-colors hover:text-[#FF7A00] dark:text-[#FF9838]"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
              <span>
                {showQuoteDetails ? 'Masquer le détail' : 'Voir le détail de la proposition'}
              </span>
              {showQuoteDetails ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {canEditQuote ? (
              <SungaPressButton
                variant="outline"
                size="sm"
                onClick={() => {
                  setAmount(String(mission.quote!.amount));
                  setCurrency(mission.quote!.currency);
                  setDescription(mission.quote!.description);
                  setEstimatedDelay(mission.quote!.estimatedDelay);
                  setConditions(mission.quote!.conditions);
                  setIsEditingQuote(true);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Modifier</span>
              </SungaPressButton>
            ) : null}
          </div>

          {showQuoteDetails ? (
            <div className="sunga-panel-enter space-y-3 border-t border-[#E6E6E2] pt-3 dark:border-[#2A2A28]">
              <div>
                <p className="text-[0.75rem] font-semibold text-[#666664] dark:text-[#A3A3A0]">
                  Prestation incluse
                </p>
                <p className="mt-1 text-[0.875rem] leading-relaxed text-[#151515] dark:text-[#FFFFFF]">
                  {mission.quote.description}
                </p>
              </div>

              {mission.quote.conditions ? (
                <div>
                  <p className="text-[0.75rem] font-semibold text-[#666664] dark:text-[#A3A3A0]">
                    Conditions
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#3F3F3D] dark:text-[#D4D4D0]">
                    {mission.quote.conditions}
                  </p>
                </div>
              ) : null}

              {counterHistoryEvents.length > 0 ? (
                <div className="border-t border-[#E6E6E2] pt-3 dark:border-[#2A2A28]">
                  <p className="mb-2 text-[0.75rem] font-semibold text-[#666664] dark:text-[#A3A3A0]">
                    Historique commercial
                  </p>
                  <ul className="space-y-1.5">
                    {counterHistoryEvents.map((evt, index) => {
                      const isLatest = index === counterHistoryEvents.length - 1;
                      return (
                        <li
                          key={evt.id}
                          className={`flex flex-wrap items-baseline justify-between gap-2 text-[0.8125rem] ${
                            isLatest
                              ? 'font-semibold text-[#151515] dark:text-[#FFFFFF]'
                              : 'text-[#666664] dark:text-[#A3A3A0]'
                          }`}
                        >
                          <span>
                            {evt.label}
                            {evt.detail ? ` — ${evt.detail}` : ''}
                          </span>
                          <time className="text-[0.75rem] tabular-nums">
                            {formatMissionDateTime(evt.timestamp)}
                          </time>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Contre-proposition active */}
      {mission.counterOffer ? (
        <div
          className={`sunga-panel-enter space-y-2.5 rounded-2xl border p-4 sm:p-5 ${
            mission.counterOffer.status === 'pending'
              ? 'border-[#F0CFAF] bg-[#FFF8F1] dark:border-[#5C3616] dark:bg-[#261B12]'
              : 'border-[#EAEAE8] bg-[#F8F8F7] dark:border-[#2A2A28] dark:bg-[#1B1B1A]'
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              <ArrowLeftRight className="h-4 w-4 text-[#FF7A00]" strokeWidth={1.85} aria-hidden="true" />
              <span>
                Contre-proposition ({mission.counterOffer.proposedBy === 'client' ? 'Client' : 'Prestataire'})
              </span>
            </p>
            <span className="text-[0.75rem] font-semibold text-[#5C5C5A] dark:text-[#BDBDBA]">
              {mission.counterOffer.status === 'pending'
                ? 'En attente de réponse'
                : mission.counterOffer.status === 'accepted'
                  ? 'Acceptée'
                  : 'Refusée'}
            </span>
          </div>

          <p className="text-[1.125rem] font-extrabold tabular-nums text-[#151515] dark:text-[#FFFFFF]">
            {formatMissionAmount(mission.counterOffer.amount, mission.counterOffer.currency)}
            <span className="mx-2 text-[#C7C7C3] dark:text-[#555552]" aria-hidden="true">
              ·
            </span>
            <span className="text-[0.875rem] font-semibold text-[#3F3F3D] dark:text-[#D4D4D0]">
              {mission.counterOffer.estimatedDelay}
            </span>
          </p>
          <p className="text-[0.8125rem] leading-relaxed text-[#4A4A48] dark:text-[#D4D4D0]">
            {mission.counterOffer.note}
          </p>

          {canAcceptCO || canDeclineCO ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {canAcceptCO ? (
                <SungaPressButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const res = onAcceptCounterOffer();
                    if (!res.success) {
                      setPanelFeedback({ tone: 'error', message: res.error ?? 'Action refusée.' });
                    } else {
                      setPanelFeedback({
                        tone: 'success',
                        message: 'Contre-proposition acceptée',
                        detail: 'Le montant convenu a été mis à jour.',
                      });
                    }
                  }}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Accepter la contre-offre</span>
                </SungaPressButton>
              ) : null}
              {canDeclineCO ? (
                <SungaPressButton
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const res = onDeclineCounterOffer();
                    if (!res.success) {
                      setPanelFeedback({ tone: 'error', message: res.error ?? 'Action refusée.' });
                    } else {
                      setPanelFeedback({
                        tone: 'info',
                        message: 'Contre-proposition refusée',
                      });
                    }
                  }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Refuser</span>
                </SungaPressButton>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Formulaire professionnel de proposition / révision de devis (Prestataire) */}
      {(canSendQuote || canEditQuote) && isEditingQuote ? (
        <form
          onSubmit={handleQuoteSubmit}
          noValidate
          className="sunga-panel-enter space-y-4 rounded-2xl border border-[#EAEAE8] bg-[#F8F8F7] p-4 dark:border-[#2A2A28] dark:bg-[#1B1B1A] sm:p-5"
        >
          <div>
            <h3 className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              {mission.quote ? 'Réviser le devis' : 'Rédiger un devis'}
            </h3>
            <p className="mt-0.5 text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
              Indiquez un montant clair, la prestation incluse et le délai prévu.
            </p>
          </div>

          {/* Montant proéminent + sélecteur de devise segmenté USD / FC */}
          <div className="space-y-1.5">
            <label
              htmlFor="sunga-quote-amount"
              className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              Montant proposé *
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="sunga-quote-amount"
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (quoteErrors.amount) {
                    setQuoteErrors((prev) => ({ ...prev, amount: '' }));
                  }
                }}
                placeholder={currency === 'USD' ? '40' : '65000'}
                className="min-h-[50px] min-w-0 flex-1 rounded-xl border border-[#DCDCD8] bg-[#FFFFFF] px-3.5 text-[1.25rem] font-extrabold tabular-nums text-[#151515] placeholder:font-medium placeholder:text-[#A8A8A4] focus:border-[#FF7A00] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
              />

              <div
                role="group"
                aria-label="Devise du devis"
                className="flex shrink-0 items-center rounded-xl border border-[#DCDCD8] bg-[#FFFFFF] p-1 dark:border-[#343430] dark:bg-[#232321]"
              >
                {(['USD', 'FC'] as const).map((curr) => {
                  const active = currency === curr;
                  return (
                    <button
                      key={curr}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCurrency(curr)}
                      className={`sunga-pressable min-h-[40px] cursor-pointer rounded-lg px-3.5 text-[0.8125rem] font-bold transition-colors ${
                        active
                          ? 'bg-[#151515] text-[#FFFFFF] dark:bg-[#FF7A00] dark:text-[#FFFFFF]'
                          : 'text-[#666664] hover:text-[#151515] dark:text-[#A3A3A0] dark:hover:text-[#FFFFFF]'
                      }`}
                    >
                      {curr}
                    </button>
                  );
                })}
              </div>
            </div>

            {quoteErrors.amount ? (
              <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                {quoteErrors.amount}
              </p>
            ) : parsedPreviewAmount ? (
              <p className="text-[0.75rem] tabular-nums text-[#666664] dark:text-[#A3A3A0]">
                {formatMissionDualAmount(parsedPreviewAmount, currency)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sunga-quote-desc"
              className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              Description de la prestation *
            </label>
            <textarea
              id="sunga-quote-desc"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (quoteErrors.description) {
                  setQuoteErrors((prev) => ({ ...prev, description: '' }));
                }
              }}
              placeholder="Diagnostic, tâches incluses, déplacement ou pièces éventuelles..."
              className="w-full rounded-xl border border-[#DCDCD8] bg-[#FFFFFF] p-3 text-[0.875rem] leading-relaxed text-[#151515] placeholder:text-[#9A9A96] focus:border-[#FF7A00] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
            />
            {quoteErrors.description ? (
              <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                {quoteErrors.description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="sunga-quote-delay"
                className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
              >
                Délai estimé *
              </label>
              <input
                id="sunga-quote-delay"
                type="text"
                value={estimatedDelay}
                onChange={(e) => {
                  setEstimatedDelay(e.target.value);
                  if (quoteErrors.estimatedDelay) {
                    setQuoteErrors((prev) => ({ ...prev, estimatedDelay: '' }));
                  }
                }}
                placeholder="Ex. 1 demi-journée"
                className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515] placeholder:text-[#9A9A96] focus:border-[#FF7A00] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
              />
              {quoteErrors.estimatedDelay ? (
                <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                  {quoteErrors.estimatedDelay}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sunga-quote-conditions"
                className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
              >
                Conditions (facultatif)
              </label>
              <input
                id="sunga-quote-conditions"
                type="text"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
                placeholder="Ex. Paiement après intervention"
                className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515] placeholder:text-[#9A9A96] focus:border-[#FF7A00] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <SungaPressButton type="submit" variant="primary" className="flex-1">
              <Send className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              <span>{mission.quote ? 'Enregistrer la révision' : 'Envoyer le devis'}</span>
            </SungaPressButton>

            {mission.quote ? (
              <SungaPressButton
                variant="ghost"
                onClick={() => setIsEditingQuote(false)}
              >
                Annuler
              </SungaPressButton>
            ) : onDeclineRequest ? (
              <SungaPressButton
                variant="outline"
                onClick={onDeclineRequest}
                className="text-[#A6281E] hover:bg-[#FDF5F4] dark:text-[#F89C95] dark:hover:bg-[#281615]"
              >
                Refuser
              </SungaPressButton>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* Actions Client sur devis reçu */}
      {canAcceptQuote || canDeclineQuote || canCounter ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {canAcceptQuote ? (
              <SungaPressButton
                variant="primary"
                className="flex-1"
                onClick={() => {
                  const res = onAcceptQuote();
                  if (!res.success) {
                    setPanelFeedback({ tone: 'error', message: res.error ?? 'Action refusée.' });
                  } else {
                    setPanelFeedback({
                      tone: 'success',
                      message: 'Devis accepté',
                      detail: 'La mission est confirmée avec le prestataire.',
                    });
                  }
                }}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Accepter le devis</span>
              </SungaPressButton>
            ) : null}

            {canCounter ? (
              <SungaPressButton
                variant="outline"
                onClick={() => {
                  setShowCounterForm((prev) => !prev);
                  setShowDeclineBox(false);
                }}
              >
                <ArrowLeftRight className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Contre-proposition</span>
              </SungaPressButton>
            ) : null}

            {canDeclineQuote ? (
              <SungaPressButton
                variant="ghost"
                onClick={() => {
                  setShowDeclineBox((prev) => !prev);
                  setShowCounterForm(false);
                }}
                className="hover:text-[#A6281E]"
              >
                Refuser
              </SungaPressButton>
            ) : null}
          </div>

          {showDeclineBox ? (
            <div className="sunga-panel-enter space-y-2.5 rounded-2xl border border-[#F0CBC8] bg-[#FDF5F4] p-4 dark:border-[#4D2421] dark:bg-[#281615]">
              <label className="block text-[0.8125rem] font-semibold text-[#9A2218] dark:text-[#F89C95]">
                Motif du refus (facultatif)
              </label>
              <input
                type="text"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Ex. Hors budget..."
                className="min-h-[42px] w-full rounded-xl border border-[#EBC0BC] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515] focus:border-[#B42318] focus:outline-none dark:border-[#5D2E2A] dark:bg-[#1E1413] dark:text-[#FFFFFF]"
              />
              <SungaPressButton
                variant="danger"
                size="sm"
                onClick={() => {
                  const res = onDeclineQuote(declineReason);
                  if (!res.success) {
                    setPanelFeedback({ tone: 'error', message: res.error ?? 'Action refusée.' });
                  } else {
                    setPanelFeedback({ tone: 'info', message: 'Devis refusé.' });
                  }
                  setShowDeclineBox(false);
                  setDeclineReason('');
                }}
              >
                Confirmer le refus
              </SungaPressButton>
            </div>
          ) : null}

          {showCounterForm ? (
            <form
              onSubmit={handleCounterSubmit}
              className="sunga-panel-enter space-y-3 rounded-2xl border border-[#F0CFAF] bg-[#FFF8F1] p-4 dark:border-[#5C3616] dark:bg-[#261B12]"
            >
              <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Proposer une contre-offre
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px]">
                <div>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="any"
                    value={coAmount}
                    onChange={(e) => setCoAmount(e.target.value)}
                    placeholder="Montant"
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E2DE] bg-[#FFFFFF] px-3 text-[0.9375rem] font-bold tabular-nums text-[#151515] focus:border-[#FF7A00] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
                  />
                  {coErrors.amount ? (
                    <p className="mt-1 text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                      {coErrors.amount}
                    </p>
                  ) : null}
                </div>
                <select
                  value={coCurrency}
                  onChange={(e) => setCoCurrency(e.target.value as MissionCurrency)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E2DE] bg-[#FFFFFF] px-3 text-[0.875rem] font-bold text-[#151515] dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
                >
                  <option value="USD">USD</option>
                  <option value="FC">FC</option>
                </select>
              </div>
              <input
                type="text"
                value={coDelay}
                onChange={(e) => setCoDelay(e.target.value)}
                placeholder="Délai souhaité"
                className="min-h-[42px] w-full rounded-xl border border-[#E2E2DE] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515] dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
              />
              {coErrors.estimatedDelay ? (
                <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                  {coErrors.estimatedDelay}
                </p>
              ) : null}
              <textarea
                rows={2}
                value={coNote}
                onChange={(e) => setCoNote(e.target.value)}
                placeholder="Justification de votre proposition..."
                className="w-full rounded-xl border border-[#E2E2DE] bg-[#FFFFFF] p-2.5 text-[0.875rem] text-[#151515] dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
              />
              {coErrors.note ? (
                <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                  {coErrors.note}
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <SungaPressButton type="submit" variant="primary" size="sm">
                  Envoyer la contre-offre
                </SungaPressButton>
                <SungaPressButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCounterForm(false)}
                >
                  Annuler
                </SungaPressButton>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      {!mission.quote && !canSendQuote ? (
        <p className="text-[0.875rem] text-[#666664] dark:text-[#A3A3A0]">
          Aucun devis transmis pour cette mission.
        </p>
      ) : null}
    </section>
  );
};
