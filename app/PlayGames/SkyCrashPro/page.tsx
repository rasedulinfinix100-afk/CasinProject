import type { Viewport } from 'next';
import SkyCrashProGame from './components/SkyCrashProGame';
import SkyCrashDiagnostic from './components/SkyCrashDiagnostic';
import './SkyCrashPro.css';
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover' };
export const metadata = { title: 'SkyCrash Pro — Live Crash Game', description: 'SkyCrash Pro real-time BDT crash game.' };
export default function SkyCrashProPage() { return <SkyCrashDiagnostic><SkyCrashProGame /></SkyCrashDiagnostic>; }
