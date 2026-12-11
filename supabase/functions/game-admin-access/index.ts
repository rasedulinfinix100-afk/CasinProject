import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P1_PUBLISHABLE = "sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd";
const headers = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods":"POST, OPTIONS", "Content-Type":"application/json", "Cache-Control":"no-store" };
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status, headers});
const url = Deno.env.get("SUPABASE_URL") ?? "";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(url, key, {auth:{persistSession:false,autoRefreshToken:false}});
const validUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const roles = ["super_admin","game_admin","game_operator","game_auditor"];

async function identity(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  let userId: string;
  try {
    const payload = token.split(".")[1];
    const claims = JSON.parse(atob(payload.replace(/-/g,"+").replace(/_/g,"/")));
    if (!validUuid(claims?.sub)) return null;
    userId = claims.sub;
  } catch { return null; }
  // Project 1's own referral-system validates the signature/session and confirms
  // both active Main Admin roles. The decoded UID is used only after that succeeds.
  try {
    const gate = await fetch(P1_URL + "/functions/v1/referral-system", {
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:P1_PUBLISHABLE,Authorization:auth},
      body:JSON.stringify({action:"admin_check"})
    });
    if (!gate.ok) return null;
    const result = await gate.json();
    if (result?.authorized !== true) return null;
  } catch { return null; }
  const {data:admin,error} = await db.from("game_admins").select("*").eq("user_id",userId).eq("status","active").maybeSingle();
  if (error || !admin) return null;
  return {userId,admin};
}
const hasScope = (admin:any, game:string) => admin.role === "super_admin" || admin.game_scopes?.includes("*") || admin.game_scopes?.includes(game);
const can = (admin:any, permission:string) => admin.role === "super_admin" || admin.permissions?.[permission] === true;

Deno.serve(async (req:Request) => {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST") return reply({error:"METHOD_NOT_ALLOWED"},405);
  if (!url || !key) return reply({error:"FUNCTION_CONFIGURATION_UNAVAILABLE"},503);
  const actor = await identity(req);
  if (!actor) return reply({error:"MAIN_ADMIN_OR_GAME_ADMIN_ACCESS_REQUIRED"},403);
  const body = await req.json().catch(()=>null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({error:"INVALID_JSON"},400);
  const action = String(body.action ?? "");
  if (action === "check") {
    const game = String(body.game_key ?? "").trim().toLowerCase();
    const permission = body.required_permission == null ? "" : String(body.required_permission);
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(game) ||
        (permission && !/^[a-z][a-z0-9_]{1,63}$/.test(permission))) return reply({error:"INVALID_GAME_KEY_OR_PERMISSION"},400);
    const authorized = hasScope(actor.admin,game) && (!permission || can(actor.admin,permission));
    return reply({authorized,role:actor.admin.role,game_key:game,required_permission:permission||null,user_id:actor.userId});
  }
  if (!can(actor.admin,"manage_admins")) return reply({error:"SUPER_ADMIN_PERMISSION_REQUIRED"},403);
  if (action === "list") {
    const {data,error}=await db.from("game_admins").select("user_id,role,status,game_scopes,permissions,created_by,created_at,updated_at,revoked_at,note").order("created_at",{ascending:false}).limit(200);
    if(error)return reply({error:"ADMIN_LIST_FAILED"},500);
    return reply({admins:data});
  }
  if (action === "audit_list") {
    if (!can(actor.admin,"view_audit")) return reply({error:"AUDIT_PERMISSION_REQUIRED"},403);
    const {data,error}=await db.from("game_admin_audit").select("*").order("created_at",{ascending:false}).limit(200);
    if(error)return reply({error:"AUDIT_LIST_FAILED"},500);
    return reply({events:data});
  }
  const target = body.user_id;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!validUuid(target) || reason.length < 5 || reason.length > 500) return reply({error:"INVALID_ADMIN_CHANGE"},400);
  const {data:before}=await db.from("game_admins").select("*").eq("user_id",target).maybeSingle();
  if (action === "grant") {
    const role=String(body.role ?? "game_admin");
    const scopes=body.game_scopes;
    const permissions=body.permissions ?? {};
    if(!roles.includes(role) || !Array.isArray(scopes) || scopes.length<1 || scopes.length>100 ||
       scopes.some((x:any)=>typeof x!=="string" || !/^(\*|[a-z0-9][a-z0-9_-]{1,63})$/.test(x)) ||
       !permissions || typeof permissions!=="object" || Array.isArray(permissions))
      return reply({error:"INVALID_ROLE_SCOPE_OR_PERMISSIONS"},400);
    if(role==="super_admin" && actor.admin.role!=="super_admin")return reply({error:"SUPER_ADMIN_ONLY"},403);
    const row={user_id:target,role,status:"active",game_scopes:scopes,permissions,created_by:actor.userId,updated_at:new Date().toISOString(),revoked_at:null,note:typeof body.note==="string"?body.note.slice(0,500):null};
    const {data,error}=await db.from("game_admins").upsert(row,{onConflict:"user_id"}).select().single();
    if(error)return reply({error:"ADMIN_GRANT_FAILED"},500);
    await db.from("game_admin_audit").insert({actor_user_id:actor.userId,target_user_id:target,action:before?"role_update":"grant",before_state:before,after_state:data,reason});
    return reply({updated:true,admin:data});
  }
  if (action === "revoke") {
    if(!before)return reply({error:"ADMIN_NOT_FOUND"},404);
    if(before.role==="super_admin" && actor.admin.role!=="super_admin")return reply({error:"SUPER_ADMIN_ONLY"},403);
    const {data,error}=await db.from("game_admins").update({status:"revoked",revoked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("user_id",target).select().single();
    if(error)return reply({error:"ADMIN_REVOKE_FAILED"},500);
    await db.from("game_admin_audit").insert({actor_user_id:actor.userId,target_user_id:target,action:"revoke",before_state:before,after_state:data,reason});
    return reply({updated:true,admin:data});
  }
  return reply({error:"UNKNOWN_ACTION"},400);
});