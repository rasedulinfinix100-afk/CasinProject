'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

export type DisplayMode = 'dark' | 'light';
type ThemeContextValue = {
  playerMode: DisplayMode;
  adminMode: DisplayMode;
  activeMode: DisplayMode;
  isAdminArea: boolean;
  setPlayerMode: (mode: DisplayMode) => void;
  setAdminMode: (mode: DisplayMode) => void;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);
const PLAYER_KEY = 'casino:display-mode:player:v1';
const ADMIN_KEY = 'casino:display-mode:admin:v1';

export function DisplayModeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const isAdminArea = pathname.startsWith('/Admin/');
  const [playerMode, setPlayerModeState] = useState<DisplayMode>('dark');
  const [adminMode, setAdminModeState] = useState<DisplayMode>('dark');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const player = window.localStorage.getItem(PLAYER_KEY);
      const admin = window.localStorage.getItem(ADMIN_KEY);
      if (player === 'light' || player === 'dark') setPlayerModeState(player);
      if (admin === 'light' || admin === 'dark') setAdminModeState(admin);
    } catch { /* Keep the dark default when storage is unavailable. */ }
    setReady(true);
  }, []);

  const setPlayerMode = useCallback((mode: DisplayMode) => {
    setPlayerModeState(mode);
    try { window.localStorage.setItem(PLAYER_KEY, mode); } catch {}
  }, []);
  const setAdminMode = useCallback((mode: DisplayMode) => {
    setAdminModeState(mode);
    try { window.localStorage.setItem(ADMIN_KEY, mode); } catch {}
  }, []);

  const activeMode = isAdminArea ? adminMode : playerMode;
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.dataset.theme = activeMode;
    root.dataset.themeScope = isAdminArea ? 'admin' : 'player';
    root.style.colorScheme = activeMode;
  }, [activeMode, isAdminArea, ready]);

  const value = useMemo(() => ({ playerMode, adminMode, activeMode, isAdminArea, setPlayerMode, setAdminMode }), [playerMode, adminMode, activeMode, isAdminArea, setPlayerMode, setAdminMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useDisplayMode() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useDisplayMode must be used inside DisplayModeProvider');
  return value;
}
