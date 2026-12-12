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
const MAXIMUM_INTRO_MS = 4500;

export default function SpribeLoadingScreen({ ready, status, error = false, onRetry, onComplete }: Props) {
  const startedAt = useRef(0);
  const completeRef = useRef(onComplete);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [planeLoaded, setPlaneLoaded] = useState(false);

  useEffect(() => {
    startedAt.current = performance.now();
    completeRef.current = onComplete;
  }, []);

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let active = true;
    const plane = new Image();
    plane.onload = () => { if (active) setPlaneLoaded(true); };
    plane.onerror = () => { if (active) setPlaneLoaded(true); };
    plane.src = '/CasinProject/images/aviator-plane.svg';
    return () => { active = false; };
  }, []);

  useEffect(() => {
    // Finish at the normal intro duration when prerequisites are ready.
    // A hard deadline guarantees the loader can never remain on screen forever.
    const elapsed = performance.now() - startedAt.current;
    const deadline = ready && logoLoaded && planeLoaded
      ? MINIMUM_INTRO_MS
      : MAXIMUM_INTRO_MS;
    const timer = window.setTimeout(
      () => completeRef.current(),
      Math.max(0, deadline - elapsed),
    );
    return () => window.clearTimeout(timer);
  }, [ready, logoLoaded, planeLoaded]);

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
            onLoad={() => setLogoLoaded(true)}
            onError={() => setLogoLoaded(true)}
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
