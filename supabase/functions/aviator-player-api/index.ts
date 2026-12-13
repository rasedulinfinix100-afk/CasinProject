import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P1_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2b3VmZ3JjemJ0anJ5Z3V5ZWtrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3Mjg5MDIsImV4cCI6MjExMjMwNDkwMn0.OCiTdDtEmVpmDxiaadFCqxJCl_d6GR6jY7a46s76EGU";
const P2_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const P2_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BRIDGE_URL = P2_URL + "/functions/v1/universal-gaming-bridge";
const BALANCE_URL = P1_URL + "/functions/v1/game-wallet-player-balance";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:cors});
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const hexBytes = (value: string) => Uint8Array.from(value.match(/.{2}/g) ?? [], x => parseInt(x,16));
const validUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const hasAtMostTwoDecimals = (value: number) => Number.isFinite(value) && Number(value.toFixed(2)) === value;
const validMoney = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 25000 && hasAtMostTwoDecimals(value);
const db = createClient(P2_URL, SERVICE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
type Secrets = {game_api_key:string;session_encryption_key:string};
let secretsCache: Secrets|null = null;
async function getSecrets(): Promise<Secrets> {
  if (secretsCache) return secretsCache;
  const {data,error}=await db.rpc("aviator_runtime_secrets");
  if(error||!data?.game_api_key||!data?.session_encryption_key) throw new Error("AVIATOR_RUNTIME_SECRETS_UNAVAILABLE");
  secretsCache=data as Secrets;
  return secretsCache;
}
async function cryptKey() {
  const s=await getSecrets();
  return crypto.subtle.importKey("raw",hexBytes(s.session_encryption_key),{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function encryptSession(token:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await cryptKey();
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,encoder.encode(token));
  return {ciphertext:b64(new Uint8Array(encrypted)),iv:b64(iv)};
}
async function decryptSession(ciphertext:string,ivText:string) {
  const key=await cryptKey();
  const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(ivText)},key,unb64(ciphertext));
  return decoder.decode(clear);
}
async function authenticatePlayer(token:string) {
  if(!token||token.length<40||token.length>8192) return null;
  const auth=createClient(P1_URL,P1_ANON,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await auth.auth.getUser(token);
  return error||!data.user?null:data.user;
}
async function bridgeCall(action:string,gameKey:string,sessionToken:string,payload:Record<string,unknown>,playerToken?:string) {
  const headers:Record<string,string>={"Content-Type":"application/json","apikey":P2_ANON,"x-game-key":gameKey};
  if(sessionToken) headers["x-bridge-session"]=sessionToken;
  if(playerToken) headers.Authorization="Bearer "+playerToken;
  const response=await fetch(BRIDGE_URL,{method:"POST",headers,body:JSON.stringify({action,...payload}),cache:"no-store"});
  const data=await response.json().catch(()=>({error:"INVALID_BRIDGE_RESPONSE"}));
  if(!response.ok) throw Object.assign(new Error(String(data?.error??"BRIDGE_OPERATION_FAILED")),{status:response.status,details:data});
  return data;
}
async function loadGameSettings() {
  const {data,error}=await db.from("bridge_games").select("id,status,config").eq("game_key","aviator").single();
  if(error||!data) throw new Error("AVIATOR_REGISTRATION_UNAVAILABLE");
  const settings=data.config?.aviator??{};
  if(data.status!=="active"||settings.game_enabled!==true||settings.maintenance_mode===true||settings.emergency_stop===true)
    throw Object.assign(new Error("GAME_DISABLED_OR_PAUSED"),{status:423});
  return {gameId:data.id,settings};
}
async function loadBet(betId:string,userId:string) {
  const {data,error}=await db.from("aviator_bets").select("id,round_id,round_no,player_user_id,slot_no,stake_bdt,debit_operation_id,status,cashout_multiplier,payout_bdt,settlement_operation_id,bridge_session_id,bridge_session_token_ciphertext,bridge_session_token_iv,created_at")
    .eq("id",betId).eq("player_user_id",userId).maybeSingle();
  if(error) throw new Error("BET_LOOKUP_FAILED");
  if(!data) throw Object.assign(new Error("BET_NOT_FOUND"),{status:404});
  return data;
}
async function recoverIntents(userId:string,s:Secrets) {
  const {data:intents,error}=await db.from("aviator_bet_intents").select("*")
    .eq("player_user_id",userId).in("status",["pending_debit","debited","refund_pending"])
    .order("created_at",{ascending:true}).limit(20);
  if(error) return {resolved:0,unresolved:1};
  let resolved=0,unresolved=0;
  for(const intent of (intents??[])) {
    const {data:claimed}=await db.rpc("aviator_claim_bet_intent_recovery",{p_intent_id:intent.id});
    if(!claimed){unresolved++;continue;}
    try {
      const token=await decryptSession(intent.bridge_session_token_ciphertext,intent.bridge_session_token_iv);
      let operationId=intent.debit_bridge_operation_id as string|null;
      if(intent.status==="pending_debit") {
        let status:any;
        try {
          status=await bridgeCall("operation_status",s.game_api_key,token,{idempotency_key:"aviator:bet:"+intent.client_request_id});
        } catch(error:any) {
          if(error.status===404) {
            await db.from("aviator_bet_intents").update({status:"failed",error_code:"DEBIT_OPERATION_NOT_FOUND",updated_at:new Date().toISOString()}).eq("id",intent.id);
            resolved++;
            continue;
          }
          throw error;
        }
        if(status.operation?.status==="succeeded") operationId=status.operation.id;
        else if(status.operation?.status==="pending") {
          if(status.operation?.result?.code==="WALLET_OPERATION_REJECTED") {
            await db.from("aviator_bet_intents").update({status:"failed",error_code:"WALLET_OPERATION_REJECTED",updated_at:new Date().toISOString()}).eq("id",intent.id);
            resolved++;
            continue;
          }
          const {settings}=await loadGameSettings();
          if(settings.game_enabled!==true) throw new Error("GAME_PAUSED_PENDING_DEBIT");
          const debit=await bridgeCall("bet_debit",s.game_api_key,token,{
            amount:Number(intent.stake_bdt).toFixed(2),
            idempotency_key:"aviator:bet:"+intent.client_request_id,
            external_event_id:"aviator:bet:"+intent.client_request_id,
          });
          if(debit.status!=="succeeded"||!debit.operation_id) throw new Error("DEBIT_RETRY_NOT_CONFIRMED");
          operationId=debit.operation_id;
        } else throw new Error("DEBIT_STATUS_UNRESOLVED");
        await db.from("aviator_bet_intents").update({status:"debited",debit_bridge_operation_id:operationId,updated_at:new Date().toISOString()}).eq("id",intent.id);
      }
      if(intent.status==="debited"||intent.status==="pending_debit") {
        if(!operationId) throw new Error("DEBIT_OPERATION_ID_MISSING");
        const recordRpc=intent.slot_no===3?"aviator_record_debited_bet_slot3":"aviator_record_debited_bet";
        const recorded=await db.rpc(recordRpc,{
          p_round_id:intent.round_id,p_player_user_id:userId,p_slot_no:intent.slot_no,p_stake_bdt:Number(intent.stake_bdt),
          p_debit_operation_id:operationId,p_client_request_id:intent.client_request_id,p_bridge_session_id:intent.bridge_session_id,
          p_session_ciphertext:intent.bridge_session_token_ciphertext,p_session_iv:intent.bridge_session_token_iv,
        });
        if(recorded.error) {
          const {data:existing}=await db.from("aviator_bets").select("id").eq("player_user_id",userId).eq("client_request_id",intent.client_request_id).maybeSingle();
          if(existing) {
            await db.from("aviator_bet_intents").update({status:"recorded",updated_at:new Date().toISOString()}).eq("id",intent.id);
            resolved++;
            continue;
          }
          // A failed record RPC is not proof that the debit should be refunded.
          // Keep the confirmed debit intent retryable; the next recovery pass
          // retries the idempotent record operation instead of racing a refund.
          await db.from("aviator_bet_intents").update({status:"debited",error_code:recorded.error.message,updated_at:new Date().toISOString()}).eq("id",intent.id);
          unresolved++;
          continue;
        }
        await db.from("aviator_bet_intents").update({status:"recorded",debit_bridge_operation_id:operationId,updated_at:new Date().toISOString()}).eq("id",intent.id);
        if(recorded.data?.status==="lost"&&!recorded.data?.settlement_operation_id) {
          try { await settleCredit(recorded.data,token,s.game_api_key,0,"loss"); } catch { unresolved++; continue; }
        }
        resolved++;
        continue;
      }
      if(intent.status==="refund_pending") {
        if(!operationId) throw new Error("REFUND_OPERATION_ID_MISSING");
        const refund=await bridgeCall("refund",s.game_api_key,token,{
          amount:Number(intent.stake_bdt).toFixed(2),idempotency_key:"aviator:bet-recovery:"+intent.client_request_id,
          external_event_id:"aviator:bet-recovery:"+intent.client_request_id,related_operation_id:operationId,
        });
        if(refund.status!=="succeeded") throw new Error("BET_RECOVERY_REFUND_PENDING");
        await db.from("aviator_bet_intents").update({status:"refunded",updated_at:new Date().toISOString()}).eq("id",intent.id);
        resolved++;
      }
    } catch { unresolved++; }
    finally { await db.rpc("aviator_release_bet_intent_recovery",{p_intent_id:intent.id}); }
  }
  return {resolved,unresolved};
}

async function recoverCashoutSettlements(userId:string,s:Secrets) {
  const {data:bets,error}=await db.from("aviator_bets").select("*")
    .eq("player_user_id",userId).eq("status","cashed_out")
    .is("settlement_operation_id",null).order("cashed_out_at",{ascending:true}).limit(20);
  if(error) return {settled:0,unresolved:1};
  let settled=0,unresolved=0;
  for(const bet of (bets??[])) {
    try {
      if(!bet.debit_operation_id||!bet.bridge_session_token_ciphertext||!bet.bridge_session_token_iv)
        throw new Error("CASHOUT_SETTLEMENT_CONTEXT_MISSING");
      const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
      await settleCredit(bet,token,s.game_api_key,Number(bet.payout_bdt),"cashout");
      settled++;
    } catch { unresolved++; }
  }
  return {settled,unresolved};
}
async function settleCredit(bet:any,token:string,gameKey:string,amount:number,kind:"cashout"|"loss") {
  const idempotencyKey="aviator:"+kind+":"+bet.id;
  const data=await bridgeCall("settlement_credit",gameKey,token,{
    amount:amount.toFixed(2),
    idempotency_key:idempotencyKey,
    external_event_id:idempotencyKey,
    related_operation_id:bet.debit_operation_id,
  });
  // Only an explicitly succeeded Bridge operation with a durable operation ID
  // may finalize this bet. Pending/failed responses remain retryable.
  if(data?.status!=="succeeded"||typeof data?.operation_id!=="string"||!data.operation_id.trim())
    throw new Error("BET_SETTLEMENT_NOT_CONFIRMED");
  const {error}=await db.from("aviator_bets").update({
    settlement_operation_id:data.operation_id,
    settled_at:new Date().toISOString(),
    settlement_claimed_at:null,
  }).eq("id",bet.id);
  if(error) throw new Error("BET_SETTLEMENT_FINALIZE_FAILED");
  return data;
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return reply({error:"METHOD_NOT_ALLOWED"},405);
  // Trusted timestamp captured at Edge ingress, before parsing/auth/database/Bridge work.
  const requestReceivedAt=new Date().toISOString();
  if(!P2_URL||!P2_ANON||!SERVICE_KEY) return reply({error:"PLAYER_API_CONFIGURATION_UNAVAILABLE"},503);
  const body=await req.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body)) return reply({error:"INVALID_JSON"},400);
  const authorization=req.headers.get("Authorization")??"";
  const bearer=authorization.startsWith("Bearer ")?authorization.slice(7):"";
  const internal=bearer.length>0&&bearer===SERVICE_KEY;
  const action=String(body.action??"");

  if(action==="settle_auto_cashouts") {
    if(!internal) return reply({error:"INTERNAL_ONLY"},401);
    if(!validUuid(body.round_id)) return reply({error:"INVALID_ROUND_ID"},400);
    const {data:bets,error}=await db.from("aviator_bets")
      .select("*").eq("round_id",body.round_id).eq("status","cashed_out")
      .is("settlement_operation_id",null).limit(100);
    if(error) return reply({error:"AUTO_CASHOUT_LOOKUP_FAILED"},503);
    const s=await getSecrets(); let settled=0,failed=0;
    for(const bet of (bets??[])) {
      try {
        const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
        const result=await settleCredit(bet,token,s.game_api_key,Number(bet.payout_bdt),"cashout");
        if(result.status!=="succeeded") throw new Error("AUTO_CASHOUT_SETTLEMENT_PENDING");
        settled++;
      } catch { failed++; }
    }
    return reply({round_id:body.round_id,settled,failed});
  }

  if(action==="settle_crashed_round") {
    if(!internal) return reply({error:"INTERNAL_ONLY"},401);
    if(!validUuid(body.round_id)) return reply({error:"INVALID_ROUND_ID"},400);
    const {data:round,error:roundError}=await db.from("aviator_rounds").select("id,phase").eq("id",body.round_id).maybeSingle();
    if(roundError||!round||round.phase!=="crashed") return reply({error:"ROUND_NOT_CRASHED"},409);
    const {error:autoProcessError}=await db.rpc("aviator_process_auto_cashouts",{p_round_id:body.round_id});
    if(autoProcessError) return reply({error:"AUTO_CASHOUT_PROCESS_FAILED"},503);
    const {data:autoBets,error:autoLookupError}=await db.from("aviator_bets")
      .select("*").eq("round_id",body.round_id).eq("status","cashed_out")
      .is("settlement_operation_id",null).limit(100);
    if(autoLookupError) return reply({error:"AUTO_CASHOUT_LOOKUP_FAILED"},503);
    const s=await getSecrets(); let autoSettled=0,autoFailed=0;
    for(const bet of (autoBets??[])) {
      try {
        const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
        const result=await settleCredit(bet,token,s.game_api_key,Number(bet.payout_bdt),"cashout");
        if(result.status!=="succeeded") throw new Error("AUTO_CASHOUT_SETTLEMENT_PENDING");
        autoSettled++;
      } catch { autoFailed++; }
    }
    const {data:bets,error}=await db.rpc("aviator_claim_round_losses",{p_round_id:body.round_id});
    if(error) return reply({error:"LOSS_CLAIM_FAILED"},503);
    let settled=0,failed=0;
    for(const bet of (bets??[])) {
      try {
        const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
        const result=await settleCredit(bet,token,s.game_api_key,0,"loss");
        if(result.status!=="succeeded") throw new Error("LOSS_SETTLEMENT_PENDING");
        const {error:updateError}=await db.from("aviator_bets").update({status:"lost"}).eq("id",bet.id).eq("status","active");
        if(updateError) throw new Error("LOSS_STATUS_UPDATE_FAILED");
        settled++;
      } catch {
        await db.rpc("aviator_release_round_loss_claim",{p_bet_id:bet.id});
        failed++;
      }
    }
    return reply({round_id:body.round_id,claimed:(bets??[]).length,auto_settled:autoSettled,auto_failed:autoFailed,settled,failed});
  }

  if(internal) return reply({error:"UNKNOWN_INTERNAL_ACTION"},400);
  const playerToken=bearer;
  const user=await authenticatePlayer(playerToken);
  if(!user) return reply({error:"SIGN_IN_REQUIRED"},401);
  try {
    if(action==="public-round-bets") {
      const roundId=String(body.round_id??"");
      if(!validUuid(roundId)) return reply({error:"INVALID_ROUND_ID"},400);
      const {data:round,error:roundError}=await db.from("aviator_rounds").select("id,round_no,phase").eq("id",roundId).maybeSingle();
      if(roundError||!round) return reply({error:"ROUND_NOT_FOUND"},404);
      if(!["waiting","flying"].includes(round.phase)) return reply({round_id:round.id,round_no:round.round_no,phase:round.phase,bets:[],summary:{players:0,not_cashed_out:0,cashout_total:0,latest_players:[]}});
      const {data,error}=await db.from("aviator_bets").select("id,player_user_id,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at")
        .eq("round_id",roundId).in("status",["active","cashed_out"]).order("stake_bdt",{ascending:false}).order("created_at",{ascending:true}).limit(250);
      if(error) return reply({error:"PUBLIC_ROUND_BETS_UNAVAILABLE"},503);
      const rows=data??[];
      const playerIds=[...new Set(rows.map((bet:any)=>String(bet.player_user_id)))];
      const openPlayers=new Set(rows.filter((bet:any)=>bet.status==="active").map((bet:any)=>String(bet.player_user_id)));
      const cashoutTotal=rows.reduce((sum:number,bet:any)=>sum+(bet.status==="cashed_out"?Number(bet.payout_bdt||0):0),0);
      const avatarFiles=["av-1.png","av-2.png","av-3.png","av-4.png","av-5.png","av-6.png","av-7.png","av-8.png","av-9.png","av-10.png","av-11.png","av-12.png","av-13.png","av-14.png","av-15.png","av-16.png","av-17.png","av-18.png","av-19.png","av-20.png","av-21.png","av-22.png","av-23.png","av-24.png","av-25.png","av-26.png","av-27.png","av-28.png","av-30.png","av-33.png","av-34.png","av-35.png","av-36.png","av-37.png","av-38.png","av-39.png","av-40.png","av-41.png","av-42.png","av-43.png","av-44.png","av-45.png","av-46.png","av-47.png","av-48.png","av-49.png","av-50.png","av-51.png","av-52.png","av-53.png","av-54.png","av-55.png","av-56.png","av-57.png","av-58.png","av-59.png","av-60.png","av-61.png","av-62.png","av-63.png","av-64.png","av-65.png","av-66.png","av-67.png","av-68.png","av-69.png","av-70.png","av-71.png","av-72.png"];
      const avatarFor=(id:string)=>{let hash=0;for(let i=0;i<id.length;i++)hash=(hash*31+id.charCodeAt(i))>>>0;return avatarFiles[hash%avatarFiles.length];};
      const playerIndex=new Map(playerIds.map((id,index)=>[id,index+1]));
      const bets=rows.map((bet:any)=>({id:bet.id,player_label:"Player "+playerIndex.get(String(bet.player_user_id)),avatar:avatarFor(String(bet.player_user_id)),slot_no:bet.slot_no,stake_bdt:bet.stake_bdt,status:bet.status,cashout_multiplier:bet.cashout_multiplier,payout_bdt:bet.payout_bdt,created_at:bet.created_at}));
      const latestPlayers=[...rows].sort((a:any,b:any)=>Date.parse(b.created_at)-Date.parse(a.created_at))
        .reduce((list:any[],bet:any)=>{const id=String(bet.player_user_id);if(!list.some(x=>x.id===id)&&list.length<3)list.push({id,avatar:avatarFor(id)});return list;},[])
        .map((item:any)=>({avatar:item.avatar}));
      return reply({round_id:round.id,round_no:round.round_no,phase:round.phase,bets,summary:{players:playerIds.length,not_cashed_out:openPlayers.size,cashout_total:Number(cashoutTotal.toFixed(2)),latest_players:latestPlayers}});
    }
    if(action==="balance") {
      const response=await fetch(BALANCE_URL,{method:"POST",headers:{"Content-Type":"application/json","apikey":P1_ANON,"Authorization":"Bearer "+playerToken},body:"{}",cache:"no-store"});
      const data=await response.json().catch(()=>({error:"BALANCE_RESPONSE_INVALID"}));
      return reply(data,response.status);
    }
    if(action==="history") {
      const s=await getSecrets();
      const recovery=await recoverIntents(user.id,s);
      const settlementRecovery=await recoverCashoutSettlements(user.id,s);
      const {data,error}=await db.from("aviator_bets")
        .select("id,round_id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at,cashed_out_at,settled_at")
        .eq("player_user_id",user.id).order("created_at",{ascending:false}).limit(100);
      if(error) return reply({error:"BET_HISTORY_UNAVAILABLE"},503);
      return reply({bets:data??[],recovery_pending:recovery.unresolved>0||settlementRecovery.unresolved>0,settlements_recovered:settlementRecovery.settled});
    }
    if(action==="bet") {
      const roundId=body.round_id;
      const slotNo=Number(body.slot_no);
      const stake=Number(body.amount);
      const requestId=String(body.client_request_id??"");
      const autoTarget=body.auto_cashout_multiplier==null?null:Number(body.auto_cashout_multiplier);
      if(autoTarget!==null&&(!Number.isFinite(autoTarget)||autoTarget<1.01||autoTarget>1000000||!hasAtMostTwoDecimals(autoTarget)))
        return reply({error:"INVALID_AUTO_CASHOUT_TARGET"},400);
      if(!validUuid(roundId)||![1,2,3].includes(slotNo)||!validMoney(stake)||requestId.length<8||requestId.length>128)
        return reply({error:"INVALID_BET_INPUT"},400);

      // These independent reads used to run serially. Run them together so
      // settings, secrets, round eligibility and idempotency lookup do not add
      // avoidable network round-trips to the player's critical path.
      const [s,_settings,roundResult,intentResult]=await Promise.all([
        getSecrets(),
        loadGameSettings(),
        db.from("aviator_rounds").select("id,phase,betting_closes_at,config_snapshot").eq("id",roundId).maybeSingle(),
        db.from("aviator_bet_intents").select("*").eq("player_user_id",user.id).eq("client_request_id",requestId).maybeSingle(),
      ]);
      const {data:round,error:roundError}=roundResult;
      if(roundError||!round) return reply({error:"ROUND_NOT_FOUND"},404);

      // Existing reservations may finish safely after the countdown closes.
      // Only a brand-new request must pass the live betting window below.
      let {data:intent,error:intentError}=intentResult;
      if(intentError) return reply({error:"BET_INTENT_LOOKUP_FAILED"},503);
      if(intent?.status==="refunded"||intent?.status==="failed") return reply({error:"PREVIOUS_BET_REQUEST_TERMINAL",status:intent.status},409);
      if(intent?.status==="recorded") {
        const {data:existing}=await db.from("aviator_bets").select("id,round_no,slot_no,stake_bdt,status").eq("player_user_id",user.id).eq("client_request_id",requestId).maybeSingle();
        return reply({bet:existing,replayed:true});
      }
      if(!intent) {
        if(round.phase!=="waiting"||Date.now()>=Date.parse(round.betting_closes_at)) return reply({error:"BETTING_CLOSED"},409);
        const min=Number(round.config_snapshot?.min_bet_bdt??1),max=Number(round.config_snapshot?.max_bet_bdt??25000);
        if(stake<min||stake>max) return reply({error:"BET_OUT_OF_RANGE",min_bet_bdt:min,max_bet_bdt:max},422);
        const session=await bridgeCall("create_session",s.game_api_key,"",{},playerToken);
        const encrypted=await encryptSession(session.session_token);
        const reserveRpc=slotNo===3?"aviator_reserve_bet_intent_slot3":"aviator_reserve_bet_intent";
        const reserved=await db.rpc(reserveRpc,{
          p_client_request_id:requestId,p_player_user_id:user.id,p_round_id:roundId,p_slot_no:slotNo,p_stake_bdt:stake,
          p_bridge_session_id:session.session_id,p_session_ciphertext:encrypted.ciphertext,p_session_iv:encrypted.iv,
        });
        if(reserved.error||!reserved.data) {
          const message=reserved.error?.message??"BET_RESERVATION_FAILED";
          const status=message.includes("BETTING_CLOSED")?409:message.includes("SLOT_ALREADY_HAS_ACTIVE_BET")||message.includes("SLOT_RESERV")?409:503;
          return reply({error:message},status);
        }
        intent=reserved.data;
      }
      if(intent.round_id!==roundId||Number(intent.stake_bdt)!==stake||Number(intent.slot_no)!==slotNo)
        return reply({error:"CLIENT_REQUEST_ID_REUSED"},409);
      const {error:autoTargetError}=await db.rpc("aviator_set_bet_auto_cashout_intent",{
        p_player_user_id:user.id,p_client_request_id:requestId,p_auto_cashout_multiplier:autoTarget
      });
      if(autoTargetError) return reply({error:"AUTO_CASHOUT_TARGET_SAVE_FAILED"},503);
      const sessionToken=await decryptSession(intent.bridge_session_token_ciphertext,intent.bridge_session_token_iv);
      let debit:any;
      try {
        debit=await bridgeCall("bet_debit",s.game_api_key,sessionToken,{
          amount:stake.toFixed(2),
          idempotency_key:"aviator:bet:"+requestId,
          external_event_id:"aviator:bet:"+requestId,
        });
      } catch(error:any) {
        if(error.status>=400&&error.status<500&&![408,425,429].includes(error.status)) {
          await db.from("aviator_bet_intents").update({status:"failed",error_code:String(error.message||"BET_DEBIT_REJECTED"),updated_at:new Date().toISOString()}).eq("id",intent.id);
        }
        return reply({error:error.message||"BET_DEBIT_FAILED",details:error.details??null},error.status??503);
      }
      if(debit.status!=="succeeded"||!debit.operation_id) return reply({error:"BET_DEBIT_NOT_CONFIRMED"},503);
      // The intent is already durable as pending_debit. Record the confirmed,
      // idempotent Bridge debit directly; only persist debited state if the
      // record RPC fails and recovery needs the operation ID.
      const recordRpc=slotNo===3?"aviator_record_debited_bet_slot3":"aviator_record_debited_bet";
      let recorded=await db.rpc(recordRpc,{
        p_round_id:roundId,p_player_user_id:user.id,p_slot_no:slotNo,p_stake_bdt:stake,
        p_debit_operation_id:debit.operation_id,p_client_request_id:requestId,p_bridge_session_id:intent.bridge_session_id,
        p_session_ciphertext:intent.bridge_session_token_ciphertext,p_session_iv:intent.bridge_session_token_iv,
      });
      if(recorded.error) recorded=await db.rpc(recordRpc,{
        p_round_id:roundId,p_player_user_id:user.id,p_slot_no:slotNo,p_stake_bdt:stake,
        p_debit_operation_id:debit.operation_id,p_client_request_id:requestId,p_bridge_session_id:intent.bridge_session_id,
        p_session_ciphertext:intent.bridge_session_token_ciphertext,p_session_iv:intent.bridge_session_token_iv,
      });
      if(recorded.error) {
        await db.from("aviator_bet_intents").update({status:"debited",debit_bridge_operation_id:debit.operation_id,error_code:recorded.error.message,updated_at:new Date().toISOString()}).eq("id",intent.id);
        return reply({pending:true,request_id:requestId},202);
      }
      await db.from("aviator_bet_intents").update({status:"recorded",updated_at:new Date().toISOString()}).eq("id",intent.id);
      if(recorded.data?.status==="lost"&&!recorded.data?.settlement_operation_id) {
        try { await settleCredit(recorded.data,sessionToken,s.game_api_key,0,"loss"); } catch {}
      }
      return reply({bet:recorded.data,balance_refresh_required:true});
    }

    if(action==="cashout"||action==="cancel") {
      const betId=body.bet_id;
      if(!validUuid(betId)) return reply({error:"INVALID_BET_ID"},400);
      let bet=await loadBet(betId,user.id);
      if(bet.status==="refunded") return reply({error:"BET_ALREADY_TERMINAL"},409);
      if(action==="cancel") {
        if(bet.status!=="active") return reply({error:"BET_NOT_CANCELLABLE"},409);
        const {data:round}=await db.from("aviator_rounds").select("phase,betting_closes_at").eq("id",bet.round_id).maybeSingle();
        if(!round||round.phase!=="waiting"||Date.now()>=Date.parse(round.betting_closes_at)) return reply({error:"BETTING_ALREADY_CLOSED"},409);
        const s=await getSecrets();
        const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
        const refund=await bridgeCall("refund",s.game_api_key,token,{
          amount:Number(bet.stake_bdt).toFixed(2),idempotency_key:"aviator:cancel:"+bet.id,
          external_event_id:"aviator:cancel:"+bet.id,related_operation_id:bet.debit_operation_id,
        });
        const {error:updateError}=await db.from("aviator_bets").update({status:"refunded",settlement_operation_id:refund.operation_id,settled_at:new Date().toISOString()}).eq("id",bet.id).eq("status","active");
        if(updateError) return reply({error:"REFUND_FINALIZE_PENDING"},503);
        return reply({bet:{...bet,status:"refunded"},operation:refund});
      }

      if(bet.status==="active"||bet.status==="lost") {
        const {data:cashout,error:cashoutError}=await db.rpc("aviator_cashout_bet_v2",{
          p_bet_id:bet.id,p_player_user_id:user.id,p_server_received_at:requestReceivedAt
        });
        if(cashoutError) {
          bet=await loadBet(bet.id,user.id);
          if(bet.status!=="cashed_out"||bet.settlement_operation_id) return reply({error:cashoutError.message==="ROUND_ALREADY_CRASHED"?"ROUND_ALREADY_CRASHED":"CASHOUT_REJECTED"},409);
        } else bet=cashout;
      }
      if(bet.status!=="cashed_out") return reply({error:"BET_NOT_CASHED_OUT"},409);
      if(bet.settlement_operation_id) return reply({bet,replayed:true});
      // The cashout RPC timestamps the request using the database clock. Keep
      // secret retrieval and session decryption out of this critical section:
      // first lock and record the server-authoritative multiplier, then prepare
      // the Bridge settlement credentials.
      const s=await getSecrets();
      const token=await decryptSession(bet.bridge_session_token_ciphertext,bet.bridge_session_token_iv);
      const settlement=await settleCredit(bet,token,s.game_api_key,Number(bet.payout_bdt),"cashout");
      return reply({bet:{...bet,settlement_operation_id:settlement.operation_id},operation:settlement});
    }
    return reply({error:"UNKNOWN_ACTION"},400);
  } catch(error:any) {
    return reply({error:error?.message||"PLAYER_API_FAILED"},error?.status??500);
  }
});