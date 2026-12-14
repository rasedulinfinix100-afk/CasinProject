import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const BRIDGE_VERSION = "1.0.0";
const PROJECT1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const PROJECT1_WALLET_API = "https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/game-wallet-api";
const PROJECT1_REFERRAL_TURNOVER_API = "https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/referral-turnover-processor";
const PROJECT1_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2b3VmZ3JjemJ0anJ5Z3V5ZWtrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3Mjg5MDIsImV4cCI6MjExMjMwNDkwMn0.OCiTdDtEmVpmDxiaadFCqxJCl_d6GR6jY7a46s76EGU";
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-game-key, x-bridge-session",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function stableHashPayload(value: Record<string, unknown>) {
  return JSON.stringify(value, Object.keys(value).sort());
}
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(supabaseUrl, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function authenticateGame(req: Request) {
  const rawKey = req.headers.get("x-game-key") ?? "";
  if (rawKey.length < 32 || rawKey.length > 256) return null;
  const digest = await sha256(rawKey);
  const { data, error } = await db.from("bridge_games")
    .select("id,game_key,status,contract_version,allowed_scopes")
    .eq("api_key_hash", digest).maybeSingle();
  if (error || !data || data.status !== "active") return null;
  return data;
}
async function authenticatePlayer(accessToken: string): Promise<string | null> {
  if (!accessToken || accessToken.length < 40 || accessToken.length > 8192) return null;
  try {
    const response = await fetch(`${PROJECT1_URL}/auth/v1/user`, {
      headers: { apikey: PROJECT1_ANON_KEY, Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user?.id === "string" ? user.id : null;
  } catch {
    return null;
  }
}
async function authenticateSession(req: Request, gameId: string) {
  const raw = req.headers.get("x-bridge-session") ?? "";
  if (raw.length < 32 || raw.length > 256) return null;
  const digest = await sha256(raw);
  const { data, error } = await db.from("bridge_sessions")
    .select("id,game_id,player_user_id,status,expires_at")
    .eq("game_id", gameId).eq("session_token_hash", digest).maybeSingle();
  if (error || !data || data.status !== "active" || Date.parse(data.expires_at) <= Date.now()) return null;
  return data;
}
function hasScope(game: { allowed_scopes: string[] }, scope: string) {
  return Array.isArray(game.allowed_scopes) && game.allowed_scopes.includes(scope);
}

async function processReferralTurnover(gameKey: string, bridgeSession: string, operationId: string) {
  try {
    const response = await fetch(PROJECT1_REFERRAL_TURNOVER_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": PROJECT1_ANON_KEY,
        "x-game-key": gameKey, "x-bridge-session": bridgeSession },
      body: JSON.stringify({ action: "process_settlement", operation_id: operationId }),
    });
    const payload = await response.json().catch(() => null);
    return { ok: response.ok && payload?.success === true, status: response.status, payload };
  } catch {
    return { ok: false, status: 503, payload: { error: "REFERRAL_TURNOVER_API_UNAVAILABLE" } };
  }
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const role = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !role) return json({ error: "BRIDGE_CONFIGURATION_ERROR" }, 503);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");

  if (action === "health") {
    return json({
      service: "universal-gaming-bridge",
      bridge_version: BRIDGE_VERSION,
      contract_version: "1.0.0",
      status: "operational",
      wallet_adapter: "game-wallet-api",
      money_operations_enabled: true,
      game_registration_required: true,
    });
  }

  const game = await authenticateGame(req);
  if (!game) return json({ error: "INVALID_GAME_CREDENTIAL" }, 401);

  // Stop new sessions and debits when Aviator is paused, but always allow
  // authenticated settlement/refund of an already-debited bet.
  const requiresAviatorEnabled = action === "create_session" || action === "bet_debit" ||
    (action === "wallet_authorize" && body.required_scope === "bet:debit");
  if (game.game_key === "aviator" && requiresAviatorEnabled) {
    const { data: registeredGame, error: configError } = await db.from("bridge_games")
      .select("status,config").eq("id", game.id).maybeSingle();
    const settings = registeredGame?.config?.aviator ?? {};
    if (configError || !registeredGame || registeredGame.status !== "active" ||
        settings.game_enabled !== true || settings.emergency_stop === true ||
        settings.maintenance_mode === true) {
      return json({ error: "GAME_NOT_AVAILABLE", code: "GAME_DISABLED_OR_PAUSED" }, 423);
    }
  }

  if (action === "referral_turnover_verify") {
    if (!hasScope(game, "settlement:credit")) return json({ error: "SCOPE_DENIED" }, 403);
    const session = await authenticateSession(req, game.id);
    if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);
    const operationId = String(body.operation_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operationId)) {
      return json({ error: "INVALID_OPERATION_ID" }, 400);
    }
    const { data: settlement, error: settlementError } = await db.from("bridge_operations")
      .select("id,operation_type,status,game_id,session_id,player_user_id,amount,related_operation_id")
      .eq("id", operationId).maybeSingle();
    if (settlementError || !settlement || settlement.operation_type !== "settlement_credit" ||
        settlement.status !== "succeeded" || settlement.game_id !== game.id ||
        settlement.session_id !== session.id || settlement.player_user_id !== session.player_user_id ||
        !settlement.related_operation_id) return json({ error: "SUCCESSFUL_SETTLEMENT_NOT_FOUND" }, 404);
    const { data: bet, error: betError } = await db.from("bridge_operations")
      .select("id,operation_type,status,game_id,session_id,player_user_id,amount,wallet_ledger_reference")
      .eq("id", settlement.related_operation_id).maybeSingle();
    if (betError || !bet || bet.operation_type !== "bet_debit" || bet.status !== "succeeded" ||
        bet.game_id !== game.id || bet.session_id !== session.id ||
        bet.player_user_id !== session.player_user_id || !bet.wallet_ledger_reference) {
      return json({ error: "SUCCESSFUL_RELATED_BET_NOT_FOUND" }, 409);
    }
    return json({ verified: true, user_id: session.player_user_id,
      event_key: "bridge:" + game.id + ":" + settlement.id + ":referral-turnover",
      stake_amount: bet.amount, returned_amount: settlement.amount,
      source_bet_ledger_id: bet.wallet_ledger_reference });
  }

  if (action === "wallet_authorize") {
    const requiredScope = String(body.required_scope ?? "");
    if (!["bet:debit", "settlement:credit", "refund"].includes(requiredScope) || !hasScope(game, requiredScope)) {
      return json({ error: "WALLET_SCOPE_DENIED" }, 403);
    }
    const session = await authenticateSession(req, game.id);
    if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);
    return json({
      authorized: true,
      game_id: game.id,
      player_user_id: session.player_user_id,
      session_id: session.id,
      scope: requiredScope,
    });
  }

  if (action === "create_session") {
    if (!hasScope(game, "session:create")) return json({ error: "SCOPE_DENIED" }, 403);
    const authHeader = req.headers.get("authorization") ?? "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const playerId = await authenticatePlayer(accessToken);
    if (!playerId) return json({ error: "INVALID_PLAYER_SESSION" }, 401);
    const ttl = Number(body.ttl_seconds ?? 3600);
    if (!Number.isInteger(ttl) || ttl < 60 || ttl > 43200) return json({ error: "INVALID_SESSION_TTL" }, 400);
    const sessionToken = randomToken();
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    const { data, error } = await db.from("bridge_sessions").insert({
      game_id: game.id,
      player_user_id: playerId,
      session_token_hash: await sha256(sessionToken),
      expires_at: expiresAt,
      metadata: {},
    }).select("id,issued_at,expires_at").single();
    if (error || !data) return json({ error: "SESSION_CREATE_FAILED" }, 500);
    return json({
      session_id: data.id,
      session_token: sessionToken,
      issued_at: data.issued_at,
      expires_at: data.expires_at,
      contract_version: game.contract_version,
    }, 201);
  }

  if (action === "close_session") {
    if (!hasScope(game, "session:close")) return json({ error: "SCOPE_DENIED" }, 403);
    const session = await authenticateSession(req, game.id);
    if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);
    const { error } = await db.from("bridge_sessions")
      .update({ status: "closed", closed_at: new Date().toISOString() })
      .eq("id", session.id).eq("status", "active");
    if (error) return json({ error: "SESSION_CLOSE_FAILED" }, 500);
    return json({ session_id: session.id, status: "closed" });
  }

  if (action === "operation_status") {
    if (!hasScope(game, "operation:read")) return json({ error: "SCOPE_DENIED" }, 403);
    const session = await authenticateSession(req, game.id);
    if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);
    const key = String(body.idempotency_key ?? "");
    if (key.length < 8 || key.length > 128) return json({ error: "INVALID_IDEMPOTENCY_KEY" }, 400);
    const { data, error } = await db.from("bridge_operations")
      .select("id,operation_type,external_event_id,amount,currency,status,wallet_ledger_reference,result,created_at,updated_at")
      .eq("game_id", game.id).eq("session_id", session.id).eq("idempotency_key", key).maybeSingle();
    if (error) return json({ error: "OPERATION_LOOKUP_FAILED" }, 500);
    if (!data) return json({ error: "OPERATION_NOT_FOUND" }, 404);
    return json({ operation: data });
  }

  const opType = action === "bet_debit" ? "bet_debit"
    : action === "settlement_credit" ? "settlement_credit"
    : action === "refund" ? "refund" : null;
  if (!opType) return json({ error: "UNKNOWN_ACTION" }, 400);
  const requiredScope = opType === "bet_debit" ? "bet:debit"
    : opType === "settlement_credit" ? "settlement:credit" : "refund";
  if (!hasScope(game, requiredScope)) return json({ error: "SCOPE_DENIED" }, 403);
  const session = await authenticateSession(req, game.id);
  if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);

  const idempotencyKey = String(body.idempotency_key ?? "");
  const externalEventId = String(body.external_event_id ?? "");
  const amountText = String(body.amount ?? "");
  const validAmountText = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/.test(amountText);
  const amount = validAmountText ? Number(amountText) : NaN;
  const relatedId = body.related_operation_id == null ? null : String(body.related_operation_id);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128 ||
      externalEventId.length < 1 || externalEventId.length > 160 ||
      !validAmountText || !Number.isFinite(amount) || (amount <= 0 && opType !== "settlement_credit")) {
    return json({ error: "INVALID_OPERATION_INPUT" }, 400);
  }
  if ((opType === "settlement_credit" || opType === "refund") && !relatedId) {
    return json({ error: "RELATED_BET_OPERATION_REQUIRED" }, 400);
  }
  let relatedOperation: any = null;
  if (relatedId) {
    const { data: related, error } = await db.from("bridge_operations")
      .select("id,operation_type,status,game_id,session_id,player_user_id,amount,wallet_ledger_reference")
      .eq("id", relatedId).maybeSingle();
    if (error || !related || related.game_id !== game.id || related.session_id !== session.id ||
        related.player_user_id !== session.player_user_id ||
        related.operation_type !== "bet_debit" || related.status !== "succeeded") {
      return json({ error: "RELATED_BET_NOT_SUCCESSFULLY_DEBITED" }, 409);
    }
    relatedOperation = related;
    if (!related.wallet_ledger_reference) return json({ error: "RELATED_BET_LEDGER_REFERENCE_MISSING" }, 409);
  }
  const request = {
    operation_type: opType,
    game_id: game.id,
    session_id: session.id,
    player_user_id: session.player_user_id,
    idempotency_key: idempotencyKey,
    external_event_id: externalEventId,
    related_operation_id: relatedId,
    amount: amount.toFixed(2),
    currency: "BDT",
  };
  const requestHash = await sha256(stableHashPayload(request));
  const { data: existing, error: existingError } = await db.from("bridge_operations")
    .select("id,request_hash,status,result,created_at")
    .eq("game_id", game.id).eq("idempotency_key", idempotencyKey).maybeSingle();
  if (existingError) return json({ error: "IDEMPOTENCY_LOOKUP_FAILED" }, 500);
  let operationId: string;
  if (existing) {
    if (!safeEqual(existing.request_hash, requestHash)) {
      return json({ error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" }, 409);
    }
    if (existing.status === "succeeded") {
      if (opType === "settlement_credit") {
        const referral = await processReferralTurnover(req.headers.get("x-game-key") ?? "",
          req.headers.get("x-bridge-session") ?? "", existing.id);
        if (!referral.ok) return json({ operation_id: existing.id, status: "succeeded", result: existing.result,
          referral_turnover: { status: "retry_required", details: referral.payload }, replayed: true }, 503);
        return json({ operation_id: existing.id, status: existing.status, result: existing.result,
          referral_turnover: referral.payload?.referral_turnover ?? null, replayed: true });
      }
      return json({ operation_id: existing.id, status: existing.status, result: existing.result, replayed: true });
    }
    operationId = existing.id;
    await db.from("bridge_operations").update({ status: "pending", updated_at: new Date().toISOString() })
      .eq("id", existing.id);
  } else {
    const { data: operation, error: insertError } = await db.from("bridge_operations").insert({
      ...request,
      request_hash: requestHash,
      status: "pending",
      result: {},
    }).select("id,status,created_at").single();
    if (insertError) {
      if (insertError.code === "23505") {
        return json({ error: "DUPLICATE_EVENT_OR_IDEMPOTENCY_CONFLICT" }, 409);
      }
      return json({ error: "OPERATION_RECORD_FAILED" }, 500);
    }
    operationId = operation.id;
  }

  const gameKey = req.headers.get("x-game-key") ?? "";
  const bridgeSession = req.headers.get("x-bridge-session") ?? "";
  const walletRequest = {
    action: "apply_operation",
    game_id: game.id,
    operation_type: opType,
    amount: amount.toFixed(2),
    idempotency_key: idempotencyKey,
    external_event_id: externalEventId,
    related_bet_ledger_id: relatedOperation?.wallet_ledger_reference ?? null,
  };
  let walletResponse: Response;
  try {
    walletResponse = await fetch(PROJECT1_WALLET_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": PROJECT1_ANON_KEY,
        "x-game-key": gameKey,
        "x-bridge-session": bridgeSession,
      },
      body: JSON.stringify(walletRequest),
    });
  } catch {
    const unavailable = { code: "WALLET_API_UNAVAILABLE", message: "Central wallet API could not be reached; operation remains pending and no success is reported." };
    await db.from("bridge_operations").update({ status: "pending", result: unavailable, updated_at: new Date().toISOString() }).eq("id", operationId);
    return json({ operation_id: operationId, status: "pending", result: unavailable }, 503);
  }
  const walletPayload = await walletResponse.json().catch(() => ({ error: "INVALID_WALLET_API_RESPONSE" }));
  if (!walletResponse.ok || !walletPayload?.operation?.success) {
    const failure = { code: walletPayload?.error ?? "WALLET_OPERATION_FAILED", details: walletPayload };
    await db.from("bridge_operations").update({ status: "pending", result: failure, updated_at: new Date().toISOString() }).eq("id", operationId);
    return json({ operation_id: operationId, status: "pending", result: failure }, walletResponse.status >= 400 ? walletResponse.status : 503);
  }

  const walletOperation = walletPayload.operation;
  const { error: updateError } = await db.from("bridge_operations").update({
    status: "succeeded",
    wallet_ledger_reference: walletOperation.ledger_id ?? null,
    result: walletOperation,
    updated_at: new Date().toISOString(),
  }).eq("id", operationId);
  if (updateError) {
    return json({ operation_id: operationId, status: "pending", error: "BRIDGE_OPERATION_FINALIZE_FAILED" }, 503);
  }
  let referralTurnover: unknown = null;
  if (opType === "settlement_credit") {
    const referral = await processReferralTurnover(gameKey, bridgeSession, operationId);
    if (!referral.ok) return json({ operation_id: operationId, status: "succeeded", result: walletOperation,
      referral_turnover: { status: "retry_required", details: referral.payload }, replayed: Boolean(existing) }, 503);
    referralTurnover = referral.payload?.referral_turnover ?? null;
  }
  return json({ operation_id: operationId, status: "succeeded", result: walletOperation,
    referral_turnover: referralTurnover, replayed: Boolean(existing) });
});
