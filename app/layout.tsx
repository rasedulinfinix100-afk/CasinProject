import type { Metadata } from 'next';
import Script from 'next/script';
import '../styles/global.css';
import { LanguageProvider } from '../components/LanguageProvider';
import { AccountStateProvider } from '../components/AccountStateProvider';
import { SessionExperienceProvider } from '../components/SessionExperienceProvider';
import { DisplayModeProvider } from '../components/DisplayModeProvider';
import SiteFooter from '../components/SiteFooter';

export const metadata: Metadata = {
  title: 'Casino — Play Your Way',
  description: 'A premium gaming experience.',
  themeColor: '#080D18',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Script src="/custom-domain-fix.js" strategy="beforeInteractive" /><DisplayModeProvider><LanguageProvider><AccountStateProvider><SessionExperienceProvider>{children}<SiteFooter /></SessionExperienceProvider></AccountStateProvider></LanguageProvider></DisplayModeProvider></body></html>;
}
