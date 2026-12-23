import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppThemeMode, loadSavedTheme, saveTheme } from '../utils/settingsPreferences';

export interface ThemeColors {
  bg: string;
  cardBg: string;
  cardSecondaryBg: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  divider: string;
  orangePrimary: string;
  orangeBright: string;
  infoSurface: string;
  modalBackdrop: string;
}

export const LIGHT_THEME: ThemeColors = {
  bg: '#FFFFFF',
  cardBg: '#FFFFFF',
  cardSecondaryBg: '#F6F6F6',
  text: '#151515',
  textSecondary: '#4A4A4A',
  textMuted: '#6E6E6E',
  border: '#E5E5E5',
  divider: '#E5E5E5',
  orangePrimary: '#FF7A00',
  orangeBright: '#FF9433',
  infoSurface: '#FFF4EB',
  modalBackdrop: 'rgba(21, 21, 21, 0.6)',
};

export const DARK_THEME: ThemeColors = {
  bg: '#151515',
  cardBg: '#1E1E1E',
  cardSecondaryBg: '#262626',
  text: '#FFFFFF',
  textSecondary: '#D4D4D4',
  textMuted: '#9E9E9E',
  border: '#333333',
  divider: '#2B2B2B',
  orangePrimary: '#FF7A00',
  orangeBright: '#FF9433',
  infoSurface: 'rgba(255, 122, 0, 0.16)',
  modalBackdrop: 'rgba(0, 0, 0, 0.85)',
};

interface ThemeContextValue {
  themeMode: AppThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setThemeMode: (mode: AppThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'system',
  isDark: false,
  colors: LIGHT_THEME,
  setThemeMode: async () => {},
});

function getSystemPrefersDark(): boolean {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export const SungaThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [themeMode, setThemeModeState] = useState<AppThemeMode>('system');
  const [systemIsDark, setSystemIsDark] = useState<boolean>(getSystemPrefersDark);
  const transitionTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    loadSavedTheme().then((saved) => {
      if (mounted) {
        setThemeModeState(saved);
      }
    });

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = (e: MediaQueryListEvent) => {
        setSystemIsDark(e.matches);
      };
      mediaQuery.addEventListener('change', listener);
      return () => {
        mounted = false;
        mediaQuery.removeEventListener('change', listener);
      };
    }
    return () => {
      mounted = false;
    };
  }, []);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemIsDark);

  const colors = isDark ? DARK_THEME : LIGHT_THEME;

  const updateThemeMode = async (nextMode: AppThemeMode) => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.classList.add('sunga-theme-transition');
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('sunga-theme-transition');
        transitionTimerRef.current = null;
      }, 240);
    }
    setThemeModeState(nextMode);
    await saveTheme(nextMode);
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.backgroundColor = '#151515';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.backgroundColor = '#FFFFFF';
      }
    }
  }, [isDark]);

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        isDark,
        colors,
        setThemeMode: updateThemeMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useSungaTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
