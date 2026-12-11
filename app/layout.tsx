import type { Metadata, Viewport } from 'next';
import '../styles/global.css';
import { LanguageProvider } from '../components/LanguageProvider';
import { AccountStateProvider } from '../components/AccountStateProvider';
import { SessionExperienceProvider } from '../components/SessionExperienceProvider';
import { DisplayModeProvider } from '../components/DisplayModeProvider';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' };

export const metadata: Metadata = {
  title: 'Casino — Play Your Way',
  description: 'A premium gaming experience.',
  themeColor: '#080D18',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><DisplayModeProvider><LanguageProvider><AccountStateProvider><SessionExperienceProvider>{children}</SessionExperienceProvider></AccountStateProvider></LanguageProvider></DisplayModeProvider></body></html>;
}
