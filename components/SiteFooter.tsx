'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useAccountState} from '../lib/useAccountState';
import {useLanguage} from './LanguageProvider';

function NavIcon({name}:{name:'home'|'games'|'profile'|'login'}){
  const paths={
    home:<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>,
    games:<><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M7 12h4m-2-2v4m7-2h.01m3 2h.01M8 7V5h8v2"/></>,
    profile:<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    login:<><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function SiteFooter(){
  const account=useAccountState();
  const pathname=usePathname();
  const {t}=useLanguage();
  const profilePath='/User/Account/Profiles/';
  const isProfile=pathname?.toLowerCase().startsWith(profilePath.toLowerCase())??false;
  const isHome=pathname==='/'||pathname==='/CasinProject/'||pathname==='/CasinProject';

  return <nav className="bottom-nav" aria-label={t("Main navigation")}>
    <Link className={`bottom-nav-item${isHome?' active':''}`} href="/">
      <NavIcon name="home"/><span>{t("Home")}</span>
    </Link>
    <Link className="bottom-nav-item" href="/#games">
      <NavIcon name="games"/><span>{t("Game")}</span>
    </Link>
    <Link
      className="bottom-nav-item aviator-footer-item"
      href="/PlayGames/Aviator/"
      aria-label="Open Aviator game"
      title="Aviator"
    >
      <video
        className="aviator-footer-video"
        src="/CasinProject/videos/aviator-footer.webm"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="Aviator animated navigation"
      />
      <span>Aviator</span>
    </Link>
    {!account.loading&&(account.userId
      ? <Link className={`bottom-nav-item${isProfile?' active':''}`} href={profilePath}><NavIcon name="profile"/><span>{t("Profile")}</span></Link>
      : <Link className="bottom-nav-item" href="/User/Account/login/"><NavIcon name="login"/><span>{t("Login")}</span></Link>
    )}
    {account.loading&&<span className="bottom-nav-item nav-loading" aria-hidden="true"/>}
    <style jsx global>{`
      /* Midnight Royale footer navigation — player scope only. */
      html[data-theme-scope="player"] .bottom-nav {
        background: rgba(8, 13, 24, .98) !important;
        border-top: 1px solid #29364B !important;
        box-shadow: 0 -10px 28px rgba(0, 0, 0, .22);
      }
      html[data-theme-scope="player"] .bottom-nav-item {
        color: #AAB5C7 !important;
        border: 1px solid transparent;
        border-radius: 10px;
        transition: background-color .18s ease, border-color .18s ease, color .18s ease;
      }
      html[data-theme-scope="player"] .bottom-nav-item svg {
        color: #AAB5C7 !important;
        stroke: currentColor;
      }
      html[data-theme-scope="player"] .bottom-nav-item.active {
        color: #F5F7FC !important;
        background: #151F31 !important;
        border-color: #64748B !important;
      }
      html[data-theme-scope="player"] .bottom-nav-item.active svg {
        color: #F5F7FC !important;
      }
      /* Let the Aviator preview rise above the footer's top border. */
      html[data-theme-scope="player"] .bottom-nav {
        overflow: visible;
        isolation: isolate;
      }
      html[data-theme-scope="player"] .aviator-footer-item {
        position: relative;
        z-index: 2;
        gap: 2px;
        justify-content: flex-end;
        overflow: visible;
        padding-top: 0;
      }
      html[data-theme-scope="player"] .aviator-footer-video {
        display: block;
        position: absolute;
        z-index: 3;
        left: 50%;
        bottom: 28px;
        transform: translateX(-50%);
        width: clamp(112px, 25vw, 180px);
        height: clamp(112px, 25vw, 180px);
        max-width: none;
        object-fit: cover;
        border: 4px solid #29364B;
        border-radius: 12px;
        background: #080D18;
        box-shadow: 0 5px 16px rgba(0, 0, 0, .42);
        pointer-events: none;
      }
      html[data-theme-scope="player"] .aviator-footer-item span {
        position: relative;
        z-index: 4;
        font-size: 10px;
        line-height: 1.1;
        margin-bottom: 1px;
      }
      @media (max-width: 380px) {
        html[data-theme-scope="player"] .aviator-footer-video {
          width: 112px;
          height: 112px;
        }
      }
      html[data-theme-scope="player"] .bottom-nav-item:focus-visible {
        outline: 2px solid #64748B !important;
        outline-offset: 2px;
      }
      @media (hover: hover) {
        html[data-theme-scope="player"] .bottom-nav-item:not(.active):hover {
          color: #F5F7FC !important;
          background: #151F31 !important;
        }
        html[data-theme-scope="player"] .bottom-nav-item:not(.active):hover svg {
          color: #F5F7FC !important;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        html[data-theme-scope="player"] .bottom-nav-item { transition: none !important; }
      }
    `}</style>
  </nav>;
}
