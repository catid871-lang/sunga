import React from 'react';
import {
  Bike,
  Check,
  Droplets,
  Laptop,
  LayoutGrid,
  Smartphone,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { ServiceCategory, ServiceCategoryId } from '../../data/sungaMockData';

interface WebServiceCategoryCardProps {
  category: ServiceCategory;
  selected?: boolean;
  onPress: () => void;
}

const CATEGORY_ICONS: Record<
  ServiceCategoryId,
  React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  plomberie: Droplets,
  electricite: Zap,
  mecanique: Wrench,
  'reparation-telephone': Smartphone,
  informatique: Laptop,
  menage: Sparkles,
  livraison: Bike,
  autres: LayoutGrid,
};

export const WebServiceCategoryCard: React.FC<WebServiceCategoryCardProps> = ({
  category,
  selected = false,
  onPress,
}) => {
  const Icon = CATEGORY_ICONS[category.id];

  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={selected}
      className={`group flex min-h-[104px] w-full cursor-pointer flex-col items-start justify-between rounded-2xl border-[1.5px] p-3.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
        selected
          ? 'border-[#FF7900] bg-[#FF7900]/[0.08] shadow-[0_6px_18px_rgba(255,121,0,0.14)]'
          : 'border-[#D9D9D9] bg-[#FFFFFF] hover:border-[#FF7900] hover:bg-[#F2F2F2]'
      }`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
            selected
              ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
              : 'border-[#D9D9D9] bg-[#F2F2F2] text-[#000000] group-hover:border-[#FF7900] group-hover:text-[#FF7900]'
          }`}
        >
          <Icon className="h-[22px] w-[22px]" aria-hidden={true} />
        </span>

        {selected ? (
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-full border border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]"
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </span>
        ) : null}
      </div>

      <span className="mt-3 text-[0.9375rem] font-bold leading-snug text-[#000000]">
        {category.shortLabel}
      </span>
    </button>
  );
};
