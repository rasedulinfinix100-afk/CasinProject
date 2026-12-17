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
import AutoBetModal from "./AutoBetModal";
import "../limbo.css";

export default function LimboGame() {
  const router=useRouter();
  const [balance,setBalance]=useState(0);
  const [betAmount,setBetAmount]=useState("10.00");
  const [targetMultiplier,setTargetMultiplier]=useState(2);
  const [chance,setChance]=useState(49.5);
  const [bets,setBets]=useState<LimboBet[]>([]);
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
  const [isSettingsOpen,setIsSettingsOpen]=useState(false);
  const [isGraphOpen,setIsGraphOpen]=useState(false);
  const [isFairnessOpen,setIsFairnessOpen]=useState(false);
  const [isBetHistoryOpen,setIsBetHistoryOpen]=useState(false);
  const [isAutoBetModalOpen,setIsAutoBetModalOpen]=useState(false);
  const [isAutoBetRunning,setIsAutoBetRunning]=useState(false);
  const autoBetRunRef=useRef(false);
  const [isBootstrapping,setIsBootstrapping]=useState(true);
  const [bootstrapError,setBootstrapError]=useState("");
  const [bootstrapAttempt,setBootstrapAttempt]=useState(0);
  const [optimisticBalance,setOptimisticBalance]=useState<number|null>(null);
  const resolvingRequestRef=useRef<string|null>(null);
  const multiplierFrameRef=useRef<number|null>(null);
  const displayedBalance=optimisticBalance??balance;

  useEffect(()=>{
    if(!isRolling)return;
    const timer=window.setInterval(()=>setCountdownRemaining(current=>Math.max(0,current-1)),1000);
    return ()=>window.clearInterval(timer);
  },[isRolling]);

  const latestBet=bets.find(b=>b.status==="settled")??null;
  const fairnessBet=bets.find(b=>["pending_debit","accepted","settlement_pending"].includes(b.status))??latestBet;
  const settledBets=useMemo(()=>bets.filter(b=>b.status==="settled"),[bets]);
  const profit=Number((Number(betAmount)*targetMultiplier-Number(betAmount)).toFixed(2));

  const animateResultMultiplier=(target:number)=>{
    if(multiplierFrameRef.current!==null)cancelAnimationFrame(multiplierFrameRef.current);
    const finalValue=Math.max(1,Number.isFinite(target)?target:1);
    if(finalValue<=1){setDisplayMultiplier(finalValue);return;}
    const startedAt=performance.now();
    const duration=Math.min(1900,850+Math.log10(finalValue)*220);
    const tick=(now:number)=>{
      const progress=Math.min(1,(now-startedAt)/duration);
      const accelerated=(Math.pow(2,5*progress)-1)/31;
      setDisplayMultiplier(1+(finalValue-1)*accelerated);
      if(progress<1)multiplierFrameRef.current=requestAnimationFrame(tick);
      else{multiplierFrameRef.current=null;setDisplayMultiplier(finalValue);}
    };
    multiplierFrameRef.current=requestAnimationFrame(tick);
  };

  useEffect(()=>()=>{if(multiplierFrameRef.current!==null)cancelAnimationFrame(multiplierFrameRef.current);},[]);
  useEffect(()=>()=>{autoBetRunRef.current=false;},[]);

  useEffect(()=>{
    let active=true;
    setIsBootstrapping(true);setBootstrapError("");
    callLimboApi({action:"bootstrap"}).then(data=>{
      if(!active)return;
      setBalance(Number(data.balance??0));setOptimisticBalance(null);
      setBets(data.bets??[]);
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
  type PlayOutcome = "settled" | "failed" | "pending";
  const handlePlay=async(options?:{amount?:number;auto?:boolean}):Promise<PlayOutcome>=>{
    if(isRolling||resolvingRequestRef.current)return "pending";
    const amount=Number(options?.amount??betAmount);
    if(!pendingRequestId&&(!Number.isFinite(amount)||amount<=0)){setErrorMsg("Please enter a valid bet amount.");return "failed";}
    const requestId=pendingRequestId??crypto.randomUUID();
    const payload={client_request_id:requestId,stake_bdt:amount,target_multiplier:targetMultiplier,client_seed:clientSeed};
    const retrying=Boolean(pendingRequestId);
    if(!retrying&&!options?.auto)setOptimisticBalance(Math.max(0,Number((balance-amount).toFixed(2))));
    setCountdownRemaining(7);setIsRolling(true);setPlayStage(retrying?"resolving":"debiting");setErrorMsg("");setDisplayMultiplier(1);
    if(soundEnabled){try{const audio=new Audio("https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3");audio.volume=.5;void audio.play().catch(()=>{});}catch{}}
    const applyBet=(bet:LimboBet)=>{
      setBets(current=>[bet,...current.filter(b=>b.id!==bet.id)].slice(0,50));
      setCommitmentHash(bet.server_seed_hash??null);
      if(bet.status==="settled"){
        animateResultMultiplier(Number(bet.result_multiplier??1));setPendingRequestId(null);setErrorMsg("");
      }else if(bet.status==="failed"){
        setDisplayMultiplier(1);setPendingRequestId(null);setCommitmentHash(null);setOptimisticBalance(null);
        setErrorMsg("Bet was not accepted. Check your balance and try again.");
      }else setPendingRequestId(requestId);
    };
    let outcome:PlayOutcome="pending";
    try{
      const response=await callLimboApi({action:retrying?"play":"prepare",...payload});
      if(response.bet){
        applyBet(response.bet);
        if(response.balance!=null){setBalance(Number(response.balance));setOptimisticBalance(null);}
        if(response.bet.status==="accepted"&&!retrying){
          setPendingRequestId(requestId);setPlayStage("resolving");
          resolvingRequestRef.current=requestId;
          try{
            const settled=await callLimboApi({action:"play",...payload});
            if(settled.bet){
              applyBet(settled.bet);
              if(settled.balance!=null){setBalance(Number(settled.balance));setOptimisticBalance(null);}
              if(settled.bet.status==="settled")outcome="settled";
              else if(settled.bet.status==="failed")outcome="failed";
              else setErrorMsg("Round result is pending confirmation. Tap Retry to reconcile safely.");
            }else{
              setPendingRequestId(requestId);setErrorMsg("Round result is pending confirmation. Tap Retry to reconcile safely.");
            }
          }catch(error:any){
            const details=error?.details;if(details?.bet)applyBet(details.bet);
            setPendingRequestId(requestId);
            setErrorMsg(error?.message??"Round result is pending confirmation. Tap Retry to reconcile safely.");
          }finally{resolvingRequestRef.current=null;}
        }else if(response.bet.status==="settled"){
          if(response.balance!=null)setBalance(Number(response.balance));
          outcome="settled";
        }else if(response.bet.status==="failed"){
          outcome="failed";
        }else{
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
        if(details.bet.status==="settled")outcome="settled";
        if(details.bet.status==="failed")outcome="failed";
      }
      if(error?.status===401)router.replace("/User/Account/login/");
      else{
        setErrorMsg(error?.message??"Bet request failed.");
        if(error?.status===202||details?.pending||!error?.status||error?.status>=500){setPendingRequestId(requestId);}
        else {setOptimisticBalance(null);outcome="failed";}
      }
    }finally{setPlayStage("idle");setIsRolling(false);}
    return outcome;
  };

  const startAutoBet=async(amount:number,roundLimit:number)=>{
    if(autoBetRunRef.current||isRolling||pendingRequestId)return;
    if(!Number.isFinite(amount)||amount<1||amount>10000||Math.round(amount*100)!==amount*100){
      setErrorMsg("Enter a valid Auto Bet amount between ৳1 and ৳10,000.");return;
    }
    if(balance<amount){setErrorMsg("Insufficient balance to start Auto Bet.");return;}
    autoBetRunRef.current=true;setIsAutoBetRunning(true);setIsAutoBetModalOpen(false);
    setBetAmount(amount.toFixed(2));setErrorMsg("");
    let completed=0;
    try{
      while(autoBetRunRef.current&&(roundLimit===0||completed<roundLimit)){
        const outcome=await handlePlay({amount,auto:true});
        if(outcome!=="settled"){
          if(outcome==="pending")setErrorMsg("Auto Bet stopped: the current round needs reconciliation. Retry it manually before starting again.");
          break;
        }
        completed++;
      }
      if(roundLimit>0&&completed>=roundLimit)setErrorMsg("Auto Bet completed: "+completed+" rounds.");
    }finally{
      autoBetRunRef.current=false;setIsAutoBetRunning(false);
    }
  };
  const stopAutoBet=()=>{
    autoBetRunRef.current=false;setIsAutoBetRunning(false);
  };

  if(isBootstrapping||bootstrapError){
    return <div className="limbo-loading-screen" role="status" aria-live="polite">
      <div className="limbo-loading-card">
        <div className="limbo-loading-spinner" aria-hidden="true" />
        <strong>{bootstrapError?"Unable to load Limbo":"Loading Limbo"}</strong>
        <span>{bootstrapError?bootstrapError:"Loading wallet balance and game data…"}</span>
        {bootstrapError&&<button type="button" onClick={()=>setBootstrapAttempt(v=>v+1)}>Retry Loading</button>}
      </div>
    </div>;
  }

  return <div className="stake-app">
    <main className="stake-main">
      <div className="limbo-game-container">
        <LimboTopBar balance={displayedBalance} onBack={()=>router.back()}/>
        <div className="limbo-main-area">
          <LimboErrorBanner message={errorMsg==="Bet accepted. Finalizing the round result…"?"":errorMsg}/>
          <section className="limbo-display-area" aria-label="Limbo game result">
            <div className="limbo-recent-results" aria-label="Recent results">
              {settledBets.slice(0,6).map(bet=><span key={bet.id} className={`limbo-recent-result ${bet.is_win?"win":"lose"}`}>{Number(bet.result_multiplier??0).toFixed(2)}x</span>)}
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
            isRolling={isRolling} pending={Boolean(pendingRequestId)} playStage={playStage} onPlay={()=>{void handlePlay();}}
            autoBetRunning={isAutoBetRunning} onAutoBetClick={()=>setIsAutoBetModalOpen(true)} onAutoBetStop={stopAutoBet}/>
          <LimboGameBottomBar onSettingsClick={()=>setIsSettingsOpen(true)} onStatsClick={()=>setIsGraphOpen(true)}
            onFairnessClick={()=>setIsFairnessOpen(true)} onHistoryClick={()=>setIsBetHistoryOpen(true)}/>
        </div>
      </div>
    </main>
    <AutoBetModal open={isAutoBetModalOpen} initialAmount={betAmount} onStart={startAutoBet} onDismiss={()=>setIsAutoBetModalOpen(false)}/>
    <LimboSettingsModal open={isSettingsOpen} instantBet={instantBet} soundEnabled={soundEnabled}
      setInstantBet={setInstantBet} setSoundEnabled={setSoundEnabled} onClose={()=>setIsSettingsOpen(false)}
      onHistory={()=>{setIsSettingsOpen(false);setIsBetHistoryOpen(true);}}/>
    <LimboBetHistoryModal open={isBetHistoryOpen} bets={bets} onClose={()=>setIsBetHistoryOpen(false)}/>
    <LimboStatsModal open={isGraphOpen} bets={bets} onClose={()=>setIsGraphOpen(false)}/>
    <LimboFairnessModal open={isFairnessOpen} bet={fairnessBet} clientSeed={clientSeed}
      commitmentHash={commitmentHash} setClientSeed={setClientSeed} onClose={()=>setIsFairnessOpen(false)}/>
  </div>;
}
