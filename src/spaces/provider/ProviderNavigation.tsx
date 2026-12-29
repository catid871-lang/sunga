import React from 'react';
import {
  Bell,
  Briefcase,
  LayoutDashboard,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { getSpaceUiLabels } from '../shared/spaceI18n';
import { ProviderRouteId } from './ProviderRoutes';

interface ProviderNavigationProps {
  activeRoute: ProviderRouteId | null;
  onSelectRoute: (route: ProviderRouteId) => void;
  onOpenCreateMenu: () => void;
  unreadChatCount: number;
  unreadNotificationsCount: number;
  isCreateMenuOpen?: boolean;
}

const SLOT_TRANSLATE_CLASS: Record<ProviderRouteId, string> = {
  dashboard: 'translate-x-0 opacity-100',
  services: 'translate-x-0 opacity-100',
  missions: 'translate-x-0 opacity-100',
  cayo_ai: 'translate-x-0 opacity-100',
  chat: 'translate-x-[100%] opacity-100',
  notifications: 'translate-x-[300%] opacity-100',
  profile: 'translate-x-[400%] opacity-100',
  settings: 'translate-x-[400%] opacity-100',
};

export const ProviderNavigation: React.FC<ProviderNavigationProps> = ({
  activeRoute,
  onSelectRoute,
  onOpenCreateMenu,
  unreadChatCount,
  unreadNotificationsCount,
  isCreateMenuOpen = false,
}) => {
  const { language, t } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  type NavTabItem = {
    id: ProviderRouteId;
    label: string;
    Icon: React.ComponentType<{
      className?: string;
      strokeWidth?: number;
      'aria-hidden'?: boolean;
    }>;
    badgeCount?: number;
    badgeTestId?: string;
    badgeLabel?: string;
  };

  // Ordre obligatoire :
  // 1. Tableau pro | 2. Messages | 3. Bouton central + | 4. Notifications | 5. Profil pro
  const leftItems: readonly NavTabItem[] = [
    { id: 'dashboard', label: labels.providerNavDashboard, Icon: LayoutDashboard },
    {
      id: 'chat',
      label: labels.providerNavMessages,
      Icon: MessageCircle,
      badgeCount: unreadChatCount,
      badgeTestId: 'provider-nav-chat-badge',
      badgeLabel:
        unreadChatCount > 1
          ? `${unreadChatCount} messages non lus`
          : `${unreadChatCount} message non lu`,
    },
  ];

  const rightItems: readonly NavTabItem[] = [
    {
      id: 'notifications',
      label: t.notifications.title || 'Notifications',
      Icon: Bell,
      badgeCount: unreadNotificationsCount,
      badgeTestId: 'provider-nav-notifications-badge',
      badgeLabel:
        unreadNotificationsCount > 1
          ? `${unreadNotificationsCount} notifications non lues`
          : `${unreadNotificationsCount} notification non lue`,
    },
    { id: 'profile', label: labels.providerNavProfile, Icon: Briefcase },
  ];

  const indicatorMotionClass = activeRoute
    ? SLOT_TRANSLATE_CLASS[activeRoute]
    : 'translate-x-0 opacity-0';

  const renderTab = ({
    id,
    label,
    Icon,
    badgeCount = 0,
    badgeTestId,
    badgeLabel,
  }: NavTabItem) => {
    const isActive = activeRoute === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectRoute(id)}
        data-testid={`provider-nav-${id}`}
        aria-current={isActive ? 'page' : undefined}
        aria-label={badgeCount > 0 ? `${label} (${badgeCount})` : label}
        className={`sunga-pressable relative flex min-h-[54px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 pt-2 pb-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
          isActive
            ? 'text-[#FF7A00]'
            : 'text-[#666664] dark:text-[#A3A3A0] hover:text-[#151515] dark:hover:text-[#FFFFFF]'
        }`}
      >
        <span className="relative inline-flex h-5 w-5 items-center justify-center">
          <Icon
            className="h-[20px] w-[20px] transition-colors duration-200"
            strokeWidth={isActive ? 2.1 : 1.75}
            aria-hidden={true}
          />
          {badgeCount > 0 ? (
            <span
              data-testid={badgeTestId}
              aria-label={badgeLabel}
              className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border-[1.5px] border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00] px-1 text-[0.625rem] font-bold tabular-nums leading-none text-[#FFFFFF]"
            >
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          ) : null}
        </span>
        <span
          className={`max-w-full truncate whitespace-nowrap text-[0.65625rem] leading-none tracking-[-0.01em] transition-colors duration-200 ${
            isActive
              ? 'font-bold text-[#FF7A00]'
              : 'font-medium text-[#666664] dark:text-[#A3A3A0]'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label={t.ui.mainNavLabel}
      data-testid="provider-bottom-nav"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF]/95 dark:bg-[#151515]/95 backdrop-blur-md font-['Manrope',sans-serif] transition-colors duration-200"
    >
      <div className="relative mx-auto grid w-full max-w-4xl grid-cols-5 items-end px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        {/* Indicateur actif glissant sur les 5 positions */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-1 left-1 h-[2.5px]"
        >
          <div
            data-testid="provider-nav-active-indicator"
            className={`flex w-1/5 justify-center transition-[translate,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${indicatorMotionClass}`}
          >
            <span className="h-[2.5px] w-7 rounded-full bg-[#FF7A00]" />
          </div>
        </div>

        {leftItems.map(renderTab)}

        {/* Position centrale (3e emplacement) : Bouton de création (+) */}
        <div className="flex min-h-[54px] items-center justify-center pb-1">
          <button
            type="button"
            onClick={onOpenCreateMenu}
            data-testid="provider-nav-create"
            aria-label="Créer une publication ou un SUNGA Live"
            aria-haspopup="dialog"
            aria-expanded={isCreateMenuOpen}
            className="sunga-pressable -mt-5 inline-flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] text-[#FFFFFF] shadow-[0_8px_20px_rgba(255,122,0,0.34)] ring-4 ring-[#FFFFFF] transition-[transform,background-color] duration-200 hover:bg-[#E86E00] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515] dark:ring-[#151515] dark:focus-visible:outline-[#FFFFFF] motion-reduce:transition-none"
          >
            <Plus
              className={`h-6 w-6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isCreateMenuOpen ? 'rotate-45' : 'rotate-0'
              }`}
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </button>
        </div>

        {rightItems.map(renderTab)}
      </div>
    </nav>
  );
};
