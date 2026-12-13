import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P2_URL=Deno.env.get("SUPABASE_URL")??"";
const P2_ANON=Deno.env.get("SUPABASE_ANON_KEY")??"";
const SERVICE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const db=createClient(P2_URL,SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});

async function requireAdmin(req:Request) {
  const auth=req.headers.get("Authorization")??"";
  if(!auth.startsWith("Bearer ")) return null;
  try {
    const response=await fetch(P2_URL+"/functions/v1/game-admin-access",{
      method:"POST",headers:{"Content-Type":"application/json",apikey:P2_ANON,Authorization:auth},
      body:JSON.stringify({action:"check",game_key:"jackpot_a",required_permission:"manage_settings"}),
    });
    if(!response.ok) return null;
    const data=await response.json();
    return data?.authorized===true&&data?.user_id?{id:data.user_id}:null;
  } catch { return null; }
}
async function readConfig() {
  const {data,error}=await db.from("bridge_games").select("status,config").eq("game_key","jackpot_a").single();
  if(error||!data) throw new Error("JACKPOT_A_REGISTRATION_UNAVAILABLE");
  return {registration_status:data.status,settings:data.config?.jackpot_a??{},audit_history:Array.isArray(data.config?.jackpot_a_admin_audit)?data.config.jackpot_a_admin_audit:[]};
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST") return reply({error:"METHOD_NOT_ALLOWED"},405);
  if(!P2_URL||!P2_ANON||!SERVICE_KEY) return reply({error:"FUNCTION_CONFIGURATION_UNAVAILABLE"},503);
  const admin=await requireAdmin(req);
  if(!admin) return reply({error:"JACKPOT_A_ADMIN_PERMISSION_REQUIRED"},403);
  const body=await req.json().catch(()=>null);
  if(!body||typeof body!=="object"||Array.isArray(body)) return reply({error:"INVALID_JSON"},400);
  const action=String(body.action??"");
  if(action==="get") {
    try { return reply(await readConfig()); } catch { return reply({error:"JACKPOT_A_CONFIG_UNAVAILABLE"},503); }
  }
  if(action==="operations") {
    const [spins,total,settled,pending,failed]=await Promise.all([
      db.from("jackpot_a_spins").select("id,player_user_id,stake_bdt,segment_index,prize_bdt,payout_bdt,status,created_at,settled_at").order("created_at",{ascending:false}).limit(50),
      db.from("jackpot_a_spins").select("id",{count:"exact",head:true}),
      db.from("jackpot_a_spins").select("id",{count:"exact",head:true}).eq("status","settled"),
      db.from("jackpot_a_spins").select("id",{count:"exact",head:true}).in("status",["pending_debit","debited","settlement_pending"]),
      db.from("jackpot_a_spins").select("id",{count:"exact",head:true}).eq("status","failed"),
    ]);
    if(spins.error||total.error||settled.error||pending.error||failed.error) return reply({error:"JACKPOT_A_OPERATIONS_UNAVAILABLE"},503);
    return reply({summary:{total_spins:total.count??0,settled_spins:settled.count??0,pending_spins:pending.count??0,failed_spins:failed.count??0},spins:spins.data??[]});
  }
  if(action!=="update") return reply({error:"UNKNOWN_ACTION"},400);
  const reason=typeof body.reason==="string"?body.reason.trim():"";
  if(reason.length<5||reason.length>500||!body.settings||typeof body.settings!=="object"||Array.isArray(body.settings))
    return reply({error:"INVALID_CONFIGURATION_REQUEST"},400);
  const allowed=["game_enabled","maintenance_mode","emergency_stop","background_music_enabled","wheel_sound_enabled","base_bet_bdt","min_bet_bdt","max_bet_bdt","maximum_payout_bdt","spin_duration_ms","segments"];
  if(Object.keys(body.settings).length!==allowed.length||Object.keys(body.settings).some(k=>!allowed.includes(k)))
    return reply({error:"INVALID_CONFIGURATION_FIELDS"},400);
  const {data,error}=await db.rpc("jackpot_a_admin_config_update",{p_admin_id:admin.id,p_settings:body.settings,p_reason:reason});
  if(error) {
    const status=error.code==="22023"?422:error.code==="P0002"?404:500;
    return reply({error:status===422?error.message:"JACKPOT_A_CONFIGURATION_UPDATE_FAILED"},status);
  }
  return reply({updated:true,...data});
});
