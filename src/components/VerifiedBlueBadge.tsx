import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface VerifiedBlueBadgeProps {
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Badge bleu officiel VERIFIED :
 * Affiché uniquement après approbation administrative et tant que le droit de vérification est valide.
 */
export const VerifiedBlueBadge: React.FC<VerifiedBlueBadgeProps> = ({
  size = 'sm',
  className = '',
}) => {
  const isSm = size === 'sm';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg bg-[#087FF5] font-bold text-[#FFFFFF] shadow-sm ${
        isSm ? 'px-2 py-0.5 text-[0.6875rem]' : 'px-2.5 py-1 text-[0.8125rem]'
      } ${className}`}
    >
      <BadgeCheck className={isSm ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      <span className="tracking-wide uppercase">VERIFIED</span>
    </span>
  );
};
