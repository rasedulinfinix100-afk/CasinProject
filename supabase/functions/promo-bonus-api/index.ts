import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://rasedulinfinix100-afk.github.io",
  "http://localhost:3000",
  "http://localhost:3001",
]);
function corsHeaders(origin: string | null) {
  return {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-promo-internal-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}
function reply(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Promo Bonus service is not configured" }, 503, origin);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    // Reserved for a trusted game-settlement backend. Not callable from player/admin sessions.
    if (action === "process_turnover_event") {
      const expected = Deno.env.get("PROMO_BONUS_INTERNAL_SECRET");
      const supplied = req.headers.get("x-promo-internal-secret");
      if (!expected || !supplied || supplied !== expected) return reply({ error: "Internal settlement authorization required" }, 401, origin);
      const userId = String(body.user_id ?? "");
      const eventKey = String(body.event_key ?? "");
      if (!uuid.test(userId) || eventKey.length < 8 || eventKey.length > 160) return reply({ error: "Invalid settlement event" }, 400, origin);
      const { data, error } = await db.rpc("promo_bonus_process_turnover_event", {
        p_user_id: userId,
        p_event_key: eventKey,
        p_stake: Number(body.stake ?? 0),
        p_returned: Number(body.returned ?? 0),
        p_settlement_status: String(body.settlement_status ?? "settled"),
      });
      if (error) throw error;
      return reply(data, 200, origin);
    }

    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in required" }, 401, origin);
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await auth.auth.getUser(authorization.slice(7));
    if (authError || !user) return reply({ error: "Invalid session" }, 401, origin);

    const isMainAdmin = async () => {
      const [{ data: depositRole, error: depositError }, { data: withdrawalRole, error: withdrawalError }] = await Promise.all([
        db.from("deposit_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
        db.from("withdrawal_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
      ]);
      if (depositError || withdrawalError) throw new Error("Could not verify Promo Bonus admin access");
      return !!depositRole && !!withdrawalRole;
    };
    const requireAdmin = async () => {
      if (!(await isMainAdmin())) throw new Response(JSON.stringify({ error: "Promo Bonus Main Admin access required" }), { status: 403 });
    };

    if (action === "player_status") {
      const { data, error } = await db.rpc("promo_bonus_player_status", { p_user_id: user.id });
      if (error) throw error;
      return reply(data, 200, origin);
    }
    if (action === "claim") {
      const code = String(body.code ?? "").trim().toUpperCase();
      const key = String(body.idempotency_key ?? "");
      if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) || key.length < 12 || key.length > 100) {
        return reply({ error: "Enter a valid Promo Code and try again." }, 400, origin);
      }
      const { data, error } = await db.rpc("promo_bonus_claim", {
        p_user_id: user.id,
        p_code: code,
        p_idempotency_key: key,
      });
      if (error) {
        const rawMessage = error.message || "Promo Code claim failed";
        const lowerMessage = rawMessage.toLowerCase();
        // Expected Promo Code validation failures are normal claim outcomes, not transport/server errors.
        // Return HTTP 200 with a stable error code so the Player UI can show a friendly modal.
        let errorCode = "CLAIM_REJECTED";
        let message = "We could not claim this Promo Code. Please try again.";
        if (error.code === "P0002" || lowerMessage.includes("promo code is invalid")) {
          errorCode = "INVALID_PROMO_CODE";
          message = "Invalid Promo Code. Please check the code and try again.";
        } else if (lowerMessage.includes("already") && lowerMessage.includes("claim")) {
          errorCode = "ALREADY_CLAIMED";
          message = "You have already claimed this Promo Code.";
        } else if (lowerMessage.includes("disabled")) {
          errorCode = "PROMO_CODE_DISABLED";
          message = "This Promo Code is currently unavailable.";
        } else if (lowerMessage.includes("expired")) {
          errorCode = "PROMO_CODE_EXPIRED";
          message = "This Promo Code has expired.";
        } else if (lowerMessage.includes("not active yet")) {
          errorCode = "PROMO_CODE_NOT_STARTED";
          message = "This Promo Code is not active yet.";
        } else if (lowerMessage.includes("claim limit")) {
          errorCode = "PROMO_CODE_LIMIT_REACHED";
          message = "This Promo Code has reached its claim limit.";
        }
        return reply({ error_code: errorCode, error: message, claimed: false }, 200, origin);
      }
      return reply(data, 200, origin);
    }

    if (["admin_check", "admin_list", "admin_create", "admin_update", "admin_claims", "admin_audit"].includes(action)) {
      if (!(await isMainAdmin())) return reply({ error: "Promo Bonus Main Admin access required" }, 403, origin);
      if (action === "admin_check") return reply({ authorized: true }, 200, origin);
      if (action === "admin_list") {
        const { data, error } = await db.rpc("promo_bonus_admin_list", { p_admin_id: user.id });
        if (error) throw error;
        return reply(data, 200, origin);
      }
      if (action === "admin_create") {
        const { data, error } = await db.rpc("promo_bonus_admin_create", {
          p_admin_id: user.id,
          p_code: String(body.code ?? ""),
          p_bonus_amount: Number(body.bonus_amount),
          p_turnover_multiplier: Number(body.turnover_multiplier),
          p_max_claims: Number(body.max_claims),
          p_starts_at: String(body.starts_at ?? ""),
          p_expires_at: String(body.expires_at ?? ""),
        });
        if (error) throw error;
        return reply(data, 201, origin);
      }
      if (action === "admin_update") {
        const codeId = String(body.code_id ?? "");
        if (!uuid.test(codeId)) return reply({ error: "Select a valid Promo Code." }, 400, origin);
        const { data, error } = await db.rpc("promo_bonus_admin_update", {
          p_admin_id: user.id,
          p_code_id: codeId,
          p_bonus_amount: Number(body.bonus_amount),
          p_turnover_multiplier: Number(body.turnover_multiplier),
          p_max_claims: Number(body.max_claims),
          p_starts_at: String(body.starts_at ?? ""),
          p_expires_at: String(body.expires_at ?? ""),
          p_is_active: body.is_active === true,
        });
        if (error) throw error;
        return reply(data, 200, origin);
      }
      if (action === "admin_claims") {
        const codeId = body.code_id == null || body.code_id === "" ? null : String(body.code_id);
        if (codeId && !uuid.test(codeId)) return reply({ error: "Invalid Promo Code filter." }, 400, origin);
        const { data, error } = await db.rpc("promo_bonus_admin_claims", { p_admin_id: user.id, p_code_id: codeId });
        if (error) throw error;
        return reply(data, 200, origin);
      }
      const { data, error } = await db.rpc("promo_bonus_admin_audit", { p_admin_id: user.id });
      if (error) throw error;
      return reply(data, 200, origin);
    }
    return reply({ error: "Unknown Promo Bonus action" }, 400, origin);
  } catch (error) {
    if (error instanceof Response) return error;
    const message = error instanceof Error ? error.message : "Promo Bonus operation failed";
    console.error("promo-bonus-api:", message);
    return reply({ error: message }, 400, origin);
  }
});