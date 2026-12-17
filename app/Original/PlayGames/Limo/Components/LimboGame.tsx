"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {callLimboApi} from "./limboApi";
import type {LimboBet} from "./limbo.types";
import LimboErrorBanner from "./LimboErrorBanner";
import LimboTopBar from "./LimboTopBar";
import LimboBetControls from "./LimboBetControls";
import LimboGameBottomBar from "./LimboGameBottomBar";
import LimboSettingsModal from "./LimboSettingsModal";
import LimboBetHistoryModal from "./LimboBetHistoryModal";
import LimboStatsModal from "./LimboStatsModal";
import LimboFairnessModal from "./LimboFairnessModal";
import "../limbo.css";

export default function LimboGame() {
  const router=useRouter();
  const [balance,setBalance]=useState(0);
  const [betAmount,setBetAmount]=useState("10.00");
  const [targetMultiplier,setTargetMultiplier]=useState(2);
  const [chance,setChance]=useState(49.5);
  const [bets,setBets]=useState<LimboBet[]>([]);
  const [visibleResultIds,setVisibleResultIds]=useState<Set<string>>(new Set());
  const [isRolling,setIsRolling]=useState(false);
  const [countdownRemaining,setCountdownRemaining]=useState(7);
  const [playStage,setPlayStage]=useState<"idle"|"debiting"|"accepted"|"resolving">("idle");
  const [displayMultiplier,setDisplayMultiplier]=useState(1);
  const [errorMsg,setErrorMsg]=useState("");
  const [pendingRequestId,setPendingRequestId]=useState<string|null>(null);
  const [clientSeed,setClientSeed]=useState("limbo-client-v1");
  const [commitmentHash,setCommitmentHash]=useState<string|null>(null);
  const [instantBet,setInstantBet]=useState(false);
  const [soundEnabled,setSoundEnabled]=useState(true);
  const [soundVolume,setSoundVolume]=useState(70);
  const [audioSettingsLoaded,setAudioSettingsLoaded]=useState(false);
  const [isSettingsOpen,setIsSettingsOpen]=useState(false);
  const [isGraphOpen,setIsGraphOpen]=useState(false);
  const [isFairnessOpen,setIsFairnessOpen]=useState(false);
  const [isBetHistoryOpen,setIsBetHistoryOpen]=useState(false);
  const [isBootstrapping,setIsBootstrapping]=useState(true);
  const [bootstrapError,setBootstrapError]=useState("");
  const [bootstrapAttempt,setBootstrapAttempt]=useState(0);
  const [optimisticBalance,setOptimisticBalance]=useState<number|null>(null);
  const resolvingRequestRef=useRef<string|null>(null);
  const playedCashoutBetIdsRef=useRef<Set<string>>(new Set());
  const multiplierFrameRef=useRef<number|null>(null);
  const displayedBalance=optimisticBalance??balance;

  useEffect(()=>{
    try{
      const savedEnabled=window.localStorage.getItem("limbo-game-sound-enabled");
      const savedVolume=window.localStorage.getItem("limbo-game-sound-volume");
      if(savedEnabled!==null)setSoundEnabled(savedEnabled==="true");
      if(savedVolume!==null){const parsed=Number(savedVolume);if(Number.isFinite(parsed))setSoundVolume(Math.max(0,Math.min(100,parsed)));}
    }catch{}
    setAudioSettingsLoaded(true);
  },[]);
  useEffect(()=>{
    if(!audioSettingsLoaded)return;
    try{
      window.localStorage.setItem("limbo-game-sound-enabled",String(soundEnabled));
      window.localStorage.setItem("limbo-game-sound-volume",String(soundVolume));
    }catch{}
  },[audioSettingsLoaded,soundEnabled,soundVolume]);

  const playLimboAudio=(file:string)=>{
    if(!soundEnabled||soundVolume<=0)return;
    try{
      const audio=new Audio(file);
      audio.preload="auto";
      audio.volume=Math.max(0,Math.min(1,soundVolume/100));
      void audio.play().catch(()=>{});
    }catch{}
  };

  useEffect(()=>{
    if(!isRolling)return;
    const timer=window.setInterval(()=>setCountdownRemaining(current=>Math.max(0,current-1)),1000);
    return ()=>window.clearInterval(timer);
  },[isRolling]);

  const latestBet=bets.find(b=>b.status==="settled")??null;
  const fairnessBet=bets.find(b=>["pending_debit","accepted","settlement_pending"].includes(b.status))??latestBet;
  const settledBets=useMemo(()=>bets.filter(b=>b.status==="settled"&&visibleResultIds.has(b.id)),[bets,visibleResultIds]);
  const profit=Number((Number(betAmount)*targetMultiplier-Number(betAmount)).toFixed(2));

  const animateResultMultiplier=(target:number,onComplete?:()=>void,playRoundStartSound=false)=>{
    if(multiplierFrameRef.current!==null)cancelAnimationFrame(multiplierFrameRef.current);
    const finalValue=Math.max(1,Number.isFinite(target)?target:1);
    setDisplayMultiplier(1);
    if(playRoundStartSound)playLimboAudio("/audio/aviator/Limbo/Limo-flying-sound.mp3");
    if(finalValue<=1){setDisplayMultiplier(finalValue);onComplete?.();return;}
    const startedAt=performance.now();
    const duration=Math.min(1900,850+Math.log10(finalValue)*220);
    const tick=(now:number)=>{
      const progress=Math.min(1,(now-startedAt)/duration);
      const accelerated=(Math.pow(2,5*progress)-1)/31;
      setDisplayMultiplier(1+(finalValue-1)*accelerated);
      if(progress<1)multiplierFrameRef.current=requestAnimationFrame(tick);
      else{multiplierFrameRef.current=null;setDisplayMultiplier(finalValue);onComplete?.();}
    };
    multiplierFrameRef.current=requestAnimationFrame(tick);
  };

  useEffect(()=>()=>{if(multiplierFrameRef.current!==null)cancelAnimationFrame(multiplierFrameRef.current);},[]);

  useEffect(()=>{
    let active=true;
    setIsBootstrapping(true);setBootstrapError("");
    callLimboApi({action:"bootstrap"}).then(data=>{
      if(!active)return;
      setBalance(Number(data.balance??0));setOptimisticBalance(null);
      setBets(data.bets??[]);
      setVisibleResultIds(new Set((data.bets??[]).filter((b:LimboBet)=>b.status==="settled").map((b:LimboBet)=>b.id)));
      const pending=(data.bets??[]).find(b=>["pending_debit","accepted","settlement_pending"].includes(b.status));
      if(pending){setPendingRequestId(pending.client_request_id);setCommitmentHash(pending.server_seed_hash??null);}
      if(data.recovery_pending)setErrorMsg("A previous round is still processing. Press Bet to retry safely.");
    }).catch((error:any)=>{
      if(!active)return;
      if(error?.status===401||error?.message==="SIGN_IN_REQUIRED")router.replace("/User/Account/login/");
      else {setBootstrapError(error?.message??"Unable to load Limbo data.");setErrorMsg("");}
    }).finally(()=>{if(active)setIsBootstrapping(false);});
    return ()=>{active=false;};
  },[router,bootstrapAttempt]);


  const handleTargetChange=(value:string)=>{
    const n=Number(value);
    if(!Number.isFinite(n)||n<1.01){setTargetMultiplier(1.01);setChance(99/1.01);return;}
    const bounded=Math.min(n,1000000);setTargetMultiplier(bounded);setChance(99/bounded);
  };
  const handlePlay=async()=>{
    if(isRolling||resolvingRequestRef.current)return;
    const amount=Number(betAmount);
    if(!pendingRequestId&&(!Number.isFinite(amount)||amount<=0)){setErrorMsg("Please enter a valid bet amount.");return;}
    const requestId=pendingRequestId??crypto.randomUUID();
    const payload={client_request_id:requestId,stake_bdt:amount,target_multiplier:targetMultiplier,client_seed:clientSeed};
    const retrying=Boolean(pendingRequestId);
    let backgroundResolutionStarted=false;
    let flyingSoundPlayed=false;
    if(!retrying)setOptimisticBalance(Math.max(0,Number((balance-amount).toFixed(2))));
    setCountdownRemaining(7);setIsRolling(true);setPlayStage(retrying?"resolving":"debiting");setErrorMsg("");setDisplayMultiplier(1);
    if(soundEnabled&&soundVolume>0){try{const audio=new Audio("https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3");audio.volume=.5*(soundVolume/100);void audio.play().catch(()=>{});}catch{}}
    const applyBet=(bet:LimboBet)=>{
      setBets(current=>[bet,...current.filter(b=>b.id!==bet.id)].slice(0,50));
      setCommitmentHash(bet.server_seed_hash??null);
      if(bet.status==="settled"){
        if(bet.is_win===true&&!playedCashoutBetIdsRef.current.has(bet.id)){
          playedCashoutBetIdsRef.current.add(bet.id);
          playLimboAudio("/audio/aviator/Limbo/Limbo-cash-out-sound.mp3");
        }
        if(!retrying&&!flyingSoundPlayed){
          flyingSoundPlayed=true;
          animateResultMultiplier(Number(bet.result_multiplier??1),()=>setVisibleResultIds(current=>new Set([...current,bet.id])),true);
        }else{
          animateResultMultiplier(Number(bet.result_multiplier??1),()=>setVisibleResultIds(current=>new Set([...current,bet.id])));
        }setPendingRequestId(null);setErrorMsg("");
      }else if(bet.status==="failed"){
        setDisplayMultiplier(1);setPendingRequestId(null);setCommitmentHash(null);setOptimisticBalance(null);
        setErrorMsg("Bet was not accepted. Check your balance and try again.");
      }else setPendingRequestId(requestId);
    };
    try{
      // Start the visual round immediately; the server remains authoritative for debit and result.
      const response=await callLimboApi({action:retrying?"play":"prepare",...payload});
      if(response.bet){
        applyBet(response.bet);
        if(response.balance!=null){setBalance(Number(response.balance));setOptimisticBalance(null);}
        if(response.bet.status==="accepted"&&!retrying){
          setPendingRequestId(requestId);setPlayStage("resolving");
          resolvingRequestRef.current=requestId;backgroundResolutionStarted=true;
          void (async()=>{
            try{
              const settled=await callLimboApi({action:"play",...payload});
              if(settled.bet){
                applyBet(settled.bet);
                if(settled.balance!=null){setBalance(Number(settled.balance));setOptimisticBalance(null);}
                if(settled.bet.status!=="settled"&&settled.bet.status!=="failed")
                  setErrorMsg("Round result is pending confirmation. Tap Retry to reconcile safely.");
              }else{
                setPendingRequestId(requestId);setErrorMsg("Round result is pending confirmation. Tap Retry to reconcile safely.");
              }
            }catch(error:any){
              const details=error?.details;if(details?.bet)applyBet(details.bet);
              setPendingRequestId(requestId);
              setErrorMsg(error?.message??"Round result is pending confirmation. Tap Retry to reconcile safely.");
            }finally{resolvingRequestRef.current=null;setPlayStage("idle");setIsRolling(false);}
          })();
        }else if(response.bet.status==="settled"&&response.balance!=null)setBalance(Number(response.balance));
        else if(response.bet.status!=="failed"){
          setPendingRequestId(requestId);
          setErrorMsg("Round result is pending confirmation. Tap Retry to reconcile safely.");
        }
      }else if(response.pending){
        setPendingRequestId(requestId);setErrorMsg("Round is being reconciled. Tap Retry to continue safely.");
      }else setErrorMsg("The server did not confirm bet acceptance. Please retry.");
    }catch(error:any){
      const details=error?.details;
      if(details?.pending_request_id)setPendingRequestId(details.pending_request_id);
      if(details?.bet){
        applyBet(details.bet);
        if(["pending_debit","accepted","settlement_pending"].includes(details.bet.status))
          setPendingRequestId(details.bet.client_request_id);
      }
      if(error?.status===401)router.replace("/User/Account/login/");
      else{
        setErrorMsg(error?.message??"Bet request failed.");
        if(error?.status===202||details?.pending||!error?.status||error?.status>=500){setPendingRequestId(requestId);}
        else setOptimisticBalance(null);
      }
    }finally{if(!backgroundResolutionStarted){setIsRolling(false);setPlayStage("idle");}}
  };

  if(isBootstrapping||bootstrapError){
    return <div className="limbo-loading-screen" role="status" aria-live="polite">
      <div className={`limbo-loading-card ${bootstrapError?"has-error": "has-brand-animation"}`}>
        {bootstrapError ? <>
          <strong>Unable to load Limbo</strong>
          <span>{bootstrapError}</span>
          <button type="button" onClick={()=>setBootstrapAttempt(v=>v+1)}>Retry Loading</button>
        </> : <div className="limbo-loading-brand-wrap"><img className="limbo-loading-brand-gif" src="/images/rasquora-studios-loader.gif" alt="Rasquora Studios" /><div className="limbo-loading-wave-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span><span>.</span><span>.</span><span>.</span></div></div>}
      </div>
    </div>;
  }

  return <div className="stake-app">
    <main className="stake-main">
      <div className="limbo-game-container">
        <LimboTopBar balance={displayedBalance} onBack={()=>{if(window.parent!==window)window.parent.postMessage({type:"rrgd-game-modal-close"},window.location.origin);else router.back();}}/>
        <div className="limbo-main-area">
          <LimboErrorBanner message={errorMsg==="Bet accepted. Finalizing the round result…"?"":errorMsg}/>
          <section className="limbo-display-area" aria-label="Limbo game result">
            <div className="limbo-falling-particles" aria-hidden="true">{Array.from({length:17},(_,i)=><span className="limbo-falling-dot" key={i}/>)}</div>
            <div className="limbo-recent-results" aria-label="Recent results">
              {settledBets.slice(0,6).reverse().map(bet=><span key={bet.id} className={`limbo-recent-result ${bet.is_win?"win":"lose"}`}>{Number(bet.result_multiplier??0).toFixed(2)}x</span>)}
            </div>
            {isRolling?(
              <div className="limbo-countdown-panel" role="status" aria-live="polite">
                <div className="limbo-countdown-value">{countdownRemaining>0?`${countdownRemaining}s`:"…"}</div>
                <div className="limbo-countdown-track" aria-label={`Countdown ${countdownRemaining} seconds remaining`}>
                  <div className="limbo-countdown-fill" style={{width:`${((7-countdownRemaining)/7)*100}%`}}/>
                </div>
                {countdownRemaining===0&&<span className="limbo-finalizing-label">Finalizing result…</span>}
              </div>
            ):(
              <div className={`limbo-multiplier-text ${latestBet?.is_win===true?"win":latestBet?.is_win===false?"lose":""}`}>{displayMultiplier.toFixed(2)}x</div>
            )}
          </section>
          <LimboBetControls betAmount={betAmount} setBetAmount={setBetAmount} targetMultiplier={targetMultiplier}
            onTargetChange={handleTargetChange} chance={chance} balance={displayedBalance} profit={profit}
            isRolling={isRolling} pending={Boolean(pendingRequestId)} playStage={playStage} onPlay={handlePlay}/>
        </div>
      </div>
    </main>
    <LimboGameBottomBar onSettingsClick={()=>setIsSettingsOpen(true)}
      onFairnessClick={()=>setIsFairnessOpen(true)} onHistoryClick={()=>setIsBetHistoryOpen(true)}
      soundEnabled={soundEnabled} soundVolume={soundVolume} onVolumeChange={setSoundVolume} onToggleSound={()=>setSoundEnabled(value=>!value)}/>
    <LimboSettingsModal open={isSettingsOpen} onClose={()=>setIsSettingsOpen(false)}/>
    <LimboBetHistoryModal open={isBetHistoryOpen} bets={bets} onClose={()=>setIsBetHistoryOpen(false)}/>
    <LimboStatsModal open={isGraphOpen} bets={bets} onClose={()=>setIsGraphOpen(false)}/>
    <LimboFairnessModal open={isFairnessOpen} bet={fairnessBet} clientSeed={clientSeed}
      commitmentHash={commitmentHash} setClientSeed={setClientSeed} onClose={()=>setIsFairnessOpen(false)}/>
  </div>;
}
