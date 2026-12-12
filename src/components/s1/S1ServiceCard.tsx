import React from 'react';
import { CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import { S1ServiceItem } from '../../data/sungaOneData';

interface S1ServiceCardProps {
  service: S1ServiceItem;
  onSelect: (service: S1ServiceItem) => void;
}

export const S1ServiceCard: React.FC<S1ServiceCardProps> = ({ service, onSelect }) => {
  return (
    <div className="flex flex-col justify-between rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-4 transition-all duration-200 hover:border-[#FF7900] shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7900]/10 text-[#FF7900]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h4 className="font-bold text-[#000000] text-[0.9375rem]">{service.name}</h4>
          </div>
          <span
            className={`rounded-lg px-2 py-0.5 text-[0.75rem] font-bold ${
              service.isActive
                ? 'bg-[#FF7900]/10 text-[#FF7900] border border-[#FF7900]/40'
                : 'bg-[#F2F2F2] text-[#737373] border border-[#D9D9D9]'
            }`}
          >
            {service.isActive ? 'Actif' : 'Disponible'}
          </span>
        </div>

        <p className="mt-2.5 text-[0.875rem] leading-relaxed text-[#4D4D4D]">
          {service.description}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[#D9D9D9] pt-3">
        <span className="text-[0.875rem] font-bold text-[#FF7900]">{service.priceLabel}</span>
        <button
          type="button"
          onClick={() => onSelect(service)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#000000] px-3 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#FF7900] transition-colors"
        >
          <span>Accéder</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
