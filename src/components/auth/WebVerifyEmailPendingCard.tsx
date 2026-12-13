import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';

interface WebVerifyEmailPendingCardProps {
  copy: RegisterFlowCopy;
  email: string;
  resendCooldownSeconds: number;
  isResending: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  onResendEmail: () => void;
  onEditEmail: () => void;
  onNavigateToLogin: () => void;
}

export const WebVerifyEmailPendingCard: React.FC<
  WebVerifyEmailPendingCardProps
> = ({
  copy,
  email,
  resendCooldownSeconds,
  isResending,
  statusMessage,
  errorMessage,
  onResendEmail,
  onEditEmail,
  onNavigateToLogin,
}) => {
  return (
    <div className="py-2 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#FF7900]/30 bg-[#FF7900]/12 text-[#FF7900]">
        <MailCheck className="h-8 w-8" aria-hidden="true" />
      </div>

      <h2 className="text-[1.5rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF]">
        {copy.verifyEmailTitle}
      </h2>

      <p className="mx-auto mt-3 max-w-[440px] text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
        {copy.verifyEmailSubtitle}
      </p>

      <div className="mx-auto mt-4 inline-flex max-w-full items-center gap-2 rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] px-4 py-2.5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
        <span className="truncate">{email}</span>
      </div>

      <p className="mt-3 text-[0.8125rem] leading-5 text-[#737373] dark:text-[#94A3B8]">
        Pensez également à vérifier votre dossier courrier indésirable (spam) si
        l&apos;e-mail tarde à arriver.
      </p>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-left text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
        >
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3.5 py-3 text-left text-[0.9375rem] leading-5 text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        <button
          type="button"
          disabled={isResending || resendCooldownSeconds > 0}
          onClick={onResendEmail}
          className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7900] px-5 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#FF922E] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
        >
          {isResending ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {isResending
              ? 'Envoi en cours...'
              : resendCooldownSeconds > 0
                ? `${copy.resendEmailButton} (${resendCooldownSeconds} s)`
                : copy.resendEmailButton}
          </span>
        </button>

        <button
          type="button"
          disabled={isResending}
          onClick={onEditEmail}
          className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] px-5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900] disabled:opacity-55"
        >
          <Edit3 className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
          <span>{copy.editEmailButton}</span>
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-[0.875rem]">
        <span className="text-[#4D4D4D] dark:text-[#94A3B8]">
          Adresse déjà confirmée ?
        </span>
        <button
          type="button"
          onClick={onNavigateToLogin}
          className="min-h-[44px] cursor-pointer px-1.5 font-bold text-[#FF7900] hover:underline"
        >
          {copy.loginAction}
        </button>
      </div>
    </div>
  );
};
