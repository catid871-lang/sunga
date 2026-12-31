import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Briefcase,
  CheckCheck,
  CreditCard,
  FileText,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppNotification,
  NotificationCategory,
  NotificationNavigationTarget,
  NotificationRole,
  resolveNotificationRoute,
} from './notificationTypes';
import type { NotificationsSyncState } from './NotificationsContext';
import { useSungaI18n } from '../i18n';
import { getNotificationCenterCopy } from '../i18n/locales/pulseNotif25';
import { getSystemStateLocalePack } from '../i18n/locales/systemStates25';
import { normalizeUserFacingError } from '../i18n/errorNormalizer';

export interface NotificationsCenterSheetProps {
  readonly isOpen: boolean;
  readonly role: NotificationRole;
  readonly notifications: readonly AppNotification[];
  readonly unreadCount: number;
  readonly syncState: NotificationsSyncState;
  readonly error: string | null;
  readonly actionError?: string | null;
  readonly onClose: () => void;
  readonly onRetry: () => void;
  readonly onMarkAsRead: (notificationId: string) => Promise<boolean> | boolean;
  readonly onMarkAllAsRead: () => Promise<boolean> | boolean;
  readonly onDismissActionError?: () => void;
  readonly onNavigate?: (target: NotificationNavigationTarget, notification: AppNotification) => void;
  readonly usePortal?: boolean;
  readonly variant?: 'modal' | 'inline';
}

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'messages':
      return MessageCircle;
    case 'missions':
      return Briefcase;
    case 'quotes':
      return FileText;
    case 'payments':
      return CreditCard;
    case 'comments':
      return MessageSquare;
    case 'likes':
      return Heart;
    case 'follows':
      return UserPlus;
    case 'verification':
      return ShieldCheck;
    case 'live':
      return Radio;
    default:
      return Bell;
  }
}

export const NotificationsCenterSheet: React.FC<NotificationsCenterSheetProps> = ({
  isOpen,
  role,
  notifications,
  unreadCount,
  syncState,
  error,
  actionError = null,
  onClose,
  onRetry,
  onMarkAsRead,
  onMarkAllAsRead,
  onDismissActionError,
  onNavigate,
  usePortal = true,
  variant = 'modal',
}) => {
  const { language, formatRelativeTime } = useSungaI18n();
  const copy = getNotificationCenterCopy(language);
  const sysPack = getSystemStateLocalePack(language);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const isInline = variant === 'inline';

  const safeErrorMessage = error
    ? normalizeUserFacingError(error, { language }).message
    : copy.errorLoadBody;
  const safeActionErrorMessage = actionError
    ? normalizeUserFacingError(actionError, { language }).message
    : null;
  const unreadAriaLabel = (unreadCount === 1 ? copy.unreadLabelOne : copy.unreadLabelMany).replace(
    '{count}',
    String(unreadCount),
  );

  useEffect(() => {
    if (isInline || !isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInline, isOpen, onClose]);

  if (!isInline && !isOpen) return null;

  const handleMarkAll = async () => {
    if (isMarkingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    try {
      await onMarkAllAsRead();
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleSelectItem = async (item: AppNotification) => {
    if (!item.readAt) {
      await onMarkAsRead(item.id);
    }
    const target = resolveNotificationRoute(item, role);
    if (target && onNavigate) {
      if (!isInline) {
        onClose();
      }
      onNavigate(target, item);
    }
  };

  const panel = (
    <div
      className={
        isInline
          ? 'flex w-full flex-col overflow-hidden rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] text-[#151515] shadow-[0_6px_24px_rgba(21,21,21,0.04)] dark:border-[#292927] dark:bg-[#1A1A19] dark:text-[#FFFFFF]'
          : 'flex h-[92dvh] w-full flex-col overflow-hidden bg-[#FFFFFF] text-[#151515] shadow-2xl sm:h-[680px] sm:max-h-[88dvh] sm:max-w-lg sm:rounded-3xl dark:bg-[#151515] dark:text-[#FFFFFF]'
      }
      onClick={isInline ? undefined : (e) => e.stopPropagation()}
    >
      {/* En-tête épuré SUNGA */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF] px-4 py-3.5 dark:border-[#262626]">
        <div className="flex min-w-0 items-center gap-2.5">
          {!isInline ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] transition-colors hover:bg-[#F5F5F5] sm:hidden dark:text-[#FFFFFF] dark:hover:bg-[#242424]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
          <h2 className="truncate text-[1.25rem] font-extrabold tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF]">
            {copy.title}
          </h2>
          {unreadCount > 0 ? (
            <span
              data-testid="notifications-header-count"
              aria-label={unreadAriaLabel}
              className="inline-flex min-w-[20px] h-[20px] shrink-0 items-center justify-center rounded-full bg-[#FF7A00] px-1.5 text-[11px] font-bold tabular-nums text-[#FFFFFF]"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={isMarkingAll}
              data-testid="notifications-mark-all-read-btn"
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[0.75rem] font-bold text-[#FF7A00] transition-colors hover:bg-[#FFF4EB] disabled:opacity-50 dark:hover:bg-[#2A1E15]"
            >
              {isMarkingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isMarkingAll ? copy.markingAll : copy.markAllRead}</span>
            </button>
          ) : null}
          {!isInline ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] transition-colors hover:bg-[#F5F5F5] hover:text-[#151515] sm:inline-flex dark:text-[#A3A3A3] dark:hover:bg-[#242424] dark:hover:text-[#FFFFFF]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

        {/* Erreur d'action (normalisée et localisée) */}
        {safeActionErrorMessage ? (
          <div
            role="alert"
            className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3 py-2 text-[0.8125rem] text-[#842029]"
          >
            <span className="min-w-0 flex-1">{safeActionErrorMessage}</span>
            {onDismissActionError ? (
              <button
                type="button"
                onClick={onDismissActionError}
                className="shrink-0 cursor-pointer font-bold"
              >
                OK
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Corps scrollable */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {syncState === 'loading' ? (
            <div
              data-testid="notifications-state-loading"
              className="flex flex-col items-center justify-center px-6 py-20 text-center"
            >
              <Loader2 className="h-6 w-6 animate-spin text-[#FF7A00]" aria-hidden="true" />
              <p className="mt-3 text-[0.875rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
                {copy.loading}
              </p>
            </div>
          ) : syncState === 'unconfigured' ? (
            <div
              data-testid="notifications-state-unconfigured"
              className="flex flex-col items-center justify-center px-6 py-20 text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F5F5] text-[#6E6E6E] dark:bg-[#232323] dark:text-[#A3A3A3]">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-4 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {sysPack.schemaErrorSafeTitle}
              </p>
              <p className="mt-1.5 max-w-xs text-[0.8125rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
                {sysPack.schemaErrorSafeMessage}
              </p>
            </div>
          ) : syncState === 'error' ? (
            <div
              role="alert"
              data-testid="notifications-state-error"
              className="flex flex-col items-center justify-center px-6 py-20 text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1C11]">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-4 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {copy.errorLoadTitle}
              </p>
              <p className="mt-1.5 max-w-xs text-[0.8125rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
                {safeErrorMessage}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-5 text-[0.8125rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#E56D00]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.retry}</span>
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div
              data-testid="notifications-state-empty"
              className="flex flex-col items-center justify-center px-6 py-20 text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B1C11]">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-4 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {copy.emptyTitle}
              </p>
              <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {copy.emptyBody}
              </p>
            </div>
          ) : (
            <ul
              data-testid="notifications-list"
              className="divide-y divide-[#EFEFEF] dark:divide-[#262626]"
            >
              {notifications.map((item) => {
                const isUnread = !item.readAt;
                const Icon = getCategoryIcon(item.category);
                const categoryLabel = copy.categories[item.category];
                const relativeDate = formatRelativeTime(item.createdAt);
                const hasTarget = resolveNotificationRoute(item, role) !== null;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void handleSelectItem(item)}
                      data-testid="notification-item"
                      data-unread={isUnread ? 'true' : 'false'}
                      className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#FAFAFA] active:bg-[#F3F3F3] dark:hover:bg-[#1D1D1D] dark:active:bg-[#232323] ${
                        isUnread ? 'bg-[#FFF9F3] dark:bg-[#201913]' : ''
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                          isUnread
                            ? 'bg-[#FF7A00]/12 text-[#FF7A00]'
                            : 'bg-[#F5F5F5] text-[#6E6E6E] dark:bg-[#242424] dark:text-[#A3A3A3]'
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[0.75rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
                            {categoryLabel}
                          </span>
                          <span className="shrink-0 text-[0.75rem] text-[#8A8A8A] dark:text-[#8A8A8A]">
                            {relativeDate}
                          </span>
                        </div>

                        <p
                          className={`mt-0.5 text-[0.9375rem] leading-snug text-[#151515] dark:text-[#FFFFFF] ${
                            isUnread ? 'font-bold' : 'font-medium'
                          }`}
                        >
                          {item.title}
                        </p>

                        {item.message ? (
                          <p className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-relaxed text-[#5E5E5E] dark:text-[#B0B0B0]">
                            {item.message}
                          </p>
                        ) : null}

                        {hasTarget ? (
                          <span className="sr-only">{copy.title}</span>
                        ) : null}
                      </div>

                      {isUnread ? (
                        <span
                          aria-label={unreadAriaLabel}
                          className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#FF7A00]"
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
    </div>
  );

  if (isInline) {
    return (
      <section
        aria-label={copy.title}
        data-testid="notifications-center"
        className="mx-auto w-full max-w-2xl pb-8"
      >
        {panel}
      </section>
    );
  }

  const content = (
    <div
      className="fixed inset-0 z-[80] flex flex-col justify-end bg-[#151515]/45 sm:items-center sm:justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      data-testid="notifications-center"
      onClick={onClose}
    >
      {panel}
    </div>
  );

  if (usePortal && typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
