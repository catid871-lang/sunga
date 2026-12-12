import React from 'react';
import { Loader2 } from 'lucide-react';

interface WebPrimaryButtonProps {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  entranceDelay?: number;
}

export const WebPrimaryButton: React.FC<WebPrimaryButtonProps> = ({
  label,
  disabled = false,
  loading = false,
  entranceDelay = 0.25,
}) => {
  const isInactive = disabled || loading;

  return (
    <div
      className="sunga-fade-up"
      style={{ animationDelay: `${entranceDelay}s` }}
    >
      <button
        type="submit"
        disabled={isInactive}
        aria-busy={loading}
        className={`flex min-h-[54px] w-full items-center justify-center rounded-2xl border-[1.5px] px-5 py-3.5 text-[1rem] font-bold tracking-[0.02em] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000] ${
          disabled && !loading
            ? 'cursor-not-allowed border-[#D9D9D9] bg-[#F2F2F2] text-[#737373]'
            : 'cursor-pointer border-[#FF7900] bg-[#FF7900] text-[#FFFFFF] hover:border-[#FF922E] hover:bg-[#FF922E] active:scale-[0.98]'
        }`}
        style={
          disabled && !loading
            ? undefined
            : {
                boxShadow: '0 8px 20px rgba(255, 121, 0, 0.25)',
              }
        }
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <span>Connexion...</span>
          </span>
        ) : (
          <span>{label}</span>
        )}
      </button>
    </div>
  );
};
