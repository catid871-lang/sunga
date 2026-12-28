import React from 'react';
import { Home, MessageCircle, Settings, User } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { CLIENT_BOTTOM_NAV_IDS, ClientBottomNavId } from '../../utils/discoverySearchUtils';
import { ClientRouteId } from './ClientRoutes';

interface ClientNavigationProps {
  activeRoute: ClientRouteId | null;
  onSelectRoute: (route: ClientRouteId) => void;
  unreadChatCount: number;
}

export const ClientNavigation: React.FC<ClientNavigationProps> = ({
  activeRoute,
  onSelectRoute,
  unreadChatCount,
}) => {
  const { t } = useSungaI18n();

  const iconById: Record<
    ClientBottomNavId,
    React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  > = {
    home: Home,
    chat: MessageCircle,
    profile: User,
    settings: Settings,
  };

  const labelById: Record<ClientBottomNavId, string> = {
    home: t.nav.home,
    chat: t.nav.chat,
    profile: t.nav.profile,
    settings: t.nav.settings,
  };

  const navItems = CLIENT_BOTTOM_NAV_IDS.map((id) => ({
    id,
    label: labelById[id],
    Icon: iconById[id],
  }));

  return (
    <nav
      aria-label={t.ui.mainNavLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#151515] transition-colors"
    >
      <div className="mx-auto grid w-full max-w-3xl grid-cols-4 items-stretch px-1 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
        {navItems.map(({ id, label, Icon }) => {
          const isActive = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectRoute(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={`relative flex min-h-[48px] min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 pt-1.5 pb-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
                isActive
                  ? 'text-[#FF7A00]'
                  : 'text-[#151515] dark:text-[#FFFFFF] hover:text-[#FF7A00]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 h-[2.5px] -translate-x-1/2 rounded-full transition-all duration-200 ${
                  isActive ? 'w-7 bg-[#FF7A00]' : 'w-0 bg-transparent'
                }`}
              />
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`h-5 w-5 ${
                    isActive
                      ? 'text-[#FF7A00]'
                      : 'text-[#151515] dark:text-[#FFFFFF]'
                  }`}
                  aria-hidden={true}
                />
                {id === 'chat' && unreadChatCount > 0 ? (
                  <span
                    aria-label={t.ui.unreadMessagesLabel.replace('{n}', String(unreadChatCount))}
                    className="absolute -top-1 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00] px-1 text-[0.625rem] font-bold leading-none text-[#FFFFFF]"
                  >
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                ) : null}
              </span>
              <span
                className={`max-w-full truncate text-[0.6875rem] leading-tight sm:text-[0.75rem] ${
                  isActive
                    ? 'font-bold text-[#FF7A00]'
                    : 'font-medium text-[#151515] dark:text-[#FFFFFF]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
