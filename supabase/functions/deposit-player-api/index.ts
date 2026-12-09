import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization");if(!h?.startsWith("Bearer "))return reply({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!key)return reply({error:"Server configuration unavailable"},500);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await auth.auth.getUser(h.slice(7));
 if(error||!user)return reply({error:"Invalid session"},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json();
  if(b.action==="config"){
   const [{data:methods,error:me},{data:settings,error:se}]=await Promise.all([
    db.from("deposit_payment_methods").select("id,code,name,instructions,receiver_number,required_fields,min_amount,max_amount,bonus_enabled,bonus_percent,bonus_max_amount,logo_url,logo_path").eq("is_active",true).is("archived_at",null).order("sort_order"),
    db.from("deposit_control_settings").select("turnover_multiplier_with_bonus,turnover_multiplier_without_bonus,loss_balance_threshold").eq("id",true).single()
   ]);
   if(me||se)throw new Error("Deposit configuration unavailable");
   return reply({methods:methods??[],settings});
  }
  if(b.action==="check_reference"){
   const methodCode=String(b.method_code??"");
   const reference=String(b.payment_reference??"").trim().toUpperCase();
   if(!/^[A-Z0-9]{6,120}$/.test(reference))return reply({error:"Enter a valid Transaction ID."},400);
   const {data:method,error:methodError}=await db.from("deposit_payment_methods").select("id").eq("code",methodCode).eq("is_active",true).is("archived_at",null).maybeSingle();
   if(methodError||!method)return reply({error:"Payment method unavailable."},400);
   const {data:existing,error:lookupError}=await db.from("deposit_requests").select("id").eq("method_id",method.id).eq("payment_reference",reference).limit(1).maybeSingle();
   if(lookupError)throw new Error("Could not check Transaction ID.");
   return reply({duplicate:!!existing});
  }
  if(b.action==="create"){
   const {data,error}=await db.rpc("deposit_create_request",{p_user_id:user.id,p_method_code:String(b.method_code??""),p_amount:Number(b.amount),p_payment_reference:String(b.payment_reference??""),p_sender_account:typeof b.sender_account==="string"?b.sender_account:null,p_accept_bonus:b.accept_bonus===true,p_idempotency_key:String(b.idempotency_key??"")});
   if(error){if(error.code==="23505")return reply({error:"This Transaction ID already submitted",duplicate:true},409);throw error;}return reply(data,201);
  }
  if(b.action==="history"){
   const [{data:deposits,error:de},{data:wallet,error:we},{data:turnovers,error:te}]=await Promise.all([
    db.from("deposit_requests").select("id,transaction_code,method_name_snapshot,amount,bonus_amount_snapshot,payment_reference,status,rejection_reason,created_at,reviewed_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
    db.from("wallet_accounts").select("balance").eq("user_id",user.id).maybeSingle(),
    db.from("deposit_turnovers").select("id,deposit_id,deposit_amount,bonus_amount,required_amount,completed_amount,remaining_amount,status,created_at,activated_at,completed_at,cleared_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50)
   ]);
   if(de||we||te)throw new Error("Wallet history unavailable");
   const turnoverByDeposit=new Map((turnovers??[]).filter(t=>t.deposit_id).map(t=>[t.deposit_id,t]));
   const depositsWithTurnover=(deposits??[]).map(deposit=>({...deposit,turnover:turnoverByDeposit.get(deposit.id)??null}));
   return reply({deposits:depositsWithTurnover,balance:wallet?.balance??0,turnovers:turnovers??[]});
  }
  if(b.action==="withdrawal_check"){
   const {data,error}=await db.rpc("deposit_withdrawal_lock_status",{p_user_id:user.id});
   if(error)throw error;return reply(data);
  }
  return reply({error:"Unknown action"},400);
 }catch(e){
  const message=e instanceof Error?e.message:"Request failed";
  const code=typeof e==="object"&&e!==null&&"code" in e?String((e as {code:unknown}).code):"";
  if(code==="23505")return reply({error:"This Transaction ID already submitted",duplicate:true},409);
  console.error("deposit-player-api:",message);return reply({error:message},400);
 }
});