import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P1_KEY = "sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd";
const URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-reward-game-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const uuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const roundMoney = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const safeEqual = (a: string, b: string) => { const x=new TextEncoder().encode(a), y=new TextEncoder().encode(b); let d=x.length^y.length; for(let i=0;i<Math.max(x.length,y.length);i++)d|=(x[i]??0)^(y[i]??0); return d===0; };
const sha256 = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
};

async function authenticate(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  try {
    const auth = createClient(P1_URL, P1_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.getUser(token);
    if (error || !data.user || !uuid(data.user.id)) return null;
    return { userId: data.user.id };
  } catch { return null; }
}
async function adminIdentity(req: Request) {
  const user = await authenticate(req);
  if (!user) return null;
  const { data, error } = await db.from("game_admins").select("user_id,role,status,permissions")
    .eq("user_id", user.userId).eq("status", "active").maybeSingle();
  if (error || !data) return null;
  const allowed = data.role === "super_admin" || data.permissions?.manage_rewards === true;
  return allowed ? { ...user, admin: data } : null;
}
async function writeAudit(actor: string, action: string, before: unknown, after: unknown, reason: string) {
  const target = (after as any)?.player_user_id ?? (before as any)?.player_user_id ?? actor;
  const { error } = await db.from("reward_admin_audit").insert({
    actor_user_id: actor, target_user_id: target, action,
    before_state: before ?? null, after_state: after ?? null, reason
  });
  if (error) throw error;
}
async function readPages(query: any) {
  const rows: any[] = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const { data, error } = await query.range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rows;
}
async function readSettledBets(game: string, playerId?: string) {
  const filterPlayer = (q: any) => playerId ? q.eq("player_user_id", playerId) : q;
  if (game === "aviator") {
    let q = db.from("aviator_bets").select("id,player_user_id,stake_bdt,payout_bdt,status,settled_at")
      .in("status", ["cashed_out", "lost"]).not("settled_at", "is", null).order("settled_at", { ascending: true }).order("id", { ascending: true });
    const data = await readPages(filterPlayer(q));
    return data.map((x: any) => ({ game_key: game, source_bet_id: x.id, player_user_id: x.player_user_id, bet_amount_bdt: x.stake_bdt, returned_amount_bdt: x.payout_bdt, source_status: x.status, settled_at: x.settled_at }));
  }
  if (game === "aviator_studio") {
    let q = db.from("aviator_studio_bets").select("id,player_user_id,stake_bdt,payout_bdt,status,settled_at")
      .in("status", ["cashed_out", "lost"]).not("settled_at", "is", null).order("settled_at", { ascending: true }).order("id", { ascending: true });
    const data = await readPages(filterPlayer(q));
    return data.map((x: any) => ({ game_key: game, source_bet_id: x.id, player_user_id: x.player_user_id, bet_amount_bdt: x.stake_bdt, returned_amount_bdt: x.payout_bdt, source_status: x.status, settled_at: x.settled_at }));
  }
  if (game === "jackpot_a") {
    let q = db.from("jackpot_a_spins").select("id,player_user_id,stake_bdt,payout_bdt,status,settled_at")
      .eq("status", "settled").not("settled_at", "is", null).order("settled_at", { ascending: true }).order("id", { ascending: true });
    const data = await readPages(filterPlayer(q));
    return data.map((x: any) => ({ game_key: game, source_bet_id: x.id, player_user_id: x.player_user_id, bet_amount_bdt: x.stake_bdt, returned_amount_bdt: x.payout_bdt, source_status: x.status, settled_at: x.settled_at }));
  }
  if (game === "limbo") {
    let q = db.from("limbo_bets").select("id,player_user_id,stake_bdt,payout_bdt,status,settled_at")
      .eq("status", "settled").not("settled_at", "is", null).order("settled_at", { ascending: true }).order("id", { ascending: true });
    const data = await readPages(filterPlayer(q));
    return data.map((x: any) => ({ game_key: game, source_bet_id: x.id, player_user_id: x.player_user_id, bet_amount_bdt: x.stake_bdt, returned_amount_bdt: x.payout_bdt, source_status: x.status, settled_at: x.settled_at }));
  }
  return [];
}
async function creditRewardClaim(claim: any) {
  const endpoint = Deno.env.get("REWARD_WALLET_CREDIT_URL") ?? "https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/reward-wallet-credit";
  const secret = Deno.env.get("REWARD_WALLET_CREDIT_SECRET") ?? "";
  if (secret.length < 32) return { credited: false, pending: true, reason: "WALLET_CREDIT_NOT_CONFIGURED" };
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-reward-engine-secret": secret },
      body: JSON.stringify({
        claim_id: claim.id,
        player_user_id: claim.player_user_id,
        reward_type: claim.reward_type,
        amount_bdt: claim.amount_bdt
      }),
      signal: AbortSignal.timeout(12000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.operation?.credited !== true) {
      return { credited: false, pending: true, reason: result?.error ?? "WALLET_CREDIT_UNAVAILABLE" };
    }
    const ledgerId = result.operation.ledger_id;
    const { data, error } = await db.from("reward_claims")
      .update({ status: "credited_turnover_active", wallet_operation_reference: String(ledgerId), updated_at: new Date().toISOString() })
      .eq("id", claim.id)
      .eq("status", "requested_wallet_pending")
      .select("*").maybeSingle();
    if (error) return { credited: true, pending: true, ledger_id: ledgerId, reason: "CLAIM_STATUS_UPDATE_PENDING" };
    if (data) return { credited: true, pending: false, claim: data, ledger_id: ledgerId };
    const { data: current, error: readError } = await db.from("reward_claims").select("*").eq("id", claim.id).maybeSingle();
    if (readError || !current || current.wallet_operation_reference !== String(ledgerId)) {
      return { credited: true, pending: true, ledger_id: ledgerId, reason: "CLAIM_STATUS_RECONCILIATION_REQUIRED" };
    }
    return { credited: true, pending: false, claim: current, ledger_id: ledgerId, already_marked: true };
  } catch {
    return { credited: false, pending: true, reason: "WALLET_CREDIT_REQUEST_FAILED" };
  }
}


async function syncRewardTurnoverLock(userId:string){
 const {data,error}=await db.from("reward_claims").select("id,reward_type,turnover_required_bdt,turnover_progress_bdt").eq("player_user_id",userId).eq("status","credited_turnover_active");
 if(error)throw error;
 const active=(data??[]).filter((c:any)=>Number(c.turnover_required_bdt)>Number(c.turnover_progress_bdt));
 const reason=active.length?active.map((c:any)=>c.reward_type==="rebate"?"Rebate turnover incomplete":"Level Up Bonus turnover incomplete").join("; "):"All credited Level Up and Rebate turnovers are complete.";
 const secret=Deno.env.get("REWARD_WALLET_CREDIT_SECRET")??"";
 if(secret.length<32)throw new Error("REWARD_SYNC_SECRET_UNAVAILABLE");
 const response=await fetch(P1_URL+"/functions/v1/turnover-settlement-api",{method:"POST",headers:{"Content-Type":"application/json","x-reward-engine-secret":secret},body:JSON.stringify({action:"sync_reward_turnover_lock",player_user_id:userId,is_blocked:active.length>0,blocking_claim_count:active.length,reason}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error("REWARD_TURNOVER_LOCK_SYNC_FAILED");
 return await response.json();
}
async function syncCentralTurnovers(events: any[]) {
  const secret = Deno.env.get("REWARD_WALLET_CREDIT_SECRET") ?? "";
  if (secret.length < 32) return { configured: false, processed: 0, pending: events.length };
  const endpoint = "https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/turnover-settlement-api";
  const userIds = [...new Set(events.map((event: any) => String(event.player_user_id)))];
  if (!userIds.length) return { configured: true, processed: 0, pending: 0 };
  const { data: unsynced, error: lookupError } = await db.from("reward_bet_events")
    .select("game_key,source_bet_id,player_user_id")
    .in("player_user_id", userIds)
    .is("central_turnover_synced_at", null);
  if (lookupError) return { configured: true, processed: 0, pending: events.length, reason: "SYNC_LOOKUP_FAILED" };
  const pendingKeys = new Set((unsynced ?? []).map((row: any) => row.player_user_id + ":" + row.game_key + ":" + row.source_bet_id));
  let processed = 0, pending = 0;
  const orderedEvents = [...events]
    .filter((event: any) => pendingKeys.has(event.player_user_id + ":" + event.game_key + ":" + event.source_bet_id))
    .sort((a, b) => Date.parse(String(a.settled_at)) - Date.parse(String(b.settled_at)) || String(a.game_key).localeCompare(String(b.game_key)) || String(a.source_bet_id).localeCompare(String(b.source_bet_id)));
  for (const event of orderedEvents) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-reward-engine-secret": secret },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(10000)
      });
      if (response.ok) {
        const { error } = await db.from("reward_bet_events")
          .update({ central_turnover_synced_at: new Date().toISOString() })
          .eq("player_user_id", event.player_user_id)
          .eq("game_key", event.game_key)
          .eq("source_bet_id", event.source_bet_id)
          .is("central_turnover_synced_at", null);
        if (error) pending++;
        else processed++;
      } else pending++;
    } catch { pending++; }
  }
  return { configured: true, processed, pending };
}

async function processEvents(events: any[]) {
  let processed = 0, duplicates = 0, turnoverAllocations = 0;
  for (let i = 0; i < events.length; i += 500) {
    const { data, error } = await db.rpc("reward_process_settlement_batch", { p_events: events.slice(i, i + 500) });
    if (error) throw error;
    processed += Number(data?.processed ?? 0);
    duplicates += Number(data?.duplicates ?? 0);
    turnoverAllocations += Number(data?.turnover_allocations ?? 0);
  }
  return { processed, duplicates, turnover_allocations: turnoverAllocations };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!URL || !SERVICE) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");

  if(action==="sync_player_withdrawal_lock"){
    const secret=Deno.env.get("REWARD_WALLET_CREDIT_SECRET")??"";
    const supplied=req.headers.get("x-reward-engine-secret")??"";
    if(secret.length<32||!safeEqual(supplied,secret)||!uuid(body.player_user_id))return reply({error:"INTERNAL_AUTHORIZATION_REQUIRED"},401);
    try{
      const registry=await db.from("reward_game_registry").select("game_key").eq("status","active").eq("source_type","database");
      if(registry.error)throw registry.error;
      const events:any[]=[];
      for(const game of registry.data??[])events.push(...await readSettledBets(game.game_key,body.player_user_id));
      const sync=await processEvents(events);
      const central_turnover=await syncCentralTurnovers(events);
      const reward_lock=await syncRewardTurnoverLock(body.player_user_id);
      return reply({synced:true,sync,central_turnover,reward_lock});
    }catch{return reply({error:"REWARD_TURNOVER_VERIFICATION_FAILED"},503);}
  }

  if (action === "settlement_event") {
    const gameKey = String(body.game_key ?? "").trim().toLowerCase();
    const gameSecret = req.headers.get("x-reward-game-key") ?? "";
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameKey) || gameSecret.length < 32 || gameSecret.length > 256) return reply({ error: "GAME_CREDENTIALS_REQUIRED" }, 401);
    const { data: game, error } = await db.from("reward_game_registry").select("game_key,status,source_type,api_key_hash")
      .eq("game_key", gameKey).maybeSingle();
    if (error || !game || game.status !== "active" || game.source_type !== "push" || !game.api_key_hash) return reply({ error: "GAME_NOT_AUTHORIZED_FOR_REWARD_EVENTS" }, 403);
    if (await sha256(gameSecret) !== game.api_key_hash) return reply({ error: "INVALID_GAME_CREDENTIAL" }, 401);
    const event = {
      game_key: gameKey, source_bet_id: body.source_bet_id, player_user_id: body.player_user_id,
      bet_amount_bdt: body.bet_amount_bdt, returned_amount_bdt: body.returned_amount_bdt ?? 0,
      source_status: body.source_status, settled_at: body.settled_at
    };
    if (!uuid(event.source_bet_id) || !uuid(event.player_user_id) ||
      !Number.isFinite(Number(event.bet_amount_bdt)) || Number(event.bet_amount_bdt) <= 0 ||
      !Number.isFinite(Number(event.returned_amount_bdt)) || Number(event.returned_amount_bdt) < 0 ||
      !["settled", "cashed_out", "lost", "completed"].includes(String(event.source_status)) ||
      !Number.isFinite(Date.parse(String(event.settled_at)))) return reply({ error: "INVALID_SETTLEMENT_EVENT" }, 400);
    try {
      const normalizedEvent = { ...event, bet_amount_bdt: roundMoney(Number(event.bet_amount_bdt)), returned_amount_bdt: roundMoney(Number(event.returned_amount_bdt)) };
      const result = await processEvents([normalizedEvent]);
      const central_turnover = await syncCentralTurnovers([normalizedEvent]);
      let reward_lock=null; try { reward_lock=await syncRewardTurnoverLock(normalizedEvent.player_user_id); } catch { reward_lock={synced:false}; }
      return reply({ accepted: true, contract_version: "1.0.0", ...result, central_turnover, reward_lock });
    } catch { return reply({ error: "REWARD_EVENT_PROCESSING_FAILED" }, 500); }
  }

  const user = await authenticate(req);
  if (!user) return reply({ error: "AUTHENTICATION_REQUIRED" }, 401);

  if (action === "player_summary") {
    try {
      const registry = await db.from("reward_game_registry").select("game_key").eq("status", "active").eq("source_type", "database");
      if (registry.error) throw registry.error;
      const events: any[] = [];
      for (const game of registry.data ?? []) events.push(...await readSettledBets(game.game_key, user.userId));
      const sync = await processEvents(events);
      const central_turnover = await syncCentralTurnovers(events);
      const { data: pendingClaims, error: pendingError } = await db.from("reward_claims")
        .select("*").eq("player_user_id", user.userId).eq("status", "requested_wallet_pending")
        .order("created_at", { ascending: true }).limit(25);
      if (pendingError) throw pendingError;
      const walletRetries: any[] = [];
      for (const pendingClaim of pendingClaims ?? []) {
        walletRetries.push({ claim_id: pendingClaim.id, ...(await creditRewardClaim(pendingClaim)) });
      }
      const reward_lock = await syncRewardTurnoverLock(user.userId);
      const { data, error } = await db.rpc("reward_player_summary", { p_user_id: user.userId });
      if (error || !data) throw error ?? new Error("PLAYER_REWARD_READ_FAILED");
      return reply({ ...data, sync, central_turnover, reward_lock, wallet_retries: walletRetries });
    } catch { return reply({ error: "PLAYER_REWARD_DATA_UNAVAILABLE" }, 500); }
  }

  if (action === "claim_level" || action === "claim_rebate") {
    const idempotency = typeof body.idempotency_key === "string" ? body.idempotency_key : crypto.randomUUID();
    if (idempotency.length < 8 || idempotency.length > 128) return reply({ error: "INVALID_IDEMPOTENCY_KEY" }, 400);
    const rpc = action === "claim_level"
      ? await db.rpc("reward_claim_level", { p_user_id: user.userId, p_level_number: Number(body.level_number), p_idempotency_key: idempotency })
      : await db.rpc("reward_claim_rebate", { p_user_id: user.userId, p_idempotency_key: idempotency });
    if (rpc.error) return reply({ error: rpc.error.message || "REWARD_CLAIM_FAILED" }, 409);
    const credit = await creditRewardClaim(rpc.data);
    let reward_lock=null; try { reward_lock=await syncRewardTurnoverLock(user.userId); } catch { return reply({error:"REWARD_TURNOVER_LOCK_SYNC_FAILED",claim:rpc.data},503); }
    if (credit.credited && !credit.pending) {
      return reply({ claim: credit.claim, wallet_credit_enabled: true, wallet_credit: { credited: true, already_applied: credit.already_marked === true, ledger_id: credit.ledger_id }, reward_lock });
    }
    const { data: latest } = await db.from("reward_claims").select("*").eq("id", rpc.data.id).maybeSingle();
    return reply({
      claim: latest ?? rpc.data,
      wallet_credit_enabled: true,
      wallet_credit: { credited: credit.credited === true, pending: true, reason: credit.reason ?? "WALLET_CREDIT_PENDING" }, reward_lock,
      message: credit.credited ? "Wallet credit succeeded; claim status will reconcile automatically." : "Claim saved. Wallet credit is pending and can be safely retried."
    }, 202);
  }

  const admin = await adminIdentity(req);
  if (!admin) return reply({ error: "REWARD_ADMIN_PERMISSION_REQUIRED" }, 403);
  if (action === "admin_check") return reply({ authorized: true, role: admin.admin.role, user_id: admin.userId });

  if (action === "admin_summary") {
    const { data, error } = await db.rpc("reward_admin_summary");
    if (error || !data) return reply({ error: "REWARD_ADMIN_DATA_UNAVAILABLE" }, 500);
    return reply(data);
  }

  if (action === "settings_save") {
    const percent = Number(body.rebate_percent);
    const multiplier = Number(body.rebate_turnover_multiplier);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100 || !Number.isFinite(multiplier) || multiplier < 0 || multiplier > 10000)
      return reply({ error: "INVALID_REBATE_SETTINGS" }, 400);
    const { data, error } = await db.rpc("reward_update_settings", {
      p_rebate_enabled: body.rebate_enabled === true,
      p_rebate_percent: percent,
      p_turnover_multiplier: multiplier,
      p_actor: admin.userId
    });
    if (error) return reply({ error: "REBATE_SETTINGS_SAVE_FAILED" }, 500);
    return reply({ saved: true, settings: data });
  }

  if (action === "level_save") {
    const level = Number(body.level_number);
    const name = typeof body.level_name === "string" ? body.level_name.trim() : "";
    const wager = Number(body.cumulative_wager_required_bdt);
    const bonus = Number(body.bonus_amount_bdt);
    const multiplier = Number(body.turnover_multiplier);
    if (!Number.isInteger(level) || level < 1 || level > 1000 || name.length < 2 || name.length > 40 ||
      ![wager, bonus, multiplier].every(Number.isFinite) || wager <= 0 || bonus <= 0 || multiplier < 0 || multiplier > 10000)
      return reply({ error: "INVALID_LEVEL_CONFIGURATION" }, 400);
    const { data: before } = await db.from("reward_levels").select("*").eq("level_number", level).maybeSingle();
    const { data, error } = await db.from("reward_levels").upsert({
      level_number: level, level_name: name, cumulative_wager_required_bdt: roundMoney(wager),
      bonus_amount_bdt: roundMoney(bonus), turnover_multiplier: multiplier,
      enabled: body.enabled !== false, updated_by: admin.userId, updated_at: new Date().toISOString()
    }, { onConflict: "level_number" }).select("*").single();
    if (error) return reply({ error: "LEVEL_SAVE_FAILED" }, 500);
    try { await writeAudit(admin.userId, "level_save", before, data, "Level threshold and bonus configuration updated"); }
    catch { return reply({ error: "LEVEL_SAVED_AUDIT_FAILED" }, 500); }
    return reply({ saved: true, level: data });
  }

  if (action === "level_disable") {
    const level = Number(body.level_number);
    if (!Number.isInteger(level) || level < 1) return reply({ error: "INVALID_LEVEL" }, 400);
    const { data: before } = await db.from("reward_levels").select("*").eq("level_number", level).maybeSingle();
    if (!before) return reply({ error: "LEVEL_NOT_FOUND" }, 404);
    const { data, error } = await db.from("reward_levels").update({ enabled: false, updated_by: admin.userId, updated_at: new Date().toISOString() }).eq("level_number", level).select("*").single();
    if (error) return reply({ error: "LEVEL_DISABLE_FAILED" }, 500);
    try { await writeAudit(admin.userId, "level_disable", before, data, "Level disabled"); }
    catch { return reply({ error: "LEVEL_DISABLED_AUDIT_FAILED" }, 500); }
    return reply({ saved: true, level: data });
  }

  if (action === "reconcile") {
    try {
      const { data: registry, error } = await db.from("reward_game_registry").select("game_key").eq("status", "active").eq("source_type", "database");
      if (error) throw error;
      const summary: any = { games: {}, processed: 0, duplicates: 0, turnover_allocations: 0 };
      for (const game of registry ?? []) {
        const events = await readSettledBets(game.game_key);
        const result = await processEvents(events);
        summary.games[game.game_key] = { scanned: events.length, ...result };
        summary.processed += result.processed;
        summary.duplicates += result.duplicates;
        summary.turnover_allocations += result.turnover_allocations;
      }
      try { await writeAudit(admin.userId, "reconcile", null, summary, "Universal wager reward reconciliation completed"); } catch { /* processing remains idempotent */ }
      return reply({ reconciled: true, ...summary });
    } catch { return reply({ error: "REWARD_RECONCILIATION_FAILED" }, 500); }
  }

  if (action === "claim_cancel") {
    const claimId = body.claim_id;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!uuid(claimId) || reason.length < 5 || reason.length > 500) return reply({ error: "INVALID_CLAIM_CANCEL" }, 400);
    const { data, error } = await db.rpc("reward_cancel_claim", {
      p_claim_id: claimId, p_actor: admin.userId, p_reason: reason
    });
    if (error || !data) return reply({ error: error?.message || "CLAIM_CANCEL_FAILED" }, 409);
    return reply({ cancelled: true, claim: data });
  }

  if (action === "game_registry_status") {
    const gameKey = String(body.game_key ?? "").trim().toLowerCase();
    const status = String(body.status ?? "");
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameKey) || !["active", "disabled"].includes(status))
      return reply({ error: "INVALID_GAME_STATUS" }, 400);
    const { data: before } = await db.from("reward_game_registry").select("game_key,display_name,contract_version,status,source_type").eq("game_key", gameKey).maybeSingle();
    if (!before) return reply({ error: "GAME_NOT_REGISTERED" }, 404);
    const { data, error } = await db.from("reward_game_registry").update({ status, updated_at: new Date().toISOString() })
      .eq("game_key", gameKey).select("game_key,display_name,contract_version,status,source_type,updated_at").single();
    if (error) return reply({ error: "GAME_STATUS_UPDATE_FAILED" }, 500);
    try { await writeAudit(admin.userId, "game_registry_save", before, data, "Universal Wager game status changed to " + status); }
    catch { return reply({ error: "GAME_STATUS_AUDIT_FAILED" }, 500); }
    return reply({ saved: true, game: data });
  }

  if (action === "game_registry_save") {
    const gameKey = String(body.game_key ?? "").trim().toLowerCase();
    const name = typeof body.display_name === "string" ? body.display_name.trim() : "";
    const sourceType = String(body.source_type ?? "push");
    const status = String(body.status ?? "active");
    const apiKey = typeof body.api_key === "string" ? body.api_key : "";
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(gameKey) || name.length < 2 || name.length > 60 ||
      !["database", "push"].includes(sourceType) || !["active", "disabled"].includes(status) ||
      (sourceType === "database" && !["aviator", "aviator_studio", "limbo", "jackpot_a"].includes(gameKey)) ||
      (sourceType === "push" && apiKey.length < 32) || apiKey.length > 256)
      return reply({ error: "INVALID_GAME_REGISTRATION" }, 400);
    const { data: before } = await db.from("reward_game_registry").select("game_key,display_name,contract_version,status,source_type").eq("game_key", gameKey).maybeSingle();
    const row: any = { game_key: gameKey, display_name: name, contract_version: "1.0.0", source_type: sourceType, status, updated_at: new Date().toISOString() };
    if (sourceType === "push") row.api_key_hash = await sha256(apiKey);
    else row.api_key_hash = null;
    const { data, error } = await db.from("reward_game_registry").upsert(row, { onConflict: "game_key" })
      .select("game_key,display_name,contract_version,status,source_type,updated_at").single();
    if (error) return reply({ error: "GAME_REGISTRATION_SAVE_FAILED" }, 500);
    try { await writeAudit(admin.userId, "game_registry_save", before, data, "Universal Wager game registration updated"); }
    catch { return reply({ error: "GAME_REGISTRATION_AUDIT_FAILED" }, 500); }
    return reply({ saved: true, game: data, contract_version: "1.0.0" });
  }
  return reply({ error: "UNKNOWN_ACTION" }, 400);
});