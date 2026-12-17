'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import GlobalAviatorHomePage from './GlobalAviatorHomePage';
import { homeCrashGamesRequest } from '../lib/homeCrashGamesApi';
import './GameModal.css';

type Game = {
  id: string;
  game_name: string;
  game_route: string;
  is_enabled: boolean;
};

function normalizedPath(value: string) {
  const path = value.toLowerCase().replace(/\/+$/, '');
  return path || '/';
}

function routePath(route: string) {
  try {
    const url = new URL(route, window.location.origin);
    return url.origin === window.location.origin ? normalizedPath(url.pathname) : '';
  } catch {
    return '';
  }
}

function embeddedUrl(route: string) {
  try {
    const url = new URL(route, window.location.origin);
    if (url.origin === window.location.origin) {
      url.searchParams.set('__game_modal_embed', '1');
    }
    return url.toString();
  } catch {
    return route;
  }
}

export default function GameModalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [games, setGames] = useState<Game[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isEmbed, setIsEmbed] = useState(false);
  const [openedFromHome, setOpenedFromHome] = useState(false);

  useEffect(() => {
    const embed = new URLSearchParams(window.location.search).get('__game_modal_embed') === '1';
    setIsEmbed(embed);
    if (embed) {
      document.body.classList.add('rrgd-game-modal-embed');
      return () => document.body.classList.remove('rrgd-game-modal-embed');
    }

    if (normalizedPath(pathname) === '/') {
      setGames([]);
      setLoaded(true);
      return;
    }

    setLoaded(false);
    let active = true;
    homeCrashGamesRequest({ action: 'public_list' }).then(({ data }) => {
      if (!active) return;
      setGames(Array.isArray(data?.games) ? data.games : []);
      setLoaded(true);
    }).catch(() => {
      if (active) setLoaded(true);
    });
    return () => { active = false; };
  }, [pathname]);

  const activeGame = useMemo(() => {
    if (isEmbed || !loaded) return null;
    const current = normalizedPath(pathname);
    return games.find(game => {
      const target = routePath(game.game_route);
      return game.is_enabled && target !== '' && target !== '/' && target === current;
    }) ?? null;
  }, [games, isEmbed, loaded, pathname]);

  useEffect(() => {
    if (!activeGame) {
      setOpenedFromHome(false);
      return;
    }
    try {
      const target = sessionStorage.getItem('rrgd-game-modal-target');
      if (target && routePath(target) === normalizedPath(pathname)) {
        setOpenedFromHome(true);
        sessionStorage.removeItem('rrgd-game-modal-target');
      } else {
        setOpenedFromHome(false);
      }
    } catch {
      setOpenedFromHome(false);
    }
  }, [activeGame, pathname]);

  useEffect(() => {
    if (!activeGame || isEmbed) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeModal();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === 'rrgd-game-modal-close') closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('message', onMessage);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('message', onMessage);
    };
  // closeModal uses the current route and origin state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGame, isEmbed, openedFromHome]);

  function closeModal() {
    if (openedFromHome) router.back();
    else router.replace('/');
  }

  if (isEmbed) return <>{children}</>;

  if (activeGame) {
    return (
      <>
        <div className="rrgd-game-modal-background" aria-hidden="true">
          <GlobalAviatorHomePage />
        </div>
        <div className="rrgd-game-modal-overlay" role="presentation" onMouseDown={event => {
          if (event.target === event.currentTarget) closeModal();
        }}>
          <section className="rrgd-game-modal" role="dialog" aria-modal="true" aria-label={activeGame.game_name}>
            <button className="rrgd-game-modal-close" type="button" onClick={closeModal} aria-label="Close game">
              <span aria-hidden="true">×</span>
            </button>
            <iframe
              className="rrgd-game-modal-frame"
              src={embeddedUrl(activeGame.game_route)}
              title={activeGame.game_name}
              allow="autoplay; fullscreen; gamepad"
              allowFullScreen
            />
          </section>
        </div>
      </>
    );
  }

  return <>{children}</>;
}
