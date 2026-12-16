"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {callLimboApi} from "./limboApi";
import type {LimboBet} from "./limbo.types";
import LimboHistoryStrip from "./LimboHistoryStrip";
import LimboErrorBanner from "./LimboErrorBanner";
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
  const [isRolling,setIsRolling]=useState(false);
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
  const [isBootstrapping,setIsBootstrapping]=useState(true);
  const historyRef=useRef<HTMLDivElement>(null);

  const latestBet=bets.find(b=>b.status==="settled")??null;
  const fairnessBet=bets.find(b=>["pending_debit","accepted","settlement_pending"].includes(b.status))??latestBet;
  const settledBets=useMemo(()=>bets.filter(b=>b.status==="settled"),[bets]);
  const profit=Number((Number(betAmount)*targetMultiplier-Number(betAmount)).toFixed(2));

  useEffect(()=>{
    let active=true;
    callLimboApi({action:"bootstrap"}).then(data=>{
      if(!active)return;
      setBalance(Number(data.balance??0));
      setBets(data.bets??[]);
      const pending=(data.bets??[]).find(b=>["pending_debit","accepted","settlement_pending"].includes(b.status));
      if(pending){setPendingRequestId(pending.client_request_id);setCommitmentHash(pending.server_seed_hash??null);}
      if(data.recovery_pending)setErrorMsg("A previous round is still processing. Press Bet to retry safely.");
    }).catch((error:any)=>{
      if(!active)return;
      if(error?.status===401||error?.message==="SIGN_IN_REQUIRED")router.replace("/User/Account/login/");
      else setErrorMsg(error?.message??"Unable to load Limbo data.");
    }).finally(()=>{if(active)setIsBootstrapping(false);});
    return ()=>{active=false;};
  },[router]);

  useEffect(()=>{if(historyRef.current)historyRef.current.scrollLeft=historyRef.current.scrollWidth;},[bets]);

  const handleTargetChange=(value:string)=>{
    const n=Number(value);
    if(!Number.isFinite(n)||n<1.01){setTargetMultiplier(1.01);setChance(99/1.01);return;}
    const bounded=Math.min(n,1000000);setTargetMultiplier(bounded);setChance(99/bounded);
  };
  const animate=async(bet:LimboBet)=>{
    const result=Number(bet.result_multiplier??1),duration=instantBet?60:180,start=Date.now();
    await new Promise<void>(resolve=>{
      const timer=window.setInterval(()=>{
        const progress=Math.min((Date.now()-start)/duration,1);
        setDisplayMultiplier(1+(result-1)*progress);
        if(progress>=1){window.clearInterval(timer);resolve();}
      },24);
    });
    setDisplayMultiplier(result);
  };
  const handlePlay=async()=>{
    if(isRolling)return;
    const amount=Number(betAmount);
    if(!Number.isFinite(amount)||amount<=0){setErrorMsg("Please enter a valid bet amount.");return;}
    const requestId=pendingRequestId??crypto.randomUUID();
    setIsRolling(true);setPlayStage("debiting");setErrorMsg("");setDisplayMultiplier(1);
    if(soundEnabled){try{const audio=new Audio("https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3");audio.volume=.5;void audio.play().catch(()=>{});}catch{}}
    try{
      const playPayload={client_request_id:requestId,stake_bdt:amount,target_multiplier:targetMultiplier,client_seed:clientSeed};
      const prepared=await callLimboApi({action:"prepare",...playPayload});
      if(!prepared.bet) throw Object.assign(new Error("LIMBO_COMMITMENT_NOT_CREATED"),{status:503});
      setCommitmentHash(prepared.bet.server_seed_hash??null);
      setBets(current=>[prepared.bet!,...current.filter(b=>b.id!==prepared.bet!.id)].slice(0,50));
      if(prepared.balance!=null)setBalance(Number(prepared.balance));
      if(prepared.bet.status!=="accepted" && prepared.bet.status!=="settled") {
        throw Object.assign(new Error("BET_DEBIT_PENDING"),{status:202,details:{bet:prepared.bet,pending:true}});
      }
      setPlayStage("accepted");
      await new Promise<void>(resolve=>window.requestAnimationFrame(()=>resolve()));
      setPlayStage("resolving");
      const response=await callLimboApi({action:"play",...playPayload});
      if(response.bet){
        setBets(current=>[response.bet!,...current.filter(b=>b.id!==response.bet!.id)].slice(0,50));
        if(response.bet.status==="settled"){
          if(response.balance!=null)setBalance(Number(response.balance));
          setCommitmentHash(response.bet.server_seed_hash??null);
          await animate(response.bet);
          setPendingRequestId(null);setErrorMsg("");
        }else if(response.bet.status==="failed"){
          setPendingRequestId(null);
          setCommitmentHash(null);
          setErrorMsg("Bet was not accepted. Check your balance and try again.");
        }else{
          setPendingRequestId(requestId);
          setErrorMsg("Round result is pending settlement. Press Bet again to safely retry.");
        }
      }else if(response.pending){
        setPendingRequestId(requestId);
        setErrorMsg("Round is being reconciled. Press Bet again to retry.");
      }
    }catch(error:any){
      const details=error?.details;
      if(details?.pending_request_id)setPendingRequestId(details.pending_request_id);
      if(details?.bet){
        setBets(current=>[details.bet,...current.filter(b=>b.id!==details.bet.id)].slice(0,50));
        if(["pending_debit","accepted","settlement_pending"].includes(details.bet.status)){
          setPendingRequestId(details.bet.client_request_id);
          setCommitmentHash(details.bet.server_seed_hash??null);
        }
      }
      if(error?.status===401)router.replace("/User/Account/login/");
      else{
        setErrorMsg(error?.message??"Bet request failed.");
        if(error?.status===202||details?.pending)setPendingRequestId(requestId);
      }
    }finally{setIsRolling(false);setPlayStage("idle");}
  };

  return <div className="stake-app">
    <main className="stake-main">
      <div className="limbo-game-container">
        <div className="limbo-main-area">
          <div className="limbo-history-wrapper"><LimboHistoryStrip bets={settledBets} containerRef={historyRef}/></div>
          <LimboErrorBanner message={errorMsg}/>
          <div className="limbo-display-area">
            <div className="limbo-result-panel">
              <div className={`limbo-multiplier-text ${isRolling?"rolling":latestBet?.is_win===true?"win":latestBet?.is_win===false?"lose":""}`}>{displayMultiplier.toFixed(2)}x</div>
              <div className="limbo-result-payout">
                <span>৳</span>
                <strong>{(Number(betAmount||0)*displayMultiplier).toLocaleString("en-BD",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
              </div>
            </div>
          </div>
          <LimboBetControls betAmount={betAmount} setBetAmount={setBetAmount} targetMultiplier={targetMultiplier}
            onTargetChange={handleTargetChange} chance={chance} balance={balance} profit={profit}
            isRolling={isRolling} pending={Boolean(pendingRequestId)} playStage={playStage} onPlay={handlePlay}/>
          <LimboGameBottomBar onSettingsClick={()=>setIsSettingsOpen(true)} onStatsClick={()=>setIsGraphOpen(true)}
            onFairnessClick={()=>setIsFairnessOpen(true)}/>
          {isBootstrapping&&<div style={{color:"#a0aab2",textAlign:"center",fontSize:12,padding:8}}>Loading game data…</div>}
        </div>
      </div>
    </main>
    <LimboSettingsModal open={isSettingsOpen} instantBet={instantBet} soundEnabled={soundEnabled}
      setInstantBet={setInstantBet} setSoundEnabled={setSoundEnabled} onClose={()=>setIsSettingsOpen(false)}
      onHistory={()=>{setIsSettingsOpen(false);setIsBetHistoryOpen(true);}}/>
    <LimboBetHistoryModal open={isBetHistoryOpen} bets={bets} onClose={()=>setIsBetHistoryOpen(false)}/>
    <LimboStatsModal open={isGraphOpen} bets={bets} onClose={()=>setIsGraphOpen(false)}/>
    <LimboFairnessModal open={isFairnessOpen} bet={fairnessBet} clientSeed={clientSeed}
      commitmentHash={commitmentHash} setClientSeed={setClientSeed} onClose={()=>setIsFairnessOpen(false)}/>
  </div>;
}
