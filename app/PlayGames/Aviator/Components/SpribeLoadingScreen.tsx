'use client';

import { useEffect, useRef, useState } from 'react';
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
  const [showConnection, setShowConnection] = useState(false);

  useEffect(() => {
    startedAt.current = performance.now();
    completeRef.current = onComplete;
    const connectionTimer = window.setTimeout(() => setShowConnection(true), 1000);
    return () => window.clearTimeout(connectionTimer);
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
    <section className="spribe-loader" role="status" aria-live="polite" aria-label={error ? status : 'Connection...'}>
      {!showConnection ? (
        <div className="spribe-loader-intro">
          <img
            className="spribe-loader-logo"
            src="/CasinProject/images/aviator/spribe-powered-by.jpg"
            alt="Powered by SPRIBE — Insightful Entertainment"
          />
          <div className="spribe-loader-dots" aria-hidden="true">
            <i />
            <i />
          </div>
        </div>
      ) : (
        <div className="spribe-loader-connection">
          <p>Connection...</p>
          {error && <span className="spribe-loader-error">{status}</span>}
          {error && (
            <button className="spribe-loader-retry" type="button" onClick={onRetry}>
              Retry data synchronization
            </button>
          )}
        </div>
      )}
    </section>
  );
}
