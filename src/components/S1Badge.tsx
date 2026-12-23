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
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#FF7A00] px-2 py-1 font-bold text-[#FFFFFF] shadow-sm ${
        isSm ? 'text-[0.6875rem]' : 'text-[0.8125rem]'
      } ${className}`}
    >
      <div className="flex items-center justify-center rounded bg-[#FFFFFF] p-0.5">
        <SungaOneBrand size="sm" variant="symbol" className="!gap-0 scale-75 origin-center" />
      </div>
      <span className="uppercase tracking-wide">Mis en avant</span>
    </div>
  );
};
