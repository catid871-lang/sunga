import React from 'react';
import { Bell } from 'lucide-react';
import { useSungaI18n } from '../i18n';
import { getNotificationCenterCopy } from '../i18n/locales/pulseNotif25';

export interface NotificationBellButtonProps {
  readonly unreadCount: number;
  readonly onClick: () => void;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly testId?: string;
}

export const NotificationBellButton: React.FC<NotificationBellButtonProps> = ({
  unreadCount,
  onClick,
  ariaLabel,
  className = '',
  testId = 'notifications-bell-btn',
}) => {
  const { language } = useSungaI18n();
  const notifCopy = getNotificationCenterCopy(language);
  const safeCount = Number.isFinite(unreadCount) && unreadCount > 0 ? Math.floor(unreadCount) : 0;
  const badgeText = safeCount > 99 ? '99+' : String(safeCount);
  const unreadLabel = (safeCount === 1 ? notifCopy.unreadLabelOne : notifCopy.unreadLabelMany).replace(
    '{count}',
    String(safeCount),
  );
  const label = ariaLabel ?? (safeCount > 0 ? `${notifCopy.title} (${unreadLabel})` : notifCopy.title);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
      className={`relative inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] bg-[#FFFFFF] text-[#151515] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF] ${className}`}
    >
      <Bell className="h-[18px] w-[18px]" strokeWidth={2.05} aria-hidden="true" />
      {safeCount > 0 ? (
        <span
          data-testid="notifications-unread-badge"
          className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[10px] font-bold leading-none tabular-nums text-[#FFFFFF] ring-2 ring-[#FFFFFF] dark:ring-[#151515]"
        >
          {badgeText}
        </span>
      ) : null}
    </button>
  );
};
