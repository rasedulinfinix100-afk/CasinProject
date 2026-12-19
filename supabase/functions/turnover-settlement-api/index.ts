import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-reward-engine-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const uuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const expected = Deno.env.get("REWARD_ENGINE_SHARED_SECRET") ?? "";
  const supplied = req.headers.get("x-reward-engine-secret") ?? "";
  if (expected.length < 32 || !safeEqual(expected, supplied)) return reply({ error: "INTERNAL_AUTHORIZATION_REQUIRED" }, 401);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !service) return reply({ error: "SERVICE_CONFIGURATION_UNAVAILABLE" }, 503);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const userId = body.player_user_id;
  const betId = body.source_bet_id;
  const game = String(body.game_key ?? "").trim().toLowerCase();
  const stake = Number(body.bet_amount_bdt);
  const returned = Number(body.returned_amount_bdt ?? 0);
  const status = String(body.source_status ?? "");
  const settledAt = body.settled_at;
  if (!uuid(userId) || !uuid(betId) || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(game) ||
      !Number.isFinite(stake) || stake <= 0 || !Number.isFinite(returned) || returned < 0 ||
      !["settled", "cashed_out", "lost", "completed"].includes(status) || !Number.isFinite(Date.parse(String(settledAt)))) {
    return reply({ error: "INVALID_SETTLEMENT_EVENT" }, 400);
  }

  const eventKey = "reward:" + game + ":" + betId;
  const normalizedStatus = "settled";
  try {
    const [{ data: depositTurnover, error: depositLookupError }, { data: promoTurnover, error: promoLookupError }] = await Promise.all([
      db.from("deposit_turnovers").select("id,activated_at").eq("user_id", userId).eq("status", "active").order("created_at", { ascending: true }).limit(1).maybeSingle(),
      db.from("promo_bonus_turnovers").select("id,created_at").eq("user_id", userId).eq("status", "active").order("created_at", { ascending: true }).limit(1).maybeSingle()
    ]);
    if (depositLookupError || promoLookupError) return reply({ error: "TURNOVER_LOOKUP_FAILED" }, 503);
    const eventTime = Date.parse(String(settledAt));
    const depositEligible = !!depositTurnover && (!depositTurnover.activated_at || eventTime >= Date.parse(depositTurnover.activated_at));
    const promoEligible = !!promoTurnover && eventTime >= Date.parse(promoTurnover.created_at);
    const [deposit, promo] = await Promise.all([
      depositEligible ? db.rpc("deposit_process_turnover_event", {
        p_user_id: userId, p_event_key: eventKey, p_event_type: "settled_bet",
        p_stake: stake, p_returned: returned, p_settlement_status: normalizedStatus,
        p_observed_balance: null, p_source_reference: betId
      }) : Promise.resolve({ data: { processed: false, reason: "no_eligible_active_deposit_turnover" }, error: null }),
      promoEligible ? db.rpc("promo_bonus_process_turnover_event", {
        p_user_id: userId, p_event_key: eventKey, p_stake: stake,
        p_returned: returned, p_settlement_status: normalizedStatus
      }) : Promise.resolve({ data: { processed: false, reason: "no_eligible_active_promo_turnover" }, error: null })
    ]);
    if (deposit.error || promo.error) {
      return reply({
        accepted: false,
        deposit: deposit.error ? { error: deposit.error.message } : deposit.data,
        promo: promo.error ? { error: promo.error.message } : promo.data
      }, 503);
    }
    return reply({ accepted: true, deposit: deposit.data, promo: promo.data });
  } catch {
    return reply({ error: "TURNOVER_PROCESSING_FAILED" }, 503);
  }
});
