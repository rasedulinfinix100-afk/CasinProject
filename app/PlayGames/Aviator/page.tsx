import type { Viewport } from 'next';
import AviatorGame from './Components/AviatorGame';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' };

export const metadata = {
  title: 'Aviator — Demo Game',
  description: 'Aviator crash game interface demo.',
};

export default function AviatorPage() {
  return <AviatorGame />;
}
