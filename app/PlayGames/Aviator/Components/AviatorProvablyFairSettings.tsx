'use client';

import { useState } from 'react';
import './styles/AviatorProvablyFairSettings.css';

type ProofSnapshot = {
  round_no?: number;
  server_seed?: string;
  server_seed_hash?: string;
  client_seed?: string;
  nonce?: number;
  proof_algorithm?: string;
  algorithm?: string;
  crash_at?: number;
  base_crash_at?: number;
  config_snapshot?: Record<string, unknown>;
} | null;

type Props = {
  currentProof: ProofSnapshot;
  lastProof: ProofSnapshot;
  proofStatus: string;
  onVerifyLastRound: () => void;
  onClose: () => void;
};

function SeedField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!value || value === '—' || value.startsWith('Waiting')) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1300);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="aviator-pf-field">
      <div className="aviator-pf-field-label">{label}</div>
      <div className="aviator-pf-value">
        <span>{value}</span>
        <button type="button" onClick={copy} disabled={!value || value === '—' || value.startsWith('Waiting')} aria-label={'Copy ' + label}>
          {copied ? '✓' : '▢'}
        </button>
      </div>
    </div>
  );
}

export default function AviatorProvablyFairSettings({ currentProof, lastProof, proofStatus, onVerifyLastRound, onClose }: Props) {
  const clientSeed = currentProof?.client_seed || lastProof?.client_seed || 'Waiting for server round…';
  const serverHash = currentProof?.server_seed_hash || lastProof?.server_seed_hash || 'Waiting for server round…';
  const algorithm = currentProof?.proof_algorithm || currentProof?.algorithm || lastProof?.proof_algorithm || lastProof?.algorithm || 'HMAC-SHA256';

  return (
    <div className="aviator-pf-settings">
      <header className="aviator-pf-header">
        <h2>PROVABLY FAIR SETTINGS</h2>
        <button className="aviator-pf-close" type="button" onClick={onClose} aria-label="Close Provably Fair Settings">×</button>
      </header>

      <div className="aviator-pf-intro">
        <p>This game uses Provably Fair technology to determine game result. This tool gives you ability to check fairness of the game.</p>
        <div className="aviator-pf-question">ⓘ What is Provably Fair</div>
      </div>

      <section className="aviator-pf-section">
        <div className="aviator-pf-section-title"><span aria-hidden="true">⌑</span> Client (your) seed:</div>
        <p className="aviator-pf-description">Round result is determined from combination of server seed and client seed.</p>
        <SeedField label="Current client seed" value={clientSeed} />
        <div className="aviator-pf-meta">Nonce: <strong>{currentProof?.nonce ?? lastProof?.nonce ?? '—'}</strong></div>
      </section>

      <section className="aviator-pf-section">
        <div className="aviator-pf-section-title"><span aria-hidden="true">▤</span> Server seed SHA256:</div>
        <SeedField label="Server seed hash" value={serverHash} />
        <div className="aviator-pf-meta">Algorithm: <strong>{algorithm}</strong></div>
      </section>

      <section className="aviator-pf-section">
        <div className="aviator-pf-section-title"><span aria-hidden="true">✓</span> Revealed server seed:</div>
        {lastProof?.server_seed ? (
          <>
            <SeedField label="Revealed server seed" value={lastProof.server_seed} />
            <div className="aviator-pf-meta">
              Last round: <strong>#{lastProof.round_no ?? '—'}</strong>
              {lastProof.crash_at != null ? <> · Crash: <strong>{Number(lastProof.crash_at).toFixed(2)}x</strong></> : null}
            </div>
            <button className="aviator-pf-verify" type="button" onClick={onVerifyLastRound}>VERIFY LAST ROUND</button>
            {proofStatus && <p className="aviator-pf-status" role="status">{proofStatus}</p>}
          </>
        ) : (
          <p className="aviator-pf-description">The server seed will be revealed after the round has crashed.</p>
        )}
      </section>

      <footer className="aviator-pf-footer">You can check fairness of each bet from bets history.</footer>
    </div>
  );
}
