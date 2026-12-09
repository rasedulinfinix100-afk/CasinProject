import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization");if(!h?.startsWith("Bearer "))return reply({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply({error:"Server configuration unavailable"},500);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await auth.auth.getUser(h.slice(7));
 if(authError||!user)return reply({error:"Invalid session"},401);
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const body=await req.json().catch(()=>({}));
  if(body.action!=="history")return reply({error:"Unknown action"},400);
  const [{data:deposits,error:depositError},{data:withdrawals,error:withdrawalError},{data:turnovers,error:turnoverError}]=await Promise.all([
   db.from("deposit_requests").select("id,transaction_code,method_code_snapshot,method_name_snapshot,amount,bonus_amount_snapshot,payment_reference,status,rejection_reason,created_at,reviewed_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100),
   db.from("withdrawal_requests").select("id,transaction_code,payout_method,amount,status,rejection_reason,created_at,reviewed_at,paid_out_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100),
   db.from("deposit_turnovers").select("id,deposit_id,required_amount,completed_amount,remaining_amount,status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100)
  ]);
  if(depositError||withdrawalError||turnoverError){
   console.error("wallet-transactions-api query failed",{deposit:depositError?.message,withdrawal:withdrawalError?.message,turnover:turnoverError?.message});
   return reply({error:"Transaction history is temporarily unavailable"},500);
  }
  const turnoverByDeposit=new Map((turnovers??[]).filter(x=>x.deposit_id).map(x=>[x.deposit_id,{required_amount:Number(x.required_amount),completed_amount:Number(x.completed_amount),remaining_amount:Number(x.remaining_amount),status:x.status}]));
  const transactions=[
   ...(deposits??[]).map(x=>({id:x.id,transaction_id:x.transaction_code,type:"deposit",method:x.method_name_snapshot||x.method_code_snapshot||"Deposit",amount:Number(x.amount),bonus_amount:Number(x.bonus_amount_snapshot||0),reference:x.payment_reference,status:x.status,rejection_reason:x.rejection_reason,created_at:x.created_at,completed_at:x.reviewed_at,turnover:turnoverByDeposit.get(x.id)??null})),
   ...(withdrawals??[]).map(x=>({id:x.id,transaction_id:x.transaction_code,type:"withdrawal",method:String(x.payout_method||"").toUpperCase(),amount:Number(x.amount),bonus_amount:0,reference:null,status:x.status,rejection_reason:x.rejection_reason,created_at:x.created_at,completed_at:x.paid_out_at||x.reviewed_at}))
  ].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,100);
  return reply({transactions,limit:100});
 }catch(error){
  console.error("wallet-transactions-api:",error instanceof Error?error.message:"Unexpected error");
  return reply({error:"Could not load transaction history"},500);
 }
});