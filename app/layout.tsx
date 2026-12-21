import type { Metadata } from 'next';
import Script from 'next/script';
import '../styles/global.css';
import { LanguageProvider } from '../components/LanguageProvider';
import { AccountStateProvider } from '../components/AccountStateProvider';
import { SessionExperienceProvider } from '../components/SessionExperienceProvider';
import { DisplayModeProvider } from '../components/DisplayModeProvider';
import GameModalProvider from '../components/GameModalProvider';

export const metadata: Metadata = {
  title: 'Casino — Play Your Way',
  description: 'A premium gaming experience.',
  themeColor: '#080D18',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Script id="theme-bootstrap" strategy="beforeInteractive" dangerouslySetInnerHTML={{__html:`(function(){try{var p=window.location.pathname||'/';var a=p.indexOf('/Admin/')>=0;var k=a?'casino:display-mode:admin:v1':'casino:display-mode:player:v1';var v=localStorage.getItem(k);var m=v==='light'?'light':'dark';var r=document.documentElement;r.dataset.theme=m;r.dataset.themeScope=a?'admin':'player';r.style.colorScheme=m;}catch(e){var r=document.documentElement;r.dataset.theme='dark';r.dataset.themeScope=(window.location.pathname||'').indexOf('/Admin/')>=0?'admin':'player';r.style.colorScheme='dark';}})();`}} /><Script src="/custom-domain-fix.js" strategy="beforeInteractive" /><Script id="offline-support" strategy="afterInteractive" dangerouslySetInnerHTML={{__html:`(function(){if(typeof window==='undefined')return;function showOffline(){if(!window.RRGD888Android)return;var bar=document.getElementById('casino-offline-notice');if(!bar){bar=document.createElement('div');bar.id='casino-offline-notice';bar.textContent='NO INTERNET CONNECTION';bar.setAttribute('role','status');bar.style.cssText='position:fixed;top:0;left:0;right:0;z-index:2147483000;padding:9px 12px;text-align:center;background:#ffbd00;color:#190b00;font:700 13px Arial,sans-serif;letter-spacing:.4px;box-shadow:0 2px 8px #0006';document.body.appendChild(bar);}bar.hidden=false;}function hideOffline(){var bar=document.getElementById('casino-offline-notice');if(bar)bar.hidden=true;}window.addEventListener('offline',showOffline);window.addEventListener('online',hideOffline);if(!navigator.onLine)showOffline();if('serviceWorker' in navigator){function registerOfflineWorker(){navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(function(){});}if(document.readyState==='complete')registerOfflineWorker();else window.addEventListener('load',registerOfflineWorker);}})();`}} /><DisplayModeProvider><LanguageProvider><AccountStateProvider><SessionExperienceProvider><GameModalProvider>{children}</GameModalProvider></SessionExperienceProvider></AccountStateProvider></LanguageProvider></DisplayModeProvider></body></html>;
}
