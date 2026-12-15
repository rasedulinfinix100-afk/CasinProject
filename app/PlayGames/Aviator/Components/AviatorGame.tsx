'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import AviatorHeader from './AviatorHeader';
import RecentRounds from './RecentRounds';
import GameStage from './GameStage';
import BettingPanel from './BettingPanel';
import BetsFeed from './BetsFeed';
import AviatorHowToPlay from './AviatorHowToPlay';
import AviatorChat from './AviatorChat';
import AviatorGameRules from './AviatorGameRules';
import MyBetHistoryModal from './MyBetHistoryModal';
import FairnessPolicyModal from './FairnessPolicyModal';
import AviatorProvablyFairSettings from './AviatorProvablyFairSettings';
import { useAviatorAudio } from './useAviatorAudio';
import { useAccountState } from '../../../../lib/useAccountState';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../../../../lib/profileAvatars';
import { GAMING_URL, GAMING_ANON_KEY } from '../../../../lib/aviatorAdmin';
import { aviatorPlayerRequest } from '../../../../lib/aviatorPlayer';
import type { BetSlotState, RoundHistoryItem, RoundPhase } from './aviator.types';
import SpribeLoadingScreen from './SpribeLoadingScreen';
import { clearAviatorGameCache, readAviatorGameCache, writeAviatorGameCache } from '../../../../lib/aviatorGameSessionCache';
import './styles/aviator.css';

const initialSlots: BetSlotState[] = [
  {id:1,amount:1,status:'ready',cashoutAt:null,payout:0,autoBet:false,autoCashOut:false,autoCashOutAt:1.10},
  {id:2,amount:1,status:'ready',cashoutAt:null,payout:0,autoBet:false,autoCashOut:false,autoCashOutAt:1.10},
  {id:3,amount:1,status:'ready',cashoutAt:null,payout:0,autoBet:false,autoCashOut:false,autoCashOutAt:1.10},
];

const initialRoundHistory: RoundHistoryItem[] = [];
const bufferHex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), value => value.toString(16).padStart(2,'0')).join('');

export default function AviatorGame() {
  const [phase,setPhase]=useState<RoundPhase>('waiting');
  const [countdown,setCountdown]=useState(8);
  const [countdownProgress,setCountdownProgress]=useState(0);
  const countdownClock=useRef({roundId:null as string|null,lastServerSecond:8,baseProgress:0,tickStartedAt:0});
  const [multiplier,setMultiplier]=useState(1);
  const [flightElapsedMs,setFlightElapsedMs]=useState(0);
  const flightClock=useRef({elapsedMs:0,receivedAt:0});
  const [crashAt,setCrashAt]=useState(2.5);
  const [slots,setSlots]=useState<BetSlotState[]>(initialSlots);
  const [pendingActions,setPendingActions]=useState<Record<1|2|3,'bet'|'cancel'|'cashout'|null>>({1:null,2:null,3:null});
  const phaseRef=useRef<RoundPhase>('waiting');
  const [history,setHistory]=useState<RoundHistoryItem[]>(initialRoundHistory);
  const [roundHistoryOpen,setRoundHistoryOpen]=useState(false);
  const [myBetHistoryOpen,setMyBetHistoryOpen]=useState(false);
  const [fairnessRound,setFairnessRound]=useState<{roundId:string;roundNo:number;multiplier:number|null}|null>(null);
  const [balance,setBalance]=useState<number|null>(null);
  const [balanceLoading,setBalanceLoading]=useState(true);
  const [currentRoundId,setCurrentRoundId]=useState<string|null>(null);
  const currentRoundIdRef=useRef<string|null>(null);
  const [preloadState,setPreloadState]=useState({balance:false,bets:false,round:false});
  const [preloadError,setPreloadError]=useState(false);
  const [gameVisible,setGameVisible]=useState(false);
  const [cacheHydratedUser,setCacheHydratedUser]=useState<string|null|undefined>(undefined);
  const firstRoundSyncRef=useRef(false);
  const [sessionGeneration,setSessionGeneration]=useState(0);
  const previousCacheUser=useRef<string|null|undefined>(undefined);
  const [betIds,setBetIds]=useState<Record<1|2|3,string|null>>({1:null,2:null,3:null});
  const [myBets,setMyBets]=useState<any[]>([]);
  const [allRoundBets,setAllRoundBets]=useState<any[]>([]);
  const [allRoundSummary,setAllRoundSummary]=useState<any>(null);
  const [virtualRoundBets,setVirtualRoundBets]=useState<any[]>([]);
  const [virtualRoundSummary,setVirtualRoundSummary]=useState<any>(null);
  const busySlots=useRef(new Set<number>());
  const cancelAfterBetRef=useRef(new Set<number>());
  const requestIds=useRef<Record<1|2|3,string|null>>({1:null,2:null,3:null});
  const autoBetAttemptedRoundRef=useRef<Record<1|2|3,string|null>>({1:null,2:null,3:null});
  const [nextRoundQueued,setNextRoundQueued]=useState<Record<1|2|3,boolean>>({1:false,2:false,3:false});
  const nextRoundQueuedRef=useRef<Record<1|2|3,boolean>>({1:false,2:false,3:false});
  const nextRoundQueueAttemptedRef=useRef<Record<1|2|3,string|null>>({1:null,2:null,3:null});
  const [howToPlayOpen,setHowToPlayOpen]=useState(false);
  const [menu,setMenu]=useState(false);
  const [chatOpen,setChatOpen]=useState(false);
  const [menuPage,setMenuPage]=useState<'free-bets'|'history'|'limits'|'rules'|'fair'|'avatar'|null>(null);
  const audio = useAviatorAudio(phase);
  const [animationsEnabled,setAnimationsEnabled]=useState(true);
  const account = useAccountState();
  const [avatar,setAvatar]=useState<string | null>(null);
  const [toast,setToast]=useState('');
  const [roundNo,setRoundNo]=useState(0);
  const [engineStatus,setEngineStatus]=useState('');
  const [currentProof,setCurrentProof]=useState<any>(null);
  const [lastProof,setLastProof]=useState<any>(null);
  const [proofStatus,setProofStatus]=useState('');
  const roundNumber=useMemo(()=>roundNo||history.length+1,[roundNo,history.length]);

  const refreshBalance=useCallback(async()=>{
    if(!account.userId){setBalance(null);setBalanceLoading(false);return true;}
    setBalanceLoading(true);
    let timeout: number | undefined;
    const result = await Promise.race([
      aviatorPlayerRequest({action:'balance'}),
      new Promise<{data:null;error:{message:string;code:string}}>(resolve => {
        timeout = window.setTimeout(() => resolve({
          data: null,
          error: { message: 'Wallet verification timed out. Betting remains disabled until the balance is confirmed.', code: 'WALLET_SYNC_TIMEOUT' },
        }), 8000);
      }),
    ]);
    if (timeout !== undefined) window.clearTimeout(timeout);
    const valid=!result.error&&Number.isFinite(Number(result.data?.balance));
    if(valid)setBalance(Number(result.data.balance));
    else {
      setBalance(null);
      setEngineStatus(result.error?.message || 'Wallet balance could not be verified. Betting is disabled.');
    }
    setBalanceLoading(false);
    return valid;
  },[account.userId]);

  const appliedWalletChanges=useRef(new Set<string>());
  const applyWalletDelta=useCallback((operationKey:string,delta:number)=>{
    if(!operationKey||!Number.isFinite(delta)||appliedWalletChanges.current.has(operationKey))return;
    appliedWalletChanges.current.add(operationKey);
    setBalance(current=>current===null?current:Math.max(0,Number((current+delta).toFixed(2))));
  },[]);

  useEffect(()=>{
    let active=true;
    let timer:number|null=null;
    const load=async()=>{
      if(!currentRoundId||!['waiting','flying','crashed'].includes(phase)){
        if(active){setAllRoundBets([]);setAllRoundSummary(null);setVirtualRoundBets([]);setVirtualRoundSummary(null);}
        return;
      }
      if(!account.userId){setAllRoundBets([]);setAllRoundSummary(null);}
      const virtualRequest=fetch(GAMING_URL+'/functions/v1/aviator-virtual-activity',{
        method:'POST',
        headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY,Authorization:'Bearer '+GAMING_ANON_KEY},
        body:JSON.stringify({round_id:currentRoundId}),
        cache:'no-store',
      }).then(async response=>({data:response.ok?await response.json():null})).catch(()=>({data:null}));
      const realRequest=account.userId&&phase!=='crashed'
        ?aviatorPlayerRequest({action:'public-round-bets',round_id:currentRoundId})
        :Promise.resolve({data:null,error:null});
      const [virtualResult,realResult]=await Promise.all([virtualRequest,realRequest]);
      if(!active)return;
      if(virtualResult.data?.round_id===currentRoundId&&Array.isArray(virtualResult.data.virtual_bets)){
        setVirtualRoundBets(virtualResult.data.virtual_bets);
        setVirtualRoundSummary(virtualResult.data.summary??null);
      }
      if(account.userId&&phase!=='crashed'&&!realResult.error&&Array.isArray(realResult.data?.bets)&&realResult.data.round_id===currentRoundId){
        setAllRoundBets(realResult.data.bets);
        setAllRoundSummary(realResult.data.summary??null);
      }
    };
    void load();
    if(['waiting','flying'].includes(phase))timer=window.setInterval(()=>{void load();},5000);
    return()=>{active=false;if(timer)clearInterval(timer);};
  },[currentRoundId,phase,account.userId]);

  const loadMyBets=useCallback(async()=>{
    if(!account.userId){setMyBets([]);setBetIds({1:null,2:null,3:null});return true;}
    const {data,error}=await aviatorPlayerRequest({action:'history'});
    if(error||!Array.isArray(data?.bets))return false;
    setMyBets(data.bets);
    const activeForRound=data.bets.filter((bet:any)=>bet.round_id===currentRoundIdRef.current&&['active','cashed_out'].includes(bet.status));
    const nextIds:Record<1|2|3,string|null>={1:null,2:null,3:null};
    activeForRound.forEach((bet:any)=>{const slotNo=Number(bet.slot_no) as 1|2|3;if(slotNo===1||slotNo===2||slotNo===3)nextIds[slotNo]=bet.id;});
    setBetIds(nextIds);
    setSlots(current=>current.map(slot=>{
      const bet=activeForRound.find((item:any)=>item.slot_no===slot.id);
      if(!bet)return slot.status==='queued'||slot.status==='active'?{...slot,status:'ready',cashoutAt:null,payout:0}:slot;
      return {...slot,amount:Number(bet.stake_bdt),status:bet.status==='cashed_out'?'cashed':phaseRef.current==='waiting'?'queued':phaseRef.current==='flying'?'active':'lost',cashoutAt:bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier),payout:Number(bet.payout_bdt??0)};
    }));
    return true;
  },[account.userId]);

  const showToast=(message:string)=>{setToast(message);window.setTimeout(()=>setToast(''),3000);};

  const runCriticalPreload=useCallback(async()=>{
    setPreloadError(false);
    setEngineStatus('');
    firstRoundSyncRef.current=false;
    setPreloadState({balance:false,bets:false,round:false});
    const balanceReady=await refreshBalance();
    setPreloadState(current=>({...current,balance:balanceReady}));
    setPreloadError(!balanceReady);
  },[refreshBalance]);

  useEffect(()=>{
    if(account.loading)return;
    const cached=readAviatorGameCache(account.userId);
    if(cached){
      setBalance(cached.balance);
      setHistory(cached.history);
      setMyBets(cached.myBets);
      setSlots(cached.slots);
      setCurrentRoundId(cached.currentRoundId);
      currentRoundIdRef.current=cached.currentRoundId;
      setRoundNo(cached.roundNo);
      setCurrentProof(cached.currentProof);
      setLastProof(cached.lastProof);
      setBalanceLoading(Boolean(account.userId));
    }else{
      setBalance(null);
      setHistory(initialRoundHistory);
      setMyBets([]);
      setSlots(initialSlots);
      setBetIds({1:null,2:null,3:null});
      setCurrentRoundId(null);
      currentRoundIdRef.current=null;
      setRoundNo(0);
      setCurrentProof(null);
      setLastProof(null);
      setBalanceLoading(Boolean(account.userId));
    }
    setCacheHydratedUser(account.userId);
  },[account.loading,account.userId]);

  useEffect(()=>{
    if(account.loading||cacheHydratedUser!==account.userId)return;
    if(previousCacheUser.current!==undefined&&previousCacheUser.current!==account.userId){
      clearAviatorGameCache(previousCacheUser.current);
    }
    previousCacheUser.current=account.userId;
    writeAviatorGameCache(account.userId,{balance,history,myBets,slots,currentRoundId,roundNo,currentProof,lastProof});
  },[account.loading,account.userId,cacheHydratedUser,balance,history,myBets,slots,currentRoundId,roundNo,currentProof,lastProof]);

  useEffect(()=>{
    if(account.loading)return;
    void runCriticalPreload();
  },[account.loading,account.userId,runCriticalPreload]);

  useEffect(() => {
    if (!account.userId) { setAvatar(null); return; }
    try {
      const saved = window.localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch { setAvatar(null); }
  }, [account.userId]);

  useEffect(() => {
    const syncAvatar = (event: StorageEvent) => {
      if (!account.userId || event.key !== getProfileAvatarStorageKey(account.userId)) return;
      setAvatar(event.newValue && PROFILE_AVATARS.includes(event.newValue) ? event.newValue : null);
    };
    window.addEventListener('storage', syncAvatar);
    return () => window.removeEventListener('storage', syncAvatar);
  }, [account.userId]);

  useEffect(()=>{
    let active=true;
    let reconnectTimer:ReturnType<typeof setTimeout>|null=null;
    let controller:AbortController|null=null;
    let lastPhase='';
    const applyEvent=(event:any)=>{
      if(event.phase==='history'){
        if(Array.isArray(event.items))setHistory(event.items.map((item:any)=>({id:Number(item.id),multiplier:Number(item.multiplier)})));
        if(event.latest_proof){setLastProof(event.latest_proof);setCurrentProof(event.latest_proof);}
        return;
      }
      if(event.phase==='disabled'){
        setEngineStatus(event.message||'Aviator server game is disabled.');
        return;
      }
      if(event.phase==='error'){
        setEngineStatus(event.message||'Aviator server connection failed.');
        return;
      }
      setEngineStatus('');
      if(event.round_id)currentRoundIdRef.current=String(event.round_id);
      if(!firstRoundSyncRef.current){
        firstRoundSyncRef.current=true;
        setPreloadState(current=>({...current,round:true,bets:false}));
        void loadMyBets().then(betsReady=>{
          setPreloadState(current=>({...current,bets:betsReady}));
          if(!betsReady)setPreloadError(true);
        });
      }else{
        setPreloadState(current=>current.round?current:{...current,round:true});
      }
      lastPhase=event.phase||'';
      if(event.round_no)setRoundNo(Number(event.round_no));
      if(event.server_seed_hash)setCurrentProof(event);
      if(event.phase==='waiting'){
        const incomingRoundId=event.round_id?String(event.round_id):null;
        if(incomingRoundId){currentRoundIdRef.current=incomingRoundId;setCurrentRoundId(incomingRoundId);}
        const nextSecond=Math.max(0,Math.min(8,Math.floor(Number(event.countdown??8))));
        const clock=countdownClock.current;
        const newRound=Boolean(incomingRoundId&&incomingRoundId!==clock.roundId);
        const countdownMoved=nextSecond!==clock.lastServerSecond;
        if(newRound||phaseRef.current!=='waiting'||countdownMoved){
          if(newRound){setVirtualRoundBets([]);setVirtualRoundSummary(null);setAllRoundBets([]);setAllRoundSummary(null);}
          clock.roundId=incomingRoundId??clock.roundId;
          clock.lastServerSecond=nextSecond;
          clock.baseProgress=8-nextSecond;
          clock.tickStartedAt=performance.now();
          setCountdownProgress(clock.baseProgress);
        }
        phaseRef.current='waiting';
        setPhase('waiting');
        setCountdown(nextSecond);
        setMultiplier(1);
        setFlightElapsedMs(0);
        setSlots(current=>current.some(slot=>slot.status==='lost'||slot.status==='cashed')
          ?current.map(slot=>slot.status==='lost'||slot.status==='cashed'?{...slot,status:'ready',cashoutAt:null,payout:0}:slot)
          :current);
      }else if(event.phase==='flying'){
        if(event.round_id){currentRoundIdRef.current=String(event.round_id);setCurrentRoundId(String(event.round_id));}
        const elapsed=Number(event.flight_elapsed_ms||0);
        flightClock.current={elapsedMs:elapsed,receivedAt:performance.now()};
        phaseRef.current='flying';
        setPhase('flying');
        setFlightElapsedMs(elapsed);
        setMultiplier(Number(event.multiplier)||1);
      }else if(event.phase==='crashed'){
        if(event.round_id){currentRoundIdRef.current=String(event.round_id);setCurrentRoundId(String(event.round_id));}
        const crashedAt=Number(event.crash_at||1);
        phaseRef.current='crashed';
        setPhase('crashed');
        setCountdown(8);
        setMultiplier(crashedAt);
        setCrashAt(crashedAt);
        setFlightElapsedMs(Number(event.flight_elapsed_ms||0));
        setLastProof(event);
        setProofStatus('');
        setHistory(current=>current.some(item=>item.id===Number(event.round_no))
          ?current:[{id:Number(event.round_no),multiplier:crashedAt},...current]);
        setSlots(current=>current.map(slot=>slot.status==='active'?{...slot,status:'lost'}:slot));
        window.setTimeout(()=>{void loadMyBets();},350);
      }
    };
    const connect=async()=>{
      if(!active)return;
      controller=new AbortController();
      lastPhase='';
      try{
        const response=await fetch(GAMING_URL+'/functions/v1/aviator-engine',{
          method:'POST',
          headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY},
          body:JSON.stringify({action:'stream'}),
          cache:'no-store',
          signal:controller.signal,
        });
        if(!response.ok||!response.body){
          const payload=await response.json().catch(()=>({}));
          setEngineStatus(payload?.error||'Unable to connect to the Aviator server.');
          if(active)reconnectTimer=setTimeout(connect,5000);
          return;
        }
        const reader=response.body.getReader();
        const decoder=new TextDecoder();
        let buffer='';
        while(active){
          const {done,value}=await reader.read();
          if(done)break;
          buffer+=decoder.decode(value,{stream:true});
          let separator=buffer.match(/\r?\n\r?\n/);
          while(separator&&separator.index!==undefined){
            const boundary=separator.index;
            const block=buffer.slice(0,boundary);
            buffer=buffer.slice(boundary+separator[0].length);
            const dataLines=block.split(/\r?\n/).filter(item=>item.startsWith('data:'));
            if(dataLines.length){
              const payload=dataLines.map(item=>item.slice(5).trimStart()).join('\n');
              try{applyEvent(JSON.parse(payload));}catch{}
            }
            separator=buffer.match(/\r?\n\r?\n/);
          }
        }
      }catch{
        if(active&&!controller?.signal.aborted)setEngineStatus('Reconnecting to the Aviator server…');
      }
      if(active)reconnectTimer=setTimeout(connect,lastPhase==='crashed'?1600:5000);
    };
    void connect();
    return ()=>{
      active=false;
      if(reconnectTimer)clearTimeout(reconnectTimer);
      controller?.abort();
    };
  },[refreshBalance,loadMyBets,sessionGeneration]);

  useEffect(()=>{
    if(phase!=='waiting')return;
    const timer=window.setInterval(()=>{
      const clock=countdownClock.current;
      const progress=Math.min(8,clock.baseProgress+Math.max(0,performance.now()-clock.tickStartedAt)/1000);
      const remainingSeconds=Math.max(0,Math.ceil(8-progress-0.000001));
      setCountdownProgress(progress);
      setCountdown(current=>current===remainingSeconds?current:remainingSeconds);
    },50);
    return ()=>window.clearInterval(timer);
  },[phase]);

  useEffect(()=>{
    if(phase!=='flying')return;
    const timer=window.setInterval(()=>{
      const elapsed=flightClock.current.elapsedMs+Math.max(0,performance.now()-flightClock.current.receivedAt);
      setFlightElapsedMs(elapsed);
      setMultiplier(Math.exp(0.085*elapsed/1000));
    },50);
    return ()=>window.clearInterval(timer);
  },[phase]);

  // Keep normal vertical scrolling, but suppress browser pull-to-refresh and
  // warn before a full-page reload while this game session is mounted.
  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    document.documentElement.classList.add('aviator-session-active');
    document.body.classList.add('aviator-session-active');

    const resetScroll = () => window.scrollTo(0, 0);
    const handlePageShow = (event: PageTransitionEvent) => {
      resetScroll();
      if(event.persisted){
        setGameVisible(false);
        void runCriticalPreload();
        setSessionGeneration(value=>value+1);
      }
    };
    const guardReload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const blockReloadShortcut = (event: KeyboardEvent) => {
      const key=event.key.toLowerCase();
      if(key==='f5'||((event.ctrlKey||event.metaKey)&&key==='r')){
        event.preventDefault();
      }
    };
    resetScroll();
    window.addEventListener('pageshow',handlePageShow);
    window.addEventListener('beforeunload',guardReload);
    window.addEventListener('keydown',blockReloadShortcut);

    return () => {
      window.removeEventListener('pageshow',handlePageShow);
      window.removeEventListener('beforeunload',guardReload);
      window.removeEventListener('keydown',blockReloadShortcut);
      document.documentElement.classList.remove('aviator-session-active');
      document.body.classList.remove('aviator-session-active');
      window.history.scrollRestoration = previousRestoration;
    };
  }, [runCriticalPreload]);

  useEffect(()=>{
    if(!menu && !chatOpen && !roundHistoryOpen && !myBetHistoryOpen)return;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenu(false);setMenuPage(null);setChatOpen(false);setRoundHistoryOpen(false);setMyBetHistoryOpen(false);}};
    window.addEventListener('keydown',closeOnEscape);
    return ()=>window.removeEventListener('keydown',closeOnEscape);
  },[menu,chatOpen,roundHistoryOpen,myBetHistoryOpen]);

  const changeAmount=(id:1|2|3,amount:number)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,amount}:slot));
  const cancelAcceptedBet=async(id:1|2|3,betId:string,stake:number)=>{
    setPendingActions(current=>({...current,[id]:'cancel'}));
    const {data,error}=await aviatorPlayerRequest({action:'cancel',bet_id:betId});
    if(error||!data?.bet){
      setPendingActions(current=>({...current,[id]:null}));
      busySlots.current.delete(id);
      showToast(error?.code==='BETTING_ALREADY_CLOSED'?'Betting closed before cancellation was confirmed.':'Cancellation is awaiting server confirmation.');
      void loadMyBets();
      return false;
    }
    setBetIds(current=>({...current,[id]:null}));
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'ready'}:slot));
    showToast('Bet cancelled and wallet refund confirmed.');
    applyWalletDelta(String(data.operation?.operation_id||('refund:'+betId)),Number(data.bet.stake_bdt??stake));
    setPendingActions(current=>({...current,[id]:null}));
    void loadMyBets();
    busySlots.current.delete(id);
    return true;
  };

  const reconcilePendingBet=async(id:1|2|3,roundId:string,stake:number,previousSlot:BetSlotState)=>{
    // Bounded calls to the existing history action; it performs the existing intent recovery.
    for(let attempt=0;attempt<3;attempt++){
      const {data,error}=await aviatorPlayerRequest({action:'history'});
      if(!error&&Array.isArray(data?.bets)){
        setMyBets(data.bets);
        const recovered=data.bets.find((bet:any)=>
          String(bet.round_id)===String(roundId)&&Number(bet.slot_no)===id&&
          Number(bet.stake_bdt)===stake&&['active','cashed_out','lost','refunded'].includes(String(bet.status))
        );
        if(recovered){
          requestIds.current[id]=null;
          const recoveredStatus=String(recovered.status);
          const uiStatus=recoveredStatus==='refunded'?'ready':
            recoveredStatus==='cashed_out'?'cashed':
            recoveredStatus==='lost'?'lost':
            phaseRef.current==='waiting'?'queued':
            phaseRef.current==='flying'?'active':'lost';
          setBetIds(current=>({...current,[id]:recoveredStatus==='refunded'?null:String(recovered.id)}));
          if(recoveredStatus==='active'||recoveredStatus==='lost'){
            applyWalletDelta('debit:'+String(recovered.id),-Number(recovered.stake_bdt??stake));
          }else{
            // Refunded or already cashed out: reconcile from the authoritative wallet balance.
            void refreshBalance();
          }
          setSlots(current=>current.map(slot=>slot.id===id?{
            ...slot,status:uiStatus,
            cashoutAt:recovered.cashout_multiplier==null?null:Number(recovered.cashout_multiplier),
            payout:Number(recovered.payout_bdt??0),
          }:slot));
          setPendingActions(current=>({...current,[id]:null}));
          busySlots.current.delete(id);
          const cancelRequested=cancelAfterBetRef.current.delete(id);
          if(cancelRequested&&uiStatus==='queued'){
            await cancelAcceptedBet(id,String(recovered.id),Number(recovered.stake_bdt??stake));
            return;
          }
          if(cancelRequested&&uiStatus!=='queued'&&recoveredStatus!=='refunded')
            showToast('Bet was confirmed after betting closed; cancellation is no longer available.');
          if(recoveredStatus==='refunded')showToast('Bet was refunded by the server. No Cash Out is available.');
          return;
        }
        if(!data.recovery_pending){
          requestIds.current[id]=null;
          cancelAfterBetRef.current.delete(id);
          setSlots(current=>current.map(slot=>slot.id===id?previousSlot:slot));
          setPendingActions(current=>({...current,[id]:null}));
          busySlots.current.delete(id);
          showToast('The server did not record this bet. Cash Out is unavailable.');
          return;
        }
      }
      if(attempt<2)await new Promise<void>(resolve=>window.setTimeout(resolve,500*(attempt+1)));
    }
    // Fail closed: keep the button blank and disabled until server reconciliation succeeds.
    showToast('Bet confirmation is still pending. This slot remains locked.');
  };

  const placeBet=async(id:1|2|3,terminalRetry=false)=>{
    if(phaseRef.current==='flying'){
      if(!account.userId){showToast('Please sign in before placing a BDT bet.');return;}
      if(account.loading||!preloadState.balance||balanceLoading||balance===null){showToast('Betting is disabled until your wallet balance is verified.');return;}
      const selected=slots.find(slot=>slot.id===id);
      if(!selected||selected.status!=='ready'||busySlots.current.has(id)||nextRoundQueuedRef.current[id])return;
      nextRoundQueuedRef.current[id]=true;
      setNextRoundQueued(current=>({...current,[id]:true}));
      showToast('Bet queued · will be submitted when the next round opens.');
      return;
    }
    if(busySlots.current.has(id))return;
    if(!account.userId){showToast('Please sign in before placing a BDT bet.');return;}
    if(account.loading||!preloadState.balance||balanceLoading||balance===null){showToast('Betting is disabled until your wallet balance is verified.');return;}
    if(!preloadState.round||phase!=='waiting'||!currentRoundId){showToast('Betting is closed until the server confirms the current round.');return;}
    const selected=slots.find(slot=>slot.id===id);
    if(!selected||selected.status==='active'||selected.status==='queued')return;
    const previousSlot=selected;
    if(!requestIds.current[id])requestIds.current[id]=crypto.randomUUID();
    busySlots.current.add(id);
    setPendingActions(current=>({...current,[id]:'bet'}));
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'queued'}:slot));
    const {data,error}=await aviatorPlayerRequest({
      action:'bet',round_id:currentRoundId,slot_no:id,amount:selected.amount,
      client_request_id:requestIds.current[id],
      auto_cashout_multiplier:selected.autoCashOut?selected.autoCashOutAt:null,
    });
    if(data?.pending){
      // Debit is confirmed, but the persisted bet row is not yet available.
      // Keep the button blank and locked until the existing server recovery confirms the bet.
      setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'ready'}:slot));
      showToast('Bet is still being confirmed by the server.');
      void reconcilePendingBet(id,currentRoundId,selected.amount,previousSlot);
      return;
    }
    if(error||!data?.bet){
      cancelAfterBetRef.current.delete(id);
      if(error?.code==='PREVIOUS_BET_REQUEST_TERMINAL'){
        requestIds.current[id]=null;
        setSlots(current=>current.map(slot=>slot.id===id?previousSlot:slot));
        setPendingActions(current=>({...current,[id]:null}));
        busySlots.current.delete(id);
        if(!terminalRetry) return placeBet(id,true);
        return;
      }
      showToast(error?.message || 'Bet was not accepted by the server. Wallet was not charged.');
      if(error?.status!==undefined&&error.status>=400&&error.status<500&&error.status!==409){
        requestIds.current[id]=null;
      }
      setSlots(current=>current.map(slot=>slot.id===id?previousSlot:slot));
      setPendingActions(current=>({...current,[id]:null}));
      busySlots.current.delete(id);
      return;
    }
    requestIds.current[id]=null;
    setBetIds(current=>({...current,[id]:data.bet.id}));
    applyWalletDelta('debit:'+String(data.bet.id),-Number(data.bet.stake_bdt??selected.amount));
    const acceptedPhase=String(phaseRef.current);
    const acceptedStatus=acceptedPhase==='waiting'?'queued':acceptedPhase==='flying'?'active':'lost';
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:acceptedStatus}:slot));
    const cancelRequested=cancelAfterBetRef.current.delete(id);
    if(cancelRequested&&acceptedStatus==='queued'){
      await cancelAcceptedBet(id,String(data.bet.id),Number(data.bet.stake_bdt??selected.amount));
      return;
    }
    setPendingActions(current=>({...current,[id]:null}));
    if(cancelRequested&&acceptedStatus!=='queued')showToast('Bet was accepted after betting closed; cancellation is no longer available.');
    void loadMyBets();
    busySlots.current.delete(id);
  };

  const cashout=async(id:1|2|3)=>{
    if(busySlots.current.has(id))return;
    const selected=slots.find(slot=>slot.id===id);
    const betId=betIds[id];
    if(!selected||!['active','queued'].includes(selected.status)||phase!=='flying'||!betId)return;
    busySlots.current.add(id);
    setPendingActions(current=>({...current,[id]:'cashout'}));
    const {data,error}=await aviatorPlayerRequest({action:'cashout',bet_id:betId});
    if(error||!data?.bet){
      setPendingActions(current=>({...current,[id]:null}));
      busySlots.current.delete(id);
      void loadMyBets();
      return;
    }
    const win=Number(data.bet.payout_bdt??0);
    const at=Number(data.bet.cashout_multiplier??multiplier);
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'cashed',cashoutAt:at,payout:win}:slot));
    showToast(`Cashed out at ${at.toFixed(2)}x · Payout ${win.toLocaleString('en-US')} BDT`);
    applyWalletDelta(String(data.bet.settlement_operation_id||data.operation?.operation_id||('cashout:'+betId)),win);
    setPendingActions(current=>({...current,[id]:null}));
    void loadMyBets();
    busySlots.current.delete(id);
  };

  const toggleAutoBet=(id:1|2|3,enabled:boolean)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoBet:enabled}:slot));
  const toggleAutoCashOut=(id:1|2|3,enabled:boolean)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoCashOut:enabled}:slot));
  const setAutoCashOutAt=(id:1|2|3,value:number)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoCashOutAt:value}:slot));

  const cancel=async(id:1|2|3)=>{
    if(nextRoundQueuedRef.current[id]){
      nextRoundQueuedRef.current[id]=false;
      setNextRoundQueued(current=>({...current,[id]:false}));
      showToast('Next-round bet cancelled. No wallet debit was made.');
      return;
    }
    if(busySlots.current.has(id)){
      if(pendingActions[id]==='bet'){
        cancelAfterBetRef.current.add(id);
        setPendingActions(current=>({...current,[id]:'cancel'}));
        showToast('Cancel requested · waiting for bet confirmation.');
      }
      return;
    }
    const selected=slots.find(slot=>slot.id===id);
    const betId=betIds[id];
    if(selected?.status!=='queued'||!betId)return;
    busySlots.current.add(id);
    await cancelAcceptedBet(id,betId,selected.amount);
  };

  useEffect(()=>{
    if(phase!=='flying')return;
    setSlots(current=>current.map(slot=>slot.status==='queued'?{...slot,status:'active'}:slot));
  },[phase]);

  // Auto Bet joins the current authoritative round immediately while its
  // betting countdown is still open. At zero, it waits for the next round.
  // The per-slot/per-round marker prevents duplicate requests and retry loops.
  useEffect(()=>{
    if(phase!=='waiting'||countdown<=0||!account.userId||!currentRoundId)return;
    slots.forEach(slot=>{
      if(!slot.autoBet||slot.status!=='ready')return;
      if(autoBetAttemptedRoundRef.current[slot.id]===currentRoundId)return;
      autoBetAttemptedRoundRef.current[slot.id]=currentRoundId;
      void placeBet(slot.id);
    });
  },[phase,countdown,slots,account.userId,currentRoundId]);

  // A manual bet queued during flight is submitted once when the next
  // authoritative waiting round opens. Until then it is local-only and cancellable.
  useEffect(()=>{
    if(phase!=='waiting'||countdown<=0||!account.userId||!currentRoundId)return;
    ([1,2,3] as const).forEach(id=>{
      if(!nextRoundQueuedRef.current[id]||nextRoundQueueAttemptedRef.current[id]===currentRoundId)return;
      nextRoundQueueAttemptedRef.current[id]=currentRoundId;
      nextRoundQueuedRef.current[id]=false;
      setNextRoundQueued(current=>({...current,[id]:false}));
      void placeBet(id);
    });
  },[phase,countdown,account.userId,currentRoundId,slots,balance,preloadState.balance,balanceLoading]);

  // Auto Cash Out exits an active slot as soon as its target multiplier is reached.
  useEffect(()=>{
    if(phase!=='flying')return;
    slots.forEach(slot=>{if(slot.status==='active'&&slot.autoCashOut&&multiplier>=slot.autoCashOutAt)cashout(slot.id);});
  },[phase,multiplier,slots]);

  const verifyLastRound=async()=>{
    if(!lastProof?.server_seed)return;
    try{
      const seed=String(lastProof.server_seed);
      const hash=bufferHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed)));
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(String(lastProof.client_seed)+':'+String(lastProof.nonce)+':aviator-hmac-sha256-v1'));
      const digest=bufferHex(signature);
      const sample=Number(BigInt('0x'+digest.slice(0,13)))/4503599627370496;
      const base=Math.max(1,Math.min(1000,Math.floor(99/(1-sample))/100));
      const threshold=lastProof.config_snapshot?.min_crash_multiplier==null?1:Number(lastProof.config_snapshot.min_crash_multiplier);
      const expected=Math.max(base,threshold+0.01);
      const valid=hash===lastProof.server_seed_hash
        &&base.toFixed(2)===Number(lastProof.base_crash_at).toFixed(2)
        &&expected.toFixed(2)===Number(lastProof.crash_at).toFixed(2);
      setProofStatus(valid?'Verified · server seed and crash result match.':'Verification failed · proof does not match.');
    }catch{setProofStatus('Verification unavailable in this browser.');}
  };

  // Wallet verification is the only financial prerequisite for enabling bets.
  // Round history, active-bet recovery and audio are non-blocking for the game UI.
  const criticalDataReady=!account.loading&&preloadState.balance&&preloadState.round;
  const loaderStatus=account.loading?'Verifying your secure account…'
    :!preloadState.balance?'Synchronizing wallet balance…'
    :!preloadState.round?'Connecting to the live game round…'
    :'Preparing your game session…';
  // Keep the branded intro until wallet and authoritative round are ready.
  // Bet history/recovery is intentionally non-blocking and retries separately.
  // Keep retrying failed critical requests while the intro is visible.
  // A repeated failure must not silently leave the player on an endless loader.
  useEffect(()=>{
    if(account.loading||preloadState.balance||!preloadError)return;
    const timer=window.setInterval(()=>{void runCriticalPreload();},8000);
    return ()=>window.clearInterval(timer);
  },[account.loading,preloadState.balance,preloadError,runCriticalPreload]);

  useEffect(()=>{
    if(account.loading||!preloadState.round||preloadState.bets||!preloadError)return;
    const timer=window.setInterval(()=>{
      void loadMyBets().then(ready=>{
        setPreloadState(current=>({...current,bets:ready}));
        setPreloadError(!ready);
      });
    },8000);
    return ()=>window.clearInterval(timer);
  },[account.loading,preloadState.round,preloadState.bets,preloadError,loadMyBets]);

  const retryPreload=()=>{
    if(preloadState.round&&preloadState.balance){
      void loadMyBets().then(ready=>{
        setPreloadState(current=>({...current,bets:ready}));
        setPreloadError(!ready);
      });
      return;
    }
    void runCriticalPreload();
    setSessionGeneration(value=>value+1);
  };

  // Keep the game UI unmounted only until wallet verification and the first
  // authoritative round event arrive. History recovery continues independently.
  if(!gameVisible){
    return <main className={`aviator-page ${animationsEnabled?'':'animations-off'} aviator-loading-only`}>
      <SpribeLoadingScreen ready={criticalDataReady} status={loaderStatus} error={preloadError} onRetry={retryPreload} onComplete={()=>setGameVisible(true)}/>
    </main>;
  }

  return <main className={`aviator-page ${animationsEnabled?'':'animations-off'}`}>
    <AviatorHeader balance={balance} balanceLoading={balanceLoading} signedIn={Boolean(account.userId)} menuOpen={menu} chatOpen={chatOpen} onMenu={()=>{setMenu(value=>!value);setMenuPage(null);setChatOpen(false);}} onChat={()=>{setChatOpen(true);setMenu(false);setMenuPage(null);}}/>
    {chatOpen&&<AviatorChat onClose={()=>setChatOpen(false)}/>}
    {myBetHistoryOpen&&<MyBetHistoryModal bets={myBets} rounds={history} onClose={()=>setMyBetHistoryOpen(false)} onVerifyProof={(roundId,roundNo,multiplier)=>setFairnessRound({roundId,roundNo,multiplier})}/>}
    {fairnessRound&&<FairnessPolicyModal roundId={fairnessRound.roundId} roundNo={fairnessRound.roundNo} displayMultiplier={fairnessRound.multiplier} onClose={()=>setFairnessRound(null)}/>} 
    {roundHistoryOpen&&<div className="aviator-round-history-backdrop" onMouseDown={()=>setRoundHistoryOpen(false)}><section className="aviator-round-history-panel" role="dialog" aria-modal="true" aria-label="Round history" onMouseDown={event=>event.stopPropagation()}><header><span>Round History</span><button type="button" aria-label="Close round history" onClick={()=>setRoundHistoryOpen(false)}>×</button></header><div className="aviator-round-history-list">{history.map(item=><span className={item.multiplier<2?'is-low':item.multiplier<10?'is-medium':'is-high'} key={item.id}>{item.multiplier.toFixed(2)}x</span>)}</div></section></div>}
    {menu&&menuPage!=='rules'&&<div className={menuPage==='fair'?'aviator-menu-backdrop aviator-pf-backdrop':menuPage==='limits'?'aviator-menu-backdrop aviator-game-limits-backdrop':'aviator-menu-backdrop'} onMouseDown={()=>{setMenu(false);setMenuPage(null);}}>
      <section id="aviator-game-menu" className={menuPage==='fair'?'aviator-menu-panel aviator-pf-panel':menuPage==='limits'?'aviator-menu-panel aviator-game-limits-panel':'aviator-menu-panel'} role="dialog" aria-modal="true" aria-label="Game menu" onMouseDown={event=>event.stopPropagation()}>
        {menuPage===null ? <>
          <div className="aviator-menu-profile">
            <div className="aviator-menu-avatar">{avatar ? <img src={getProfileAvatarUrl(avatar)} alt="Selected avatar" /> : <span>👤</span>}</div>
            <div className="aviator-menu-player"><strong>{account.gameId||'Player Account'}</strong><small>{account.userId?'Signed-in account':'Sign in required'}</small></div>
            <button className="aviator-menu-change-avatar" onClick={()=>setMenuPage('avatar')}><span>◎</span> Change<br/>Avatar</button>
          </div>
          <div className="aviator-menu-settings">
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">♫</span><span>Background Music</span><button className={audio.musicEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.musicEnabled} aria-label="Background Music" onClick={()=>audio.setMusicEnabled(!audio.musicEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">✈</span><span>Flying Sound</span><button className={audio.flyingEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.flyingEnabled} aria-label="Flying Sound" onClick={()=>audio.setFlyingEnabled(!audio.flyingEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">◉</span><span>Crash Sound</span><button className={audio.crashEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.crashEnabled} aria-label="Crash Sound" onClick={()=>audio.setCrashEnabled(!audio.crashEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">♧</span><span>Animation</span><button className={animationsEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={animationsEnabled} aria-label="Animation" onClick={()=>setAnimationsEnabled(v=>!v)}><i/></button></div>
          </div>
          <nav className="aviator-menu-links" aria-label="Game options">
            <button onClick={()=>setMenuPage('free-bets')}><span>☆</span>Free Bets</button>
            <button onClick={()=>{setMenu(false);setMenuPage(null);setMyBetHistoryOpen(true);}}><span>◴</span>My Bet History</button>
            <button onClick={()=>setMenuPage('limits')}><span>▣</span>Game Limits</button>
            <button onClick={()=>{setMenu(false);setMenuPage(null);setHowToPlayOpen(true);}}><span>?</span>How To Play</button>
            <button onClick={()=>setMenuPage('rules')}><span>▤</span>Game Rules</button>
            <button onClick={()=>setMenuPage('fair')}><span>♢</span>Provably Fair Settings</button>
          </nav>
        </> : <>
          {menuPage==='limits' ? <>
            <header className="aviator-game-limits-header">
              <h2>GAME LIMITS</h2>
              <button type="button" aria-label="Close game limits" onClick={()=>{setMenu(false);setMenuPage(null);}}>×</button>
            </header>
            <div className="aviator-game-limits-rows">
              <div className="aviator-game-limits-row"><span>Minimum bet BDT:</span><strong>1.00</strong></div>
              <div className="aviator-game-limits-row"><span>Maximum bet BDT:</span><strong>10,000.00</strong></div>
              <div className="aviator-game-limits-row"><span>Maximum win for one bet BDT:</span><strong>1,000,000.00</strong></div>
            </div>
          </> : <>
          <>{menuPage!=='fair'&&<div className="aviator-menu-subhead"><button onClick={()=>setMenuPage(null)} aria-label="Back to menu">‹</button><strong>{menuPage==='free-bets'?'Free Bets':menuPage==='history'?'My Bet History':menuPage==='avatar'?'Change Avatar':'Provably Fair Settings'}</strong></div>}</>
          {menuPage==='avatar'&&<div className="aviator-avatar-picker">{PROFILE_AVATARS.map(filename=><button type="button" key={filename} className={avatar===filename?'selected':''} aria-label={`Select avatar ${filename}`} aria-pressed={avatar===filename} onClick={()=>{if(account.userId){try{window.localStorage.setItem(getProfileAvatarStorageKey(account.userId),filename);}catch{}}setAvatar(filename);setMenuPage(null);}}><img src={getProfileAvatarUrl(filename)} alt="" loading="lazy" /></button>)}</div>}
          {menuPage==='free-bets'&&<div className="aviator-menu-info"><strong>No Free Bets Available</strong><p>No promotional free bets are currently assigned to this account.</p></div>}
          {menuPage==='history'&&<div className="aviator-menu-history">{myBets.length?myBets.map((bet:any)=><div key={bet.id}><span>Round {bet.round_no} · {Number(bet.stake_bdt).toFixed(2)} BDT</span><strong>{bet.status==='cashed_out'?Number(bet.cashout_multiplier).toFixed(2)+'x':bet.status.toUpperCase()}</strong></div>):<p>No bets placed yet.</p>}</div>}
          
          {menuPage==='fair'&&<AviatorProvablyFairSettings currentProof={currentProof} lastProof={lastProof} proofStatus={proofStatus} onVerifyLastRound={verifyLastRound} onClose={()=>{setMenu(false);setMenuPage(null);}}/>}
          </>}
        </>}
        {menuPage!=='limits'&&menuPage!=='fair'&&<button className="aviator-menu-close" onClick={()=>{setMenu(false);setMenuPage(null);}}>×</button>}
      </section>
    </div>}
    {menu&&menuPage==='rules'&&<AviatorGameRules onClose={()=>{setMenu(false);setMenuPage(null);}}/>}
    <div className="aviator-layout">
      <BetsFeed phase={phase} multiplier={multiplier} countdownProgress={countdownProgress} myItems={myBets} avatar={avatar} playerId={account.gameId||null} roundId={currentRoundId} allItems={allRoundBets} summary={allRoundSummary} virtualItems={virtualRoundBets} virtualSummary={virtualRoundSummary}/>
      <div className="aviator-main">
        <RecentRounds items={history} onMore={()=>setRoundHistoryOpen(true)}/>
        {engineStatus&&preloadState.round&&<div className="aviator-engine-status" role="status">{engineStatus}</div>}
        <GameStage phase={phase} multiplier={multiplier} countdown={countdown} countdownProgress={countdownProgress} crashAt={crashAt} flightElapsedMs={flightElapsedMs} minCrashMultiplier={currentProof?.config_snapshot?.min_crash_multiplier??null} roundId={currentRoundId} virtualSummary={virtualRoundSummary} virtualAvatars={virtualRoundBets.slice(0,3).map((bet:any)=>bet.avatar)}/>
        <BettingPanel slots={slots} betIds={betIds} phase={phase} pendingActions={pendingActions} nextRoundQueued={nextRoundQueued} multiplier={multiplier} onAmountChange={changeAmount} onBet={placeBet} onCashout={cashout} onCancel={cancel} onAutoBetChange={toggleAutoBet} onAutoCashOutChange={toggleAutoCashOut} onAutoCashOutAtChange={setAutoCashOutAt}/>
        <div className="aviator-mobile-feed"><BetsFeed phase={phase} multiplier={multiplier} countdownProgress={countdownProgress} myItems={myBets} avatar={avatar} playerId={account.gameId||null} roundId={currentRoundId} allItems={allRoundBets} summary={allRoundSummary} virtualItems={virtualRoundBets} virtualSummary={virtualRoundSummary}/></div>
        <div className="aviator-footer"><span>PROVABLY FAIR GAME</span><span className="aviator-footer-wallet" aria-hidden="true"></span><button className="aviator-powered" onClick={()=>setHowToPlayOpen(true)}><span>powered by</span><strong>SPRIBE</strong></button></div>
      </div>
    </div>
    {toast&&(()=>{const cashout=toast.match(/^Cashed out at\s+([\d.]+x)\s*·\s*Payout\s+(.+)$/i);return <div className="aviator-toast" role="status" aria-live="polite"><div className="aviator-toast-brand" aria-hidden="true">Aviator</div><div className="aviator-toast-message"><i aria-hidden="true">✓</i><div className="aviator-toast-copy">{cashout?<><strong>You have cashed out!</strong><b>{cashout[1]}</b></>:<strong>{toast}</strong>}</div></div>{cashout&&<div className="aviator-toast-win"><span className="aviator-toast-star star-one">☆</span><span className="aviator-toast-star star-two">☆</span><span className="aviator-toast-star star-three">☆</span><small>Win BDT</small><strong>{cashout[2].replace(/\s*BDT\s*$/i,'')}</strong></div>}<button className="aviator-toast-close" type="button" aria-label="Dismiss notification" onClick={()=>setToast('')}>×</button></div>;})()}
    {howToPlayOpen&&<AviatorHowToPlay onClose={()=>setHowToPlayOpen(false)} onDetailedRules={()=>{setHowToPlayOpen(false);setMenu(true);setMenuPage('rules');}}/>}
  </main>;
}
