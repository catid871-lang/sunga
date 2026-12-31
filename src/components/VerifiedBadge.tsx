import React from 'react';
import { useSungaI18n } from '../i18n';
import { getUiChromeCopy } from '../i18n/locales/uiChrome25';

interface VerifiedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  size = 'md',
  className = '',
}) => {
  const { language } = useSungaI18n();
  const sizeMap = {
    sm: 'h-[18px] w-[18px]',
    md: 'h-[20px] w-[20px]',
    lg: 'h-[24px] w-[24px]',
  };

  return (
    <span
      role="img"
      aria-label={getUiChromeCopy(language).verifiedLabel}
      className={`inline-flex shrink-0 items-center justify-center text-[#007AFF] ${sizeMap[size]} ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="12" cy="12" r="11" fill="#007AFF" />
        <path
          d="M10.2 16.6l-4.4-4.4 1.4-1.4 3 3 7-7 1.4 1.4-8.4 8.4z"
          fill="#FFFFFF"
        />
      </svg>
    </span>
  );
};
