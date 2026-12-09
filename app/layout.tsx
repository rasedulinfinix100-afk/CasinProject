import ApiMonitorBootstrap from '../components/admin/ApiMonitorBootstrap';
import type { Metadata } from 'next';
import '../styles/global.css';
import { LanguageProvider } from '../components/LanguageProvider';
import { AccountStateProvider } from '../components/AccountStateProvider';
import { SessionExperienceProvider } from '../components/SessionExperienceProvider';

export const metadata: Metadata = {
  title: 'Casino — Play Your Way',
  description: 'A premium gaming experience.',
  themeColor: '#080F1D',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ApiMonitorBootstrap/><LanguageProvider><AccountStateProvider><SessionExperienceProvider>{children}</SessionExperienceProvider></AccountStateProvider></LanguageProvider></body></html>;
}
