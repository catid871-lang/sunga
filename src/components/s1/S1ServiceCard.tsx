import React from 'react';
import { CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import { S1ServiceItem } from '../../data/sungaOneData';

interface S1ServiceCardProps {
  service: S1ServiceItem;
  onSelect: (service: S1ServiceItem) => void;
}

export const S1ServiceCard: React.FC<S1ServiceCardProps> = ({ service, onSelect }) => {
  return (
    <div className="flex flex-col justify-between rounded-2xl border-[1.5px] border-[#E5E5E5] bg-[#FFFFFF] p-4 transition-all duration-200 hover:border-[#FF7A00] shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7A00]/10 text-[#FF7A00]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h4 className="font-bold text-[#151515] text-[0.9375rem]">{service.name}</h4>
          </div>
          <span
            className={`rounded-lg px-2 py-0.5 text-[0.75rem] font-bold ${
              service.isActive
                ? 'bg-[#FF7A00]/10 text-[#FF7A00] border border-[#FF7A00]/40'
                : 'bg-[#F6F6F6] text-[#6E6E6E] border border-[#E5E5E5]'
            }`}
          >
            {service.isActive ? 'Actif' : 'Disponible'}
          </span>
        </div>

        <p className="mt-2.5 text-[0.875rem] leading-relaxed text-[#4A4A4A]">
          {service.description}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[#E5E5E5] pt-3">
        <span className="text-[0.875rem] font-bold text-[#FF7A00]">{service.priceLabel}</span>
        <button
          type="button"
          onClick={() => onSelect(service)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#151515] px-3 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#FF7A00] transition-colors"
        >
          <span>Accéder</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
