import React from 'react';
import { Home, MessageCircle, Search, Settings, User } from 'lucide-react';
import { MainTabId } from '../../utils/sungaLogic';

interface WebBottomNavigationProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  unreadChatCount: number;
}

const NAV_TABS: ReadonlyArray<{
  id: MainTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'home', label: 'Accueil', Icon: Home },
  { id: 'search', label: 'Recherche', Icon: Search },
  { id: 'chat', label: 'Chat', Icon: MessageCircle },
  { id: 'profile', label: 'Profil', Icon: User },
  { id: 'settings', label: 'Paramètres', Icon: Settings },
];

export const WebBottomNavigation: React.FC<WebBottomNavigationProps> = ({
  activeTab,
  onSelectTab,
  unreadChatCount,
}) => {
  return (
    <nav
      aria-label="Navigation principale SUNGA"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#343B5C]/90 bg-[#05091F]/92 backdrop-blur-xl shadow-[0_-8px_28px_rgba(8,127,245,0.16)]"
    >
      <div className="mx-auto flex w-full max-w-3xl items-stretch justify-around px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
        {NAV_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={`relative flex min-h-[50px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 pt-2 pb-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
                isActive
                  ? 'bg-[#087FF5]/[0.14] text-[#087FF5]'
                  : 'text-[#F5F7FF]/65 hover:text-[#F5F7FF]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 h-[2.5px] -translate-x-1/2 rounded-b-full transition-all duration-200 ${
                  isActive ? 'w-7 bg-[#087FF5]' : 'w-0 bg-transparent'
                }`}
              />
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-[20px] w-[20px]" aria-hidden={true} />
                {id === 'chat' && unreadChatCount > 0 ? (
                  <span
                    aria-label={`${unreadChatCount} messages non lus`}
                    className="absolute -top-1.5 -right-2.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border border-[#05091F] bg-[#087FF5] px-1 text-[10px] font-bold leading-none text-[#F5F7FF]"
                  >
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                ) : null}
              </span>
              <span
                className={`max-w-full truncate text-[11px] leading-tight ${
                  isActive ? 'font-bold text-[#087FF5]' : 'font-medium'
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
