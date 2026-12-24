import React from 'react';
import { SungaLoader, useDelayedLoading } from './SungaLoader';

interface WebPrimaryButtonProps {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  type?: 'submit' | 'button';
  onClick?: () => void;
  entranceDelay?: number;
}

export const WebPrimaryButton: React.FC<WebPrimaryButtonProps> = ({
  label,
  disabled = false,
  loading = false,
  loadingLabel = 'Connexion...',
  type = 'submit',
  onClick,
}) => {
  const isInactive = disabled || loading;
  const showLoader = useDelayedLoading(loading);

  return (
    <button
      type={type}
      disabled={isInactive}
      aria-busy={loading}
      onClick={onClick}
      className={`flex min-h-[54px] w-full items-center justify-center rounded-2xl px-5 py-3.5 font-['Manrope',sans-serif] text-[16px] font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515] dark:focus-visible:outline-[#FFFFFF] ${
        disabled && !loading
          ? 'cursor-not-allowed bg-[#EFEFEF] dark:bg-[#2A2A2D] text-[#8E8E93] dark:text-[#737378]'
          : loading
            ? 'cursor-not-allowed bg-[#FF7A00] text-[#FFFFFF] opacity-90'
            : 'cursor-pointer bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86E00] active:bg-[#D96600]'
      }`}
    >
      {loading && showLoader ? (
        <span className="flex items-center gap-2">
          <SungaLoader variant="button" delayMs={0} />
          <span>{loadingLabel}</span>
        </span>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
};
