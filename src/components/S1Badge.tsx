import React from 'react';
import { SungaOneBrand } from './SungaOneBrand';

interface S1BadgeProps {
  className?: string;
  size?: 'sm' | 'md';
}

export const S1Badge: React.FC<S1BadgeProps> = ({ className = '', size = 'sm' }) => {
  const isSm = size === 'sm';
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#FF7A00] ${
        isSm ? 'px-1.5 py-0.5 text-[0.6875rem]' : 'px-2 py-1 text-[0.8125rem]'
      } font-bold text-[#FFFFFF] shadow-sm ${className}`}
    >
      <SungaOneBrand
        size="xs"
        variant="symbol"
        surface="dark"
        className="!gap-0 shrink-0"
        iconClassName={isSm ? 'w-[18px] h-[18px]' : 'w-[22px] h-[22px]'}
      />
      <span className="uppercase tracking-wide">Mis en avant</span>
    </div>
  );
};
