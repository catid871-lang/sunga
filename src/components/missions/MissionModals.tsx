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
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#151515]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-mission-title"
        className="w-full max-w-lg rounded-t-3xl border border-[#E5E5E5] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <LocalDemoDataBadge />
            <h2 id="new-mission-title" className="mt-2 text-[1.125rem] font-extrabold text-[#151515]">
              Demander un devis
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-[#4A4A4A]">
              Pour <strong className="text-[#FF7A00]">{provider.fullName}</strong>
              {provider.profession ? ` (${provider.profession})` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#F6F6F6] text-[#151515] hover:bg-[#E5E5E5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {submitError || errors.participants ? (
            <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3 py-2 text-[0.8125rem] font-medium text-[#B42318]">
              {submitError || errors.participants}
            </p>
          ) : null}

          <div>
            <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
              Titre *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Remplacement robinet cuisine"
              className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] px-3.5 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
            />
            {errors.title ? <p className="mt-1 text-[0.75rem] text-[#B42318]">{errors.title}</p> : null}
          </div>

          <div>
            <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
              Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez le besoin..."
              className="w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
            />
            {errors.description ? (
              <p className="mt-1 text-[0.75rem] text-[#B42318]">{errors.description}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
                Date souhaitée
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] px-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
                Lieu
              </label>
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="Commune, quartier"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] px-3.5 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] font-bold text-[#151515] hover:bg-[#F6F6F6]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7A00] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Envoyer</span>
            </button>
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#151515]/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-3xl border border-[#FECDCA] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2.5 flex items-center gap-2 text-[#B42318]">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h2 className="text-[1.0625rem] font-extrabold">
            {isDecline ? 'Refuser la demande' : 'Annuler la mission'}
          </h2>
        </div>

        <p className="text-[0.8125rem] text-[#4A4A4A]">
          <strong className="text-[#151515]">{missionTitle}</strong>
        </p>

        {!confirmedStep ? (
          <div className="mt-3.5 space-y-3">
            <div>
              <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
                Motif obligatoire *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Précisez la raison..."
                className="w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-3 text-[0.875rem] text-[#151515] focus:border-[#B42318] focus:bg-[#FFFFFF] focus:outline-none"
              />
              {error ? <p className="mt-1 text-[0.75rem] font-medium text-[#B42318]">{error}</p> : null}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] font-bold text-[#151515]"
              >
                Retour
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#B42318] font-bold text-[#FFFFFF]"
              >
                Continuer
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3.5 space-y-3.5">
            <div className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-3 text-[0.8125rem] text-[#B42318]">
              <p className="font-bold">Confirmer cette action :</p>
              <p className="mt-1 text-[#151515]">{reason}</p>
            </div>
            {error ? <p className="text-[0.75rem] font-medium text-[#B42318]">{error}</p> : null}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmedStep(false)}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] font-bold text-[#151515]"
              >
                Modifier
              </button>
              <button
                type="button"
                onClick={handleFinalConfirm}
                className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#B42318] font-bold text-[#FFFFFF]"
              >
                {isDecline ? 'Refuser' : 'Confirmer'}
              </button>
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#151515]/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-3xl border border-[#E5E5E5] bg-[#FFFFFF] p-5 text-[#151515] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2.5 flex items-center gap-2 text-[#151515]">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#B42318]" aria-hidden="true" />
          <h2 className="text-[1.0625rem] font-extrabold">Signaler un problème</h2>
        </div>

        <p className="text-[0.8125rem] text-[#4A4A4A]">
          <strong className="text-[#151515]">{missionTitle}</strong>
        </p>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          <div>
            <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
              Motif *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as MissionDisputeReason)}
              className="min-h-[44px] w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] px-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
            >
              {MISSION_DISPUTE_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[0.8125rem] font-bold text-[#151515]">
              Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez précisément les faits..."
              className="w-full rounded-xl border border-[#E5E5E5] bg-[#F6F6F6] p-3 text-[0.875rem] text-[#151515] focus:border-[#FF7A00] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          {error ? <p className="text-[0.75rem] font-medium text-[#B42318]">{error}</p> : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 cursor-pointer rounded-xl border border-[#E5E5E5] font-bold text-[#151515]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#B42318] font-bold text-[#FFFFFF]"
            >
              Envoyer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
