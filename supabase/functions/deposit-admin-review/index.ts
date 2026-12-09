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
 const {data:role,error:roleError}=await db.from("deposit_admin_roles").select("user_id").eq("user_id",user.id).eq("role","main_admin").eq("is_active",true).maybeSingle();
 if(roleError||!role)return reply({error:"Deposit Main Admin access required"},403);
 try{
  const b=await req.json();
  if(b.action==="list"){
   const {data,error}=await db.rpc("deposit_admin_list_requests",{
    p_admin_id:user.id,
    p_status:b.search&&String(b.search).trim()?"all":(["pending","approved","rejected","all"].includes(b.status)?b.status:"pending"),
    p_search:b.search==null?null:String(b.search).trim()
   });
   if(error)throw error;
   const result=data??{requests:[],stats:{pending:0,approved_today:0,rejected_today:0,pending_amount:0}};
   const ids=(result.requests??[]).map((r:Record<string,unknown>)=>String(r.id));
   if(ids.length){
    const {data:turnovers,error:turnoverError}=await db.from("deposit_turnovers").select("deposit_id,required_amount,completed_amount,remaining_amount,status").in("deposit_id",ids);
    if(turnoverError)throw turnoverError;
    const byDeposit=new Map((turnovers??[]).map((t:Record<string,unknown>)=>[String(t.deposit_id),t]));
    result.requests=result.requests.map((r:Record<string,unknown>)=>({...r,turnover:byDeposit.get(String(r.id))??null}));
   }
   return reply(result);
  }
  if(b.action==="review"){
   const {data,error}=await db.rpc("deposit_review_request",{p_admin_id:user.id,p_deposit_id:b.deposit_id,p_decision:b.decision,p_reason:b.reason??null});
   if(error)throw error;return reply(data);
  }
  return reply({error:"Unknown action"},400);
 }catch(e){
  const message=e instanceof Error?e.message:"Deposit review failed";
  console.error("deposit-admin-review failed:",message);return reply({error:message},400);
 }
});