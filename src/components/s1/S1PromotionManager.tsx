import React from 'react';
import { Calendar, CheckCircle2, PauseCircle, PlayCircle, Sparkles } from 'lucide-react';
import { S1Badge } from '../S1Badge';

interface S1PromotionManagerProps {
  status: 'active' | 'expired' | 'paused' | 'none';
  startDate?: string;
  endDate?: string;
  priceFc: number;
  onToggleStatus: () => void;
}

export const S1PromotionManager: React.FC<S1PromotionManagerProps> = ({
  status,
  startDate,
  endDate,
  priceFc,
  onToggleStatus,
}) => {
  const isActive = status === 'active';

  return (
    <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D9] pb-3">
        <div>
          <h3 className="text-[1.125rem] font-bold text-[#000000]">
            Mise en avant des prestataires
          </h3>
          <p className="text-[0.8125rem] text-[#737373]">
            Visibilité exclusive dans la vitrine verticale À LA UNE
          </p>
        </div>
        <S1Badge size="md" />
      </div>

      <div className="rounded-xl border border-[#D9D9D9] bg-[#F2F2F2] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[0.9375rem] font-medium text-[#4D4D4D]">État actuel</span>
          <span
            className={`rounded-lg px-2.5 py-1 text-[0.8125rem] font-bold ${
              isActive
                ? 'bg-[#FF7900] text-[#FFFFFF]'
                : 'bg-[#D9D9D9] text-[#000000]'
            }`}
          >
            {isActive ? 'Actif dans À LA UNE' : 'Inactif ou Expiré'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[0.875rem]">
          <div className="flex items-center gap-1.5 text-[#4D4D4D]">
            <Calendar className="h-4 w-4 text-[#FF7900]" />
            <span>Début : <strong>{startDate || 'Non défini'}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 text-[#4D4D4D]">
            <Calendar className="h-4 w-4 text-[#FF7900]" />
            <span>Fin : <strong>{endDate || 'Non défini'}</strong></span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#D9D9D9] pt-2 text-[0.875rem]">
          <span className="text-[#737373]">Tarif indicatif</span>
          <span className="font-bold text-[#FF7900]">{priceFc.toLocaleString('fr-FR')} FC / mois</span>
        </div>

        <button
          type="button"
          onClick={onToggleStatus}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF7900] py-3 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] transition-colors"
        >
          {isActive ? (
            <>
              <PauseCircle className="h-5 w-5" />
              <span>Suspendre la mise en avant</span>
            </>
          ) : (
            <>
              <PlayCircle className="h-5 w-5" />
              <span>Activer la mise en avant ({priceFc.toLocaleString('fr-FR')} FC)</span>
            </>
          )}
        </button>
      </div>

      <p className="text-[0.8125rem] leading-relaxed text-[#737373]">
        Règle d&apos;intégrité SUNGA : L&apos;activation d&apos;une mise en avant payante améliore la visibilité dans la galerie de découverte mais ne modifie en aucun cas les notes clients et n&apos;attribue jamais automatiquement la vérification professionnelle.
      </p>
    </div>
  );
};
