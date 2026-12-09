import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://rasedulinfinix100-afk.github.io",
  "http://localhost:3000",
  "http://localhost:3001",
]);
function headers(origin: string | null) {
  return {
    ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}
function reply(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: headers(origin) });
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in required" }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Referral service is not configured" }, 503, origin);

  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await auth.auth.getUser(authorization.slice(7));
  if (authError || !user) return reply({ error: "Invalid session" }, 401, origin);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    if (action === "player_data") {
      const { data, error } = await db.rpc("referral_get_player_data", { p_user_id: user.id });
      if (error) throw error;
      return reply(data, 200, origin);
    }
    if (action === "transfer") {
      const amount = Number(body.amount);
      const key = String(body.idempotency_key ?? "");
      if (!Number.isFinite(amount) || amount <= 0 || !uuid.test(user.id) || key.length < 12 || key.length > 100) {
        return reply({ error: "Enter a valid transfer amount and retry key" }, 400, origin);
      }
      const { data, error } = await db.rpc("referral_transfer_to_main_wallet", {
        p_user_id: user.id, p_amount: amount, p_idempotency_key: key,
      });
      if (error) throw error;
      return reply(data, 200, origin);
    }
    if (action === "admin_check" || action === "admin_data" || action === "admin_save") {
      const [{ data: depositRole, error: depositError }, { data: withdrawalRole, error: withdrawalError }] = await Promise.all([
        db.from("deposit_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
        db.from("withdrawal_admin_roles").select("user_id").eq("user_id", user.id).eq("role", "main_admin").eq("is_active", true).maybeSingle(),
      ]);
      if (depositError || withdrawalError || !depositRole || !withdrawalRole) {
        return reply({ error: "Referral Main Admin access required" }, 403, origin);
      }
      if (action === "admin_check") return reply({ authorized: true }, 200, origin);

      if (action === "admin_data") {
        const { data, error } = await db.rpc("referral_admin_get_data", { p_admin_id: user.id });
        if (error) throw error;
        return reply(data, 200, origin);
      }
      const { data, error } = await db.rpc("referral_admin_update_settings", {
        p_admin_id: user.id,
        p_signup_enabled: body.signup_enabled === true,
        p_signup_amount: Number(body.signup_amount),
        p_deposit_enabled: body.deposit_enabled === true,
        p_deposit_per_100: Number(body.deposit_per_100),
        p_withdrawal_enabled: body.withdrawal_enabled === true,
        p_withdrawal_per_100: Number(body.withdrawal_per_100),
      });
      if (error) throw error;
      return reply(data, 200, origin);
    }
    return reply({ error: "Unknown Referral action" }, 400, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Referral operation failed";
    console.error("referral-system:", message);
    const status = /permission|required|self-referral|locked/i.test(message) ? 403 : 400;
    return reply({ error: message }, status, origin);
  }
});
