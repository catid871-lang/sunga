import React from 'react';
import { VerifiedBadge } from './VerifiedBadge';

interface UserDisplayNameProps {
  name: string;
  isVerified?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  badgeSize?: 'sm' | 'md' | 'lg';
  className?: string;
  nameClassName?: string;
}

const textSizeMap = {
  sm: 'text-[0.875rem]',
  md: 'text-[1rem]',
  lg: 'text-[1.125rem]',
  xl: 'text-[1.375rem] sm:text-[1.5rem]',
};

export const UserDisplayName: React.FC<UserDisplayNameProps> = ({
  name,
  isVerified = false,
  size = 'md',
  badgeSize,
  className = '',
  nameClassName = '',
}) => {
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 leading-snug ${className}`}>
      <span className={`font-bold text-[#151515] dark:text-[#FFFFFF] ${textSizeMap[size]} ${nameClassName}`}>
        {name}
      </span>
      {isVerified ? (
        <VerifiedBadge size={badgeSize ?? (size === 'xl' ? 'lg' : size === 'lg' ? 'md' : 'sm')} />
      ) : null}
    </span>
  );
};
