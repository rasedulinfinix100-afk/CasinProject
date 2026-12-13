import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P2_URL = Deno.env.get("SUPABASE_URL") ?? "";
const P2_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BRIDGE_URL = P2_URL + "/functions/v1/universal-gaming-bridge";
const BALANCE_URL = P1_URL + "/functions/v1/game-wallet-player-balance";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-p1-apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:cors});
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const hex = (bytes: Uint8Array) => Array.from(bytes, x => x.toString(16).padStart(2,"0")).join("");
const hexBytes = (value: string) => Uint8Array.from(value.match(/.{2}/g) ?? [], x => parseInt(x,16));
const validUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const validMoney = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v>0 && v<=100000 && Math.round(v*100)===v*100;
const db = createClient(P2_URL,SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
type Secrets = {game_api_key:string;session_encryption_key:string};
let secretCache: Secrets|null = null;

async function getSecrets(): Promise<Secrets> {
  if(secretCache) return secretCache;
  const {data,error}=await db.rpc("jackpot_a_runtime_secrets");
  if(error || !data?.game_api_key || !data?.session_encryption_key) throw new Error("JACKPOT_A_RUNTIME_SECRET_UNAVAILABLE");
  secretCache={game_api_key:String(data.game_api_key),session_encryption_key:String(data.session_encryption_key)};
  return secretCache;
}

async function encryptionKey() {
  const secrets=await getSecrets();
  if(!/^[a-f0-9]{64}$/i.test(secrets.session_encryption_key)) throw new Error("JACKPOT_A_SESSION_KEY_INVALID");
  return crypto.subtle.importKey("raw",hexBytes(secrets.session_encryption_key),{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function encryptToken(token:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},await encryptionKey(),encoder.encode(token));
  return {ciphertext:b64(new Uint8Array(encrypted)),iv:b64(iv)};
}
async function decryptToken(ciphertext:string,ivText:string) {
  const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(ivText)},await encryptionKey(),unb64(ciphertext));
  return decoder.decode(clear);
}
async function authenticatePlayer(token:string,p1Anon:string) {
  if(!token || token.length<40 || token.length>8192) return null;
  const auth=createClient(P1_URL,p1Anon,{auth:{persistSession:false,autoRefreshToken:false}});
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
async function loadGame() {
  const {data,error}=await db.from("bridge_games").select("id,status,config").eq("game_key","jackpot_a").single();
  if(error||!data) throw new Error("JACKPOT_A_REGISTRATION_UNAVAILABLE");
  const settings=data.config?.jackpot_a??{};
  return {gameId:data.id,registrationStatus:data.status,settings};
}
async function playerSession(token:string,gameKey:string) {
  return bridgeCall("create_session",gameKey,"",{ttl_seconds:43200},token);
}
async function closeSession(gameKey:string,token:string) {
  try { await bridgeCall("close_session",gameKey,token,{}); } catch { /* TTL remains the bounded fallback. */ }
}
async function profileBalance(token:string,p1Anon:string) {
  const response=await fetch(BALANCE_URL,{method:"POST",headers:{"Content-Type":"application/json",apikey:p1Anon,Authorization:"Bearer "+token},body:"{}",cache:"no-store"});
  const data=await response.json().catch(()=>({error:"BALANCE_RESPONSE_INVALID"}));
  if(!response.ok) throw Object.assign(new Error(String(data?.error??"WALLET_BALANCE_UNAVAILABLE")),{status:response.status});
  return data;
}
function publicSpin(row:any) {
  return {
    id:row.id,client_request_id:row.client_request_id,stake_bdt:Number(row.stake_bdt),
    base_bet_bdt:Number(row.base_bet_bdt),segment_index:Number(row.segment_index),
    prize_bdt:Number(row.prize_bdt),payout_bdt:Number(row.payout_bdt),status:row.status,
    server_seed_hash:row.server_seed_hash,server_seed:row.status==="settled"?row.server_seed:null,
    selected_segments:Array.isArray(row.config_snapshot?.selected_segments)?row.config_snapshot.selected_segments:[],
    nonce:Number(row.nonce),config_snapshot:row.config_snapshot,created_at:row.created_at,settled_at:row.settled_at,
  };
}
async function pickSegment(seed:string,spinId:string,nonce:number,segments:any[]) {
  const key=await crypto.subtle.importKey("raw",hexBytes(seed),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const limit=Math.floor(4294967296/10000)*10000;
  let draw=0;
  for(let counter=0;counter<32;counter++) {
    const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode("jackpot-a|"+spinId+"|"+nonce+"|"+counter)));
    const value=new DataView(signature.buffer,signature.byteOffset,signature.byteLength).getUint32(0,false);
    if(value<limit){draw=value%10000;break;}
    if(counter===31) throw new Error("SECURE_RANDOM_REJECTION_LIMIT");
  }
  let cumulative=0;
  for(const segment of segments) {
    cumulative+=Number(segment.probability_bps);
    if(draw<cumulative) return {segment,draw};
  }
  throw new Error("INVALID_PUBLISHED_ODDS");
}
async function failSpinBeforeDebit(row:any,gameKey:string,token:string,cause:any) {
  const {error}=await db.from("jackpot_a_spins").update({
    status:"failed",
    bridge_session_token_ciphertext:null,
    bridge_session_token_iv:null,
  }).eq("id",row.id).in("status",["pending_debit"]);
  if(error) throw Object.assign(new Error("SPIN_FAILURE_RECORD_PENDING"),{status:503,pending:true});
  await closeSession(gameKey,token);
  throw Object.assign(new Error(String(cause?.message??"BET_DEBIT_REJECTED")),{status:cause?.status??422,pending:false});
}

async function reconcileSpin(row:any,gameKey:string) {
  if(row.status==="settled" || row.status==="failed") return row;
  if(!row.bridge_session_token_ciphertext||!row.bridge_session_token_iv) throw new Error("SPIN_RECOVERY_CREDENTIALS_MISSING");
  const token=await decryptToken(row.bridge_session_token_ciphertext,row.bridge_session_token_iv);
  let debitId=row.debit_operation_id as string|null;
  if(!debitId) {
    try {
      const status=await bridgeCall("operation_status",gameKey,token,{idempotency_key:"jackpot_a:bet:"+row.id});
      if(status.operation?.status==="succeeded") debitId=status.operation.id;
      else if(status.operation?.status==="pending") {
        try {
          const debit=await bridgeCall("bet_debit",gameKey,token,{amount:Number(row.stake_bdt).toFixed(2),idempotency_key:"jackpot_a:bet:"+row.id,external_event_id:"jackpot_a:bet:"+row.id});
          if(debit.status!=="succeeded"||!debit.operation_id) throw new Error("BET_DEBIT_NOT_CONFIRMED");
          debitId=debit.operation_id;
        } catch(debitError:any) {
          if(debitError.status>=400&&debitError.status<500&&debitError.status!==429) await failSpinBeforeDebit(row,gameKey,token,debitError);
          throw debitError;
        }
      } else if(status.operation?.status==="failed") {
        await failSpinBeforeDebit(row,gameKey,token,Object.assign(new Error("BET_DEBIT_REJECTED"),{status:422}));
      } else throw new Error("BET_DEBIT_UNRESOLVED");
    } catch(error:any) {
      if(error.status===404) {
        try {
          const debit=await bridgeCall("bet_debit",gameKey,token,{amount:Number(row.stake_bdt).toFixed(2),idempotency_key:"jackpot_a:bet:"+row.id,external_event_id:"jackpot_a:bet:"+row.id});
          if(debit.status!=="succeeded"||!debit.operation_id) throw new Error("BET_DEBIT_NOT_CONFIRMED");
          debitId=debit.operation_id;
        } catch(debitError:any) {
          if(debitError.status>=400&&debitError.status<500&&debitError.status!==429) await failSpinBeforeDebit(row,gameKey,token,debitError);
          throw debitError;
        }
      } else throw error;
    }
    const {error}=await db.from("jackpot_a_spins").update({status:"debited",debit_operation_id:debitId}).eq("id",row.id);
    if(error) throw new Error("SPIN_DEBIT_RECORD_FAILED");
    row.debit_operation_id=debitId; row.status="debited";
  }
  if(row.segment_index===null || row.segment_index===undefined) {
    const snapshot=row.config_snapshot;
    const picked=await pickSegment(row.server_seed,row.id,Number(row.nonce),snapshot.segments);
    const prize=Number(picked.segment.prize_bdt);
    const winningSelection=Array.isArray(snapshot.selected_segments)
      ? snapshot.selected_segments.find((item:any)=>Number(item.segment_index)===Number(picked.segment.index))
      : null;
    const payout=winningSelection
      ? Number((Number(winningSelection.amount)*prize/Number(row.base_bet_bdt)).toFixed(2))
      : 0;
    const {data,error}=await db.from("jackpot_a_spins").update({
      segment_index:Number(picked.segment.index),prize_bdt:prize,payout_bdt:payout,status:"settlement_pending",
    }).eq("id",row.id).select("*").single();
    if(error||!data) throw new Error("SPIN_RESULT_PERSIST_FAILED");
    row=data;
  }
  let settlement:any;
  try {
    settlement=await bridgeCall("operation_status",gameKey,token,{idempotency_key:"jackpot_a:settlement:"+row.id});
    if(settlement.operation?.status!=="succeeded") throw new Error("SETTLEMENT_RETRY_REQUIRED");
    settlement={status:"succeeded",operation_id:settlement.operation.id,result:settlement.operation.result};
  } catch(error:any) {
    if(error.status!==404 && error.message!=="SETTLEMENT_RETRY_REQUIRED") throw error;
    settlement=await bridgeCall("settlement_credit",gameKey,token,{
      amount:Number(row.payout_bdt).toFixed(2),
      idempotency_key:"jackpot_a:settlement:"+row.id,
      external_event_id:"jackpot_a:settlement:"+row.id,
      related_operation_id:debitId,
    });
  }
  if(settlement.status!=="succeeded"||!settlement.operation_id) throw new Error("SPIN_SETTLEMENT_NOT_CONFIRMED");
  const {data:finalRow,error:finalError}=await db.from("jackpot_a_spins").update({
    status:"settled",settlement_operation_id:settlement.operation_id,settled_at:new Date().toISOString(),
    bridge_session_token_ciphertext:null,bridge_session_token_iv:null,
  }).eq("id",row.id).select("*").single();
  if(finalError||!finalRow) throw new Error("SPIN_FINALIZE_FAILED");
  await closeSession(gameKey,token);
  return {row:finalRow,balance_after:settlement.result?.balance_after??null};
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST") return reply({error:"METHOD_NOT_ALLOWED"},405);
  if(!P2_URL||!P2_ANON||!SERVICE_KEY) return reply({error:"FUNCTION_CONFIGURATION_UNAVAILABLE"},503);
  const auth=req.headers.get("Authorization")??"";
  const token=auth.startsWith("Bearer ")?auth.slice(7):"";
  const body=await req.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body)) return reply({error:"INVALID_JSON"},400);
  const p1Anon=req.headers.get("x-p1-apikey")??"";
  if(p1Anon.length<20||p1Anon.length>512) return reply({error:"PROJECT1_PUBLIC_KEY_REQUIRED"},400);
  const user=await authenticatePlayer(token,p1Anon);
  if(!user) return reply({error:"SIGN_IN_REQUIRED"},401);
  const action=String(body.action??"");
  try {
    if(action==="balance") return reply(await profileBalance(token,p1Anon));
    const game=await loadGame();
    const settings=game.settings;
    if(action==="config") return reply({registration_status:game.registrationStatus,settings:{
      game_enabled:settings.game_enabled===true,maintenance_mode:settings.maintenance_mode===true,
      emergency_stop:settings.emergency_stop===true,base_bet_bdt:Number(settings.base_bet_bdt??100),
      min_bet_bdt:Number(settings.min_bet_bdt??1),max_bet_bdt:Number(settings.max_bet_bdt??10000),
      maximum_payout_bdt:Number(settings.maximum_payout_bdt??1000000),spin_duration_ms:Number(settings.spin_duration_ms??7200),
      rtp_percent:Number(settings.rtp_percent??95),house_edge_percent:Number(settings.house_edge_percent??5),
      revision:Number(settings.revision??0),segments:Array.isArray(settings.segments)?settings.segments:[],
    }});
    if(action==="history") {
      const {data,error}=await db.from("jackpot_a_spins").select("*").eq("player_user_id",user.id)
        .order("created_at",{ascending:false}).limit(50);
      if(error) return reply({error:"SPIN_HISTORY_UNAVAILABLE"},503);
      return reply({spins:(data??[]).map(publicSpin)});
    }
    if(action==="spin_status") {
      const requestId=String(body.client_request_id??"");
      if(requestId.length<8||requestId.length>128) return reply({error:"INVALID_REQUEST_ID"},400);
      const {data,error}=await db.from("jackpot_a_spins").select("*").eq("player_user_id",user.id).eq("client_request_id",requestId).maybeSingle();
      if(error||!data) return reply({error:"SPIN_NOT_FOUND"},404);
      if(data.status!=="settled"&&data.status!=="failed") {
        const secrets=await getSecrets();
        const recovered=await reconcileSpin(data,secrets.game_api_key);
        const balance=await profileBalance(token,p1Anon);
        return reply({spin:publicSpin(recovered.row??recovered),balance_after:recovered.balance_after??balance.balance});
      }
      return reply({spin:publicSpin(data)});
    }
    if(action!=="spin") return reply({error:"UNKNOWN_ACTION"},400);
    if(game.registrationStatus!=="active"||settings.game_enabled!==true||settings.maintenance_mode===true||settings.emergency_stop===true)
      return reply({error:"GAME_NOT_AVAILABLE"},423);
    const requestId=String(body.client_request_id??"");
    const rawSelections=body.selections;
    if(requestId.length<8||requestId.length>128||!Array.isArray(rawSelections)||rawSelections.length<1||rawSelections.length>11)
      return reply({error:"INVALID_SPIN_INPUT"},400);
    const segments=Array.isArray(settings.segments)?settings.segments:[];
    if(segments.length!==21||segments.reduce((sum:any,s:any)=>sum+Number(s.probability_bps),0)!==10000)
      return reply({error:"PUBLISHED_ODDS_UNAVAILABLE"},503);
    const seen=new Set<number>();
    const selections:any[]=[];
    for(const item of rawSelections) {
      const index=Number(item?.segment_index);
      const amount=Number(item?.amount);
      const segment=segments.find((s:any)=>Number(s.index)===index);
      if(!Number.isInteger(index)||seen.has(index)||!segment||Number(segment.prize_bdt)<=0||!validMoney(amount))
        return reply({error:"INVALID_SELECTED_ROW_OR_BET"},422);
      const rowMin=Number(segment.min_bet_bdt??settings.min_bet_bdt);
      const rowMax=Number(segment.max_bet_bdt??settings.max_bet_bdt);
      if(amount<rowMin||amount>rowMax)
        return reply({error:"ROW_BET_OUT_OF_RANGE",segment_index:index,min_bet_bdt:rowMin,max_bet_bdt:rowMax},422);
      seen.add(index);
      selections.push({segment_index:index,amount:Number(amount.toFixed(2)),prize_bdt:Number(segment.prize_bdt)});
    }
    selections.sort((a,b)=>a.segment_index-b.segment_index);
    const totalStake=Number(selections.reduce((sum,item)=>sum+item.amount,0).toFixed(2));
    if(!Number.isFinite(totalStake)||totalStake<=0) return reply({error:"INVALID_TOTAL_STAKE"},422);
    const {data:existing,error:existingError}=await db.from("jackpot_a_spins").select("*")
      .eq("player_user_id",user.id).eq("client_request_id",requestId).maybeSingle();
    if(existingError) return reply({error:"SPIN_REQUEST_LOOKUP_FAILED"},503);
    let row=existing;
    const secrets=await getSecrets();
    if(!row) {
      const seed=hex(crypto.getRandomValues(new Uint8Array(32)));
      const seedHash=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(seed))));
      const session=await playerSession(token,secrets.game_api_key);
      const encrypted=await encryptToken(session.session_token);
      const snapshot={base_bet_bdt:Number(settings.base_bet_bdt),maximum_payout_bdt:Number(settings.maximum_payout_bdt),segments,selected_segments:selections,rtp_percent:Number(settings.rtp_percent),house_edge_percent:Number(settings.house_edge_percent),revision:Number(settings.revision)};
      const {data:created,error:createError}=await db.from("jackpot_a_spins").insert({
        player_user_id:user.id,client_request_id:requestId,stake_bdt:totalStake,base_bet_bdt:Number(settings.base_bet_bdt),
        config_snapshot:snapshot,server_seed:seed,server_seed_hash:seedHash,nonce:0,
        bridge_session_id:session.session_id,bridge_session_token_ciphertext:encrypted.ciphertext,bridge_session_token_iv:encrypted.iv,
        status:"pending_debit",
      }).select("*").single();
      if(createError||!created) {
        await closeSession(secrets.game_api_key,session.session_token);
        if(createError?.code==="23505") {
          const {data:retry}=await db.from("jackpot_a_spins").select("*").eq("player_user_id",user.id).eq("client_request_id",requestId).maybeSingle();
          if(retry) row=retry;
          else {
            const {data:pending}=await db.from("jackpot_a_spins").select("client_request_id").eq("player_user_id",user.id).in("status",["pending_debit","debited","settlement_pending"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
            return reply({error:"ANOTHER_SPIN_IS_BEING_RECONCILED",pending:Boolean(pending),pending_request_id:pending?.client_request_id??null},409);
          }
        } else return reply({error:"SPIN_RESERVATION_FAILED",pending:false},503);
      } else row=created;
    } else {
      const prior=Array.isArray(row.config_snapshot?.selected_segments)?row.config_snapshot.selected_segments:[];
      const same=JSON.stringify(prior.map((x:any)=>({segment_index:Number(x.segment_index),amount:Number(x.amount)})).sort((a:any,b:any)=>a.segment_index-b.segment_index))===
        JSON.stringify(selections.map((x:any)=>({segment_index:x.segment_index,amount:x.amount})));
      if(!same) return reply({error:"CLIENT_REQUEST_ID_REUSED"},409);
    }
    const processed=await reconcileSpin(row,secrets.game_api_key);
    const balance=await profileBalance(token);
    return reply({spin:publicSpin(processed.row),balance_after:processed.balance_after??balance.balance});
  } catch(error:any) {
    const pending=error?.pending===false?false:(error?.pending===true?true:(Number(error?.status??503)>=500));
    return reply({error:String(error?.message??"JACKPOT_A_REQUEST_FAILED"),pending},error?.status??503);
  }
});
