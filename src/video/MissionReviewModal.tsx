import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Star, X } from 'lucide-react';
import { submitCompletedMissionReview } from './videoMediaService';
import { SubmittedReviewResult } from './videoTypes';
import { SungaLoader } from '../components/SungaLoader';

export interface MissionReviewModalProps {
  isOpen: boolean;
  missionId: string;
  missionTitle: string;
  clientId: string;
  providerId: string;
  providerName: string;
  onClose: () => void;
  onSubmitted?: (result: SubmittedReviewResult) => void;
}

const RATING_LABELS: Readonly<Record<number, string>> = {
  1: 'Insuffisant',
  2: 'À améliorer',
  3: 'Correct',
  4: 'Très bien',
  5: 'Excellent',
};

export const MissionReviewModal: React.FC<MissionReviewModalProps> = ({
  isOpen,
  missionId,
  missionTitle,
  clientId,
  providerId,
  providerName,
  onClose,
  onSubmitted,
}) => {
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedReviewResult | null>(null);

  if (!isOpen) return null;

  const activeScore = hoveredRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError('Sélectionnez une note de 1 à 5 étoiles.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const res = await submitCompletedMissionReview({
      missionId,
      clientId,
      providerId,
      rating,
      comment,
    });
    setIsSubmitting(false);

    if (!res.success || !res.data) {
      setError(res.error || "Impossible d'enregistrer votre avis.");
      return;
    }
    setSubmitted(res.data);
    onSubmitted?.(res.data);
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-[#151515]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Évaluer ${providerName}`}
        onClick={(e) => e.stopPropagation()}
        className="sunga-sheet-enter w-full max-w-md overflow-hidden rounded-t-3xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1A1A19] text-[#151515] dark:text-[#FFFFFF] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[#EAEAE8] dark:border-[#282826] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[1.05rem] font-bold">Évaluer la prestation</h2>
            <p className="truncate text-[0.78rem] text-[#666664] dark:text-[#A3A3A0]">
              {providerName} · {missionTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#F5F5F3] dark:hover:bg-[#262624]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4 px-5 py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF4E5] dark:bg-[#2A1E10] text-[#FF7A00]">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-[1.125rem] font-bold">Merci pour votre avis</h3>
              <p className="mt-1.5 text-[0.875rem] leading-relaxed text-[#666664] dark:text-[#A3A3A0]">
                Votre note de {submitted.rating}/5 a bien été enregistrée
                {submitted.status === 'pending'
                  ? ' et est en attente de validation avant publication.'
                  : '.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] w-full cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.9375rem] font-bold text-[#151515]"
            >
              Fermer
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 px-5 py-5">
            <div className="text-center">
              <p className="text-[0.875rem] font-semibold">
                Quelle note donnez-vous à {providerName} ?
              </p>
              <div
                className="mt-3 flex items-center justify-center gap-2"
                role="radiogroup"
                aria-label="Note de 1 à 5 étoiles"
              >
                {[1, 2, 3, 4, 5].map((value) => {
                  const filled = value <= activeScore;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={rating === value}
                      aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
                      onMouseEnter={() => setHoveredRating(value)}
                      onMouseLeave={() => setHoveredRating(0)}
                      onClick={() => {
                        setRating(value);
                        if (error) setError(null);
                      }}
                      className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#FF7A00]"
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${
                          filled
                            ? 'fill-[#FF7A00] text-[#FF7A00]'
                            : 'text-[#CFCFC9] dark:text-[#44443F]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 min-h-[20px] text-[0.8125rem] font-semibold text-[#C85F00] dark:text-[#FFC98A]">
                {activeScore > 0 ? RATING_LABELS[activeScore] : ''}
              </p>
            </div>

            <div>
              <label
                htmlFor="sunga-review-comment"
                className="mb-1.5 block text-[0.8125rem] font-semibold"
              >
                Commentaire (facultatif)
              </label>
              <textarea
                id="sunga-review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Qualité du travail, ponctualité, respect du devis…"
                className="w-full rounded-2xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#F8F8F7] dark:bg-[#151515] px-3.5 py-2.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3.5 py-2.5 text-[0.8125rem] text-[#842029]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting || rating === 0}
              className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.9375rem] font-bold text-[#151515] transition-colors hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isSubmitting ? <SungaLoader variant="button" /> : null}
              <span>Envoyer mon avis</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
