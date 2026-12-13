'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccountState } from '../../../../../lib/useAccountState';
import { jackpotARequest } from '../../../../../lib/jackpotA';
import JackpotAHeader from './JackpotAHeader';
import JackpotAWheel, { type JackpotSegment } from './JackpotAWheel';
import JackpotABottomBar from './JackpotABottomBar';
import JackpotASettings from './JackpotASettings';
import JackpotAResult from './JackpotAResult';
import JackpotAInfoModal from './JackpotAInfoModal';
import './styles/jackpot-a.css';

const defaults: JackpotSegment[] = [
  {index:0,prize_bdt:10000,probability_bps:50},{index:1,prize_bdt:0,probability_bps:1494},
  {index:2,prize_bdt:100,probability_bps:455},{index:3,prize_bdt:9000,probability_bps:10},
  {index:4,prize_bdt:0,probability_bps:1494},{index:5,prize_bdt:200,probability_bps:10},
  {index:6,prize_bdt:8000,probability_bps:10},{index:7,prize_bdt:0,probability_bps:1493},
  {index:8,prize_bdt:300,probability_bps:10},{index:9,prize_bdt:7000,probability_bps:10},
  {index:10,prize_bdt:0,probability_bps:1493},{index:11,prize_bdt:400,probability_bps:10},
  {index:12,prize_bdt:6000,probability_bps:10},{index:13,prize_bdt:0,probability_bps:1493},
  {index:14,prize_bdt:100,probability_bps:455},{index:15,prize_bdt:5000,probability_bps:10},
  {index:16,prize_bdt:0,probability_bps:1493},
];

const money = (value: number) => value.toLocaleString('en-US', {minimumFractionDigits:2,maximumFractionDigits:2});
const maskPhone = (value: string | null) => value ? value.replace(/(\+?\d{3})\d+(\d{2})$/, '$1••••••$2') : '—';

export default function JackpotAGame() {
  const account = useAccountState();
  const [segments,setSegments] = useState<JackpotSegment[]>(defaults);
  const [config,setConfig] = useState<any>(null);
  const [balance,setBalance] = useState<number|null>(null);
  const [balanceLoading,setBalanceLoading] = useState(true);
  const [betAmount,setBetAmount] = useState(100);
  const [previousBet,setPreviousBet] = useState(100);
  const [rotation,setRotation] = useState(0);
  const [spinning,setSpinning] = useState(false);
  const [busy,setBusy] = useState(false);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [musicOn,setMusicOn] = useState(false);
  const [wheelSoundOn,setWheelSoundOn] = useState(true);
  const [historyOpen,setHistoryOpen] = useState(false);
  const [rulesOpen,setRulesOpen] = useState(false);
  const [limitsOpen,setLimitsOpen] = useState(false);
  const [history,setHistory] = useState<any[]>([]);
  const [result,setResult] = useState<any>(null);
  const [resultOpen,setResultOpen] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [player,setPlayer] = useState({name:'',phone:'',gameId:''});
  const [pendingSpin,setPendingSpin] = useState<any>(null);
  const [lastRequestId,setLastRequestId] = useState<string|null>(null);

  const minBet = Number(config?.min_bet_bdt ?? 1);
  const maxBet = Number(config?.max_bet_bdt ?? 10000);
  const baseBet = Number(config?.base_bet_bdt ?? 100);
  const spinDuration = Number(config?.spin_duration_ms ?? 7200);
  const gameEnabled = config?.registration_status === 'active' && config?.game_enabled === true && !config?.maintenance_mode && !config?.emergency_stop;
  const rtp = Number(config?.rtp_percent ?? 95);
  const houseEdge = Number(config?.house_edge_percent ?? 5);
  const maxPrize = useMemo(() => Math.max(0,...segments.map(s=>Number(s.prize_bdt))),[segments]);

  const load = useCallback(async () => {
    if (!account.userId) { setBalance(null); setBalanceLoading(false); return; }
    setError('');
    const [cfg,bal,hist] = await Promise.all([
      jackpotARequest({action:'config'}),
      jackpotARequest({action:'balance'}),
      jackpotARequest({action:'history'}),
    ]);
    if (cfg.error) setError(cfg.error.message);
    else if (cfg.data?.settings) {
      setConfig({...cfg.data.settings,registration_status:cfg.data.registration_status});
      if (Array.isArray(cfg.data.settings.segments)) setSegments(cfg.data.settings.segments);
      setBetAmount(current => Math.min(Number(cfg.data.settings.max_bet_bdt ?? 10000),Math.max(Number(cfg.data.settings.min_bet_bdt ?? 1),current)));
    }
    if (bal.error) { setBalance(null); setError(current => current || bal.error!.message); }
    else setBalance(Number(bal.data?.balance ?? bal.data?.wallet?.balance ?? 0));
    if (!hist.error && Array.isArray(hist.data?.spins)) {
      setHistory(hist.data.spins);
      let savedRequestId:string|null=null;
      try { savedRequestId=sessionStorage.getItem('jackpot-a-pending-spin'); } catch {}
      const unresolved=hist.data.spins.find((item:any)=>item.status!=='settled'&&item.status!=='failed');
      const requestId=savedRequestId || unresolved?.client_request_id || null;
      if(requestId) {
        setLastRequestId(requestId);
    try { sessionStorage.setItem('jackpot-a-pending-spin',requestId); } catch {}
        const recovered=await jackpotARequest({action:'spin_status',client_request_id:requestId});
        if(!recovered.error && recovered.data?.spin?.status==='settled') {
          const spinData=recovered.data.spin;
          setPendingSpin(spinData);setResult(spinData);
          const slice=360/17;const center=-90+(Number(spinData.segment_index)+0.5)*slice;
          setRotation(((-90-center)%360+360)%360);
          setResultOpen(true);
          if(recovered.data.balance_after!=null)setBalance(Number(recovered.data.balance_after));
        } else if(recovered.error && recovered.error.status!==404) {
          setError('Previous spin is being safely reconciled. Please wait before placing another bet.');
        }
      }
    }
    setBalanceLoading(false);
  },[account.userId]);

  useEffect(()=>{ if(!account.loading) void load(); },[account.loading,load]);
  useEffect(()=>{ if(account.loading)return; setPlayer({name:account.fullName||'Player',phone:maskPhone(account.phone),gameId:account.gameId||''}); },[account.loading,account.fullName,account.phone,account.gameId]);

  const finishAnimation = useCallback(() => {
    if (!spinning || !pendingSpin) return;
    setSpinning(false);
    setResult(pendingSpin);
    setResultOpen(true);
    if (Number.isFinite(Number(pendingSpin.balance_after))) setBalance(Number(pendingSpin.balance_after));
    void jackpotARequest({action:'history'}).then(r=>{if(!r.error&&Array.isArray(r.data?.spins))setHistory(r.data.spins);});
  },[spinning,pendingSpin]);

  const spin = async () => {
    if (spinning || busy) return;
    if (!account.userId) { setError('Please sign in before playing.'); return; }
    if (!gameEnabled) { setError('Jackpot A is currently unavailable. Please try again later.'); return; }
    if (!Number.isFinite(betAmount) || betAmount<minBet || betAmount>maxBet || Math.round(betAmount*100)!==betAmount*100) {
      setError(`Bet must be between ৳${minBet} and ৳${maxBet}.`); return;
    }
    if (balance===null || balance<betAmount) { setError('Insufficient or unverified wallet balance.'); return; }
    setBusy(true); setError(''); setNotice('Confirming your bet securely…');
    const requestId = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now())+'-'+String(Math.random()).slice(2);
    setLastRequestId(requestId);
    try { sessionStorage.setItem('jackpot-a-pending-spin',requestId); } catch {}
    const response = await jackpotARequest({action:'spin',amount:betAmount,client_request_id:requestId});
    setBusy(false); setNotice('');
    if (response.error || !response.data?.spin) {
      setError(response.error?.message || 'Spin was not confirmed. Check the status before trying again.');
      if (response.data?.balance_after != null) setBalance(Number(response.data.balance_after));
      return;
    }
    const spinData = response.data.spin;
    setPendingSpin(spinData);
    setPreviousBet(betAmount);
    if (response.data.balance_after != null) setBalance(Number(response.data.balance_after));
    const idx = Number(spinData.segment_index);
    const slice = 360/17;
    const center = -90 + (idx + 0.5)*slice;
    const targetOffset = ((-90-center)%360+360)%360;
    const nextRotation = rotation + 360*6 + targetOffset;
    setSpinning(true);
    requestAnimationFrame(()=>setRotation(nextRotation));
  };

  const updateBet = (value:number) => {
    if (!Number.isFinite(value)) return;
    setPreviousBet(betAmount);
    setBetAmount(Math.min(maxBet,Math.max(minBet,Number(value.toFixed(2)))));
  };
  const doubleBet = () => updateBet(Math.min(maxBet,Number((betAmount*2).toFixed(2))));
  const undoBet = () => { const next=Math.min(maxBet,Math.max(minBet,previousBet));setBetAmount(next);setPreviousBet(betAmount); };

  const expectedPayout = (stake:number,prize:number) => Number((stake*prize/baseBet).toFixed(2));

  const recoverPending = async () => {
    if (!lastRequestId || busy) return;
    setBusy(true);
    const response=await jackpotARequest({action:'spin_status',client_request_id:lastRequestId});
    setBusy(false);
    if(response.error){setError(response.error.message);return;}
    if(response.data?.spin?.status==='settled'){
      setPendingSpin(response.data.spin);
      setResult(response.data.spin);
      const idx=Number(response.data.spin.segment_index);const slice=360/17;const center=-90+(idx+0.5)*slice;setRotation(((-90-center)%360+360)%360);
      setResultOpen(true);
      if(response.data.balance_after!=null)setBalance(Number(response.data.balance_after));
    }else setError('The previous spin is still being reconciled. Please wait before placing another bet.');
  };

  return (
    <main className="jackpot-a-page">
      <JackpotAHeader onSettings={()=>setSettingsOpen(true)} gameEnabled={gameEnabled}/>
      <section className="jackpot-a-main">
        <div className="jackpot-a-wheel-area">
          <div className="jackpot-a-topline"><span>17 PRIZE SEGMENTS</span><span>RTP {rtp.toFixed(2)}%</span></div>
          <JackpotAWheel segments={segments} rotation={rotation} spinning={spinning} durationMs={spinDuration} onTransitionEnd={finishAnimation}/>
          <div className="jackpot-a-wheel-caption">TRY YOUR LUCK • RESULTS SET BY SERVER</div>
        </div>
        <div className="jackpot-a-payout-preview">
          <span>MAX POSSIBLE PAYOUT</span><strong>৳{money(expectedPayout(betAmount,maxPrize))}</strong>
          <small>At your current bet of ৳{money(betAmount)} · Base bet ৳{money(baseBet)}</small>
        </div>
        {error && <div className="jackpot-a-message is-error" role="alert">{error}{lastRequestId && <button onClick={recoverPending}>CHECK SPIN STATUS</button>}</div>}
        {notice && <div className="jackpot-a-message">{notice}</div>}
        {!gameEnabled && <div className="jackpot-a-paused">Jackpot A is not accepting new spins.</div>}
        <div className="jackpot-a-edge-note">Published House Edge: {houseEdge.toFixed(2)}% · Actual results can vary; no individual loss or win is guaranteed.</div>
      </section>
      <JackpotABottomBar balance={balance} balanceLoading={balanceLoading} betAmount={betAmount} minBet={minBet} maxBet={maxBet} spinning={spinning} busy={busy} onBetChange={updateBet} onUndo={undoBet} onDouble={doubleBet} onSpin={spin}/>
      <JackpotASettings open={settingsOpen} musicOn={musicOn} wheelSoundOn={wheelSoundOn} onMusic={setMusicOn} onWheelSound={setWheelSoundOn} onHistory={()=>{setSettingsOpen(false);setHistoryOpen(true);}} onRules={()=>{setSettingsOpen(false);setRulesOpen(true);}} onLimits={()=>{setSettingsOpen(false);setLimitsOpen(true);}} onClose={()=>setSettingsOpen(false)}/>
      <JackpotAResult open={resultOpen} spin={result} player={player} onClose={()=>{setResultOpen(false);try{sessionStorage.removeItem('jackpot-a-pending-spin');}catch{}}}/>
      <JackpotAInfoModal title="MY SPIN HISTORY" open={historyOpen} onClose={()=>setHistoryOpen(false)}>
        {history.length===0 ? <p>No spin history yet.</p> : <div className="jackpot-a-history-list">{history.map(item=><div key={item.id}><span>#{String(item.id).slice(0,8)}</span><strong>{Number(item.prize_bdt)===0?'৳0':'৳'+Number(item.prize_bdt).toLocaleString('en-US')}</strong><b>Bet ৳{money(Number(item.stake_bdt))}</b><small>Payout ৳{money(Number(item.payout_bdt))}</small></div>)}</div>}
      </JackpotAInfoModal>
      <JackpotAInfoModal title="GAME RULES & ODDS" open={rulesOpen} onClose={()=>setRulesOpen(false)}>
        <p>Each spin is determined on the trusted server using a cryptographically secure, auditable random process. The wheel animation only displays the already-set server result.</p>
        <p>Gross payout = Bet Amount × Segment Prize ÷ Base Bet. Doubling your bet doubles the payout for the same segment result.</p>
        <p>Published theoretical RTP: <strong>{rtp.toFixed(2)}%</strong>. Published House Edge: <strong>{houseEdge.toFixed(2)}%</strong>. This is a long-run mathematical expectation, not a guarantee on any single spin.</p>
        <div className="jackpot-a-odds-list">{segments.map(s=><div key={s.index}><span>Segment {s.index+1}: ৳{Number(s.prize_bdt).toLocaleString('en-US')}</span><b>{(s.probability_bps/100).toFixed(2)}%</b></div>)}</div>
      </JackpotAInfoModal>
      <JackpotAInfoModal title="GAME LIMITS" open={limitsOpen} onClose={()=>setLimitsOpen(false)}>
        <div className="jackpot-a-limits"><div><span>Minimum Bet</span><b>৳{money(minBet)}</b></div><div><span>Maximum Bet</span><b>৳{money(maxBet)}</b></div><div><span>Maximum Payout</span><b>৳{money(Number(config?.maximum_payout_bdt ?? 1000000))}</b></div><div><span>Base Bet</span><b>৳{money(baseBet)}</b></div></div>
      </JackpotAInfoModal>
    </main>
  );
}
