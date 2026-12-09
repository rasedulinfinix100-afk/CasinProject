import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const header = req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return reply({ error: "Sign in required" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ error: "Server configuration unavailable" }, 500);
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await auth.auth.getUser(header.slice(7));
  if (authError || !user) return reply({ error: "Invalid session" }, 401);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    const call = async (fn: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await db.rpc(fn, { p_admin_id: user.id, ...args });
      if (error) throw error;
      return data;
    };
    if (action === "summary") {
      const [summary, canEditProfile, canAdjustWallet, canManageRoles] = await Promise.all([
        call("admin_user_dashboard_summary"),
        call("admin_user_has_permission", { p_permission: "profile_edit" }),
        call("admin_user_has_permission", { p_permission: "financial_adjust" }),
        call("admin_user_has_permission", { p_permission: "role_manage" }),
      ]);
      return reply({ admin_user_id: user.id, summary, permissions: { canEditProfile, canAdjustWallet, canManageRoles } });
    }
    if (action === "list") {
      const data = await call("admin_user_list", {
        p_query: typeof body.query === "string" ? body.query.slice(0, 120) : null,
        p_filter: ["all", "new", "existing"].includes(body.filter) ? body.filter : "all",
        p_page: Number(body.page) || 1,
        p_page_size: Number(body.page_size) || 20,
      });
      return reply(data);
    }
    if (action === "detail") {
      const target = String(body.user_id ?? "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(target))
        return reply({ error: "Invalid user ID" }, 400);
      return reply(await call("admin_user_detail", { p_target_user_id: target }));
    }
    if (action === "profile_update") {
      const target = String(body.user_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(target)) return reply({ error: "Invalid user ID" }, 400);
      if (!body.fields || typeof body.fields !== "object" || Array.isArray(body.fields))
        return reply({ error: "Profile fields are required" }, 400);
      return reply(await call("admin_user_update_profile", {
        p_target_user_id: target, p_fields: body.fields,
        p_reason: String(body.reason ?? "").slice(0, 500),
      }));
    }
    if (action === "wallet_adjustment") {
      const target = String(body.user_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(target)) return reply({ error: "Invalid user ID" }, 400);
      return reply(await call("admin_user_wallet_adjustment", {
        p_target_user_id: target,
        p_direction: String(body.direction ?? ""),
        p_amount: Number(body.amount),
        p_reason: String(body.reason ?? "").slice(0, 500),
        p_idempotency_key: String(body.idempotency_key ?? ""),
        p_category: ["deposit_adjustment", "withdrawal_adjustment", "wallet_adjustment"].includes(body.category) ? body.category : "wallet_adjustment",
      }));
    }
    if (action === "roles_list") return reply(await call("admin_user_roles_list"));
    if (action === "role_set") {
      const target = String(body.user_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(target)) return reply({ error: "Invalid user ID" }, 400);
      return reply(await call("admin_user_role_set", {
        p_target_user_id: target, p_granted: body.granted === true,
        p_reason: String(body.reason ?? "").slice(0, 500),
      }));
    }
    return reply({ error: "Unknown action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Admin User Dashboard operation failed";
    const status = /permission required|permission denied/i.test(message) ? 403 : 400;
    console.error("admin-user-dashboard:", message);
    return reply({ error: message }, status);
  }
});
