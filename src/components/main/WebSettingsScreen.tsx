import React from 'react';
import { Settings } from 'lucide-react';
import { WebGlassCard } from '../WebGlassCard';

interface WebSettingsScreenProps {
  onBackToLogin: () => void;
}

export const WebSettingsScreen: React.FC<WebSettingsScreenProps> = ({
  onBackToLogin,
}) => {
  return (
    <div className="flex min-h-[62dvh] items-center justify-center py-6">
      <WebGlassCard maxWidthClass="max-w-[440px]">
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#087FF5]/40 bg-[#087FF5]/[0.12] text-[#087FF5]">
            <Settings className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-[24px] font-bold text-[#F5F7FF]">Paramètres</h1>
          <p className="mt-2 max-w-[300px] text-[14px] leading-5 text-[#F5F7FF]/75">
            Cette section arrivera prochainement dans le prochain lot de développement
            SUNGA.
          </p>

          <button
            type="button"
            onClick={onBackToLogin}
            className="mt-6 min-h-[46px] w-full cursor-pointer rounded-2xl border border-[#343B5C] bg-black/35 px-4 py-2.5 text-[14px] font-medium text-[#087FF5] transition-colors hover:border-[#087FF5]"
          >
            Revenir à l&apos;écran de connexion
          </button>
        </div>
      </WebGlassCard>
    </div>
  );
};
