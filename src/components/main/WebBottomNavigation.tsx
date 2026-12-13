import React from 'react';
import { Home, MessageCircle, Search, Settings, User } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { MainTabId } from '../../utils/sungaLogic';

interface WebBottomNavigationProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  unreadChatCount: number;
}

export const WebBottomNavigation: React.FC<WebBottomNavigationProps> = ({
  activeTab,
  onSelectTab,
  unreadChatCount,
}) => {
  const { t } = useSungaI18n();

  const navTabs: ReadonlyArray<{
    id: MainTabId;
    label: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'home', label: t.nav.home, Icon: Home },
    { id: 'search', label: t.nav.search, Icon: Search },
    { id: 'chat', label: t.nav.chat, Icon: MessageCircle },
    { id: 'profile', label: t.nav.profile, Icon: User },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
  ];

  return (
    <nav
      aria-label="Navigation principale SUNGA"
      className="fixed inset-x-0 bottom-0 z-40 border-t-[1.5px] border-[#D9D9D9] dark:border-[#1F293D] bg-[#FFFFFF] dark:bg-[#0D1322] shadow-[0_-6px_20px_rgba(0,0,0,0.06)] transition-colors"
    >
      <div className="mx-auto flex w-full max-w-3xl items-stretch justify-around gap-1 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {navTabs.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={`relative flex min-h-[54px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-1 pt-2 pb-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
                isActive
                  ? 'border-[#FF7900] bg-[#FF7900]/[0.10] text-[#FF7900]'
                  : 'border-transparent text-[#000000] dark:text-[#E2E8F0] hover:bg-[#F2F2F2] dark:hover:bg-[#1A2234]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 h-[3px] -translate-x-1/2 rounded-b-full transition-all duration-200 ${
                  isActive ? 'w-8 bg-[#FF7900]' : 'w-0 bg-transparent'
                }`}
              />
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`h-[22px] w-[22px] ${
                    isActive ? 'text-[#FF7900]' : 'text-[#000000] dark:text-[#E2E8F0]'
                  }`}
                  aria-hidden={true}
                />
                {id === 'chat' && unreadChatCount > 0 ? (
                  <span
                    aria-label={`${unreadChatCount} messages non lus`}
                    className="absolute -top-1.5 -right-3 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-[#FFFFFF] dark:border-[#0D1322] bg-[#FF7900] px-1 text-[0.75rem] font-bold leading-none text-[#FFFFFF]"
                  >
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                ) : null}
              </span>
              <span
                className={`max-w-full truncate text-[0.8125rem] leading-tight ${
                  isActive ? 'font-bold text-[#FF7900]' : 'font-medium text-[#000000] dark:text-[#E2E8F0]'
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
