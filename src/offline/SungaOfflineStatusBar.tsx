import React, { useEffect, useState } from 'react';
import { Cloud, WifiOff } from 'lucide-react';
import { probeNetworkReachability } from './networkProbe';
import { NetworkSyncBannerState } from './offlineTypes';
import { useSungaI18n } from '../i18n';
import { getUiChromeCopy } from '../i18n/locales/uiChrome25';

export interface SungaOfflineStatusBarProps {
  currentUserId?: string | null;
}

export const SungaOfflineStatusBar: React.FC<SungaOfflineStatusBarProps> = () => {
  const { language } = useSungaI18n();
  const chrome = getUiChromeCopy(language);
  const [bannerState, setBannerState] = useState<NetworkSyncBannerState>('online_idle');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;

    const check = async () => {
      const probe = await probeNetworkReachability();
      if (!active) return;
      if (!probe.isOnline) {
        setBannerState('offline_cached');
        setVisible(true);
      } else {
        setBannerState((prev) => {
          if (prev === 'offline_cached') {
            return 'sync_completed';
          }
          return 'online_idle';
        });
        if (bannerState === 'offline_cached') {
          setVisible(true);
          const t = window.setTimeout(() => setVisible(false), 4000);
          return () => window.clearTimeout(t);
        } else {
          setVisible(false);
        }
      }
    };

    const handleOffline = () => {
      if (!active) return;
      setBannerState('offline_cached');
      setVisible(true);
    };

    const handleOnline = () => {
      if (!active) return;
      setBannerState('reconnecting_syncing');
      setVisible(true);
      void check().then(() => {
        if (!active) return;
        setBannerState('sync_completed');
        const t = window.setTimeout(() => setVisible(false), 3500);
        return () => window.clearTimeout(t);
      });
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    const interval = window.setInterval(() => {
      void check();
    }, 25000);

    return () => {
      active = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(interval);
    };
  }, [bannerState]);

  if (!visible || bannerState === 'online_idle') {
    return null;
  }

  const contentMap: Record<NetworkSyncBannerState, { text: string; bg: string; icon: React.ReactNode }> = {
    online_idle: { text: '', bg: '', icon: null },
    offline_cached: {
      text: chrome.offlineCached,
      bg: 'bg-[#151515] text-[#FFFFFF] border-[#FF7A00]',
      icon: <WifiOff className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />,
    },
    reconnecting_syncing: {
      text: chrome.reconnectingSyncing,
      bg: 'bg-[#FF7A00] text-[#FFFFFF] border-[#E86E00]',
      icon: <Cloud className="h-3.5 w-3.5 animate-pulse text-[#FFFFFF]" aria-hidden="true" />,
    },
    sync_completed: {
      text: chrome.syncCompleted,
      bg: 'bg-[#151515] text-[#FFFFFF] border-[#34C759]',
      icon: <Cloud className="h-3.5 w-3.5 text-[#34C759]" aria-hidden="true" />,
    },
  };

  const current = contentMap[bannerState];

  return (
    <aside
      aria-label={chrome.offlineAriaLabel}
      className={`fixed top-[max(8px,env(safe-area-inset-top))] left-1/2 z-[110] -translate-x-1/2 flex items-center gap-2 rounded-full border px-4 py-1.5 text-[12px] font-bold shadow-lg transition-all duration-300 ${current.bg}`}
    >
      {current.icon}
      <span>{current.text}</span>
    </aside>
  );
};
