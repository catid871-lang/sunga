import React from 'react';
import { VerifiedBadge } from './VerifiedBadge';

export interface VerifiedBlueBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const VerifiedBlueBadge: React.FC<VerifiedBlueBadgeProps> = ({
  size = 'sm',
  className = '',
}) => {
  return <VerifiedBadge size={size === 'md' ? 'lg' : 'md'} className={className} />;
};
