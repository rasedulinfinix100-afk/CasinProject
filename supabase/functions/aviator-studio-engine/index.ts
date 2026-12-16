import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders, serviceKey, randomHex, sha256, encryptServerSeed, boundedMultiplier, loadStudioBridgeSession, studioBridgeRequest } from "../_shared/aviator-studio.ts";

const curveRate = 0.00006;
const engineSecret = serviceKey;

async function safeRound(round: any) {
  return {
    id: round.id, round_no: round.round_no, phase: round.phase,
    betting_opens_at: round.betting_opens_at, betting_closes_at: round.betting_closes_at,
    started_at: round.started_at, crashed_at: round.crashed_at, settled_at: round.settled_at,
    server_seed_hash: round.server_seed_hash, algorithm_version: round.algorithm_version,
    min_crash_multiplier: round.min_crash_multiplier, max_crash_multiplier: round.max_crash_multiplier,
    crash_multiplier: round.phase === "CRASHED" || round.phase === "SETTLED" ? round.crash_multiplier : null,
    proof_status: round.proof_status,
  };
}

async function createRound() {
  const { data: config, error: configError } = await db.from("aviator_studio_config")
    .select("*").eq("id", 1).single();
  if (configError || !config) throw new Error("STUDIO_CONFIG_UNAVAILABLE");
  if (!config.game_enabled || config.maintenance_mode || config.emergency_stop) return null;
  const {data:lastSettled}=await db.from("aviator_studio_rounds").select("settled_at")
    .eq("phase","SETTLED").order("round_no",{ascending:false}).limit(1).maybeSingle();
  if (lastSettled?.settled_at && Date.now() < Date.parse(lastSettled.settled_at) + Number(config.intermission_duration_ms))
    return null;
  const seed = randomHex(32);
  const encrypted = await encryptServerSeed(seed);
  const clientSeed = randomHex(16);
  const nonceBytes = crypto.getRandomValues(new Uint32Array(1));
  const nonce = nonceBytes[0];
  const minimum = Number(config.min_crash_multiplier ?? 1);
  const maximum = Number(config.max_crash_multiplier ?? 1000);
  const roundId = crypto.randomUUID();
  const crash = await boundedMultiplier(seed, roundId, clientSeed, nonce, minimum, maximum);
  const now = new Date();
  const closes = new Date(now.getTime() + Number(config.betting_duration_ms));
  const { data, error } = await db.from("aviator_studio_rounds").insert({
    id: roundId, phase: "BETTING_OPEN", betting_opens_at: now.toISOString(),
    betting_closes_at: closes.toISOString(), server_seed_ciphertext: encrypted.ciphertext,
    server_seed_iv: encrypted.iv, server_seed_hash: await sha256(seed), client_seed: clientSeed,
    nonce, crash_multiplier: crash, min_crash_multiplier: minimum, max_crash_multiplier: maximum,
    algorithm_version: "aviator-studio-bounded-v1", distribution_mode: "uniform_bounded_v1",
    config_snapshot: {
      min_bet_bdt: config.min_bet_bdt, max_bet_bdt: config.max_bet_bdt,
      maximum_gross_payout_bdt: config.maximum_gross_payout_bdt,
      min_crash_multiplier: config.min_crash_multiplier,
      max_crash_multiplier: config.max_crash_multiplier,
      effective_min_crash_multiplier: minimum, effective_max_crash_multiplier: maximum,
      distribution_mode: "uniform_bounded_v1",
      revision: config.revision,
    },
  }).select("*").single();
  if (error || !data) {
    const { data: active } = await db.from("aviator_studio_rounds").select("*")
      .in("phase", ["BETTING_OPEN","BETTING_LOCKED","RUNNING","CRASHED"])
      .order("round_no", { ascending: false }).limit(1).maybeSingle();
    if (active) return active;
    throw new Error("STUDIO_ROUND_CREATE_FAILED");
  }
  return data;
}

async function settleWinCredit(bet: any) {
  if (!bet.bridge_session_id || !bet.debit_bridge_operation_id || Number(bet.payout_bdt) <= 0) return false;
  const session = await loadStudioBridgeSession(bet.player_user_id);
  if (!session || session.sessionId !== bet.bridge_session_id) return false;
  const idempotencyKey = "studio-win-" + bet.id;
  const payload = {
    idempotency_key: idempotencyKey,
    external_event_id: "aviator-studio-win:" + bet.id,
    amount: Number(bet.payout_bdt).toFixed(2),
    related_operation_id: bet.debit_bridge_operation_id,
  };
  let operation = await studioBridgeRequest(session.sessionToken, "operation_status", { idempotency_key: idempotencyKey });
  if (!operation.ok && operation.status === 404) {
    operation = await studioBridgeRequest(session.sessionToken, "settlement_credit", payload);
  } else if (operation.ok && operation.data?.operation?.status !== "succeeded") {
    operation = await studioBridgeRequest(session.sessionToken, "settlement_credit", payload);
  }
  const op = operation.data?.operation ?? operation.data;
  const operationId = op?.operation_id ?? op?.id;
  if (operationId) {
    await db.from("aviator_studio_bets").update({
      settlement_bridge_operation_id: operationId, updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "settlement_pending");
  }
  if (!operation.ok || op?.status !== "succeeded") return false;
  const { data: paid, error } = await db.from("aviator_studio_bets").update({
    status: "cashed_out", settlement_bridge_operation_id: operationId,
    settled_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", bet.id).eq("status", "settlement_pending").select("id").maybeSingle();
  return !error && Boolean(paid);
}

async function recoverPendingDebit(bet: any, round: any) {
  const session = await loadStudioBridgeSession(bet.player_user_id);
  if (!session || session.sessionId !== bet.bridge_session_id) return;
  const idempotencyKey = "studio-bet-" + bet.id;
  let operation = await studioBridgeRequest(session.sessionToken, "operation_status", { idempotency_key: idempotencyKey });
  if (!operation.ok && operation.status === 404) {
    if (round.phase !== "BETTING_OPEN" || Date.now() >= Date.parse(round.betting_closes_at)) {
      await db.from("aviator_studio_bets").update({
        status: "failed", failure_code: "BETTING_WINDOW_CLOSED_BEFORE_DEBIT", updated_at: new Date().toISOString(),
      }).eq("id", bet.id).eq("status", "pending_debit");
      return;
    }
    operation = await studioBridgeRequest(session.sessionToken, "bet_debit", {
      idempotency_key: idempotencyKey,
      external_event_id: "aviator-studio-bet:" + bet.id,
      amount: Number(bet.stake_bdt).toFixed(2),
    });
  } else if (operation.ok && operation.data?.operation?.status !== "succeeded") {
    operation = await studioBridgeRequest(session.sessionToken, "bet_debit", {
      idempotency_key: idempotencyKey,
      external_event_id: "aviator-studio-bet:" + bet.id,
      amount: Number(bet.stake_bdt).toFixed(2),
    });
  }
  const op = operation.data?.operation ?? operation.data;
  const operationId = op?.operation_id ?? op?.id;
  if (operationId) {
    await db.from("aviator_studio_bets").update({
      debit_bridge_operation_id: operationId, updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "pending_debit");
  }
  if (operation.ok && op?.status === "succeeded") {
    await db.from("aviator_studio_bets").update({
      status: "accepted", debit_bridge_operation_id: operationId,
      updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "pending_debit");
  } else if (operation.ok && ["failed", "rejected", "cancelled"].includes(String(op?.status))) {
    await db.from("aviator_studio_bets").update({
      status: "failed", debit_bridge_operation_id: operationId ?? null,
      failure_code: "BRIDGE_DEBIT_" + String(op.status).toUpperCase(),
      updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "pending_debit");
  }
}

async function recoverPendingRefund(bet: any) {
  if (!bet.debit_bridge_operation_id) return;
  const session = await loadStudioBridgeSession(bet.player_user_id);
  if (!session || session.sessionId !== bet.bridge_session_id) return;
  const idempotencyKey = "studio-refund-" + bet.id;
  const payload = {
    idempotency_key: idempotencyKey,
    external_event_id: "aviator-studio-refund:" + bet.id,
    amount: Number(bet.stake_bdt).toFixed(2),
    related_operation_id: bet.debit_bridge_operation_id,
  };
  let operation = await studioBridgeRequest(session.sessionToken, "operation_status", { idempotency_key: idempotencyKey });
  if (!operation.ok && operation.status === 404) {
    operation = await studioBridgeRequest(session.sessionToken, "refund", payload);
  } else if (operation.ok && operation.data?.operation?.status !== "succeeded") {
    operation = await studioBridgeRequest(session.sessionToken, "refund", payload);
  }
  const op = operation.data?.operation ?? operation.data;
  const operationId = op?.operation_id ?? op?.id;
  if (operationId) {
    await db.from("aviator_studio_bets").update({
      refund_bridge_operation_id: operationId, updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "cancel_pending");
  }
  if (operation.ok && op?.status === "succeeded") {
    await db.from("aviator_studio_bets").update({
      status: "refunded", refund_bridge_operation_id: operationId,
      settled_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("id", bet.id).eq("status", "cancel_pending");
  }
}

async function advanceRound(round: any) {
  const now = Date.now();
  if (round.phase === "BETTING_OPEN" && now >= Date.parse(round.betting_closes_at)) {
    const { data, error } = await db.from("aviator_studio_rounds")
      .update({ phase: "BETTING_LOCKED", updated_at: new Date().toISOString() })
      .eq("id", round.id).eq("phase", "BETTING_OPEN").select("*").maybeSingle();
    if (error) throw new Error("STUDIO_LOCK_FAILED");
    if (data) round = data;
  }
  if (round.phase === "BETTING_LOCKED") {
    const { data, error } = await db.from("aviator_studio_rounds")
      .update({ phase: "RUNNING", started_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", round.id).eq("phase", "BETTING_LOCKED").select("*").maybeSingle();
    if (error) throw new Error("STUDIO_START_FAILED");
    if (data) round = data;
  }
  // Recover interrupted debit/refund requests using their original Bridge idempotency keys.
  const { data: pendingDebits, error: debitRecoveryError } = await db.from("aviator_studio_bets")
    .select("id,player_user_id,bridge_session_id,stake_bdt,debit_bridge_operation_id")
    .eq("round_id", round.id).eq("status", "pending_debit").limit(100);
  if (debitRecoveryError) throw new Error("STUDIO_PENDING_DEBIT_LOOKUP_FAILED");
  for (const bet of pendingDebits ?? []) await recoverPendingDebit(bet, round);

  const { data: pendingRefunds, error: refundRecoveryError } = await db.from("aviator_studio_bets")
    .select("id,player_user_id,bridge_session_id,stake_bdt,debit_bridge_operation_id")
    .eq("round_id", round.id).eq("status", "cancel_pending").limit(100);
  if (refundRecoveryError) throw new Error("STUDIO_PENDING_REFUND_LOOKUP_FAILED");
  for (const bet of pendingRefunds ?? []) await recoverPendingRefund(bet);

  // Retry any previously claimed Win Credit on every tick, not only after crash.
  // This keeps manual/automatic cashout settlement recovery independent of the round phase.
  const { data: pendingWins, error: pendingError } = await db.from("aviator_studio_bets")
    .select("id,player_user_id,bridge_session_id,debit_bridge_operation_id,payout_bdt")
    .eq("round_id", round.id).eq("status", "settlement_pending")
    .not("settlement_claimed_at", "is", null).limit(100);
  if (pendingError) throw new Error("STUDIO_PENDING_WIN_LOOKUP_FAILED");
  for (const bet of pendingWins ?? []) {
    await settleWinCredit(bet);
  }

  if (round.phase === "RUNNING" && round.started_at) {
    const elapsed = Math.max(0, Date.now() - Date.parse(round.started_at));
    const liveMultiplier = Math.floor(Math.exp(curveRate * elapsed) * 100) / 100;
    const { data: autoBets, error: autoError } = await db.from("aviator_studio_bets")
      .select("id,player_user_id,bridge_session_id,debit_bridge_operation_id,stake_bdt,auto_cashout_multiplier,payout_bdt,status")
      .eq("round_id", round.id).eq("status", "accepted")
      .not("auto_cashout_multiplier", "is", null).limit(100);
    if (autoError) throw new Error("STUDIO_AUTO_CASHOUT_LOOKUP_FAILED");
    for (const candidate of autoBets ?? []) {
      const target = Number(candidate.auto_cashout_multiplier);
      if (!Number.isFinite(target) || target < 1.01 || liveMultiplier < target) continue;
      const { data: claim, error: claimError } = await db.rpc("aviator_studio_claim_cashout", {
        p_player_user_id: candidate.player_user_id,
        p_bet_id: candidate.id,
        p_target_multiplier: target,
      });
      if (claimError || !claim?.ok || claim.bet?.status !== "settlement_pending") continue;
      await settleWinCredit(claim.bet);
    }
  }

  if (round.phase === "RUNNING" && round.started_at) {
    const elapsed = Math.max(0, now - Date.parse(round.started_at));
    const duration = Math.log(Number(round.crash_multiplier)) / curveRate;
    if (elapsed >= duration) {
      const crashAt = new Date(Date.parse(round.started_at) + duration).toISOString();
      const stamp = new Date().toISOString();
      const { data, error } = await db.from("aviator_studio_rounds")
        .update({ phase: "CRASHED", crashed_at: crashAt, updated_at: stamp })
        .eq("id", round.id).eq("phase", "RUNNING").select("*").maybeSingle();
      if (error) throw new Error("STUDIO_CRASH_TRANSITION_FAILED");
      if (data) round = data;
    }
  }
  if (round.phase === "CRASHED") {
    const { data: settlement, error: settleError } = await db.rpc(
      "aviator_studio_settle_crashed_round", { p_round_id: round.id },
    );
    if (settleError || !settlement?.ok) throw new Error("STUDIO_CRASH_SETTLEMENT_FAILED");
    if (settlement.remaining_count === 0) {
      const { data: settled } = await db.from("aviator_studio_rounds").select("*")
        .eq("id", round.id).eq("phase", "SETTLED").maybeSingle();
      if (settled) round = settled;
    }
  }
  return round;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "state");
  if (action === "tick" && (!engineSecret || req.headers.get("Authorization") !== "Bearer " + engineSecret))
    return reply({ error: "ENGINE_AUTH_REQUIRED" }, 403);
  try {
    let shouldAdvance = action === "tick";
    if (shouldAdvance) {
      const { data: leaseAcquired, error: leaseError } = await db.rpc(
        "aviator_studio_try_acquire_engine_lease", { p_lease_ms: 900 },
      );
      if (leaseError) throw new Error("STUDIO_ENGINE_LEASE_FAILED");
      shouldAdvance = leaseAcquired === true;
    }
    let { data: round, error } = await db.from("aviator_studio_rounds").select("*")
      .in("phase", ["BETTING_OPEN","BETTING_LOCKED","RUNNING","CRASHED"])
      .order("round_no", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error("STUDIO_ROUND_LOOKUP_FAILED");
    if (!round && shouldAdvance) round = await createRound();
    if (round && shouldAdvance) round = await advanceRound(round);
    if (!round) return reply({ round: null, availability: "disabled" });
    const elapsed = round.started_at ? Math.max(0, Date.now() - Date.parse(round.started_at)) : 0;
    const liveMultiplier = round.phase === "RUNNING"
      ? Math.floor(Math.exp(curveRate * elapsed) * 100) / 100 : 1;
    return reply({ round: await safeRound(round), live_multiplier: liveMultiplier });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "STUDIO_ENGINE_ERROR" }, 503);
  }
});
