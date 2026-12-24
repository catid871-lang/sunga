import React from 'react';
import { AlertCircle, LogOut, RefreshCw } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { WebBrandHeader } from '../../components/WebBrandHeader';
import { SungaLoader } from '../../components/SungaLoader';
import { getSpaceUiLabels } from './spaceI18n';

interface ProfileResolutionErrorScreenProps {
  message?: string | null;
  onRetry: () => void;
  onSignOut: () => void;
  isRetrying?: boolean;
}

export const ProfileResolutionErrorScreen: React.FC<
  ProfileResolutionErrorScreenProps
> = ({ message, onRetry, onSignOut, isRetrying = false }) => {
  const { language, isRTL } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#151515] px-4 text-center text-[#151515] dark:text-[#FFFFFF]"
    >
      <WebBrandHeader compact showTagline={false} />
      <div className="mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] dark:bg-[#311717] text-[#C62828] dark:text-[#FCA5A5]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
        {labels.profileErrorTitle}
      </h1>
      <p className="mt-2 max-w-sm text-[0.875rem] leading-5 text-[#6E6E6E] dark:text-[#A3A3A3]">
        {message ||
          'Votre session est active, mais votre fiche profil Supabase (profiles.account_type) est inaccessible pour le moment.'}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] disabled:opacity-60"
        >
          {isRetrying ? (
            <SungaLoader variant="button" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{labels.profileErrorRetry}</span>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 py-2 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{labels.profileErrorSignOut}</span>
        </button>
      </div>
    </div>
  );
};
