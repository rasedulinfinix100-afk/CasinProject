import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders, authenticatedUser, supabaseUrl, engineSecret, serviceKey } from "../_shared/aviator-studio.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const user = await authenticatedUser(req);
  if (!user) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");
  if (action === "state") {
    if (engineSecret) {
      await fetch(supabaseUrl + "/functions/v1/aviator-studio-engine", {
        method: "POST", headers: { "Content-Type": "application/json", "apikey": serviceKey, "Authorization": "Bearer " + serviceKey, "x-studio-engine-key": engineSecret },
        body: JSON.stringify({ action: "tick" }),
      }).catch(() => null);
    }
    const { data: round } = await db.from("aviator_studio_rounds").select("id,round_no,phase,betting_opens_at,betting_closes_at,started_at,crashed_at,settled_at,server_seed_hash,min_crash_multiplier,max_crash_multiplier,algorithm_version,proof_status")
      .in("phase",["BETTING_OPEN","BETTING_LOCKED","RUNNING","CRASHED","SETTLED"])
      .order("round_no",{ascending:false}).limit(1).maybeSingle();
    let publicRound: any = round;
    if (round && (round.phase === "CRASHED" || round.phase === "SETTLED")) {
      const { data: terminal } = await db.from("aviator_studio_rounds").select("crash_multiplier").eq("id",round.id).single();
      publicRound = { ...round, crash_multiplier: terminal?.crash_multiplier ?? null };
    }
    const { data: config } = await db.from("aviator_studio_config").select("game_enabled,maintenance_mode,emergency_stop,min_bet_bdt,max_bet_bdt,maximum_gross_payout_bdt,betting_duration_ms,intermission_duration_ms").eq("id",1).single();
    return reply({round:publicRound,config,availability:config?.game_enabled&&!config?.maintenance_mode&&!config?.emergency_stop?"available":"disabled"});
  }
  if (action === "history") {
    const { data, error } = await db.from("aviator_studio_bets").select("id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at,settled_at")
      .eq("player_user_id",user.id).order("created_at",{ascending:false}).limit(50);
    if (error) return reply({error:"STUDIO_HISTORY_UNAVAILABLE"},503);
    return reply({bets:data??[]});
  }
  if (["bet","cancel","cashout"].includes(action)) {
    return reply({error:"STUDIO_BRIDGE_NOT_REGISTERED",message:"Aviator Studio wallet integration is not enabled yet. No debit or credit was attempted."},503);
  }
  return reply({error:"UNKNOWN_ACTION"},400);
});
