import React from 'react';
import { S1Logo } from './S1Logo';

interface S1BadgeProps {
  className?: string;
  size?: 'sm' | 'md';
}

export const S1Badge: React.FC<S1BadgeProps> = ({ className = '', size = 'sm' }) => {
  const isSm = size === 'sm';
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900] px-2 py-1 font-bold text-[#FFFFFF] shadow-sm ${
        isSm ? 'text-[0.6875rem]' : 'text-[0.8125rem]'
      } ${className}`}
    >
      <div className="flex items-center justify-center rounded bg-[#000000] px-1 py-0.5 text-[0.625rem] font-black text-[#FF7900] tracking-tighter">
        S1
      </div>
      <span className="uppercase tracking-wide">Mis en avant</span>
    </div>
  );
};
