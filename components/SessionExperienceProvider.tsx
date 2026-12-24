'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '../lib/supabase';

const SESSION_KEY = 'casino:intro-session';
const INTRO_EXCLUDED_PATH = '/Aviator/Secure/MultiplierExposed';

export function SessionExperienceProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [showIntro, setShowIntro] = useState(false);

  useEffect(() => {
    if (pathname === INTRO_EXCLUDED_PATH || pathname.startsWith(`${INTRO_EXCLUDED_PATH}/`)) {
      setShowIntro(false);
    }
  }, [pathname]);

  useEffect(() => {
    let active = true;
    let introTimer: number | undefined;

    const handleSession = (userId: string | null, event?: string) => {
      if (!userId) {
        try { sessionStorage.removeItem(SESSION_KEY); } catch {}
        setShowIntro(false);
        return;
      }

      try {
        const current = sessionStorage.getItem(SESSION_KEY);
        if (current === userId) return;
        sessionStorage.setItem(SESSION_KEY, userId);
        if (window.location.pathname === INTRO_EXCLUDED_PATH || window.location.pathname.startsWith(`${INTRO_EXCLUDED_PATH}/`)) {
          setShowIntro(false);
          return;
        }
        if (current !== userId) {
          setShowIntro(true);
          introTimer = window.setTimeout(() => {
            if (active) setShowIntro(false);
          }, 2600);
        }
      } catch {
        // If session storage is unavailable, avoid blocking access to the site.
      }
    };

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      handleSession(session?.user.id ?? null, event);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (active && !error) handleSession(data.session?.user.id ?? null, 'INITIAL_SESSION');
    });

    return () => {
      active = false;
      if (introTimer !== undefined) window.clearTimeout(introTimer);
      authListener.subscription.unsubscribe();
    };
  }, []);

  return (
    <>
      {children}
      {showIntro && (
        <div className="session-intro" role="status" aria-live="polite" aria-label="Welcome">
          <div className="session-intro-orbit session-intro-orbit-one" />
          <div className="session-intro-orbit session-intro-orbit-two" />
          <div className="session-intro-content">
            <div className="session-intro-emblem"><span>C</span></div>
            <div className="session-intro-kicker">WELCOME TO</div>
            <div className="session-intro-title">CASINO<span>.</span></div>
            <div className="session-intro-rule"><i /></div>
            <div className="session-intro-subtitle">YOUR GAMING EXPERIENCE AWAITS</div>
          </div>
          <div className="session-intro-glow" />
        </div>
      )}
    </>
  );
}
