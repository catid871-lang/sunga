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
  entranceDelay = 0.48,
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
        className={`flex min-h-[52px] w-full items-center justify-center rounded-2xl px-5 py-3.5 text-[16px] font-bold tracking-[0.02em] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5F7FF] ${
          disabled && !loading
            ? 'cursor-not-allowed border border-[#343B5C]/70 bg-[#343B5C]/55 text-[#F5F7FF]/48'
            : 'cursor-pointer bg-[#087FF5] text-[#F5F7FF] hover:bg-[#1989F8] active:scale-[0.97]'
        }`}
        style={
          disabled && !loading
            ? undefined
            : {
                boxShadow:
                  '0 10px 24px rgba(8, 127, 245, 0.34), inset 0 1px 0 rgba(245, 247, 255, 0.22)',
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
