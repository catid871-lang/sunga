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
  cardSecondaryBg: '#F2F2F2',
  text: '#000000',
  textSecondary: '#4D4D4D',
  textMuted: '#737373',
  border: '#D9D9D9',
  divider: '#E5E5E5',
  orangePrimary: '#FF7900',
  orangeBright: '#FF922E',
  infoSurface: '#FFF4EA',
  modalBackdrop: 'rgba(0, 0, 0, 0.6)',
};

export const DARK_THEME: ThemeColors = {
  bg: '#0A0E1A',
  cardBg: '#121829',
  cardSecondaryBg: '#1C2337',
  text: '#FFFFFF',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#2D3748',
  divider: '#1F2937',
  orangePrimary: '#FF7900',
  orangeBright: '#FF922E',
  infoSurface: 'rgba(255, 121, 0, 0.18)',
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
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, []);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemIsDark);

  const colors = isDark ? DARK_THEME : LIGHT_THEME;

  const updateThemeMode = async (nextMode: AppThemeMode) => {
    setThemeModeState(nextMode);
    await saveTheme(nextMode);
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.backgroundColor = '#0A0E1A';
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
