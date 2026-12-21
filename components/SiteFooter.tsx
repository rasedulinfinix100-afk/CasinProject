'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAccountState } from '../lib/useAccountState';
import { useLanguage } from './LanguageProvider';

type IconName = 'home' | 'promotion' | 'invite' | 'reward' | 'profile' | 'login';

function NavIcon({ name }: { name: IconName }) {
  const paths = {
    home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />,
    promotion: <><path d="M20.5 12.5 12 21l-9-9 8.5-8.5a2 2 0 0 1 2.8 0l6.2 6.2a2 2 0 0 1 0 2.8Z" /><path d="M7.5 7.5h.01M12 12l4-4m-6 6 4-4" /><path d="M14 3v4m-2-2h4" /></>,
    invite: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4" /></>,
    reward: <><circle cx="12" cy="8" r="6" /><path d="m8.5 13-1 8 4.5-2.5 4.5 2.5-1-8" /><path d="m12 4 1.1 2.2 2.4.4-1.75 1.7.4 2.4L12 9.6l-2.15 1.1.4-2.4L8.5 6.6l2.4-.4Z" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    login: <><path d="m10 17 5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function SiteFooter() {
  const account = useAccountState();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  const normalizedPath = (pathname || '/').toLowerCase();
  const isAdmin = normalizedPath.startsWith('/admin/');
  const isAuth = normalizedPath.startsWith('/user/account/login') || normalizedPath.startsWith('/user/account/signup');
  const isFullScreenGame = normalizedPath.startsWith('/playgames/aviator/') || normalizedPath.startsWith('/playgames/aviatorstudio/') || normalizedPath.startsWith('/original/playgames/limo/') || normalizedPath.startsWith('/user/my/levelup/') || normalizedPath.startsWith('/user/my/profit-and-loss/');
  const isSecurityCenter = normalizedPath.startsWith('/user/account/securitysetting');
  const isProfilePage = normalizedPath.startsWith('/user/account/profiles');
  const isDepositPage = normalizedPath.startsWith('/user/wallets/deposit');
  const shouldHide = isAdmin || isAuth || isFullScreenGame || isSecurityCenter || isProfilePage || isDepositPage;

  useEffect(() => {
    setMounted(true);
    if (shouldHide) {
      document.body.classList.remove('has-global-player-footer');
      return;
    }
    document.body.classList.add('has-global-player-footer');
    return () => document.body.classList.remove('has-global-player-footer');
  }, [shouldHide]);

  const profileHref = account.userId ? '/User/Account/Profiles/' : '/User/Account/login/';
  const items: { label: string; href: string; icon: IconName; active?: boolean; floating?: boolean }[] = [
    { label: t('Home'), href: '/', icon: 'home', active: normalizedPath === '/' || normalizedPath === '/casinproject' || normalizedPath === '/casinproject/' },
    { label: t('Promotion'), href: '/User/Promotion/', icon: 'promotion', active: normalizedPath.startsWith('/user/promotion/') },
    { label: t('Invite'), href: '/User/Account/Referral/', icon: 'invite', floating: true, active: normalizedPath.startsWith('/user/account/referral/') },
    { label: t('Reward'), href: '/User/Reward/', icon: 'reward', active: normalizedPath.startsWith('/user/reward/') },
    { label: account.userId ? t('Profile') : t('Login'), href: profileHref, icon: account.userId ? 'profile' : 'login', active: normalizedPath.startsWith('/user/account/profiles/') || normalizedPath.startsWith('/user/account/login/') },
  ];

  if (!mounted || shouldHide) return null;

  return createPortal(
    <nav className="rr-home-footer" aria-label={t('Main navigation')}>
      {items.map(item => (
        <Link key={item.label} className={`rr-home-footer-item${item.active ? ' active' : ''}${item.floating ? ' rr-home-footer-invite' : ''}`} href={item.href}>
          <NavIcon name={item.icon} />
          <span>{item.label}</span>
        </Link>
      ))}
      <style jsx global>{`
        body.has-global-player-footer { padding-bottom: calc(68px + env(safe-area-inset-bottom)); }
        .rr-home-footer {
          position: fixed !important; z-index: 9999; left: 0; right: 0; top: auto !important; bottom: 0 !important;
          width: 100%; box-sizing: border-box; min-height: 60px;
          padding: 5px 7px calc(5px + env(safe-area-inset-bottom));
          display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 2px;
          border: 1px solid rgba(255,35,70,.72); border-bottom: 0; border-radius: 0 !important;
          background: linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%);
          box-shadow: 0 -5px 22px rgba(255,0,42,.28), inset 0 1px 0 rgba(255,255,255,.2);
          backdrop-filter: blur(15px); -webkit-backdrop-filter: blur(15px);
        }
        .rr-home-footer-item {
          min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 3px; color: #fff; text-decoration: none; font-size: 12px; font-weight: 600;
        }
        .rr-home-footer-invite {
          position: relative; z-index: 2; justify-self: center; align-self: center;
          width: 54px; height: 54px; margin-top: 0; border-radius: 50%;
          gap: 1px; color: #fff; font-size: 13px; font-weight: 800;
          background: linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%) !important;
          border: 1.5px solid rgba(255,190,200,.85) !important;
          box-shadow: 0 0 0 1.5px rgba(125,0,32,.5),0 4px 14px rgba(0,0,0,.42),0 0 18px rgba(255,0,42,.28) !important;
          text-shadow: none;
        }
        .rr-home-footer-invite svg {
          width: 24px; height: 24px; stroke: #fff !important; stroke-width: 2.7;
          transform-origin: center;
          animation: rrInviteSymbolMotion 2.4s ease-in-out infinite;
        }
        @keyframes rrInviteSymbolMotion {
          0%, 100% { transform: scale(1) translateY(0); }
          35% { transform: scale(1.12) translateY(-2px); }
          55% { transform: scale(1.04) translateY(0); }
          70% { transform: scale(1.1) translateY(-1px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .rr-home-footer-invite svg { animation: none; }
        }
        .rr-home-footer-invite:active { transform: scale(.96); }
        .rr-home-footer-invite[aria-disabled=true] { cursor: default; }
        .rr-home-footer .rr-home-footer-item:not(.rr-home-footer-invite) svg {
          display: block !important; width: 24px !important; height: 24px !important;
          color: #fff !important; stroke: #fff !important; fill: none !important;
          opacity: 1 !important; visibility: visible !important;
        }
        .rr-home-footer-item svg {
          width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.9;
          stroke-linecap: round; stroke-linejoin: round;
        }
        .rr-home-footer-item.active {
          color: #fff; background: radial-gradient(ellipse at 50% 85%,rgba(255,0,45,.5),transparent 70%);
          text-shadow: 0 0 10px rgba(255,35,65,.7);
        }
        .rr-home-footer-item.active svg { filter: drop-shadow(0 0 6px #ff1744); stroke-width: 2.3; }
        @media (min-width:700px) {
          .rr-home-footer { left:50%; right:auto; transform:translateX(-50%); width:min(100%,620px); border-radius:20px 20px 0 0; }
        }
        @media (max-width:390px) {
          .rr-home-footer-item { font-size:11px; }
          .rr-home-footer-item svg { width:25px; height:25px; }
          .rr-home-footer-invite { width:50px; height:50px; margin-top:0; font-size:10px; }
          .rr-home-footer-invite svg { width:22px; height:22px; }
          .rr-home-footer .rr-home-footer-item:not(.rr-home-footer-invite) svg { width:22px !important; height:22px !important; }
        }

        /* High-specificity player theme override: keep footer visibly red. */
        html[data-theme-scope="player"] body .rr-home-footer {
          background: linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%) !important;
          background-color:#F32950 !important;
          border-color:rgba(255,190,200,.72) !important;
          box-shadow:0 -5px 20px rgba(255,0,42,.25),inset 0 1px 0 rgba(255,255,255,.2) !important;
        }
        html[data-theme-scope="player"] body .rr-home-footer .rr-home-footer-item:not(.rr-home-footer-invite) {
          color:#fff !important;
        }
        html[data-theme-scope="player"] body .rr-home-footer .rr-home-footer-item.active {
          background:rgba(120,0,30,.18) !important;
        }
        @media(max-width:390px) {
          .rr-home-footer { min-height:58px; }
          .rr-home-footer-item { gap:2px; }
        }
      `}</style>
    </nav>,
    document.body
  );
}
