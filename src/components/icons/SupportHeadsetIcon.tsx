import React from 'react';

interface SupportHeadsetIconProps {
  className?: string;
  'aria-hidden'?: React.AriaAttributes['aria-hidden'];
}

export const SupportHeadsetIcon: React.FC<SupportHeadsetIconProps> = ({
  className,
  'aria-hidden': ariaHidden = true,
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    className={className}
    aria-hidden={ariaHidden}
  >
    <circle cx="24" cy="21" r="9" />
    <path d="M11 20v-3a13 13 0 0 1 26 0v3M37 28c0 4-4 6-10 6M10 45c1-5 7-6 14-6s13 1 14 6" />
    <rect x="8" y="18" width="7" height="10" rx="3" fill="currentColor" />
    <rect x="33" y="18" width="7" height="10" rx="3" fill="currentColor" />
    <circle cx="25" cy="34" r="2" fill="currentColor" />
  </svg>
);
