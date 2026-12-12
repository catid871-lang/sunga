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
      <WebGlassCard maxWidthClass="max-w-[440px]" animate={false}>
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] text-[#FF7900]">
            <Settings className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="text-[1.75rem] font-bold text-[#000000]">Paramètres</h1>
          <p className="mt-2 max-w-[320px] text-[1rem] leading-6 text-[#4D4D4D]">
            Cette section arrivera prochainement dans le prochain lot de développement
            SUNGA.
          </p>

          <button
            type="button"
            onClick={onBackToLogin}
            className="mt-6 min-h-[50px] w-full cursor-pointer rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FF7900] px-4 py-3 text-[1rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E]"
          >
            Revenir à l&apos;écran de connexion
          </button>
        </div>
      </WebGlassCard>
    </div>
  );
};
