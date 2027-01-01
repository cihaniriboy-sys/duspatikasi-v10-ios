import React, { createContext, useContext, useEffect, useState } from 'react';
import { getStoredItem, setStoredItem } from './storage';

export const COLORS = {
  primary: '#C81E32',
  primaryDark: '#991B1B',
  primarySoft: '#FEF2F2',
  navy: '#0F172A',
  navyLight: '#1E293B',
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surface: '#F8FAFC',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
};

export const DARK_COLORS = {
  primary: '#E11D48',
  primaryDark: '#9F1239',
  primarySoft: '#2A1219',
  navy: '#F8FAFC',
  navyLight: '#E2E8F0',
  bg: '#0B1120',
  card: '#111827',
  surface: '#1E293B',
  border: '#1F2937',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  success: '#22C55E',
  successSoft: '#0D2E1E',
  warning: '#F59E0B',
  warningSoft: '#2C210C',
};

export const TYPOGRAPHY = {
  regular: { fontFamily: 'PlusJakartaSans-Regular, Plus Jakarta Sans, system-ui, sans-serif', fontWeight: '400' },
  medium: { fontFamily: 'PlusJakartaSans-Medium, Plus Jakarta Sans, system-ui, sans-serif', fontWeight: '500' },
  semibold: { fontFamily: 'PlusJakartaSans-SemiBold, Plus Jakarta Sans, system-ui, sans-serif', fontWeight: '600' },
  bold: { fontFamily: 'PlusJakartaSans-Bold, Plus Jakarta Sans, system-ui, sans-serif', fontWeight: '700' },
};

export const SHADOWS = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 0,
  },
};

const ThemeContext = createContext({
  isDark: false,
  colors: COLORS,
  toggleTheme: () => {},
  setDarkMode: () => {},
});

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    getStoredItem('dp_theme_mode').then((val) => {
      if (val === 'dark') setIsDark(true);
    });
  }, []);

  const setDarkMode = (next) => {
    const flag = Boolean(next);
    setIsDark(flag);
    setStoredItem('dp_theme_mode', flag ? 'dark' : 'light');
  };

  const toggleTheme = () => setDarkMode(!isDark);

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        colors: isDark ? DARK_COLORS : COLORS,
        toggleTheme,
        setDarkMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
