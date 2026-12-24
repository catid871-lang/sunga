import React from 'react';
import { SystemStateId } from './systemStateTypes';

interface SystemStateIconProps {
  id: SystemStateId;
  className?: string;
}

/**
 * 24 icônes vectorielles linéaires orange fidèles aux écrans de référence
 * « erreurs-sunga-complet.mp4 ». Trait fin et arrondi, animation de tracé douce.
 */
export const SystemStateIcon: React.FC<SystemStateIconProps> = ({
  id,
  className = 'h-12 w-12',
}) => {
  const common = {
    viewBox: '0 0 48 48',
    fill: 'none',
    stroke: '#E86A00',
    strokeWidth: 2.3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: `${className} sunga-state-icon-draw`,
    'aria-hidden': true as const,
  };

  switch (id) {
    case 'offline':
      return (
        <svg {...common}>
          <path d="M10 18.5c8.4-6.8 19.6-6.8 28 0" />
          <path d="M15.2 24.5c5.2-4 12.4-4 17.6 0" />
          <path d="M20.5 30.2c2.2-1.6 4.8-1.6 7 0" />
          <circle cx="24" cy="35.2" r="1.4" fill="#E86A00" stroke="none" />
          <path d="M11 10l26 26" strokeWidth={2.5} />
        </svg>
      );

    case 'not_found':
      return (
        <svg {...common}>
          <circle cx="21.5" cy="21.5" r="11" />
          <path d="M29.6 29.6L37.5 37.5" strokeWidth={2.6} />
          <path d="M19 18.2c0-1.6 1.2-2.7 2.8-2.7 1.5 0 2.6 1 2.6 2.3 0 1.3-.9 2-2 2.5-.6.3-.9.8-.9 1.5" />
          <circle cx="21.5" cy="25.6" r="1" fill="#E86A00" stroke="none" />
        </svg>
      );

    case 'server_error':
      return (
        <svg {...common}>
          <rect x="10" y="13" width="28" height="9" rx="2.5" />
          <rect x="10" y="26" width="28" height="9" rx="2.5" />
          <circle cx="15.5" cy="17.5" r="1.2" fill="#E86A00" stroke="none" />
          <circle cx="15.5" cy="30.5" r="1.2" fill="#E86A00" stroke="none" />
          <path d="M24 17.5h8.5" />
          <path d="M24 30.5h8.5" />
        </svg>
      );

    case 'timeout':
      return (
        <svg {...common}>
          <path d="M14.5 10.5h19" />
          <path d="M14.5 37.5h19" />
          <path d="M17 10.5v5.2c0 3.2 2.8 5.8 7 8.3 4.2 2.5 7 5.1 7 8.3v5.2" />
          <path d="M31 10.5v5.2c0 3.2-2.8 5.8-7 8.3-4.2 2.5-7 5.1-7 8.3v5.2" />
          <path d="M19.8 34h8.4" strokeWidth={1.8} />
        </svg>
      );

    case 'maintenance':
      return (
        <svg {...common}>
          <path d="M29.8 11.4a7.6 7.6 0 0 0-8.6 10.6l-9.6 9.6a2.9 2.9 0 0 0 4.1 4.1l9.6-9.6a7.6 7.6 0 0 0 10.6-8.6l-4.5 4.5-4.3-1.4-1.4-4.3 4.1-4.9z" />
        </svg>
      );

    case 'session_expired':
      return (
        <svg {...common}>
          <circle cx="24" cy="24" r="13.5" />
          <path d="M24 16.5V24l5.2 3.2" strokeWidth={2.5} />
        </svg>
      );

    case 'access_denied':
      return (
        <svg {...common}>
          <rect x="13" y="21.5" width="22" height="15.5" rx="3" />
          <path d="M17.5 21.5v-4.8a6.5 6.5 0 0 1 13 0v4.8" />
          <circle cx="24" cy="29.2" r="1.6" fill="#E86A00" stroke="none" />
        </svg>
      );

    case 'payment_failed':
      return (
        <svg {...common}>
          <rect x="9.5" y="14" width="29" height="20" rx="3.2" />
          <path d="M9.5 20.5h29" />
          <path d="M14.5 28h7.5" />
          <path d="M29.5 25.8l4.4 4.4M33.9 25.8l-4.4 4.4" strokeWidth={2.4} />
        </svg>
      );

    case 'upload_interrupted':
      return (
        <svg {...common}>
          <path d="M15.8 33.5h17.2a6.4 6.4 0 0 0 1.4-12.6A8.8 8.8 0 0 0 17.5 19a6.8 6.8 0 0 0-1.7 14.5z" />
          <path d="M24 31V21.5" />
          <path d="M19.8 25.4L24 21.2l4.2 4.2" />
        </svg>
      );

    case 'permission_required':
      return (
        <svg {...common}>
          <path d="M24 38.5s10.5-9.8 10.5-18a10.5 10.5 0 1 0-21 0c0 8.2 10.5 18 10.5 18z" />
          <circle cx="24" cy="20.5" r="3.6" />
        </svg>
      );

    case 'update_required':
      return (
        <svg {...common}>
          <path d="M24 11.5v18" strokeWidth={2.5} />
          <path d="M16.8 22.8L24 30l7.2-7.2" strokeWidth={2.5} />
          <path d="M12.5 36.5h23" strokeWidth={2.5} />
        </svg>
      );

    case 'rate_limited':
      return (
        <svg {...common}>
          <path d="M11 31.5a14 14 0 1 1 26 0" />
          <path d="M24 29l6.8-8.2" strokeWidth={2.5} />
          <circle cx="24" cy="29.5" r="2.2" fill="#E86A00" stroke="none" />
          <path d="M14.5 29h2.2M31.3 29h2.2M24 16v2.2" strokeWidth={1.9} />
        </svg>
      );

    case 'storage_full':
      return (
        <svg {...common}>
          <rect x="11" y="13" width="26" height="22" rx="3.2" />
          <path d="M11 26.5h26" />
          <circle cx="16.5" cy="30.8" r="1.3" fill="#E86A00" stroke="none" />
          <path d="M23 30.8h8.5" />
          <path d="M16.5 19.5h15" strokeWidth={1.9} />
        </svg>
      );

    case 'unexpected_error':
      return (
        <svg {...common}>
          <path d="M21.9 12.2L10.3 33a2.4 2.4 0 0 0 2.1 3.6h23.2a2.4 2.4 0 0 0 2.1-3.6L26.1 12.2a2.4 2.4 0 0 0-4.2 0z" />
          <path d="M24 20.2v7.2" strokeWidth={2.6} />
          <circle cx="24" cy="31.4" r="1.4" fill="#E86A00" stroke="none" />
        </svg>
      );

    case 'location_unavailable':
      return (
        <svg {...common}>
          <circle cx="24" cy="24" r="10" />
          <circle cx="24" cy="24" r="2.6" fill="#E86A00" stroke="none" />
          <path d="M24 9.5v4.5M24 34v4.5M9.5 24H14M34 24h4.5" strokeWidth={2.4} />
        </svg>
      );

    case 'camera_unavailable':
      return (
        <svg {...common}>
          <path d="M13 17.5h4.2l2.3-3.2h9l2.3 3.2H35a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3v-12a3 3 0 0 1 3-3z" />
          <circle cx="24" cy="26.2" r="5" />
          <path d="M10.5 11.5l27 27" strokeWidth={2.5} />
        </svg>
      );

    case 'mic_unavailable':
      return (
        <svg {...common}>
          <rect x="19" y="10.5" width="10" height="17" rx="5" />
          <path d="M13.5 24.5a10.5 10.5 0 0 0 21 0" />
          <path d="M24 35v4.2M18.5 39.2h11" />
          <path d="M11 11.5l26 26" strokeWidth={2.5} />
        </svg>
      );

    case 'file_too_large':
      return (
        <svg {...common}>
          <path d="M14.5 9.5h13l7 7V36a2.5 2.5 0 0 1-2.5 2.5H14.5A2.5 2.5 0 0 1 12 36V12a2.5 2.5 0 0 1 2.5-2.5z" />
          <path d="M27.5 9.5V16a1 1 0 0 0 1 1H35" />
          <path d="M24 21.5v7.5" strokeWidth={2.6} />
          <circle cx="24" cy="33" r="1.4" fill="#E86A00" stroke="none" />
        </svg>
      );

    case 'unsupported_format':
      return (
        <svg {...common}>
          <path d="M14.5 9.5h13l7 7V36a2.5 2.5 0 0 1-2.5 2.5H14.5A2.5 2.5 0 0 1 12 36V12a2.5 2.5 0 0 1 2.5-2.5z" />
          <path d="M27.5 9.5V16a1 1 0 0 0 1 1H35" />
          <path d="M19.8 23.8l8.4 8.4M28.2 23.8l-8.4 8.4" strokeWidth={2.4} />
        </svg>
      );

    case 'invalid_credentials':
      return (
        <svg {...common}>
          <circle cx="18.5" cy="24" r="6.8" />
          <path d="M25.3 24H38" strokeWidth={2.5} />
          <path d="M32.5 24v4.8M36.5 24v3.4" strokeWidth={2.4} />
        </svg>
      );

    case 'email_unverified':
      return (
        <svg {...common}>
          <rect x="9.5" y="13.5" width="29" height="21" rx="3" />
          <path d="M10.5 15.2L24 25.6l13.5-10.4" />
        </svg>
      );

    case 'code_expired':
      return (
        <svg {...common}>
          <rect x="13" y="22.5" width="22" height="14.5" rx="3" />
          <path d="M17.5 22.5v-5.2a6.5 6.5 0 0 1 12.2-3.1" />
          <circle cx="19.5" cy="29.8" r="1.4" fill="#E86A00" stroke="none" />
          <circle cx="24" cy="29.8" r="1.4" fill="#E86A00" stroke="none" />
          <circle cx="28.5" cy="29.8" r="1.4" fill="#E86A00" stroke="none" />
        </svg>
      );

    case 'account_suspended':
      return (
        <svg {...common}>
          <circle cx="24" cy="17.5" r="5.5" />
          <path d="M13 36.5c1.5-5.6 5.9-8.8 11-8.8s9.5 3.2 11 8.8" />
          <path d="M11 11.5l26 26" strokeWidth={2.5} />
        </svg>
      );

    case 'content_unavailable':
      return (
        <svg {...common}>
          <path d="M12.5 15.5h23" strokeWidth={2.4} />
          <path d="M19 15.5v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3" />
          <path d="M15.8 15.5l1.6 20a2.5 2.5 0 0 0 2.5 2.3h8.2a2.5 2.5 0 0 0 2.5-2.3l1.6-20" />
          <path d="M21 21.5v10.5M27 21.5v10.5" strokeWidth={2} />
        </svg>
      );
  }
};
