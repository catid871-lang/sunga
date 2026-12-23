import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { EmailDuotoneIcon } from '../icons/AuthDuotoneIcons';
import { WebPrimaryButton } from '../WebPrimaryButton';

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
  const buttonLabel =
    resendCooldownSeconds > 0
      ? `${copy.resendEmailButton} (${resendCooldownSeconds} s)`
      : copy.resendEmailButton;

  return (
    <div className="flex flex-1 flex-col pt-8 text-center font-['Manrope',sans-serif]">
      <div className="mx-auto mb-5 flex items-center justify-center">
        <EmailDuotoneIcon className="h-[68px] w-[68px]" />
      </div>

      <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
        Vérifiez votre boîte
      </h2>

      <p className="mt-3 break-all text-[16px] font-semibold text-[#151515] dark:text-[#F5F5F5]">
        {email}
      </p>

      <p className="mt-2 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
        Pensez à vérifier vos spams si l&apos;e-mail tarde.
      </p>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 flex items-start gap-2 rounded-xl bg-[#FFF8F2] dark:bg-[#241B14] px-3.5 py-3 text-start text-[14px] leading-5 text-[#151515] dark:text-[#FFFFFF]"
        >
          <CheckCircle2
            className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-xl bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3.5 py-3 text-start text-[14px] leading-5 text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="mt-auto pt-10">
        <WebPrimaryButton
          type="button"
          label={buttonLabel}
          disabled={resendCooldownSeconds > 0}
          loading={isResending}
          loadingLabel="Envoi en cours..."
          onClick={onResendEmail}
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[15px]">
          <button
            type="button"
            disabled={isResending}
            onClick={onEditEmail}
            className="min-h-[40px] cursor-pointer px-1 font-semibold text-[#6E6E6E] dark:text-[#9CA3AF] hover:text-[#151515] dark:hover:text-[#FFFFFF] disabled:opacity-50"
          >
            {copy.editEmailButton}
          </button>

          <button
            type="button"
            onClick={onNavigateToLogin}
            className="min-h-[40px] cursor-pointer px-1 font-bold text-[#FF7A00] hover:underline"
          >
            {copy.loginAction}
          </button>
        </div>
      </div>
    </div>
  );
};
