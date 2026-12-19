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
  if(b.action==="create"){
   const rewardSecret=Deno.env.get("REWARD_ENGINE_SHARED_SECRET")??"";
   if(rewardSecret.length<32)return reply({error:"Reward turnover verification is unavailable. Please retry shortly."},503);
   const verify=await fetch("https://tvmzoquucfxtqddmftid.supabase.co/functions/v1/reward-engine-api",{method:"POST",headers:{"Content-Type":"application/json","x-reward-engine-secret":rewardSecret},body:JSON.stringify({action:"sync_player_withdrawal_lock",player_user_id:user.id}),signal:AbortSignal.timeout(15000)});
   if(!verify.ok)return reply({error:"Reward turnover verification is unavailable. Please retry shortly."},503);
   const {data,error}=await db.rpc("withdrawal_create_request",{p_user_id:user.id,p_method:String(b.method??""),p_account:String(b.account??""),p_account_name:String(b.account_name??""),p_amount:Number(b.amount),p_idempotency_key:String(b.idempotency_key??"")});
   if(error)throw error;return reply(data,201);
  }
  if(b.action==="turnover_details"){
   const {data,error}=await db.rpc("withdrawal_player_turnover_details",{p_user_id:user.id});
   if(error)throw error;return reply(data);
  }
  if(b.action==="history"){
   const {data,error}=await db.rpc("withdrawal_player_history",{p_user_id:user.id});
   if(error)throw error;return reply(data);
  }
  if(b.action==="config"){
   const {data,error}=await db.rpc("withdrawal_get_config",{p_user_id:user.id});
   if(error)throw error;
   const {data:logos,error:logoError}=await db.from("withdrawal_method_settings").select("method_code,logo_url,logo_path");
   if(logoError)throw logoError;
   const logoMap=new Map((logos??[]).map((m:any)=>[m.method_code,m]));
   return reply({...data,methods:(data.methods??[]).map((m:any)=>({...m,...(logoMap.get(m.method_code||m.code)||{})}))});
  }
  if(b.action==="admin_list"){
   const {data,error}=await db.rpc("withdrawal_admin_list",{
    p_admin_id:user.id,
    p_status:b.search&&String(b.search).trim()?"all":(["pending","approved","paid_out","rejected","all"].includes(b.status)?b.status:"pending"),
    p_search:b.search==null?null:String(b.search).trim()
   });
   if(error)throw error;
   const {data:logos,error:logoError}=await db.from("withdrawal_method_settings").select("method_code,logo_url,logo_path");
   if(logoError)throw logoError;
   const logoMap=new Map((logos??[]).map((m:any)=>[m.method_code,m]));
   return reply({...data,methods:(data.methods??[]).map((m:any)=>({...m,...(logoMap.get(m.method_code)||{})}))});
  }
  if(b.action==="admin_save_logo"){
   const {data,error}=await db.rpc("withdrawal_admin_save_method_logo",{p_admin_id:user.id,p_method_code:String(b.method_code??""),p_logo_url:typeof b.logo_url==="string"?b.logo_url:null,p_logo_path:typeof b.logo_path==="string"?(b.logo_path.trim().startsWith("public/")?"/"+b.logo_path.trim().slice(7):b.logo_path):null});
   if(error)throw error;return reply({method:data});
  }
  if(b.action==="admin_review"){
   if(String(b.decision??"")==="approve"){
    const {data:request,error:lookupError}=await db.from("withdrawal_requests").select("user_id").eq("id",String(b.withdrawal_id??"")).maybeSingle();
    if(lookupError)throw lookupError;
    if(!request)return reply({error:"Withdrawal request not found"},404);
    const rewardSecret=Deno.env.get("REWARD_ENGINE_SHARED_SECRET")??"";
    if(rewardSecret.length<32)return reply({error:"Reward turnover verification is unavailable. Please retry shortly."},503);
    const verify=await fetch("https://tvmzoquucfxtqddmftid.supabase.co/functions/v1/reward-engine-api",{method:"POST",headers:{"Content-Type":"application/json","x-reward-engine-secret":rewardSecret},body:JSON.stringify({action:"sync_player_withdrawal_lock",player_user_id:request.user_id}),signal:AbortSignal.timeout(15000)});
    if(!verify.ok)return reply({error:"Reward turnover verification is unavailable. Approval was not completed."},503);
   }
   const {data,error}=await db.rpc("withdrawal_review_request",{p_admin_id:user.id,p_withdrawal_id:String(b.withdrawal_id??""),p_decision:String(b.decision??""),p_reason:b.reason==null?null:String(b.reason),p_admin_note:b.admin_note==null?null:String(b.admin_note)});
   if(error)throw error;return reply(data);
  }
  if(b.action==="admin_save_policy"){
   const {data,error}=await db.rpc("withdrawal_admin_save_policy",{p_admin_id:user.id,p_enabled:Boolean(b.enabled),p_disabled_reason:b.disabled_reason==null?null:String(b.disabled_reason),p_min_amount:Number(b.min_amount),p_max_amount:Number(b.max_amount),p_methods:Array.isArray(b.methods)?b.methods:[]});
   if(error)throw error;return reply(data);
  }
  if(b.action==="admin_block_user"){
   const {data,error}=await db.rpc("withdrawal_admin_set_user_block",{p_admin_id:user.id,p_user_id:String(b.user_id??""),p_blocked:Boolean(b.blocked),p_reason:String(b.reason??"")});
   if(error)throw error;return reply(data);
  }
  if(b.action==="admin_paid_out"){
   const {data,error}=await db.rpc("withdrawal_admin_mark_paid_out",{p_admin_id:user.id,p_withdrawal_id:String(b.withdrawal_id??""),p_admin_note:b.admin_note==null?null:String(b.admin_note)});
   if(error)throw error;return reply(data);
  }
  return reply({error:"Unknown action"},400);
 }catch(e){
  const message=e instanceof Error?e.message:"Withdrawal request failed";
  console.error("withdrawal-api:",message);
  const status=/permission|required|locked|turnover|blocked|disabled|unavailable/i.test(message)?403:400;
  return reply({error:message},status);
 }
});