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
  {index:0,prize_bdt:10000,probability_bps:95,min_bet_bdt:1,max_bet_bdt:10000},
  {index:1,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:2,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
  {index:3,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:4,prize_bdt:9000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:5,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:6,prize_bdt:200,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:7,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:8,prize_bdt:8000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:9,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:10,prize_bdt:300,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:11,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:12,prize_bdt:7000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:13,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:14,prize_bdt:400,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:15,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:16,prize_bdt:6000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
  {index:17,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
  {index:18,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
  {index:19,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
  {index:20,prize_bdt:5000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
];

const money = (value: number) => value.toLocaleString('en-US', {minimumFractionDigits:2,maximumFractionDigits:2});
const maskPhone = (value: string | null) => value ? value.replace(/(\+?\d{3})\d+(\d{2})$/, '$1••••••$2') : '—';
const sectorOffset = (index:number,count:number) => {
  const slice=360/count;
  const center=-90+(index+0.5)*slice;
  return ((-90-center)%360+360)%360;
};

export default function JackpotAGame() {
  const account = useAccountState();
  const [segments,setSegments] = useState<JackpotSegment[]>(defaults);
  const [config,setConfig] = useState<any>(null);
  const [balance,setBalance] = useState<number|null>(null);
  const [balanceLoading,setBalanceLoading] = useState(true);
  const [betAmount,setBetAmount] = useState(100);
  const [selectedSegments,setSelectedSegments] = useState<number[]>([]);
  const [rotation,setRotation] = useState(0);
  const [spinning,setSpinning] = useState(false);
  const [busy,setBusy] = useState(false);
  const [recoveryRequired,setRecoveryRequired] = useState(false);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [musicOn,setMusicOn] = useState(false);
  const [wheelSoundOn,setWheelSoundOn] = useState(false);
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
  const selectedRows = useMemo(()=>selectedSegments.map(index=>segments.find(s=>s.index===index)).filter((s):s is JackpotSegment=>Boolean(s&&s.prize_bdt>0)),[selectedSegments,segments]);
  const selectedMinBet = selectedRows.length ? Math.max(...selectedRows.map(s=>Number(s.min_bet_bdt??minBet))) : minBet;
  const selectedMaxBet = selectedRows.length ? Math.min(...selectedRows.map(s=>Number(s.max_bet_bdt??maxBet))) : maxBet;
  const totalBet = Number((betAmount*selectedRows.length).toFixed(2));
  const maxSelectedPayout = selectedRows.length ? Math.max(...selectedRows.map(s=>Number((betAmount*Number(s.prize_bdt)/baseBet).toFixed(2)))) : 0;
  const canDouble = selectedRows.length>0 && betAmount*2<=selectedMaxBet;

  useEffect(()=>{setBetAmount(current=>Math.min(selectedMaxBet,Math.max(selectedMinBet,current)));},[selectedMinBet,selectedMaxBet]);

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
        setRecoveryRequired(true);
        try { sessionStorage.setItem('jackpot-a-pending-spin',requestId); } catch {}
        const recovered=await jackpotARequest({action:'spin_status',client_request_id:requestId});
        if(!recovered.error && recovered.data?.spin?.status==='settled') {
          const spinData=recovered.data.spin;
          setPendingSpin(spinData);setResult(spinData);
          setSelectedSegments((spinData.selected_segments||[]).map((item:any)=>Number(item.segment_index)));
          setRecoveryRequired(false);
          setRotation(sectorOffset(Number(spinData.segment_index),21));
          setResultOpen(true);
          if(recovered.data.balance_after!=null)setBalance(Number(recovered.data.balance_after));
        } else if(!recovered.error && recovered.data?.spin?.status==='failed') {
          setRecoveryRequired(false);
          setError('The previous bet was rejected before debit; no wallet funds were taken.');
          try { sessionStorage.removeItem('jackpot-a-pending-spin'); } catch {}
          setLastRequestId(null);
        } else if(recovered.error && recovered.error.status===404) {
          setRecoveryRequired(false);
          try { sessionStorage.removeItem('jackpot-a-pending-spin'); } catch {}
          setLastRequestId(null);
        } else if(recovered.error) {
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

  const toggleSegment=(index:number)=>{
    if(spinning||busy||recoveryRequired)return;
    const segment=segments.find(s=>s.index===index);
    if(!segment||segment.prize_bdt<=0)return;
    const next=selectedSegments.includes(index)?selectedSegments.filter(x=>x!==index):[...selectedSegments,index];
    const rows=next.map(x=>segments.find(s=>s.index===x)).filter((s):s is JackpotSegment=>Boolean(s));
    if(rows.length){
      const nextMin=Math.max(...rows.map(s=>Number(s.min_bet_bdt??minBet)));
      const nextMax=Math.min(...rows.map(s=>Number(s.max_bet_bdt??maxBet)));
      if(nextMin>nextMax){setError('These selected rows have no common bet range. Remove a row or ask Admin to adjust their limits.');return;}
    }
    setSelectedSegments(next);
    setError('');
  };
  const undoSelection=()=>{if(spinning||busy||recoveryRequired||selectedSegments.length===0)return;setSelectedSegments(current=>current.slice(0,-1));};

  const updateBet = (value:number) => {
    if (!Number.isFinite(value)||recoveryRequired) return;
    setBetAmount(Math.min(selectedMaxBet,Math.max(selectedMinBet,Number(value.toFixed(2)))));
  };
  const doubleBet = () => {if(canDouble)updateBet(Number((betAmount*2).toFixed(2)));};

  const spin = async () => {
    if (spinning || busy || recoveryRequired) return;
    if (!account.userId) { setError('Please sign in before playing.'); return; }
    if (!gameEnabled) { setError('Jackpot A is currently unavailable. Please try again later.'); return; }
    if (selectedRows.length===0) { setError('Select one or more prize rows on the wheel before spinning.'); return; }
    if (!Number.isFinite(betAmount) || betAmount<selectedMinBet || betAmount>selectedMaxBet || Math.round(betAmount*100)!==betAmount*100) {
      setError(`Bet per selected row must be between ৳${selectedMinBet} and ৳${selectedMaxBet}.`); return;
    }
    if (balance===null || balance<totalBet) { setError('Insufficient or unverified wallet balance for the total selected-row bet.'); return; }
    setBusy(true); setError(''); setNotice('Confirming your selected-row bets securely…');
    const requestId = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now())+'-'+String(Math.random()).slice(2);
    setLastRequestId(requestId);
    try { sessionStorage.setItem('jackpot-a-pending-spin',requestId); } catch {}
    const selections=selectedRows.map(s=>({segment_index:s.index,amount:betAmount}));
    const response = await jackpotARequest({action:'spin',selections,client_request_id:requestId});
    setBusy(false); setNotice('');
    if (response.error || !response.data?.spin) {
      setError(response.error?.message || 'Spin was not confirmed. Check the status before trying again.');
      if (response.data?.balance_after != null) setBalance(Number(response.data.balance_after));
      if(response.data?.pending_request_id){
        setLastRequestId(response.data.pending_request_id);
        try { sessionStorage.setItem('jackpot-a-pending-spin',response.data.pending_request_id); } catch {}
      }
      if(response.data?.pending===false){
        setRecoveryRequired(false);setLastRequestId(null);
        try { sessionStorage.removeItem('jackpot-a-pending-spin'); } catch {}
      } else if(response.data?.pending===true||response.error?.code==='NETWORK_OUTCOME_UNKNOWN'||Number(response.error?.status??0)>=500) setRecoveryRequired(true);
      return;
    }
    const spinData = response.data.spin;
    setPendingSpin(spinData);
    if (response.data.balance_after != null) setBalance(Number(response.data.balance_after));
    const idx = Number(spinData.segment_index);
    const nextRotation = rotation + 360*6 + sectorOffset(idx,segments.length);
    setSpinning(true);
    requestAnimationFrame(()=>setRotation(nextRotation));
  };

  const recoverPending = async () => {
    if (!lastRequestId || busy) return;
    setBusy(true);
    const response=await jackpotARequest({action:'spin_status',client_request_id:lastRequestId});
    setBusy(false);
    if(response.error){setError(response.error.message);setRecoveryRequired(true);return;}
    if(response.data?.spin?.status==='failed'){
      setRecoveryRequired(false);setLastRequestId(null);
      try { sessionStorage.removeItem('jackpot-a-pending-spin'); } catch {}
      setError('The previous bet was rejected before debit; no wallet funds were taken.');
    } else if(response.data?.spin?.status==='settled'){
      setPendingSpin(response.data.spin);
      setResult(response.data.spin);
      setSelectedSegments((response.data.spin.selected_segments||[]).map((item:any)=>Number(item.segment_index)));
      setRecoveryRequired(false);
      setRotation(sectorOffset(Number(response.data.spin.segment_index),segments.length));
      setResultOpen(true);
      if(response.data.balance_after!=null)setBalance(Number(response.data.balance_after));
    }else {setRecoveryRequired(true);setError('The previous spin is still being reconciled. Please wait before placing another bet.');}
  };

  return (
    <main className="jackpot-a-page">
      <JackpotAHeader onSettings={()=>setSettingsOpen(true)} gameEnabled={gameEnabled}/>
      <section className="jackpot-a-main">
        <div className="jackpot-a-wheel-area">
          <div className="jackpot-a-topline"><span>21 WHEEL SEGMENTS</span><span>MAX ROW RTP {rtp.toFixed(2)}%</span></div>
          <JackpotAWheel segments={segments} rotation={rotation} spinning={spinning} durationMs={spinDuration} selectedSegments={selectedSegments} onToggleSegment={toggleSegment} disabled={spinning||busy||recoveryRequired} onTransitionEnd={finishAnimation}/>
          <div className="jackpot-a-wheel-caption">SELECT PRIZE ROWS • VISUAL SECTOR SIZE DOES NOT REPRESENT ODDS</div>
        </div>
        <div className="jackpot-a-selected-rows">
          <div className="jackpot-a-selected-heading"><span>SELECTED PRIZE ROWS</span><b>{selectedRows.length}</b></div>
          {selectedRows.length===0 ? <p>Tap any non-zero prize segment on the wheel to select it.</p> : <div>{selectedRows.map(row=><span key={row.index}>#{row.index+1} · ৳{Number(row.prize_bdt).toLocaleString('en-US')} · Bet ৳{money(betAmount)}</span>)}</div>}
        </div>
        <div className="jackpot-a-payout-preview">
          <span>MAX PAYOUT IF A SELECTED ROW WINS</span><strong>৳{money(maxSelectedPayout)}</strong>
          <small>Total stake ৳{money(totalBet)} · Bet per selected row ৳{money(betAmount)} · Base Bet ৳{money(baseBet)}</small>
        </div>
        {error && <div className="jackpot-a-message is-error" role="alert">{error}{lastRequestId && <button onClick={recoverPending}>CHECK SPIN STATUS</button>}</div>}
        {notice && <div className="jackpot-a-message">{notice}</div>}
        {!gameEnabled && <div className="jackpot-a-paused">Jackpot A is not accepting new spins.</div>}
        <div className="jackpot-a-edge-note">Minimum House Edge: {houseEdge.toFixed(2)}% · Maximum row RTP: {rtp.toFixed(2)}%. Published odds apply to every spin; actual outcomes vary.</div>
      </section>
      <JackpotABottomBar balance={balance} balanceLoading={balanceLoading} betAmount={betAmount} minBet={selectedMinBet} maxBet={selectedMaxBet} spinning={spinning} busy={busy||recoveryRequired} selectedCount={selectedRows.length} totalBet={totalBet} canUndo={selectedSegments.length>0} canDouble={canDouble} onBetChange={updateBet} onUndo={undoSelection} onDouble={doubleBet} onSpin={spin}/>
      <JackpotASettings open={settingsOpen} musicOn={musicOn} wheelSoundOn={wheelSoundOn} musicAvailable={config?.background_music_enabled===true} wheelSoundAvailable={config?.wheel_sound_enabled===true} onMusic={setMusicOn} onWheelSound={setWheelSoundOn} onHistory={()=>{setSettingsOpen(false);setHistoryOpen(true);}} onRules={()=>{setSettingsOpen(false);setRulesOpen(true);}} onLimits={()=>{setSettingsOpen(false);setLimitsOpen(true);}} onClose={()=>setSettingsOpen(false)}/>
      <JackpotAResult open={resultOpen} spin={result} player={player} onClose={()=>{setResultOpen(false);setLastRequestId(null);setRecoveryRequired(false);try{sessionStorage.removeItem('jackpot-a-pending-spin');}catch{}}}/>
      <JackpotAInfoModal title="MY SPIN HISTORY" open={historyOpen} onClose={()=>setHistoryOpen(false)}>
        {history.length===0 ? <p>No spin history yet.</p> : <div className="jackpot-a-history-list">{history.map(item=><div key={item.id}><span>#{String(item.id).slice(0,8)} · {Array.isArray(item.selected_segments)?item.selected_segments.length:0} rows</span><strong>{Number(item.prize_bdt)===0?'৳0':'৳'+Number(item.prize_bdt).toLocaleString('en-US')}</strong><b>Stake ৳{money(Number(item.stake_bdt))}</b><small>Payout ৳{money(Number(item.payout_bdt))}</small></div>)}</div>}
      </JackpotAInfoModal>
      <JackpotAInfoModal title="GAME RULES & ODDS" open={rulesOpen} onClose={()=>setRulesOpen(false)}>
        <p>Select one or more non-zero prize rows on the wheel. Your Bet Amount applies to each selected row; Total Stake = Bet Amount × selected rows.</p><p>The wheel sectors are equal-size visual segments only. Actual outcome probabilities are the published percentages listed below; sector size does not determine the odds.</p>
        <p>If the wheel stops on one of your selected rows, that row wins. If it stops on an unselected prize row or any ৳0 row, the spin payout is ৳0.</p><p>Undo removes your most recently selected row. ×2 doubles the Bet Amount on every selected row. Once Spin is submitted, the controls lock and the spin cannot be cancelled.</p>
        <p>Gross payout = winning row Bet Amount × Segment Prize ÷ Base Bet. Doubling the Bet Amount doubles the payout for the same winning row.</p>
        <p>Published maximum row RTP: <strong>{rtp.toFixed(2)}%</strong>. Minimum theoretical House Edge: <strong>{houseEdge.toFixed(2)}%</strong>. These are long-run expectations, not guarantees for an individual spin.</p>
        <div className="jackpot-a-odds-list">{segments.map(s=><div key={s.index}><span>Row {s.index+1}: ৳{Number(s.prize_bdt).toLocaleString('en-US')} · {s.prize_bdt>0?'Bet ৳'+money(Number(s.min_bet_bdt))+'–৳'+money(Number(s.max_bet_bdt)):'No bet'}</span><b>{(s.probability_bps/100).toFixed(2)}%</b></div>)}</div>
      </JackpotAInfoModal>
      <JackpotAInfoModal title="GAME LIMITS" open={limitsOpen} onClose={()=>setLimitsOpen(false)}>
        <div className="jackpot-a-limits"><div><span>Default Minimum Bet / Row</span><b>৳{money(minBet)}</b></div><div><span>Default Maximum Bet / Row</span><b>৳{money(maxBet)}</b></div><div><span>Maximum Payout</span><b>৳{money(Number(config?.maximum_payout_bdt ?? 1000000))}</b></div><div><span>Base Bet</span><b>৳{money(baseBet)}</b></div><div><span>Selected Rows</span><b>{selectedRows.length}</b></div><div><span>Total Stake</span><b>৳{money(totalBet)}</b></div></div>
        <p>Each prize row can have its own minimum and maximum bet. The strictest limits apply when multiple rows are selected.</p>
      </JackpotAInfoModal>
    </main>
  );
}
