'use client';

import { useEffect, useRef } from 'react';
import './styles/spribe-loading.css';

type Props = {
  ready: boolean;
  status: string;
  error?: boolean;
  onRetry: () => void;
  onComplete: () => void;
};

const MINIMUM_INTRO_MS = 2600;

export default function SpribeLoadingScreen({ ready, status, error = false, onRetry, onComplete }: Props) {
  const startedAt = useRef(0);
  const completeRef = useRef(onComplete);

  useEffect(() => {
    startedAt.current = performance.now();
    completeRef.current = onComplete;
  }, []);

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  // Images are decorative only. Never let a slow/hung image request prevent
  // the game from opening after wallet + authoritative round readiness.
  useEffect(() => {
    if (!ready) return;
    const elapsed = performance.now() - startedAt.current;
    const timer = window.setTimeout(
      () => completeRef.current(),
      Math.max(0, MINIMUM_INTRO_MS - elapsed),
    );
    return () => window.clearTimeout(timer);
  }, [ready]);

  return (
    <section className="spribe-loader" role="status" aria-live="polite" aria-label="Preparing Aviator game">
      <div className="spribe-loader-glow spribe-loader-glow-one" />
      <div className="spribe-loader-glow spribe-loader-glow-two" />
      <div className="spribe-loader-content">
        <div className="spribe-loader-brand">
          <img
            className="spribe-loader-logo"
            src="/CasinProject/images/aviator/spribe-powered-by.jpg"
            alt="Powered by SPRIBE — Insightful Entertainment"
          />
        </div>
        <div className="spribe-loader-progress" aria-hidden="true"><i /></div>
        <p className="spribe-loader-status">{error ? 'A secure game connection needs attention' : status}</p>
        {error && (
          <button className="spribe-loader-retry" type="button" onClick={onRetry}>
            Retry data synchronization
          </button>
        )}
      </div>
      <span className="spribe-loader-version">AVIATOR · SECURE GAME SESSION</span>
    </section>
  );
}
