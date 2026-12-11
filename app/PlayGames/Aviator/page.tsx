import type { Viewport } from 'next';
import AviatorGame from './Components/AviatorGame';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' };

export const metadata = {
  title: 'Aviator — Live Game',
  description: 'Aviator crash game with server-settled BDT wallet betting.',
};

export default function AviatorPage() {
  return <AviatorGame />;
}
