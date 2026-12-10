'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useAccountState} from '../lib/useAccountState';
import {useLanguage} from './LanguageProvider';
function NavIcon({name}:{name:'home'|'games'|'jackpot'|'profile'|'login'}){const paths={home:<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>,games:<><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M7 12h4m-2-2v4m7-2h.01m3 2h.01M8 7V5h8v2"/></>,jackpot:<><path d="M5 4h14l-1 6a6 6 0 0 1-12 0zM12 16v4m-4 0h8M5 6H3v2a4 4 0 0 0 4 4m12-6h2v2a4 4 0 0 1-4 4"/><path d="m12 6 .8 2 2.2.2-1.7 1.4.5 2.1-1.8-1.2-1.8 1.2.5-2.1L9 8.2l2.2-.2z"/></>,profile:<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,login:<><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>};return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;}
export default function SiteFooter(){const account=useAccountState();const pathname=usePathname();const {t}=useLanguage();const profilePath='/User/Account/Profiles/';const isProfile=pathname?.toLowerCase().startsWith(profilePath.toLowerCase())??false;const isHome=pathname==='/'||pathname==='/CasinProject/'||pathname==='/CasinProject';return <nav className="bottom-nav" aria-label={t("Main navigation")}><Link className={`bottom-nav-item${isHome?' active':''}`} href="/"><NavIcon name="home"/><span>{t("Home")}</span></Link><Link className="bottom-nav-item" href="/#games"><NavIcon name="games"/><span>{t("Games")}</span></Link><Link className="bottom-nav-item" href="/#jackpot"><NavIcon name="jackpot"/><span>{t("Jackpot")}</span></Link>{!account.loading&&(account.userId?<Link className={`bottom-nav-item${isProfile?' active':''}`} href={profilePath}><NavIcon name="profile"/><span>{t("Profile")}</span></Link>:<Link className="bottom-nav-item" href="/User/Account/login/"><NavIcon name="login"/><span>{t("Login")}</span></Link>)}{account.loading&&<span className="bottom-nav-item nav-loading" aria-hidden="true"/>}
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
`}</style></nav>;}