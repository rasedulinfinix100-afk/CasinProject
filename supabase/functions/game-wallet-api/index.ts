import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT2_URL = "https://tvmzoquucfxtqddmftid.supabase.co";
const PROJECT2_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJNywiHVAblgR473759vzis0AECQPKyEQMIU";
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const validUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!Deno.env.get("SUPABASE_URL") || !Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return reply({ error: "FUNCTION_CONFIGURATION_ERROR" }, 503);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  if (body.action === "health") return reply({ service: "game-wallet-api", version: "1.0.0", status: "operational", currency: "BDT", mode: "server-to-server" });
  if (body.action !== "apply_operation") return reply({ error: "UNKNOWN_ACTION" }, 400);

  const gameKey = req.headers.get("x-game-key") ?? "";
  const bridgeSession = req.headers.get("x-bridge-session") ?? "";
  if (gameKey.length < 32 || gameKey.length > 256 || bridgeSession.length < 32 || bridgeSession.length > 256) return reply({ error: "BRIDGE_CREDENTIALS_REQUIRED" }, 401);

  const gameIdInput = body.game_id;
  const operationType = body.operation_type;
  const idempotencyKey = body.idempotency_key;
  const externalEventId = body.external_event_id;
  const amountText = String(body.amount ?? "");
  const relatedBetLedgerId = body.related_bet_ledger_id == null ? null : body.related_bet_ledger_id;
  const validAmount = /^(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?$/.test(amountText);
  const amount = validAmount ? Number(amountText) : NaN;
  if (!validUuid(gameIdInput) || !["bet_debit", "settlement_credit", "refund"].includes(operationType) ||
      typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 128 ||
      typeof externalEventId !== "string" || externalEventId.length < 1 || externalEventId.length > 160 ||
      !validAmount || !Number.isFinite(amount) || amount < 0 || (operationType !== "settlement_credit" && amount <= 0) ||
      ((operationType === "settlement_credit" || operationType === "refund") && !validUuid(relatedBetLedgerId))) {
    return reply({ error: "INVALID_OPERATION_INPUT" }, 400);
  }

  const keyHash = await sha256(gameKey);
  const { data: client, error: clientError } = await db.from("game_wallet_clients")
    .select("game_id,status,allowed_scopes").eq("api_key_hash", keyHash).maybeSingle();
  if (clientError || !client || client.status !== "active" || client.game_id !== gameIdInput) return reply({ error: "GAME_WALLET_CLIENT_NOT_AUTHORIZED" }, 401);
  const requiredScope = operationType === "bet_debit" ? "bet:debit" :
    operationType === "settlement_credit" ? "settlement:credit" : "refund";
  if (!Array.isArray(client.allowed_scopes) || !client.allowed_scopes.includes(requiredScope)) return reply({ error: "WALLET_SCOPE_DENIED" }, 403);

  let authorization: Response;
  try {
    authorization = await fetch(PROJECT2_URL + "/functions/v1/universal-gaming-bridge", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": PROJECT2_ANON_KEY, "x-game-key": gameKey, "x-bridge-session": bridgeSession },
      body: JSON.stringify({ action: "wallet_authorize", required_scope: requiredScope }),
    });
  } catch {
    return reply({ error: "BRIDGE_AUTHORIZATION_UNAVAILABLE" }, 503);
  }
  const authorized = await authorization.json().catch(() => null);
  if (!authorization.ok || !authorized?.authorized || authorized.game_id !== gameIdInput || !validUuid(authorized.player_user_id)) {
    return reply({ error: "INVALID_OR_UNAUTHORIZED_BRIDGE_SESSION" }, 401);
  }

  const requestShape = {
    game_id: gameIdInput, player_user_id: authorized.player_user_id, operation_type: operationType,
    amount: amount.toFixed(2), idempotency_key: idempotencyKey, external_event_id: externalEventId,
    related_bet_ledger_id: relatedBetLedgerId,
  };
  const requestHash = await sha256(JSON.stringify(requestShape));
  const { data, error } = await db.rpc("game_wallet_apply_operation", {
    p_game_id: gameIdInput, p_user_id: authorized.player_user_id, p_operation_type: operationType,
    p_amount: amount, p_idempotency_key: idempotencyKey, p_external_event_id: externalEventId,
    p_request_hash: requestHash, p_related_bet_ledger_id: relatedBetLedgerId,
  });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 422 :
      error.code === "23505" ? 409 : error.code === "P0002" ? 404 : 500;
    return reply({ error: "WALLET_OPERATION_REJECTED", code: error.code ?? "DATABASE_ERROR", message: error.message }, status);
  }
  return reply({ operation: data });
});