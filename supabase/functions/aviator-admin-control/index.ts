import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const defaults = {
  game_enabled: false, maintenance_mode: false, emergency_stop: false,
  min_bet_bdt: 1, max_bet_bdt: 25000, maximum_win_bdt: 100000, min_crash_multiplier: null, revision: 0,
};
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function requireMainAdmin(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  try {
    const access = await fetch(supabaseUrl + "/functions/v1/game-admin-access", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "", Authorization: header },
      body: JSON.stringify({ action: "check", game_key: "aviator", required_permission: "manage_settings" }),
    });
    if (!access.ok) return null;
    const result = await access.json();
    if (result?.authorized !== true || !result?.user_id) return null;
    return { id: result.user_id };
  } catch { return null; }
}

async function readConfig() {
  const { data, error } = await db.from("bridge_games").select("status,config")
    .eq("game_key", "aviator").single();
  if (error || !data) throw new Error("AVIATOR_REGISTRATION_UNAVAILABLE");
  return {
    registration_status: data.status,
    settings: { ...defaults, ...(data.config?.aviator ?? {}) },
    audit_history: Array.isArray(data.config?.aviator_admin_audit) ? data.config.aviator_admin_audit : [],
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!supabaseUrl || !serviceKey) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);
  const admin = await requireMainAdmin(req);
  if (!admin) return reply({ error: "MAIN_ADMIN_PERMISSION_REQUIRED" }, 403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");
  if (action === "admin_check") return reply({ authorized: true });
  if (action === "get") {
    try { return reply(await readConfig()); }
    catch { return reply({ error: "AVIATOR_CONFIG_UNAVAILABLE" }, 503); }
  }
  if (action === "operations") {
    const [rounds,bets,active,cashed,lost,refunded,pendingRecovery] = await Promise.all([
      db.from("aviator_rounds").select("id,round_no,phase,crash_multiplier,created_at,started_at,crashed_at").order("round_no",{ascending:false}).limit(20),
      db.from("aviator_bets").select("id,round_no,player_user_id,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at,settled_at").order("created_at",{ascending:false}).limit(50),
      db.from("aviator_bets").select("id",{count:"exact",head:true}).eq("status","active"),
      db.from("aviator_bets").select("id",{count:"exact",head:true}).eq("status","cashed_out"),
      db.from("aviator_bets").select("id",{count:"exact",head:true}).eq("status","lost"),
      db.from("aviator_bets").select("id",{count:"exact",head:true}).eq("status","refunded"),
      db.from("aviator_bet_intents").select("id",{count:"exact",head:true}).in("status",["pending_debit","debited","refund_pending"]),
    ]);
    if(rounds.error||bets.error||active.error||cashed.error||lost.error||refunded.error||pendingRecovery.error)
      return reply({error:"AVIATOR_OPERATIONS_UNAVAILABLE"},503);
    return reply({
      summary:{
        total_rounds:rounds.data?.length??0,
        active_bets:active.count??0,
        cashed_out_bets:cashed.count??0,
        lost_bets:lost.count??0,
        refunded_bets:refunded.count??0,
        pending_recovery:pendingRecovery.count??0,
      },
      rounds:rounds.data??[],
      bets:bets.data??[],
    });
  }
  if (action !== "update") return reply({ error: "UNKNOWN_ACTION" }, 400);
  const settings = body.settings;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!settings || typeof settings !== "object" || Array.isArray(settings) || reason.length < 5 || reason.length > 500)
    return reply({ error: "INVALID_CONFIGURATION_REQUEST" }, 400);
  const allowed = ["game_enabled","maintenance_mode","emergency_stop","min_bet_bdt","max_bet_bdt","maximum_win_bdt","min_crash_multiplier"];
  if (Object.keys(settings).length !== allowed.length || Object.keys(settings).some((key) => !allowed.includes(key)))
    return reply({ error: "INVALID_CONFIGURATION_FIELDS" }, 400);
  const { data, error } = await db.rpc("aviator_admin_config_update", {
    p_admin_id: admin.id, p_settings: settings, p_reason: reason,
  });
  if (error) {
    const status = error.code === "22023" ? 422 : error.code === "P0002" ? 404 : 500;
    return reply({ error: status === 422 ? "INVALID_CONFIGURATION_VALUE" : "CONFIGURATION_UPDATE_FAILED" }, status);
  }
  return reply({ updated: true, ...data });
});
