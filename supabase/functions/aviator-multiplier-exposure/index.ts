import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://rasedulinfinix100-afk.github.io",
  "http://localhost:3000",
]);
const db = createClient(PROJECT_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const encoder = new TextEncoder();
const ITERATIONS = 310000;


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
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(value: string) {
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
async function fingerprint(value: string) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(SERVICE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
async function sourceFingerprint(req: Request) {
  const raw = req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  return fingerprint("source:" + raw);
}
async function globalFingerprint() {
  return fingerprint("global:aviator-multiplier-exposure");
}
async function credentialHash(value: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(value), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256,
  );
  return { salt: hex(salt), hash: hex(new Uint8Array(bits)) };
}
async function verifyCredential(value: string, saltHex: string, expectedHex: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(value), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: ITERATIONS }, key, 256,
  ));
  const expected = fromHex(expectedHex);
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}
async function randomToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}
async function getConfig() {
  const { data, error } = await db.from("aviator_exposure_config").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error("CONFIG_READ_FAILED");
  return data;
}
function configured(config: any) {
  return !!config?.username_salt && !!config?.username_hash &&
    !!config?.password_salt && !!config?.password_hash;
}
function isAvailable(config: any) {
  return !!config && config.enabled === true && config.hidden === false && configured(config);
}
function credentialExpiry(config: any) {
  const configuredAt = Date.parse(String(config?.updated_at ?? ""));
  const duration = Number(config?.session_duration_minutes ?? 10);
  if (!Number.isFinite(configuredAt) || !Number.isInteger(duration) || duration < 1 || duration > 1440) return 0;
  return configuredAt + duration * 60 * 1000;
}
function credentialsValid(config: any) { return credentialExpiry(config) > Date.now(); }
async function requireMainAdmin(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ") || authorization.length > 8200) return null;
  try {
    const access = await fetch(PROJECT_URL + "/functions/v1/game-admin-access", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: ANON_KEY,
        Authorization: authorization,
      },
      body: JSON.stringify({
        action: "check",
        game_key: "aviator",
        required_permission: "manage_settings",
      }),
    });
    if (!access.ok) return null;
    const result = await access.json();
    if (result?.authorized !== true || result?.role !== "super_admin" || !result?.user_id) return null;
    return { id: result.user_id };
  } catch {
    return null;
  }
}
async function consumeAttempt(sourceHash: string, maxAttempts: number) {
  const { data, error } = await db.rpc("aviator_exposure_consume_attempt", {
    p_source_hash: sourceHash, p_max_attempts: maxAttempts,
  });
  if (error || !data) throw new Error("RATE_LIMIT_UNAVAILABLE");
  return data.allowed === true;
}
async function createSession(stage: "stage1" | "active", sourceHash: string, ttlMs: number) {
  const token = await randomToken();
  const tokenHash = await sha256(token);
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const { error } = await db.from("aviator_exposure_sessions").insert({
    token_hash: tokenHash, stage, source_hash: sourceHash, expires_at: expiresAt,
  });
  if (error) throw new Error("SESSION_CREATE_FAILED");
  return { token, expiresAt };
}
async function readSession(token: string, stage: "stage1" | "active") {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const { data, error } = await db.from("aviator_exposure_sessions")
    .select("token_hash,stage,source_hash,expires_at,revoked_at")
    .eq("token_hash", tokenHash).eq("stage", stage).is("revoked_at", null).maybeSingle();
  if (error || !data || new Date(data.expires_at).getTime() <= Date.now()) return null;
  return data;
}
async function invalidateAllSessions() {
  const { error } = await db.from("aviator_exposure_sessions").delete().neq("token_hash", "");
  if (error) throw new Error("SESSION_REVOKE_FAILED");
}
async function invalidatePendingSessions() {
  const { error } = await db.from("aviator_exposure_sessions").delete().eq("stage", "stage1");
  if (error) throw new Error("PENDING_SESSION_REVOKE_FAILED");
}
async function readPreparedRound() {
  const { data, error } = await db.from("aviator_rounds")
    .select("round_no,phase,crash_multiplier")
    .eq("phase", "waiting")
    .order("round_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("ROUND_READ_FAILED");
  if (!data || data.phase !== "waiting" || data.crash_multiplier == null) {
    return { prepared: false, status: "not_prepared" };
  }
  return {
    prepared: true,
    status: "waiting",
    round_no: data.round_no,
    multiplier: data.crash_multiplier,
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "NOT_FOUND" }, 404, null);
  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 404 });
    return new Response(null, { status: 204, headers: responseHeaders(origin) });
  }
  if (req.method !== "POST") return reply({ error: "NOT_FOUND" }, 404, origin);
  if (!PROJECT_URL || !SERVICE_KEY || !ANON_KEY) return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin);
  const rawBody = await req.text().catch(() => "");
  if (new TextEncoder().encode(rawBody).length > 4096) return reply({ error: "INVALID_REQUEST" }, 413, origin);
  const body = (() => { try { return JSON.parse(rawBody); } catch { return null; } })();
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_REQUEST" }, 400, origin);
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "admin_get" || action === "admin_save") {
    const admin = await requireMainAdmin(req);
    if (!admin) return reply({ error: "ADMIN_ACCESS_REQUIRED" }, 403, origin);
    let config: any;
    try { config = await getConfig(); }
    catch { return reply({ error: "CONFIGURATION_UNAVAILABLE" }, 503, origin); }

    if (action === "admin_get") {
      return reply({
        enabled: config?.enabled === true,
        hidden: config?.hidden !== false,
        credentials_configured: configured(config),
        credentials_valid: credentialsValid(config),
        credential_expires_at: credentialsValid(config) ? new Date(credentialExpiry(config)).toISOString() : null,
        session_duration_minutes: Number(config?.session_duration_minutes ?? 10),
        session_lifetime_seconds: Number(config?.session_duration_minutes ?? 10) * 60,
        stage1_lifetime_seconds: 300,
      }, 200, origin);
    }

    const allowedKeys = new Set(["action", "enabled", "hidden", "username", "password", "session_duration_minutes"]);
    if (Object.keys(body).some((key) => !allowedKeys.has(key))) return reply({ error: "INVALID_REQUEST" }, 400, origin);
    if (body.enabled != null && typeof body.enabled !== "boolean") return reply({ error: "INVALID_REQUEST" }, 400, origin);
    if (body.hidden != null && typeof body.hidden !== "boolean") return reply({ error: "INVALID_REQUEST" }, 400, origin);
    if (body.session_duration_minutes != null &&
        (!Number.isInteger(body.session_duration_minutes) || body.session_duration_minutes < 1 || body.session_duration_minutes > 1440)) {
      return reply({ error: "INVALID_SESSION_DURATION" }, 422, origin);
    }

    const next: any = config ? { ...config } : { id: 1, enabled: false, hidden: true, session_duration_minutes: 10 };
    next.enabled = typeof body.enabled === "boolean" ? body.enabled : next.enabled;
    next.hidden = typeof body.hidden === "boolean" ? body.hidden : next.hidden;
    next.session_duration_minutes = Number.isInteger(body.session_duration_minutes)
      ? body.session_duration_minutes
      : Number(next.session_duration_minutes ?? 10);
    let credentialsChanged = false;

    const replacements: Array<[string, string, string, (v: string) => string | null]> = [
      ["username", "username_salt", "username_hash", (v) => /^[A-Za-z0-9._-]{4,32}$/.test(v) ? v.toLowerCase() : null],
      ["password", "password_salt", "password_hash", (v) => v.length >= 12 && v.length <= 128 ? v : null],
    ];
    for (const [field, saltField, hashField, normalize] of replacements) {
      if (typeof body[field] !== "string" || body[field].length === 0) continue;
      const value = normalize(body[field].trim());
      if (value === null) return reply({ error: "INVALID_CREDENTIAL_FORMAT", field }, 422, origin);
      const hashed = await credentialHash(value);
      next[saltField] = hashed.salt;
      next[hashField] = hashed.hash;
      credentialsChanged = true;
    }
    const providedCredentials = ["username", "password"].filter((field) =>
      typeof body[field] === "string" && body[field].length > 0
    );
    const wasExpired = config ? !credentialsValid(config) : true;
    if (wasExpired && providedCredentials.length !== 2) {
      return reply({ error: "EXPIRED_CREDENTIALS_REQUIRE_BOTH" }, 422, origin);
    }
    if (!config && (providedCredentials.length !== 2 || !configured(next))) {
      return reply({ error: "INITIAL_SETUP_REQUIRES_USERNAME_AND_PASSWORD" }, 422, origin);
    }
    if (next.enabled === true && !configured(next)) {
      return reply({ error: "SET_USERNAME_AND_PASSWORD_FIRST" }, 422, origin);
    }
    next.updated_by = admin.id;
    if (credentialsChanged || !config) next.updated_at = new Date().toISOString();
    const { error } = await db.from("aviator_exposure_config").upsert(next, { onConflict: "id" });
    if (error) return reply({ error: "CONFIGURATION_SAVE_FAILED" }, 500, origin);
    try {
      if (next.enabled !== config?.enabled || next.hidden !== config?.hidden || credentialsChanged) {
        await invalidateAllSessions();
      }
    } catch {
      return reply({ error: "SESSION_INVALIDATION_FAILED" }, 503, origin);
    }
    return reply({
      saved: true,
      enabled: next.enabled,
      hidden: next.hidden,
      credentials_configured: configured(next),
      credentials_valid: credentialsValid(next),
      credential_expires_at: new Date(credentialExpiry(next)).toISOString(),
      session_duration_minutes: next.session_duration_minutes,
    }, 200, origin);
  }

  if (action !== "page_status" && action !== "verify_stage1" && action !== "read_multiplier") {
    return reply({ error: "NOT_FOUND" }, 404, origin);
  }

  let config: any;
  try { config = await getConfig(); }
  catch { return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin); }
  if (!isAvailable(config)) return reply({ error: "NOT_FOUND" }, 404, origin);
  if (action === "page_status") return reply({ available: true }, 200, origin);

  if (action === "verify_stage1") {
    if (!credentialsValid(config)) return reply({ error: "CREDENTIAL_VALIDATION_EXPIRED" }, 423, origin);
    if (typeof body.username !== "string" || typeof body.password !== "string" ||
        body.username.length > 32 || body.password.length > 128) {
      return reply({ error: "INVALID_CREDENTIALS" }, 401, origin);
    }
    const sourceHash = await sourceFingerprint(req);
    let allowed = false;
    try {
      allowed = await consumeAttempt(sourceHash, 10);
      if (allowed) allowed = await consumeAttempt(await globalFingerprint(), 100);
    } catch { return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin); }
    if (!allowed) return reply({ error: "TOO_MANY_ATTEMPTS" }, 429, origin);

    const username = body.username.trim().toLowerCase();
    const [usernameOk, passwordOk] = await Promise.all([
      verifyCredential(username, config.username_salt, config.username_hash),
      verifyCredential(body.password, config.password_salt, config.password_hash),
    ]);
    if (!usernameOk || !passwordOk) return reply({ error: "INVALID_CREDENTIALS" }, 401, origin);
    try {
    try {
      const remainingCredentialMs = credentialExpiry(config) - Date.now();
      if (remainingCredentialMs <= 0) return reply({ error: "CREDENTIAL_VALIDATION_EXPIRED" }, 423, origin);
      await db.from("aviator_exposure_sessions").delete().lt("expires_at", new Date().toISOString());
      const active = await createSession("active", sourceHash, remainingCredentialMs);
      await db.from("aviator_exposure_attempts").delete().eq("source_hash", sourceHash);
      return reply({ access_token: active.token, expires_at: active.expiresAt,
        expires_in: Math.max(1, Math.floor((new Date(active.expiresAt).getTime() - Date.now()) / 1000)) }, 200, origin);
    } catch {
      return reply({ error: "SERVICE_UNAVAILABLE" }, 503, origin);
    }
  }
  if (typeof body.access_token !== "string") return reply({ error: "ACCESS_REQUIRED" }, 401, origin);
  if (!credentialsValid(config)) {
    try { await invalidateAllSessions(); } catch { return reply({ error: "SESSION_INVALIDATION_FAILED" }, 503, origin); }
    return reply({ error: "CREDENTIAL_VALIDATION_EXPIRED" }, 401, origin);
  }
  const session = await readSession(body.access_token, "active");
  if (!session) return reply({ error: "ACCESS_EXPIRED" }, 401, origin);
  try {
    const round = await readPreparedRound();
    return reply({ ...round, session_expires_at: session.expires_at }, 200, origin);
  } catch {
    return reply({ error: "ROUND_UNAVAILABLE" }, 503, origin);
  }
});
