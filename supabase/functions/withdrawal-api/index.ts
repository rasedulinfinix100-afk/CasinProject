import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={ "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods":"POST, OPTIONS", "Content-Type":"application/json" };
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="POST") return reply({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization");
 if(!h?.startsWith("Bearer ")) return reply({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!key) return reply({error:"Server configuration unavailable"},500);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await auth.auth.getUser(h.slice(7));
 if(error||!user) return reply({error:"Invalid session"},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json();
  if(b.action==="create"){
   const {data,error}=await db.rpc("withdrawal_create_request",{p_user_id:user.id,p_method:String(b.method??""),p_account:String(b.account??""),p_account_name:String(b.account_name??""),p_amount:Number(b.amount),p_idempotency_key:String(b.idempotency_key??"")});
   if(error) throw error;
   return reply(data,201);
  }
  if(b.action==="history"){
   const {data,error}=await db.rpc("withdrawal_player_history",{p_user_id:user.id});
   if(error) throw error;
   return reply(data);
  }
  if(b.action==="admin_list"){
   const {data,error}=await db.rpc("withdrawal_admin_list",{p_admin_id:user.id,p_status:["pending","approved","rejected","all"].includes(b.status)?b.status:"pending"});
   if(error) throw error;
   return reply(data);
  }
  if(b.action==="admin_review"){
   const {data,error}=await db.rpc("withdrawal_review_request",{p_admin_id:user.id,p_withdrawal_id:String(b.withdrawal_id??""),p_decision:String(b.decision??""),p_reason:b.reason==null?null:String(b.reason),p_admin_note:b.admin_note==null?null:String(b.admin_note)});
   if(error) throw error;
   return reply(data);
  }
  return reply({error:"Unknown action"},400);
 }catch(e){
  const message=e instanceof Error?e.message:"Withdrawal request failed";
  console.error("withdrawal-api:",message);
  const status=/permission|required|locked|turnover/i.test(message)?403:400;
  return reply({error:message},status);
 }
});