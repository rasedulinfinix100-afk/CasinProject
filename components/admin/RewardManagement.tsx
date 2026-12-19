'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { rewardEngineRequest } from '../../lib/aviatorAdmin';
import './RewardManagement.css';

const money = (value: unknown) => '৳' + Number(value ?? 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const blankLevel = { level_number: '', level_name: '', cumulative_wager_required_bdt: '', bonus_amount_bdt: '', turnover_multiplier: '0', enabled: true };

export default function RewardManagement() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [settings, setSettings] = useState<any>({ rebate_enabled: false, rebate_percent: 0, rebate_turnover_multiplier: 0 });
  const [level, setLevel] = useState<any>(blankLevel);
  const [game, setGame] = useState<any>({ game_key: '', display_name: '', source_type: 'push', status: 'active', api_key: '' });

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const result = await rewardEngineRequest({ action: 'admin_summary' });
    if (result.error) setError(result.error.message);
    else {
      setData(result.data);
      setSettings(result.data.settings);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key); setError(''); setNotice('');
    const result = await rewardEngineRequest(body);
    if (result.error) setError(result.error.message);
    else { setNotice('Saved successfully.'); await load(); }
    setBusy('');
  };

  const saveLevel = async (event: FormEvent) => {
    event.preventDefault();
    await run('level', { action: 'level_save', ...level });
    setLevel(blankLevel);
  };
  const reconcile = async () => {
    setBusy('reconcile'); setError(''); setNotice('');
    const result = await rewardEngineRequest({ action: 'reconcile' });
    if (result.error) setError(result.error.message);
    else {
      const r = result.data;
      setNotice('Reconciliation complete: ' + Number(r.processed || 0) + ' new settled bets processed; ' + Number(r.duplicates || 0) + ' duplicates safely ignored.');
      await load();
    }
    setBusy('');
  };
  const generateGameKey = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = btoa(String.fromCharCode(...bytes)).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
    setGame({ ...game, api_key: key });
    setNotice('A unique server key was generated. Copy it and store it in the new game Edge Function secrets before enabling settlement delivery.');
    setError('');
  };
  const copyGameKey = async () => {
    if (!game.api_key) return;
    try {
      await navigator.clipboard.writeText(game.api_key);
      setNotice('Game server key copied. Add it to the new game Edge Function as REWARD_GAME_SERVER_KEY.');
    } catch {
      setError('Clipboard access was blocked. Select and copy the key manually.');
    }
  };
  const registerGame = async (event: React.FormEvent) => {
    event.preventDefault();
    await run('game', { action: 'game_registry_save', ...game });
    setGame({ game_key: '', display_name: '', source_type: 'push', status: 'active', api_key: game.api_key });
  };
  const cancelClaim = async (claimId: string) => {
    const reason = window.prompt('Enter a reason to cancel this reward claim (minimum 5 characters):');
    if (!reason || reason.trim().length < 5) return;
    await run('claim-' + claimId, { action: 'claim_cancel', claim_id: claimId, reason: reason.trim() });
  };

  return (
    <div className="reward-admin">
      <div className="reward-admin-alert">
        <b>Wallet credit is not enabled.</b>
        <span>Project 1 remains unchanged. Claims are recorded as wallet-pending requests; no player balance is credited and no withdrawal turnover is activated.</span>
      </div>
      {error && <div className="reward-admin-error" role="alert">{error}</div>}
      {notice && <div className="reward-admin-notice" role="status">{notice}</div>}

      <div className="reward-admin-toolbar">
        <div><span className="reward-admin-eyebrow">UNIVERSAL WAGER CONTRACT v1.0.0</span><h2>Level Up & Rebate Engine</h2><p>One cumulative Wager stream across eligible games, with independent Level and Rebate rules.</p></div>
        <button type="button" onClick={reconcile} disabled={!!busy || loading}>{busy === 'reconcile' ? 'Reconciling…' : 'Reconcile settled bets'}</button>
      </div>

      <section className="reward-admin-stats">
        <article><small>Processed Bets</small><strong>{data?.summary?.processed_bets ?? '—'}</strong></article>
        <article><small>Total Wager</small><strong>{money(data?.summary?.total_wager_bdt)}</strong></article>
        <article><small>Rebate Accrued</small><strong>{money(data?.summary?.total_rebate_accrued_bdt)}</strong></article>
        <article><small>Claim Requests</small><strong>{Object.values(data?.summary?.claims_by_status ?? {}).reduce((s: number, n: any) => s + Number(n), 0)}</strong></article>
      </section>

      <section className="reward-admin-panel">
        <div className="reward-admin-section-head"><div><h3>Rebate Configuration</h3><p>Applied per eligible settled Bet. ৳1 Bet can accrue ৳0.01 at 1%.</p></div><span>GLOBAL</span></div>
        <form className="reward-admin-form reward-admin-rebate-form" onSubmit={(e) => { e.preventDefault(); void run('settings', { action: 'settings_save', ...settings }); }}>
          <label className="reward-admin-switch"><input type="checkbox" checked={!!settings.rebate_enabled} onChange={e => setSettings({ ...settings, rebate_enabled: e.target.checked })}/><span>Enable Rebate</span></label>
          <label>Rebate Percentage (%)<input type="number" min="0" max="100" step="0.0001" value={settings.rebate_percent ?? 0} onChange={e => setSettings({ ...settings, rebate_percent: e.target.value })}/></label>
          <label>Rebate Turnover Multiplier<input type="number" min="0" max="10000" step="0.01" value={settings.rebate_turnover_multiplier ?? 0} onChange={e => setSettings({ ...settings, rebate_turnover_multiplier: e.target.value })}/></label>
          <button type="submit" disabled={!!busy || loading}>{busy === 'settings' ? 'Saving…' : 'Save Rebate Settings'}</button>
        </form>
      </section>

      <section className="reward-admin-panel">
        <div className="reward-admin-section-head"><div><h3>Level Configuration</h3><p>Set each cumulative Wager threshold, Level Bonus and its own turnover multiplier.</p></div><span>{data?.levels?.length ?? 0} LEVELS</span></div>
        <form className="reward-admin-form reward-admin-level-form" onSubmit={saveLevel}>
          <label>Level No.<input type="number" min="1" max="1000" required value={level.level_number} onChange={e => setLevel({ ...level, level_number: e.target.value })}/></label>
          <label>Level Name<input required maxLength={40} value={level.level_name} onChange={e => setLevel({ ...level, level_name: e.target.value })}/></label>
          <label>Required Cumulative Wager (৳)<input type="number" min="0.01" step="0.01" required value={level.cumulative_wager_required_bdt} onChange={e => setLevel({ ...level, cumulative_wager_required_bdt: e.target.value })}/></label>
          <label>Level Bonus (৳)<input type="number" min="0.01" step="0.01" required value={level.bonus_amount_bdt} onChange={e => setLevel({ ...level, bonus_amount_bdt: e.target.value })}/></label>
          <label>Turnover Multiplier<input type="number" min="0" max="10000" step="0.01" required value={level.turnover_multiplier} onChange={e => setLevel({ ...level, turnover_multiplier: e.target.value })}/></label>
          <button type="submit" disabled={!!busy || loading}>{busy === 'level' ? 'Saving…' : 'Add / Update Level'}</button>
        </form>
        <div className="reward-admin-table-wrap"><table><thead><tr><th>Level</th><th>Required Wager</th><th>Bonus</th><th>Turnover</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {(data?.levels ?? []).map((row: any) => <tr key={row.level_number}><td><b>{row.level_name}</b><small>Level {row.level_number}</small></td><td>{money(row.cumulative_wager_required_bdt)}</td><td>{money(row.bonus_amount_bdt)}</td><td>{Number(row.turnover_multiplier)}×</td><td><span className={row.enabled ? 'reward-state-on' : 'reward-state-off'}>{row.enabled ? 'Enabled' : 'Disabled'}</span></td><td><button type="button" onClick={() => setLevel({ level_number: row.level_number, level_name: row.level_name, cumulative_wager_required_bdt: row.cumulative_wager_required_bdt, bonus_amount_bdt: row.bonus_amount_bdt, turnover_multiplier: row.turnover_multiplier, enabled: row.enabled })}>Edit</button>{row.enabled && <button type="button" className="reward-danger-action" onClick={() => void run('disable-' + row.level_number, { action: 'level_disable', level_number: row.level_number })}>Disable</button>}</td></tr>)}
          {!data?.levels?.length && <tr><td colSpan={6} className="reward-empty">No Levels configured yet.</td></tr>}
        </tbody></table></div>
      </section>

      <section className="reward-admin-panel">
        <div className="reward-admin-section-head"><div><h3>Universal Game Registry</h3><p>Register a future game to send settlement events through the shared v1.0.0 contract.</p></div><span>{data?.games?.length ?? 0} GAMES</span></div>
        <div className="reward-admin-table-wrap"><table><thead><tr><th>Game</th><th>Contract</th><th>Source</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {(data?.games ?? []).map((row: any) => <tr key={row.game_key}><td><b>{row.display_name}</b><small>{row.game_key}</small></td><td>{row.contract_version}</td><td>{row.source_type}</td><td><span className={row.status === 'active' ? 'reward-state-on' : 'reward-state-off'}>{row.status}</span></td><td><button type="button" onClick={() => void run('game-status-' + row.game_key, { action: 'game_registry_status', game_key: row.game_key, status: row.status === 'active' ? 'disabled' : 'active' })}>{row.status === 'active' ? 'Disable' : 'Enable'}</button></td></tr>)}
        </tbody></table></div>
        <form className="reward-admin-form reward-admin-game-form" onSubmit={registerGame}>
          <label>Game Key<input required maxLength={64} value={game.game_key} onChange={e => setGame({ ...game, game_key: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })}/></label>
          <label>Display Name<input required maxLength={60} value={game.display_name} onChange={e => setGame({ ...game, display_name: e.target.value })}/></label>
          <label>Event Source<select value={game.source_type} onChange={e => setGame({ ...game, source_type: e.target.value })}><option value="push">Secure server event (push)</option><option value="database">Built-in database adapter</option></select></label>
          {game.source_type === 'push' && <label>Game Server API Key<div className="reward-admin-key-row"><input required minLength={32} maxLength={256} type="password" autoComplete="new-password" value={game.api_key} onChange={e => setGame({ ...game, api_key: e.target.value })}/><button type="button" onClick={generateGameKey}>Generate</button><button type="button" onClick={() => void copyGameKey()} disabled={!game.api_key}>Copy</button></div></label>}
          <button type="submit" disabled={!!busy || loading}>{busy === 'game' ? 'Saving…' : 'Register Game'}</button>
        </form>
        <div className="reward-contract-note"><b>New game setup:</b> 1) Generate a unique key and register the game. 2) Copy the key into that game's server-side Edge Function secret named <code>REWARD_GAME_SERVER_KEY</code>. 3) Add the shared server helper from <code>supabase/functions/_shared/reward-settlement.ts</code> to the game's final-settlement handler. 4) Send one event only after the bet is final. The helper calls <code>/functions/v1/reward-engine-api</code> with <code>action: settlement_event</code>. Never put the key in browser code or <code>NEXT_PUBLIC_</code> variables. Registration alone does not activate automatic wager delivery.</div>
      </section>

      <section className="reward-admin-panel">
        <div className="reward-admin-section-head"><div><h3>Reward Admin Audit</h3><p>Reasoned configuration, reconciliation and claim actions.</p></div><span>{data?.audit?.length ?? 0} RECENT</span></div>
        <div className="reward-admin-table-wrap"><table><thead><tr><th>Actor</th><th>Target</th><th>Action</th><th>Reason</th><th>Time</th></tr></thead><tbody>
          {(data?.audit ?? []).map((row: any) => <tr key={row.id}><td><code>{row.actor_user_id}</code></td><td><code>{row.target_user_id ?? '—'}</code></td><td>{row.action}</td><td>{row.reason}</td><td>{new Date(row.created_at).toLocaleString('en-GB')}</td></tr>)}
          {!data?.audit?.length && <tr><td colSpan={5} className="reward-empty">No Reward Admin audit events yet.</td></tr>}
        </tbody></table></div>
      </section>

      <section className="reward-admin-panel">
        <div className="reward-admin-section-head"><div><h3>Recent Reward Claims</h3><p>Level Bonus and Rebate requests. No wallet balance changes occur here.</p></div><span>{data?.claims?.length ?? 0} RECENT</span></div>
        <div className="reward-admin-table-wrap"><table><thead><tr><th>Player Auth UID</th><th>Type</th><th>Amount</th><th>Turnover</th><th>Status</th><th>Created</th><th>Action</th></tr></thead><tbody>
          {(data?.claims ?? []).map((row: any) => <tr key={row.id}><td><code>{row.player_user_id}</code></td><td>{row.reward_type === 'level_bonus' ? 'Level ' + row.level_number : 'Rebate'}</td><td>{money(row.amount_bdt)}</td><td>{money(row.turnover_progress_bdt)} / {money(row.turnover_required_bdt)}</td><td><span className="reward-state-pending">{row.status}</span></td><td>{new Date(row.created_at).toLocaleString('en-GB')}</td><td>{row.status === 'requested_wallet_pending' ? <button type="button" className="reward-danger-action" disabled={!!busy} onClick={() => void cancelClaim(row.id)}>Cancel request</button> : '—'}</td></tr>)}
          {!data?.claims?.length && <tr><td colSpan={7} className="reward-empty">No reward claim requests yet.</td></tr>}
        </tbody></table></div>
      </section>
      {loading && <div className="reward-admin-loading">Loading secure Reward Engine data…</div>}
    </div>
  );
}