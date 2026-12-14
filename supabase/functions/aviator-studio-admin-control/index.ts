import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders, requireStudioAdmin } from "../_shared/aviator-studio.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");
  const permission = action === "operations" || action === "audit" ? "view_operations" : "manage_settings";
  const admin = await requireStudioAdmin(req, permission);
  if (!admin) return reply({ error: "STUDIO_ADMIN_PERMISSION_REQUIRED" }, 403);
  if (action === "get") {
    const { data, error } = await db.from("aviator_studio_config").select("*").eq("id", 1).single();
    if (error || !data) return reply({ error: "STUDIO_CONFIG_UNAVAILABLE" }, 503);
    return reply({ settings: data, registration_status: "not_registered" });
  }
  if (action === "operations") {
    const [rounds,bets,active,cashed,lost,refunded,recovery] = await Promise.all([
      db.from("aviator_studio_rounds").select("id,round_no,phase,crash_multiplier,min_crash_multiplier,max_crash_multiplier,created_at,started_at,crashed_at,settled_at").order("round_no",{ascending:false}).limit(20),
      db.from("aviator_studio_bets").select("id,round_no,player_user_id,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at,settled_at").order("created_at",{ascending:false}).limit(50),
      db.from("aviator_studio_bets").select("id",{count:"exact",head:true}).eq("status","accepted"),
      db.from("aviator_studio_bets").select("id",{count:"exact",head:true}).eq("status","cashed_out"),
      db.from("aviator_studio_bets").select("id",{count:"exact",head:true}).eq("status","lost"),
      db.from("aviator_studio_bets").select("id",{count:"exact",head:true}).eq("status","refunded"),
      db.from("aviator_studio_bets").select("id",{count:"exact",head:true}).in("status",["pending_debit","cancel_pending","settlement_pending"]),
    ]);
    if ([rounds,bets,active,cashed,lost,refunded,recovery].some(x=>x.error)) return reply({error:"STUDIO_OPERATIONS_UNAVAILABLE"},503);
    return reply({summary:{active_bets:active.count??0,cashed_out_bets:cashed.count??0,lost_bets:lost.count??0,refunded_bets:refunded.count??0,pending_recovery:recovery.count??0},rounds:rounds.data??[],bets:bets.data??[]});
  }
  if (action === "audit") {
    const { data, error } = await db.from("aviator_studio_admin_audit").select("*").order("created_at",{ascending:false}).limit(100);
    if (error) return reply({error:"STUDIO_AUDIT_UNAVAILABLE"},503);
    return reply({audit:data??[]});
  }
  if (action !== "update") return reply({error:"UNKNOWN_ACTION"},400);
  const settings = body.settings;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!settings || typeof settings !== "object" || Array.isArray(settings) || reason.length < 5 || reason.length > 500)
    return reply({error:"INVALID_CONFIGURATION_REQUEST"},400);
  const allowed = ["game_enabled","maintenance_mode","emergency_stop","min_bet_bdt","max_bet_bdt","maximum_gross_payout_bdt","min_crash_multiplier","max_crash_multiplier","betting_duration_ms","intermission_duration_ms","max_autoplay_rounds","max_auto_cashout_multiplier"];
  const patch: Record<string,unknown> = {};
  for (const key of allowed) if (key in settings) patch[key] = settings[key];
  if (!Object.keys(patch).length) return reply({error:"NO_ALLOWED_SETTINGS"},400);
  if (patch.game_enabled === true) {
    const seedKey = Deno.env.get("AVIATOR_STUDIO_SEED_ENCRYPTION_KEY") ?? "";
    const engineKey = Deno.env.get("AVIATOR_STUDIO_ENGINE_SECRET") ?? "";
    if (!/^[a-f0-9]{64}$/i.test(seedKey) || engineKey.length < 32)
      return reply({error:"STUDIO_SERVER_SECRETS_NOT_READY"},409);
    const {data:registration}=await db.from("bridge_games").select("status,allowed_scopes").eq("game_key","aviator_studio").maybeSingle();
    const required=["session:create","session:close","bet:debit","settlement:credit","refund","operation:read"];
    if (!registration || registration.status!=="active" || !required.every(scope=>(registration.allowed_scopes??[]).includes(scope)))
      return reply({error:"STUDIO_BRIDGE_REGISTRATION_NOT_READY"},409);
  }
  const { data: before, error: readError } = await db.from("aviator_studio_config").select("*").eq("id",1).single();
  if (readError || !before) return reply({error:"STUDIO_CONFIG_UNAVAILABLE"},503);
  const minCrash = patch.min_crash_multiplier === undefined ? before.min_crash_multiplier : patch.min_crash_multiplier;
  const maxCrash = patch.max_crash_multiplier === undefined ? before.max_crash_multiplier : patch.max_crash_multiplier;
  if (minCrash !== null && (!Number.isFinite(Number(minCrash)) || Number(minCrash)<1 || Number(minCrash)>1000)) return reply({error:"INVALID_MIN_CRASH_MULTIPLIER"},400);
  if (maxCrash !== null && (!Number.isFinite(Number(maxCrash)) || Number(maxCrash)<1 || Number(maxCrash)>1000)) return reply({error:"INVALID_MAX_CRASH_MULTIPLIER"},400);
  if (Number(minCrash ?? 1)>Number(maxCrash ?? 1000)) return reply({error:"MIN_CRASH_EXCEEDS_MAX"},400);
  if (patch.min_bet_bdt !== undefined && Number(patch.min_bet_bdt)<1) return reply({error:"INVALID_MIN_BET"},400);
  if (patch.max_bet_bdt !== undefined && Number(patch.max_bet_bdt)>10000) return reply({error:"INVALID_MAX_BET"},400);
  if (patch.maximum_gross_payout_bdt !== undefined && Number(patch.maximum_gross_payout_bdt)>1000000) return reply({error:"INVALID_MAX_PAYOUT"},400);
  const { data: after, error } = await db.from("aviator_studio_config")
    .update({...patch, revision:Number(before.revision)+1, updated_by:admin.id, update_reason:reason, updated_at:new Date().toISOString()})
    .eq("id",1).eq("revision",before.revision).select("*").maybeSingle();
  if (error || !after) return reply({error:"CONFIG_CONFLICT_OR_SAVE_FAILED"},409);
  const actionName = ("min_crash_multiplier" in patch || "max_crash_multiplier" in patch) ? "crash_bounds_update" : "config_update";
  const { error: auditError } = await db.from("aviator_studio_admin_audit").insert({
    actor_user_id:admin.id, action:actionName, before_state:before, after_state:after, reason,
  });
  if (auditError) return reply({error:"CONFIG_SAVED_AUDIT_FAILED"},503);
  return reply({updated:true,settings:after});
});
