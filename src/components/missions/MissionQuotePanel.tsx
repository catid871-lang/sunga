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
  const [panelError, setPanelError] = useState<string | null>(null);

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

  const handleQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    const check = validateQuoteInput({ amount, currency, description, estimatedDelay, conditions });
    if (!check.isValid) {
      setQuoteErrors(check.errors);
      return;
    }
    setQuoteErrors({});
    const res = onSubmitQuote({ amount, currency, description, estimatedDelay, conditions });
    if (!res.success) {
      setPanelError(res.error ?? 'Impossible d’enregistrer le devis.');
      return;
    }
    setIsEditingQuote(false);
  };

  const handleCounterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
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
      setPanelError(res.error ?? 'Impossible d’envoyer la contre-offre.');
      return;
    }
    setShowCounterForm(false);
    setCoNote('');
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
    <section className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
          <Wallet className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
          <span>Montant et devis</span>
        </h2>

        {mission.quote ? (
          <span className="rounded-full bg-[#F5F5F5] dark:bg-[#242424] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#4A4A4A] dark:text-[#D4D4D4]">
            v{mission.quote.version} · {quoteStatusLabel}
          </span>
        ) : null}
      </div>

      {panelError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[#B42318]"
        >
          {panelError}
        </div>
      ) : null}

      {/* Synthèse du devis actif */}
      {mission.quote && !isEditingQuote ? (
        <div className="rounded-2xl bg-[#F8F8F8] dark:bg-[#1C1C1C] p-4 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[1.125rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
              {formatMissionDualAmount(mission.quote.amount, mission.quote.currency)}
            </p>
            <span className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-[#4A4A4A] dark:text-[#D4D4D4]">
              <Clock className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
              <span>{mission.quote.estimatedDelay}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowQuoteDetails((prev) => !prev)}
            aria-expanded={showQuoteDetails}
            className="inline-flex cursor-pointer items-center gap-1 text-[0.8125rem] font-semibold text-[#FF7A00] hover:underline"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showQuoteDetails ? 'Masquer les détails du devis' : 'Consulter le détail du devis'}</span>
            {showQuoteDetails ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showQuoteDetails ? (
            <div className="space-y-2.5 border-t border-[#E5E5E5] dark:border-[#2E2E2E] pt-3">
              <p className="text-[0.875rem] leading-6 text-[#151515] dark:text-[#FFFFFF]">
                {mission.quote.description}
              </p>

              {mission.quote.conditions ? (
                <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  <strong className="text-[#151515] dark:text-[#FFFFFF]">Conditions :</strong>{' '}
                  {mission.quote.conditions}
                </p>
              ) : null}

              {counterHistoryEvents.length > 0 ? (
                <div className="border-t border-[#E5E5E5] dark:border-[#2E2E2E] pt-2.5">
                  <p className="mb-1.5 text-[0.75rem] font-semibold uppercase tracking-wide text-[#6E6E6E] dark:text-[#A3A3A3]">
                    Historique des propositions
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
                              : 'text-[#6E6E6E] dark:text-[#A3A3A3]'
                          }`}
                        >
                          <span>
                            {evt.label}
                            {evt.detail ? ` — ${evt.detail}` : ''}
                          </span>
                          <span className="text-[0.75rem]">
                            {formatMissionDateTime(evt.timestamp)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {canEditQuote ? (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(String(mission.quote!.amount));
                    setCurrency(mission.quote!.currency);
                    setDescription(mission.quote!.description);
                    setEstimatedDelay(mission.quote!.estimatedDelay);
                    setConditions(mission.quote!.conditions);
                    setIsEditingQuote(true);
                  }}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00] hover:text-[#FF7A00]"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Modifier le devis</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Contre-proposition active mise en évidence */}
      {mission.counterOffer ? (
        <div
          className={`rounded-2xl p-4 ${
            mission.counterOffer.status === 'pending'
              ? 'border border-[#FF7A00]/40 bg-[#FFF4EB] dark:bg-[#2B1C11]'
              : 'bg-[#F5F5F5] dark:bg-[#242424]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
              <ArrowLeftRight className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>
                Contre-proposition ({mission.counterOffer.proposedBy === 'client' ? 'Client' : 'Prestataire'})
              </span>
            </p>
            <span className="rounded-full bg-[#FFFFFF] dark:bg-[#1C1C1C] px-2.5 py-0.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              {mission.counterOffer.status === 'pending'
                ? 'Active · En attente'
                : mission.counterOffer.status === 'accepted'
                  ? 'Acceptée'
                  : 'Refusée'}
            </span>
          </div>

          <p className="mt-1.5 text-[1rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
            {formatMissionAmount(mission.counterOffer.amount, mission.counterOffer.currency)} ·{' '}
            <span className="font-semibold">{mission.counterOffer.estimatedDelay}</span>
          </p>
          <p className="mt-0.5 text-[0.8125rem] text-[#4A4A4A] dark:text-[#D4D4D4]">
            {mission.counterOffer.note}
          </p>

          {canAcceptCO || canDeclineCO ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {canAcceptCO ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = onAcceptCounterOffer();
                    if (!res.success) setPanelError(res.error ?? null);
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Accepter la contre-offre</span>
                </button>
              ) : null}
              {canDeclineCO ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = onDeclineCounterOffer();
                    if (!res.success) setPanelError(res.error ?? null);
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#1C1C1C] px-4 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Refuser</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Formulaire de devis épuré (Prestataire) */}
      {(canSendQuote || canEditQuote) && isEditingQuote ? (
        <form
          onSubmit={handleQuoteSubmit}
          className="space-y-3 rounded-2xl bg-[#F8F8F8] dark:bg-[#1C1C1C] p-4"
        >
          <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {mission.quote ? 'Modifier le devis' : 'Proposer un devis'}
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_120px]">
            <div>
              <label className="mb-1 block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Montant *
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={currency === 'USD' ? 'Ex. 40' : 'Ex. 65000'}
                className="min-h-[42px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
              />
              {quoteErrors.amount ? (
                <p className="mt-1 text-[0.75rem] font-medium text-[#B42318]">
                  {quoteErrors.amount}
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Devise *
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as MissionCurrency)}
                className="min-h-[42px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
              >
                <option value="USD">USD</option>
                <option value="FC">FC</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Description du travail *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Diagnostic, tâches incluses, pièces éventuelles..."
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] p-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
            />
            {quoteErrors.description ? (
              <p className="mt-1 text-[0.75rem] font-medium text-[#B42318]">
                {quoteErrors.description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Délai estimé *
              </label>
              <input
                type="text"
                value={estimatedDelay}
                onChange={(e) => setEstimatedDelay(e.target.value)}
                placeholder="Ex. 1 demi-journée"
                className="min-h-[42px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
              />
              {quoteErrors.estimatedDelay ? (
                <p className="mt-1 text-[0.75rem] font-medium text-[#B42318]">
                  {quoteErrors.estimatedDelay}
                </p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Conditions
              </label>
              <input
                type="text"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
                placeholder="Facultatif"
                className="min-h-[42px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{mission.quote ? 'Mettre à jour le devis' : 'Envoyer le devis'}</span>
            </button>

            {mission.quote ? (
              <button
                type="button"
                onClick={() => setIsEditingQuote(false)}
                className="min-h-[42px] cursor-pointer rounded-full px-4 text-[0.8125rem] font-semibold text-[#6E6E6E] hover:text-[#151515]"
              >
                Annuler
              </button>
            ) : onDeclineRequest ? (
              <button
                type="button"
                onClick={onDeclineRequest}
                className="min-h-[42px] cursor-pointer rounded-full px-4 text-[0.8125rem] font-semibold text-[#B42318] hover:bg-[#FEF3F2]"
              >
                Refuser
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* Actions Client sur devis reçu */}
      {canAcceptQuote || canDeclineQuote || canCounter ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {canAcceptQuote ? (
              <button
                type="button"
                onClick={() => {
                  const res = onAcceptQuote();
                  if (!res.success) setPanelError(res.error ?? null);
                }}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Accepter le devis</span>
              </button>
            ) : null}

            {canCounter ? (
              <button
                type="button"
                onClick={() => {
                  setShowCounterForm((prev) => !prev);
                  setShowDeclineBox(false);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-4 py-2 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
              >
                <ArrowLeftRight className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Contre-proposition</span>
              </button>
            ) : null}

            {canDeclineQuote ? (
              <button
                type="button"
                onClick={() => {
                  setShowDeclineBox((prev) => !prev);
                  setShowCounterForm(false);
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-full px-3.5 py-2 text-[0.8125rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3] hover:text-[#B42318]"
              >
                <span>Refuser</span>
              </button>
            ) : null}
          </div>

          {showDeclineBox ? (
            <div className="space-y-2.5 rounded-2xl border border-[#FECDCA] bg-[#FEF3F2] p-3.5">
              <label className="block text-[0.8125rem] font-semibold text-[#B42318]">
                Motif du refus (facultatif)
              </label>
              <input
                type="text"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Ex. Hors budget..."
                className="min-h-[40px] w-full rounded-xl border border-[#FECDCA] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515] focus:border-[#B42318] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const res = onDeclineQuote(declineReason);
                  if (!res.success) setPanelError(res.error ?? null);
                  setShowDeclineBox(false);
                  setDeclineReason('');
                }}
                className="min-h-[38px] cursor-pointer rounded-full bg-[#B42318] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF]"
              >
                Confirmer le refus
              </button>
            </div>
          ) : null}

          {showCounterForm ? (
            <form
              onSubmit={handleCounterSubmit}
              className="space-y-2.5 rounded-2xl border border-[#FF7A00]/35 bg-[#FFF4EB] dark:bg-[#2B1C11] p-4"
            >
              <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Proposer une contre-offre
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px]">
                <div>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={coAmount}
                    onChange={(e) => setCoAmount(e.target.value)}
                    placeholder="Montant"
                    className="min-h-[40px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
                  />
                  {coErrors.amount ? (
                    <p className="mt-1 text-[0.75rem] font-medium text-[#B42318]">
                      {coErrors.amount}
                    </p>
                  ) : null}
                </div>
                <select
                  value={coCurrency}
                  onChange={(e) => setCoCurrency(e.target.value as MissionCurrency)}
                  className="min-h-[40px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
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
                className="min-h-[40px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
              />
              {coErrors.estimatedDelay ? (
                <p className="text-[0.75rem] font-medium text-[#B42318]">
                  {coErrors.estimatedDelay}
                </p>
              ) : null}
              <textarea
                rows={2}
                value={coNote}
                onChange={(e) => setCoNote(e.target.value)}
                placeholder="Justification de votre proposition..."
                className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] p-2.5 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
              />
              {coErrors.note ? (
                <p className="text-[0.75rem] font-medium text-[#B42318]">{coErrors.note}</p>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="min-h-[40px] cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
                >
                  Envoyer la contre-offre
                </button>
                <button
                  type="button"
                  onClick={() => setShowCounterForm(false)}
                  className="min-h-[40px] cursor-pointer rounded-full px-3 text-[0.8125rem] font-semibold text-[#6E6E6E]"
                >
                  Annuler
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      {!mission.quote && !canSendQuote ? (
        <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          Aucun devis transmis — montant à définir.
        </p>
      ) : null}
    </section>
  );
};
