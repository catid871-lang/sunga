import React, { useState } from 'react';
import { AlertTriangle, Send, ShieldAlert, X } from 'lucide-react';
import {
  MISSION_DISPUTE_REASONS,
  validateCancelInput,
  validateDisputeInput,
  validateMissionRequestInput,
} from '../../missions/missionRules';
import {
  MissionDisputeReason,
  MissionOperationResult,
  MissionParticipant,
} from '../../missions/missionTypes';
import { LocalDemoDataBadge } from './MissionStatusBadge';
import { SungaActionFeedback, SungaPressButton } from './SungaMotion';

interface NewMissionRequestModalProps {
  isOpen: boolean;
  client: MissionParticipant;
  provider: MissionParticipant;
  onClose: () => void;
  onSubmit: (payload: {
    client: MissionParticipant;
    provider: MissionParticipant;
    title: string;
    description: string;
    preferredDate?: string;
    locationLabel?: string;
  }) => MissionOperationResult;
}

export const NewMissionRequestModal: React.FC<NewMissionRequestModalProps> = ({
  isOpen,
  client,
  provider,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [locationLabel, setLocationLabel] = useState(
    [client.commune, client.quartier].filter(Boolean).join(', '),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const check = validateMissionRequestInput({
      title,
      description,
      clientId: client.id,
      providerId: provider.id,
    });
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    const res = onSubmit({
      client,
      provider,
      title,
      description,
      preferredDate,
      locationLabel,
    });
    if (!res.success) {
      setSubmitError(res.error ?? 'Impossible de créer la demande.');
      return;
    }
    setTitle('');
    setDescription('');
    setPreferredDate('');
    onClose();
  };

  return (
    <div
      className="sunga-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-mission-title"
        className="sunga-sheet-enter w-full max-w-lg rounded-t-3xl border border-[#EAEAE8] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD8] dark:bg-[#3A3A36] sm:hidden" />

        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <LocalDemoDataBadge />
            <h2
              id="new-mission-title"
              className="mt-1 text-[1.1875rem] font-extrabold tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF]"
            >
              Demander un devis
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
              Pour <strong className="font-semibold text-[#FF7A00]">{provider.fullName}</strong>
              {provider.profession ? ` · ${provider.profession}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="sunga-pressable flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F2] text-[#151515] hover:bg-[#EAEAE6] dark:bg-[#282826] dark:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {submitError || errors.participants ? (
            <SungaActionFeedback
              tone="error"
              message={submitError || errors.participants || ''}
            />
          ) : null}

          <div className="space-y-1">
            <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Titre *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Remplacement robinet cuisine"
              className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] px-3.5 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF] dark:focus:bg-[#1B1B1A]"
            />
            {errors.title ? (
              <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                {errors.title}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez le besoin..."
              className="w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] p-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF] dark:focus:bg-[#1B1B1A]"
            />
            {errors.description ? (
              <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                {errors.description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Date souhaitée
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] px-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF] dark:focus:bg-[#1B1B1A]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Lieu
              </label>
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="Commune, quartier"
                className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] px-3.5 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF] dark:focus:bg-[#1B1B1A]"
              />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <SungaPressButton variant="outline" onClick={onClose} className="flex-1">
              Annuler
            </SungaPressButton>
            <SungaPressButton type="submit" variant="primary" className="flex-1">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Envoyer</span>
            </SungaPressButton>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CancelMissionModalProps {
  isOpen: boolean;
  mode: 'cancel' | 'decline';
  missionTitle: string;
  onClose: () => void;
  onConfirm: (reason: string) => MissionOperationResult;
}

export const CancelMissionModal: React.FC<CancelMissionModalProps> = ({
  isOpen,
  mode,
  missionTitle,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [confirmedStep, setConfirmedStep] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isDecline = mode === 'decline';

  const handleNext = () => {
    const check = validateCancelInput({ reason });
    if (!check.isValid) {
      setError(check.errors.reason ?? 'Motif obligatoire.');
      return;
    }
    setError(null);
    setConfirmedStep(true);
  };

  const handleFinalConfirm = () => {
    const res = onConfirm(reason);
    if (!res.success) {
      setError(res.error ?? 'Opération refusée.');
      return;
    }
    setReason('');
    setConfirmedStep(false);
    setError(null);
    onClose();
  };

  return (
    <div
      className="sunga-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="sunga-sheet-enter w-full max-w-md rounded-t-3xl border border-[#F0CBC8] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#4D2421] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD8] dark:bg-[#3A3A36] sm:hidden" />

        <div className="mb-2 flex items-center gap-2 text-[#A6281E] dark:text-[#F89C95]">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-[1.0625rem] font-extrabold tracking-[-0.015em]">
            {isDecline ? 'Refuser la demande' : 'Annuler la mission'}
          </h2>
        </div>

        <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
          <strong className="font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {missionTitle}
          </strong>
        </p>

        {!confirmedStep ? (
          <div className="mt-4 space-y-3.5">
            <div className="space-y-1">
              <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Motif obligatoire *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Précisez la raison..."
                className="w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] p-3 text-[0.875rem] text-[#151515] focus:border-[#B42318] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF] dark:focus:bg-[#1B1B1A]"
              />
              {error ? (
                <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="flex gap-2.5">
              <SungaPressButton variant="outline" onClick={onClose} className="flex-1">
                Retour
              </SungaPressButton>
              <SungaPressButton variant="danger" onClick={handleNext} className="flex-1">
                Continuer
              </SungaPressButton>
            </div>
          </div>
        ) : (
          <div className="sunga-panel-enter mt-4 space-y-3.5">
            <div className="rounded-2xl border border-[#F0CBC8] bg-[#FDF5F4] p-3.5 text-[0.8125rem] dark:border-[#4D2421] dark:bg-[#281615]">
              <p className="font-bold text-[#9A2218] dark:text-[#F89C95]">
                Confirmer cette action
              </p>
              <p className="mt-1 text-[#151515] dark:text-[#F5F5F2]">{reason}</p>
            </div>
            {error ? (
              <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
                {error}
              </p>
            ) : null}
            <div className="flex gap-2.5">
              <SungaPressButton
                variant="outline"
                onClick={() => setConfirmedStep(false)}
                className="flex-1"
              >
                Modifier
              </SungaPressButton>
              <SungaPressButton variant="danger" onClick={handleFinalConfirm} className="flex-1">
                {isDecline ? 'Confirmer le refus' : 'Confirmer'}
              </SungaPressButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface DisputeMissionModalProps {
  isOpen: boolean;
  missionTitle: string;
  onClose: () => void;
  onSubmit: (payload: {
    reason: MissionDisputeReason;
    description: string;
  }) => MissionOperationResult;
}

export const DisputeMissionModal: React.FC<DisputeMissionModalProps> = ({
  isOpen,
  missionTitle,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<MissionDisputeReason>('quality_issue');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateDisputeInput({ reason, description });
    if (!check.isValid) {
      setError(Object.values(check.errors)[0] ?? 'Champs incomplets.');
      return;
    }
    const res = onSubmit({ reason, description });
    if (!res.success) {
      setError(res.error ?? 'Impossible d’enregistrer le signalement.');
      return;
    }
    setDescription('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="sunga-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-[#151515]/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="sunga-sheet-enter w-full max-w-md rounded-t-3xl border border-[#EAEAE8] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCDCD8] dark:bg-[#3A3A36] sm:hidden" />

        <div className="mb-2 flex items-center gap-2 text-[#151515] dark:text-[#FFFFFF]">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#A6281E]" aria-hidden="true" />
          <h2 className="text-[1.0625rem] font-extrabold tracking-[-0.015em]">
            Signaler un problème
          </h2>
        </div>

        <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
          <strong className="font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {missionTitle}
          </strong>
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="space-y-1">
            <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Motif *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as MissionDisputeReason)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] px-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
            >
              {MISSION_DISPUTE_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez précisément les faits..."
              className="w-full rounded-xl border border-[#DCDCD8] bg-[#F8F8F7] p-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#343430] dark:bg-[#232321] dark:text-[#FFFFFF]"
            />
          </div>

          {error ? (
            <p className="text-[0.75rem] font-medium text-[#A6281E] dark:text-[#F89C95]">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <SungaPressButton variant="outline" onClick={onClose} className="flex-1">
              Annuler
            </SungaPressButton>
            <SungaPressButton type="submit" variant="danger" className="flex-1">
              Envoyer
            </SungaPressButton>
          </div>
        </form>
      </div>
    </div>
  );
};
