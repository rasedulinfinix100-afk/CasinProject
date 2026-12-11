import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const PROJECT1_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2b3VmZ3JjenJidGpyeWd1eWVrayIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzk2NzI4OTAyLCJleHAiOjIxMTIzMDQ5MDJ9.OCiTdDtEmVpmDxiaadFCqxJCl_d6GR6jY7a46s76EGU";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const defaults = {
  game_enabled: false, maintenance_mode: false, emergency_stop: false,
  min_bet_bdt: 1, max_bet_bdt: 25000, min_crash_multiplier: null, revision: 0,
};
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function requireMainAdmin(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  let user: { id?: string } | null = null;
  try {
    const authResponse = await fetch(PROJECT1_URL + "/auth/v1/user", {
      headers: { apikey: PROJECT1_ANON_KEY, Authorization: header },
    });
    if (!authResponse.ok) return null;
    user = await authResponse.json();
  } catch { return null; }
  if (!user?.id) return null;
  // Match the established Main Admin rule used by Referral, Promo Bonus and Support:
  // the same authenticated UID must hold active main_admin roles in BOTH
  // deposit_admin_roles and withdrawal_admin_roles in Project 1.
  // referral-system's admin_check performs only these two minimal role lookups;
  // no Project 1 schema, function, data or financial logic is changed here.
  try {
    const permissionResponse = await fetch(PROJECT1_URL + "/functions/v1/referral-system", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: PROJECT1_ANON_KEY, Authorization: header },
      body: JSON.stringify({ action: "admin_check" }),
    });
    if (!permissionResponse.ok) return null;
    const permission = await permissionResponse.json();
    if (permission?.authorized !== true) return null;
    return { id: user.id };
  } catch { return null; }
}

async function readConfig() {
  const { data, error } = await db.from("bridge_games").select("status,config")
    .eq("game_key", "aviator").single();
  if (error || !data) throw new Error("AVIATOR_REGISTRATION_UNAVAILABLE");
  return {
    registration_status: data.status,
    settings: { ...defaults, ...(data.config?.aviator ?? {}) },
    audit_history: Array.isArray(data.config?.aviator_admin_audit) ? data.config.aviator_admin_audit : [],
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!supabaseUrl || !serviceKey) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);
  const admin = await requireMainAdmin(req);
  if (!admin) return reply({ error: "MAIN_ADMIN_PERMISSION_REQUIRED" }, 403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const action = String(body.action ?? "");
  if (action === "admin_check") return reply({ authorized: true });
  if (action === "get") {
    try { return reply(await readConfig()); }
    catch { return reply({ error: "AVIATOR_CONFIG_UNAVAILABLE" }, 503); }
  }
  if (action !== "update") return reply({ error: "UNKNOWN_ACTION" }, 400);
  const settings = body.settings;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!settings || typeof settings !== "object" || Array.isArray(settings) || reason.length < 5 || reason.length > 500)
    return reply({ error: "INVALID_CONFIGURATION_REQUEST" }, 400);
  const allowed = ["game_enabled","maintenance_mode","emergency_stop","min_bet_bdt","max_bet_bdt","min_crash_multiplier"];
  if (Object.keys(settings).length !== allowed.length || Object.keys(settings).some((key) => !allowed.includes(key)))
    return reply({ error: "INVALID_CONFIGURATION_FIELDS" }, 400);
  const { data, error } = await db.rpc("aviator_admin_config_update", {
    p_admin_id: admin.id, p_settings: settings, p_reason: reason,
  });
  if (error) {
    const status = error.code === "22023" ? 422 : error.code === "P0002" ? 404 : 500;
    return reply({ error: status === 422 ? "INVALID_CONFIGURATION_VALUE" : "CONFIGURATION_UPDATE_FAILED" }, status);
  }
  return reply({ updated: true, ...data });
});
