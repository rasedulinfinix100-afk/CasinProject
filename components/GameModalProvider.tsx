'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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

type OpenGameDetail = { id: string; game_name: string; game_route: string };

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
  const [selectedGame, setSelectedGame] = useState<OpenGameDetail | null>(null);
  const modalHistoryEntry = useRef(false);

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

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenGameDetail>).detail;
      if (!detail?.game_route || !detail?.game_name) return;
      const target = routePath(detail.game_route);
      if (!target) return;

      // Add a same-URL history entry so Android/browser Back closes the modal
      // without navigating the address bar away from the homepage.
      window.history.pushState(
        { ...(window.history.state ?? {}), rrgdGameModal: true },
        '',
        window.location.href
      );
      modalHistoryEntry.current = true;
      setSelectedGame(detail);
    };

    const onPopState = () => {
      if (modalHistoryEntry.current) {
        modalHistoryEntry.current = false;
        setSelectedGame(null);
      }
    };

    window.addEventListener('rrgd-open-game-modal', onOpen as EventListener);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('rrgd-open-game-modal', onOpen as EventListener);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const directGame = useMemo(() => {
    if (isEmbed || !loaded) return null;
    const current = normalizedPath(pathname);
    return games.find(game => {
      const target = routePath(game.game_route);
      return game.is_enabled && target !== '' && target !== '/' && target === current;
    }) ?? null;
  }, [games, isEmbed, loaded, pathname]);

  useEffect(() => {
    if (!selectedGame && !directGame) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGame, directGame]);

  function closeModal() {
    if (selectedGame) {
      if (modalHistoryEntry.current) {
        window.history.back();
      } else {
        setSelectedGame(null);
      }
      return;
    }
    router.replace('/');
  }

  if (isEmbed) return <>{children}</>;

  const activeGame = selectedGame ?? directGame;
  if (activeGame) {
    return (
      <>
        {selectedGame ? (
          <>{children}</>
        ) : (
          <div className="rrgd-game-modal-background" aria-hidden="true">
            <GlobalAviatorHomePage />
          </div>
        )}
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
