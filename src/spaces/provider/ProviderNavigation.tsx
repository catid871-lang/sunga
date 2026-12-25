import React from 'react';
import {
  Briefcase,
  ClipboardList,
  Layers,
  LayoutDashboard,
  MessageCircle,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { getSpaceUiLabels } from '../shared/spaceI18n';
import { ProviderRouteId } from './ProviderRoutes';

interface ProviderNavigationProps {
  activeRoute: ProviderRouteId | null;
  onSelectRoute: (route: ProviderRouteId) => void;
  unreadChatCount: number;
  pendingMissionsCount: number;
}

export const ProviderNavigation: React.FC<ProviderNavigationProps> = ({
  activeRoute,
  onSelectRoute,
  unreadChatCount,
  pendingMissionsCount,
}) => {
  const { language, t } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  const navItems: ReadonlyArray<{
    id: ProviderRouteId;
    label: string;
    Icon: React.ComponentType<{
      className?: string;
      strokeWidth?: number;
      'aria-hidden'?: boolean;
    }>;
    badgeCount?: number;
  }> = [
    { id: 'dashboard', label: labels.providerNavDashboard, Icon: LayoutDashboard },
    { id: 'services', label: labels.providerNavServices, Icon: Layers },
    {
      id: 'missions',
      label: labels.providerNavMissions,
      Icon: ClipboardList,
      badgeCount: pendingMissionsCount,
    },
    {
      id: 'chat',
      label: labels.providerNavMessages,
      Icon: MessageCircle,
      badgeCount: unreadChatCount,
    },
    { id: 'profile', label: labels.providerNavProfile, Icon: Briefcase },
  ];

  return (
    <nav
      aria-label={t.ui.mainNavLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF]/95 dark:bg-[#151515]/95 backdrop-blur-md font-['Manrope',sans-serif] transition-colors"
    >
      <div className="mx-auto grid w-full max-w-4xl grid-cols-5 items-stretch px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        {navItems.map(({ id, label, Icon, badgeCount = 0 }) => {
          const isActive = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectRoute(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={badgeCount > 0 ? `${label} (${badgeCount})` : label}
              className={`sunga-pressable relative flex min-h-[54px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 pt-2 pb-1 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
                isActive
                  ? 'text-[#FF7A00]'
                  : 'text-[#666664] dark:text-[#A3A3A0] hover:text-[#151515] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 h-[2px] w-6 -translate-x-1/2 origin-center rounded-full bg-[#FF7A00] transition-transform duration-200 ease-out ${
                  isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
              <span className="relative inline-flex h-5 w-5 items-center justify-center">
                <Icon
                  className={`h-[19px] w-[19px] transition-transform duration-150 ease-out ${
                    isActive ? 'scale-[1.04]' : 'scale-100'
                  }`}
                  strokeWidth={isActive ? 2.15 : 1.65}
                  aria-hidden={true}
                />
                {badgeCount > 0 ? (
                  <span
                    aria-label={`${badgeCount} ${t.notifications.title.toLowerCase()}`}
                    className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border-[1.5px] border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00] px-1 text-[0.625rem] font-bold tabular-nums leading-none text-[#FFFFFF]"
                  >
                    {badgeCount > 9 ? '9+' : badgeCount}
                  </span>
                ) : null}
              </span>
              <span
                className={`max-w-full truncate whitespace-nowrap text-[0.6875rem] leading-none tracking-[-0.01em] transition-colors duration-150 ${
                  isActive
                    ? 'font-bold text-[#FF7A00]'
                    : 'font-medium text-[#666664] dark:text-[#A3A3A0]'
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
