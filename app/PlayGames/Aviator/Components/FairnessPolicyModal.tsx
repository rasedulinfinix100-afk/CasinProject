'use client';

import { useEffect, useState } from 'react';
import { GAMING_ANON_KEY, GAMING_URL } from '../../../../lib/aviatorAdmin';
import './styles/FairnessPolicyModal.css';

type FairnessPolicyModalProps = {
  roundId: string;
  roundNo: number;
  displayMultiplier?: number | null;
  onClose: () => void;
};

type ProofResponse = {
  round?: {
    round_no: number;
    crashed_at: string;
    crash_multiplier: number;
    base_crash_multiplier: number;
  };
  proof?: {
    server_seed: string;
    server_seed_hash: string;
    client_seed: string;
    nonce: number;
    algorithm: string;
    digest: string;
    sample_hex: string;
    sample_decimal: string;
    calculated_base_crash: number;
    configured_min_crash_multiplier: number | null;
    calculated_final_crash: number;
  };
  verification?: {
    verified: boolean;
    commitment_valid: boolean;
    base_result_valid: boolean;
    final_result_valid: boolean;
    message: string;
  };
  error?: string;
  message?: string;
};

function Field({ label, value, copy = false }: { label: string; value: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copyValue = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="fairness-field-wrap">
      <div className="fairness-field-label">{label}</div>
      <div className="fairness-field-value">
        <span>{value}</span>
        {copy && <button type="button" onClick={copyValue} aria-label={'Copy ' + label}>{copied ? '✓' : '⧉'}</button>}
      </div>
    </div>
  );
}


const FAIRNESS_CACHE_KEY = 'aviator-fairness-proof-cache-v1';
const FAIRNESS_CACHE_LIMIT = 100;
const proofRequests = new Map<string, Promise<ProofResponse>>();

function readCachedProof(roundId: string): ProofResponse | null {
  try {
    const cache = JSON.parse(window.localStorage.getItem(FAIRNESS_CACHE_KEY) || '{}');
    const entry = cache?.[roundId];
    return entry && typeof entry === 'object' ? entry as ProofResponse : null;
  } catch { return null; }
}

function writeCachedProof(roundId: string, payload: ProofResponse) {
  try {
    const cache = JSON.parse(window.localStorage.getItem(FAIRNESS_CACHE_KEY) || '{}');
    const next = cache && typeof cache === 'object' ? cache : {};
    next[roundId] = payload;
    const keys = Object.keys(next);
    while (keys.length > FAIRNESS_CACHE_LIMIT) delete next[keys.shift() as string];
    window.localStorage.setItem(FAIRNESS_CACHE_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable; in-memory deduplication remains active. */ }
}

async function independentlyVerifyProof(payload: ProofResponse): Promise<boolean> {
  const proof = payload.proof;
  const round = payload.round;
  const serverVerification = payload.verification;
  if (!proof || !round || !serverVerification?.verified
    || !serverVerification.commitment_valid
    || !serverVerification.base_result_valid
    || !serverVerification.final_result_valid) return false;
  try {
    const encoder = new TextEncoder();
    const toHex = (buffer: ArrayBuffer) =>
      Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
    const commitment = toHex(await crypto.subtle.digest('SHA-256', encoder.encode(proof.server_seed)));
    const key = await crypto.subtle.importKey('raw', encoder.encode(proof.server_seed),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const algorithm = proof.algorithm;
    const signature = await crypto.subtle.sign('HMAC', key,
      encoder.encode(proof.client_seed + ':' + proof.nonce + ':' + algorithm));
    const digest = toHex(signature);
    const sampleInteger = BigInt('0x' + digest.slice(0, 13));
    const uniform = Number(sampleInteger) / 4503599627370496;
    const threshold = proof.configured_min_crash_multiplier == null ? null : Number(proof.configured_min_crash_multiplier);
    let sample = uniform;
    if (algorithm === 'aviator-hmac-sha256-min-v2') {
      if (threshold === null) return false;
      const minimumCents = Math.round((threshold + 0.01) * 100);
      const lowerUniform = 1 - 99 / minimumCents;
      sample = lowerUniform + (1 - lowerUniform) * uniform;
    } else if (algorithm !== 'aviator-hmac-sha256-v1') return false;
    const raw = 99 / (1 - sample);
    const minimumCents = algorithm === 'aviator-hmac-sha256-min-v2' && threshold !== null
      ? Math.round((threshold + 0.01) * 100) : 100;
    const base = Math.max(minimumCents, Math.min(100000, Math.floor(raw))) / 100;
    const finalResult = algorithm === 'aviator-hmac-sha256-min-v2'
      ? base
      : Math.max(base, threshold === null ? 1 : threshold + 0.01);
    return commitment.toLowerCase() === proof.server_seed_hash.toLowerCase()
      && digest === proof.digest.toLowerCase()
      && digest.slice(0, 13) === proof.sample_hex.toLowerCase()
      && sampleInteger.toString(10) === proof.sample_decimal
      && base.toFixed(2) === Number(proof.calculated_base_crash).toFixed(2)
      && base.toFixed(2) === Number(round.base_crash_multiplier).toFixed(2)
      && finalResult.toFixed(2) === Number(proof.calculated_final_crash).toFixed(2)
      && finalResult.toFixed(2) === Number(round.crash_multiplier).toFixed(2);
  } catch { return false; }
}

async function getRoundProof(roundId: string): Promise<ProofResponse> {
  const cached = readCachedProof(roundId);
  if (cached && await independentlyVerifyProof(cached)) return cached;
  const existingRequest = proofRequests.get(roundId);
  if (existingRequest) return existingRequest;
  const request = (async () => {
    const response = await fetch(GAMING_URL + '/functions/v1/aviator-fairness-proof', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: GAMING_ANON_KEY },
      cache: 'no-store',
      body: JSON.stringify({ round_id: roundId }),
    });
    const payload = await response.json().catch(() => ({})) as ProofResponse;
    if (!response.ok) throw new Error(payload?.message || payload?.error || 'Unable to load round proof.');
    if (!await independentlyVerifyProof(payload)) throw new Error('Local verification failed. The proof was not cached.');
    writeCachedProof(roundId, payload);
    return payload;
  })();
  proofRequests.set(roundId, request);
  try { return await request; }
  finally { proofRequests.delete(roundId); }
}

function formatTime(value?: string) {
  if (!value) return '--:--:--';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '--:--:--' : date.toLocaleTimeString('en-GB', { hour12: false });
}

export default function FairnessPolicyModal({ roundId, roundNo, displayMultiplier, onClose }: FairnessPolicyModalProps) {
  const [result, setResult] = useState<ProofResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setResult(null);
    setLoading(true);
    setError('');
    getRoundProof(roundId)
      .then(payload => { if (active) setResult(payload); })
      .catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load round proof.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [roundId]);

  const proof = result?.proof;
  const verification = result?.verification;
  const multiplier = result?.round?.crash_multiplier ?? displayMultiplier;

  return (
    <div className="fairness-policy-backdrop" onMouseDown={onClose}>
      <section className="fairness-policy-modal" role="dialog" aria-modal="true" aria-label="Provably Fair verification" onMouseDown={event => event.stopPropagation()}>
        <header className="fairness-policy-header">
          <div className="fairness-policy-round-title">
            <span>ROUND {result?.round?.round_no ?? roundNo}</span>
            {multiplier != null && <strong>{Number(multiplier).toFixed(2)}x</strong>}
            <time>{formatTime(result?.round?.crashed_at)}</time>
          </div>
          <button type="button" onClick={onClose} aria-label="Close fairness proof">×</button>
        </header>

        <div className="fairness-policy-scroll">
          {loading ? (
            <div className="fairness-policy-state">Loading round proof…</div>
          ) : error ? (
            <div className="fairness-policy-state is-error">{error}</div>
          ) : proof ? (
            <>
              <section className="fairness-policy-section">
                <div className="fairness-policy-section-heading"><span className="fairness-policy-icon">▤</span><div><strong>Server Seed:</strong><small>Generated securely on the server side</small></div></div>
                <Field label="Server Seed" value={proof.server_seed} copy />
              </section>

              <section className="fairness-policy-section">
                <div className="fairness-policy-section-heading"><span className="fairness-policy-icon">▱</span><div><strong>Client Seed:</strong><small>Generated for this round by the server</small></div></div>
                <Field label="Client Seed" value={proof.client_seed} copy />
                <div className="fairness-policy-meta">Nonce: <strong>{proof.nonce}</strong></div>
              </section>

              <section className="fairness-policy-section">
                <div className="fairness-policy-section-heading"><span className="fairness-policy-icon">♧</span><div><strong>SHA-256 Commitment:</strong><small>Server seed commitment published before betting began</small></div></div>
                <Field label="Server Seed SHA-256 Hash" value={proof.server_seed_hash} copy />
              </section>

              <section className="fairness-policy-section">
                <div className="fairness-policy-section-heading"><span className="fairness-policy-icon">♜</span><div><strong>HMAC-SHA256 Result:</strong><small>Client seed and nonce are processed using the published algorithm</small></div></div>
                <Field label="HMAC-SHA256 Hash" value={proof.digest} copy />
                <Field label="Hex (first 13 characters)" value={proof.sample_hex} />
                <Field label="Decimal" value={proof.sample_decimal} />
                <Field label="Calculated Base Result" value={Number(proof.calculated_base_crash).toFixed(2) + 'x'} />
                {proof.configured_min_crash_multiplier != null && (
                  <p className="fairness-policy-rule">Configured rule: crash is not permitted at or below {Number(proof.configured_min_crash_multiplier).toFixed(2)}x. The rule is included in this round's result calculation.</p>
                )}
                <Field label="Final Round Result" value={Number(proof.calculated_final_crash).toFixed(2) + 'x'} />
              </section>

              <div className={'fairness-policy-verification ' + (verification?.verified ? 'is-valid' : 'is-invalid')}>
                <strong>{verification?.verified ? '✓ PROOF VERIFIED' : '⚠ VERIFICATION FAILED'}</strong>
                <span>{verification?.message || 'Verification status unavailable.'}</span>
                <small>Commitment: {verification?.commitment_valid ? 'PASS' : 'FAIL'} · Base result: {verification?.base_result_valid ? 'PASS' : 'FAIL'} · Final result: {verification?.final_result_valid ? 'PASS' : 'FAIL'}</small>
              </div>
              <p className="fairness-policy-algorithm">Algorithm: {proof.algorithm} · {proof.configured_min_crash_multiplier == null ? "House edge: 1%" : "Conditional minimum distribution; standard 1% house edge does not apply"} · Maximum: 1000.00x</p>
            </>
          ) : <div className="fairness-policy-state">Proof data is unavailable for this round.</div>}
        </div>

        <footer className="fairness-policy-footer"><span>For instructions, check</span><a href="https://en.wikipedia.org/wiki/Provably_fair" target="_blank" rel="noreferrer">What is Provably Fair</a></footer>
      </section>
    </div>
  );
}
