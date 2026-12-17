import type { Metadata } from 'next';
import Script from 'next/script';
import '../styles/global.css';
import { LanguageProvider } from '../components/LanguageProvider';
import { AccountStateProvider } from '../components/AccountStateProvider';
import { SessionExperienceProvider } from '../components/SessionExperienceProvider';
import { DisplayModeProvider } from '../components/DisplayModeProvider';
import SiteFooter from '../components/SiteFooter';
import AppDownloadModal from '../components/AppDownloadModal';
import GameModalProvider from '../components/GameModalProvider';

export const metadata: Metadata = {
  title: 'Casino — Play Your Way',
  description: 'A premium gaming experience.',
  themeColor: '#080D18',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Script id="theme-bootstrap" strategy="beforeInteractive" dangerouslySetInnerHTML={{__html:`(function(){try{var p=window.location.pathname||'/';var a=p.indexOf('/Admin/')>=0;var k=a?'casino:display-mode:admin:v1':'casino:display-mode:player:v1';var v=localStorage.getItem(k);var m=v==='light'?'light':'dark';var r=document.documentElement;r.dataset.theme=m;r.dataset.themeScope=a?'admin':'player';r.style.colorScheme=m;}catch(e){var r=document.documentElement;r.dataset.theme='dark';r.dataset.themeScope=(window.location.pathname||'').indexOf('/Admin/')>=0?'admin':'player';r.style.colorScheme='dark';}})();`}} /><Script src="/custom-domain-fix.js" strategy="beforeInteractive" /><DisplayModeProvider><LanguageProvider><AccountStateProvider><SessionExperienceProvider><GameModalProvider>{children}</GameModalProvider><SiteFooter /><AppDownloadModal /></SessionExperienceProvider></AccountStateProvider></LanguageProvider></DisplayModeProvider></body></html>;
}
