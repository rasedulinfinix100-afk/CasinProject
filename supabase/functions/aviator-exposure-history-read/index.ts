import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://rasedulinfinix100-afk.github.io",
  "http://localhost:3000",
]);
const db = createClient(PROJECT_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const encoder = new TextEncoder();

function responseHeaders(origin: string | null) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    "Pragma": "no-cache",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}
function reply(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) });
}
async function sha256(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}
function credentialsValid(config: any) {
  const configuredAt = Date.parse(String(config?.updated_at ?? ""));
  const duration = Number(config?.session_duration_minutes ?? 10);
  if (!Number.isFinite(configuredAt) || !Number.isInteger(duration) || duration < 1 || duration > 1440) return false;
  return configuredAt + duration * 60 * 1000 > Date.now();
}
function isAvailable(config: any) {
  return !!config && config.enabled === true && config.hidden === false &&
    !!config.username_salt && !!config.username_hash &&
    !!config.password_salt && !!config.password_hash;
}
async function readActiveSession(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const { data, error } = await db.from("aviator_exposure_sessions")
    .select("token_hash,stage,expires_at,revoked_at")
    .eq("token_hash", tokenHash)
    .eq("stage", "active")
    .is("revoked_at", null)
    .maybeSingle();
  if (error || !data || Date.parse(String(data.expires_at)) <= Date.now()) return null;
  return data;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "NOT_FOUND" }, 404, null);
  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 404 });
    return new Response(null, { status: 204, headers: responseHeaders(origin) });
  }
  if (req.method !== "POST") return reply({ error: "NOT_FOUND" }, 404, origin);
  if (!PROJECT_URL || !SERVICE_KEY) return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin);

  const rawBody = await req.text().catch(() => "");
  if (new TextEncoder().encode(rawBody).length > 2048) return reply({ error: "INVALID_REQUEST" }, 413, origin);
  const body = (() => { try { return JSON.parse(rawBody); } catch { return null; } })();
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "read_history") {
    return reply({ error: "INVALID_REQUEST" }, 400, origin);
  }
  if (typeof body.access_token !== "string") return reply({ error: "ACCESS_REQUIRED" }, 401, origin);

  try {
    const { data: config, error: configError } = await db.from("aviator_exposure_config")
      .select("enabled,hidden,username_salt,username_hash,password_salt,password_hash,updated_at,session_duration_minutes")
      .eq("id", 1)
      .maybeSingle();
    if (configError) return reply({ error: "CONFIGURATION_UNAVAILABLE" }, 503, origin);
    if (!isAvailable(config)) return reply({ error: "NOT_FOUND" }, 404, origin);
    if (!credentialsValid(config)) return reply({ error: "CREDENTIAL_VALIDATION_EXPIRED" }, 401, origin);

    const session = await readActiveSession(body.access_token);
    if (!session) return reply({ error: "ACCESS_EXPIRED" }, 401, origin);

    const { data, error } = await db.from("aviator_rounds")
      .select("round_no,crash_multiplier")
      .eq("phase", "crashed")
      .order("round_no", { ascending: false })
      .limit(8);
    if (error) return reply({ error: "HISTORY_READ_FAILED" }, 503, origin);

    const items = (data ?? []).flatMap((item: { round_no: number; crash_multiplier: number | string | null }) => {
      const multiplier = Number(item.crash_multiplier);
      if (!Number.isFinite(multiplier) || multiplier <= 0) return [];
      return [{ id: item.round_no, round_no: item.round_no, multiplier }];
    });
    return reply({ items, session_expires_at: session.expires_at }, 200, origin);
  } catch {
    return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin);
  }
});
