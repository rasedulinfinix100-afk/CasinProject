import type { Viewport } from 'next';
import JackpotAGame from './Components/JackpotAGame';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export const metadata = {
  title: 'Jackpot A — Wheel Lottery',
  description: 'Jackpot A wheel game with published odds and server-settled BDT payouts.',
};

export default function JackpotAPage() {
  return <JackpotAGame />;
}
