import React from 'react';
import {
  Bike,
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
      className={`group flex min-h-[96px] w-full cursor-pointer flex-col items-start justify-between rounded-2xl border p-3 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
        selected
          ? 'border-[#087FF5] bg-[#087FF5]/[0.16] shadow-[0_0_20px_rgba(8,127,245,0.22)]'
          : 'border-[#343B5C]/80 bg-[#05091F]/80 hover:border-[#087FF5]/60 hover:bg-[#05091F]/95'
      }`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
          selected
            ? 'bg-[#087FF5] text-[#F5F7FF]'
            : 'bg-[#087FF5]/[0.14] text-[#087FF5] group-hover:bg-[#087FF5]/25'
        }`}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
      </span>

      <span className="mt-2.5 text-[13.5px] font-medium leading-tight text-[#F5F7FF]">
        {category.shortLabel}
      </span>
    </button>
  );
};
