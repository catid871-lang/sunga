import React from 'react';

interface AuthIconProps {
  className?: string;
}

const STROKE = 'stroke-[#1C2229] dark:stroke-[#F3F4F6]';
const FILL_PEACH = 'fill-[#FFCCA3] dark:fill-[#FF9A4D]/45';
const FILL_SURFACE = 'fill-[#FFFFFF] dark:fill-[#222224]';
const FILL_INK = 'fill-[#1C2229] dark:fill-[#F3F4F6]';

export const EmailDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect
      x="4"
      y="7.5"
      width="24"
      height="17"
      rx="3.8"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M5.5 9.2L16 17.3L26.5 9.2C25.9 8.2 25 7.5 24 7.5H8C7 7.5 6.1 8.2 5.5 9.2Z"
      className={FILL_PEACH}
    />
    <path
      d="M5.2 9.4L16 17.5L26.8 9.4"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect
      x="4"
      y="7.5"
      width="24"
      height="17"
      rx="3.8"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
  </svg>
);

export const PasswordDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M11 14V10C11 7.24 13.24 5 16 5C18.76 5 21 7.24 21 10V14"
      className={STROKE}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect
      x="7"
      y="13.8"
      width="18"
      height="12.7"
      rx="4.2"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M16 18.6V21.8"
      className={STROKE}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const JobDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M6.8 20C6.8 14.37 10.92 10 16 10C21.08 10 25.2 14.37 25.2 20H6.8Z"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M13 13.8V16.8"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M19 13.8V16.8"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <rect
      x="4.5"
      y="20"
      width="23"
      height="3.8"
      rx="1.2"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
  </svg>
);

export const ExperienceDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M11.8 17.5L9.5 27.2L13.5 25.2L16 28L18.5 25.2L22.5 27.2L20.2 17.5"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle
      cx="16"
      cy="12.2"
      r="7.4"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
    />
    <circle
      cx="16"
      cy="12.2"
      r="3.2"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
    />
  </svg>
);

export const CommuneDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M16 24.8C16 24.8 7.8 18 7.8 12.2C7.8 7.67 11.47 4 16 4C20.53 4 24.2 7.67 24.2 12.2C24.2 18 16 24.8 16 24.8Z"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <circle
      cx="16"
      cy="12.2"
      r="3.2"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
    />
    <path
      d="M9 28H23"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

export const DistrictDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M14.8 13.5L21 7.8L27.2 13.5V25.5H14.8V13.5Z"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M19.6 16.5H22.4"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M19.6 20.8H22.4"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M4.8 15L10.3 10L15.8 15V25.5H4.8V15Z"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <rect
      x="8.5"
      y="19.6"
      width="3.6"
      height="5.9"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
  </svg>
);

export const PriceDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect
      x="3.8"
      y="9.2"
      width="24.4"
      height="13.6"
      rx="3.4"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <circle
      cx="16"
      cy="16"
      r="3.5"
      className={STROKE}
      strokeWidth="2.1"
    />
    <circle cx="8.6" cy="16" r="1.1" className={FILL_INK} />
    <circle cx="23.4" cy="16" r="1.1" className={FILL_INK} />
  </svg>
);

export const GalleryDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect
      x="4.5"
      y="6"
      width="23"
      height="20"
      rx="4"
      className={FILL_SURFACE}
    />
    <path
      d="M5.5 23.2L12.5 15.8L17.4 21L21.3 17.2L26.5 23.2C26.1 24.8 24.9 25.8 23.3 25.8H8.7C7.1 25.8 5.9 24.8 5.5 23.2Z"
      className={FILL_PEACH}
    />
    <path
      d="M5.2 23.5L12.5 15.8L17.4 21L21.3 17.2L26.8 23.5"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle
      cx="20.6"
      cy="11.8"
      r="2.1"
      className={STROKE}
      strokeWidth="2"
    />
    <rect
      x="4.5"
      y="6"
      width="23"
      height="20"
      rx="4"
      className={STROKE}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
  </svg>
);

export const CameraDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M11.6 8.2H20.4L22.3 11.4H24.6C26.48 11.4 28 12.92 28 14.8V22.1C28 23.98 26.48 25.5 24.6 25.5H7.4C5.52 25.5 4 23.98 4 22.1V14.8C4 12.92 5.52 11.4 7.4 11.4H9.7L11.6 8.2Z"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <circle
      cx="16"
      cy="18.2"
      r="4.8"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
    />
  </svg>
);

export const LanguageDuotoneIcon: React.FC<AuthIconProps> = ({
  className = 'h-[22px] w-[22px]',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M14.5 13H26.4C27.28 13 28 13.72 28 14.6V22.2C28 23.08 27.28 23.8 26.4 23.8H24.8V27.2L21 23.8H14.5C13.62 23.8 12.9 23.08 12.9 22.2V14.6C12.9 13.72 13.62 13 14.5 13Z"
      className={`${FILL_SURFACE} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M5.6 6.8H17.8C18.68 6.8 19.4 7.52 19.4 8.4V16.8C19.4 17.68 18.68 18.4 17.8 18.4H10.4L6.2 22V18.4H5.6C4.72 18.4 4 17.68 4 16.8V8.4C4 7.52 4.72 6.8 5.6 6.8Z"
      className={`${FILL_PEACH} ${STROKE}`}
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M8.2 11H15.2"
      className={STROKE}
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M8.2 14.3H13.2"
      className={STROKE}
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);
