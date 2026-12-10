import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const BRIDGE_VERSION = "1.0.0";
const PROJECT1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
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
      wallet_adapter: "unavailable",
      money_operations_enabled: false,
    });
  }

  const game = await authenticateGame(req);
  if (!game) return json({ error: "INVALID_GAME_CREDENTIAL" }, 401);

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
    : opType === "settlement_credit" ? "settlement:credit" : "bet:debit";
  if (!hasScope(game, requiredScope)) return json({ error: "SCOPE_DENIED" }, 403);
  const session = await authenticateSession(req, game.id);
  if (!session) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401);

  const idempotencyKey = String(body.idempotency_key ?? "");
  const externalEventId = String(body.external_event_id ?? "");
  const amountText = String(body.amount ?? "");
  const validAmountText = /^(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?$/.test(amountText);
  const amount = validAmountText ? Number(amountText) : NaN;
  const relatedId = body.related_operation_id == null ? null : String(body.related_operation_id);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128 ||
      externalEventId.length < 1 || externalEventId.length > 160 ||
      !validAmountText || !Number.isFinite(amount) || amount <= 0) {
    return json({ error: "INVALID_OPERATION_INPUT" }, 400);
  }
  if ((opType === "settlement_credit" || opType === "refund") && !relatedId) {
    return json({ error: "RELATED_BET_OPERATION_REQUIRED" }, 400);
  }
  if (relatedId) {
    const { data: related, error } = await db.from("bridge_operations")
      .select("id,operation_type,status,game_id,session_id,player_user_id")
      .eq("id", relatedId).maybeSingle();
    if (error || !related || related.game_id !== game.id || related.session_id !== session.id ||
        related.player_user_id !== session.player_user_id ||
        related.operation_type !== "bet_debit" || related.status !== "succeeded") {
      return json({ error: "RELATED_BET_NOT_SUCCESSFULLY_DEBITED" }, 409);
    }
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
  if (existing) {
    if (!safeEqual(existing.request_hash, requestHash)) {
      return json({ error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" }, 409);
    }
    return json({ operation_id: existing.id, status: existing.status, result: existing.result, replayed: true }, 503);
  }

  const blockedResult = {
    code: "WALLET_INTERFACE_UNAVAILABLE",
    message: "The central Project 1 wallet has no approved atomic gaming debit/credit API. No funds were moved.",
    retryable_after_adapter: true,
  };
  const { data: operation, error: insertError } = await db.from("bridge_operations").insert({
    ...request,
    request_hash: requestHash,
    status: "blocked_wallet_unavailable",
    result: blockedResult,
  }).select("id,status,created_at").single();
  if (insertError) {
    if (insertError.code === "23505") {
      const { data: raced } = await db.from("bridge_operations")
        .select("id,request_hash,status,result").eq("game_id", game.id)
        .eq("idempotency_key", idempotencyKey).maybeSingle();
      if (raced && safeEqual(raced.request_hash, requestHash)) {
        return json({ operation_id: raced.id, status: raced.status, result: raced.result, replayed: true }, 503);
      }
      return json({ error: "DUPLICATE_EVENT_OR_IDEMPOTENCY_CONFLICT" }, 409);
    }
    return json({ error: "OPERATION_RECORD_FAILED" }, 500);
  }
  return json({ operation_id: operation.id, status: operation.status, result: blockedResult, replayed: false }, 503);
});
