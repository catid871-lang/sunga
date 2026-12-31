import React, { useEffect, useState } from 'react';
import { ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { CayoAiActionResult, CayoAiFeedbackItem, CayoAiFeedbackRating } from '../cayoAiTypes';
import { useSungaI18n } from '../../i18n';
import { getCayoAiCopy } from '../../i18n/locales/cayoAi25';
import { normalizeUserFacingError } from '../../i18n/errorNormalizer';

interface CayoAiFeedbackSheetProps {
  isOpen: boolean;
  originalResponse: string;
  conversationId: string | null;
  messageId: string | null;
  runId?: string | null;
  initialRating?: CayoAiFeedbackRating;
  onClose: () => void;
  onSubmit: (input: {
    conversationId: string | null;
    messageId: string | null;
    runId?: string | null;
    rating: CayoAiFeedbackRating;
    originalResponse?: string | null;
    correctedResponse?: string | null;
    explanation?: string | null;
  }) => Promise<CayoAiActionResult<CayoAiFeedbackItem>>;
}

export const CayoAiFeedbackSheet: React.FC<CayoAiFeedbackSheetProps> = ({
  isOpen,
  originalResponse,
  conversationId,
  messageId,
  runId = null,
  initialRating = 'not_helpful',
  onClose,
  onSubmit,
}) => {
  const { language } = useSungaI18n();
  const copy = getCayoAiCopy(language);
  const [rating, setRating] = useState<CayoAiFeedbackRating>(initialRating);
  const [correctedResponse, setCorrectedResponse] = useState('');
  const [explanation, setExplanation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRating(initialRating);
      setCorrectedResponse('');
      setExplanation('');
      setFeedbackError(null);
    }
  }, [isOpen, initialRating, messageId, runId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedbackError(null);
    const res = await onSubmit({
      conversationId,
      messageId,
      runId,
      rating,
      originalResponse,
      correctedResponse: correctedResponse.trim() || null,
      explanation: explanation.trim() || null,
    });
    setIsSaving(false);
    if (!res.ok) {
      setFeedbackError(
        res.error
          ? normalizeUserFacingError(res.error, { language }).message
          : copy.feedbackSaveError,
      );
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-[#151515]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 font-['Inter',sans-serif]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cayo-feedback-title"
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-[#ECECE9] bg-[#FFFFFF] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#151515] shadow-2xl sm:rounded-3xl sm:pb-5 dark:border-[#2C2C2A] dark:bg-[#1C1C1B] dark:text-[#FFFFFF]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2
            id="cayo-feedback-title"
            className="font-['Manrope',sans-serif] text-[1.0625rem] font-extrabold tracking-[-0.015em]"
          >
            {copy.feedbackTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.feedbackClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F3] text-[#151515] hover:bg-[#EAEAE6] dark:bg-[#2A2A27] dark:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {originalResponse ? (
          <div className="mb-4 rounded-2xl bg-[#F7F7F5] px-3.5 py-2.5 text-[0.8125rem] leading-relaxed text-[#4A4A47] dark:bg-[#252523] dark:text-[#D4D4D0]">
            <p className="line-clamp-4 whitespace-pre-wrap">{originalResponse}</p>
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={copy.feedbackRatingLabel}>
            <button
              type="button"
              role="radio"
              aria-checked={rating === 'helpful'}
              onClick={() => setRating('helpful')}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl border text-[0.875rem] font-semibold transition-colors ${
                rating === 'helpful'
                  ? 'border-[#FF7A00] bg-[#FFF4EB] text-[#D96500] dark:bg-[#2D2014] dark:text-[#FF9A3D]'
                  : 'border-[#E6E6E2] bg-[#FFFFFF] text-[#4A4A47] hover:border-[#151515] dark:border-[#32322F] dark:bg-[#222220] dark:text-[#D4D4D0]'
              }`}
            >
              <ThumbsUp className="h-4 w-4" aria-hidden="true" />
              <span>{copy.feedbackHelpful}</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={rating === 'not_helpful'}
              onClick={() => setRating('not_helpful')}
              className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl border text-[0.875rem] font-semibold transition-colors ${
                rating === 'not_helpful'
                  ? 'border-[#151515] bg-[#151515] text-[#FFFFFF] dark:border-[#FF7A00] dark:bg-[#FF7A00]'
                  : 'border-[#E6E6E2] bg-[#FFFFFF] text-[#4A4A47] hover:border-[#151515] dark:border-[#32322F] dark:bg-[#222220] dark:text-[#D4D4D0]'
              }`}
            >
              <ThumbsDown className="h-4 w-4" aria-hidden="true" />
              <span>{copy.feedbackNotHelpful}</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cayo-feedback-correction"
              className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              {copy.feedbackCorrectedLabel}
            </label>
            <textarea
              id="cayo-feedback-correction"
              rows={3}
              value={correctedResponse}
              onChange={(e) => setCorrectedResponse(e.target.value)}
              placeholder={copy.feedbackCorrectedPlaceholder}
              className="w-full resize-none rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-2.5 text-[0.875rem] text-[#151515] placeholder:text-[#8A8A86] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321] dark:text-[#FFFFFF]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cayo-feedback-explanation"
              className="block text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
            >
              {copy.feedbackExplanationLabel}
            </label>
            <textarea
              id="cayo-feedback-explanation"
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder={copy.feedbackExplanationPlaceholder}
              className="w-full resize-none rounded-2xl border border-[#E6E6E2] bg-[#FAFAFA] px-3.5 py-2.5 text-[0.875rem] text-[#151515] placeholder:text-[#8A8A86] focus:border-[#FF7A00] focus:outline-none dark:border-[#32322F] dark:bg-[#232321] dark:text-[#FFFFFF]"
            />
          </div>

          {feedbackError ? (
            <p
              role="alert"
              className="rounded-xl bg-[#FFF4EB] px-3 py-2 text-[0.8125rem] font-medium text-[#B84A00] dark:bg-[#2B1F14] dark:text-[#FFAD66]"
            >
              {feedbackError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] cursor-pointer rounded-full px-4 text-[0.875rem] font-semibold text-[#5E5E5B] hover:bg-[#F5F5F3] dark:text-[#B5B5B0] dark:hover:bg-[#282825]"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] cursor-pointer rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:opacity-60"
            >
              {isSaving ? copy.saving : copy.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
