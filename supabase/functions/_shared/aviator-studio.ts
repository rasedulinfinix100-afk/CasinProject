import { createClient } from "npm:@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
export const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
export const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
export const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const project1Url = "https://fvoufgrczbtjryguyekk.supabase.co";
const project1PublishableKey = "sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd";
// Studio internal engine calls use the existing Project 2 service-role credential; no extra owner-managed secret is required.
export const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
export const authDb = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
export const encoder = new TextEncoder();

export async function authenticatedUser(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  try {
    // Player sessions are issued by Project 1 (Central User System), not
    // Project 2. Validate the bearer token against its issuing Auth service.
    const response = await fetch(project1Url + "/auth/v1/user", {
      headers: { apikey: project1PublishableKey, Authorization: "Bearer " + token },
    });
    if (!response.ok) return null;
    const user = await response.json().catch(() => null);
    if (!user || typeof user.id !== "string") return null;
    return { id: user.id, token };
  } catch {
    return null;
  }
}

export async function loadStudioPlayerBalance(token: string) {
  const response = await fetch(project1Url + "/functions/v1/game-wallet-player-balance", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: project1PublishableKey,
      Authorization: "Bearer " + token,
    },
    body: "{}",
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !Number.isFinite(Number(data?.balance))) {
    throw new Error(data?.error ?? "STUDIO_BALANCE_UNAVAILABLE");
  }
  return {
    balance: Number(data.balance),
    currency: typeof data.currency === "string" ? data.currency : "BDT",
    updated_at: data.updated_at ?? null,
  };
}

export async function requireStudioAdmin(req: Request, permission: string) {
  // Validate the Project 1 identity through the existing Admin authentication
  // gateway, then enforce the independent Studio role/permission registry.
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  const response = await fetch(supabaseUrl + "/functions/v1/game-admin-access", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: anonKey, Authorization: "Bearer " + token },
    body: JSON.stringify({ action: "check", game_key: "aviator", required_permission: "view_operations" }),
  }).catch(() => null);
  if (!response?.ok) return null;
  const access = await response.json().catch(() => null);
  if (!access?.authorized || typeof access.user_id !== "string") return null;

  const { data: existing, error: lookupError } = await db.from("aviator_studio_admins")
    .select("user_id,role,status,permissions").eq("user_id", access.user_id).maybeSingle();
  if (lookupError) return null;
  let studioAdmin = existing;

  // The existing Aviator Super Admin becomes the initial Studio Super Admin
  // once, without a separate UUID or owner-managed bootstrap secret.
  if (!studioAdmin && access.role === "super_admin") {
    const { data: inserted } = await db.from("aviator_studio_admins").insert({
      user_id: access.user_id,
      role: "studio_super_admin",
      status: "active",
      permissions: {
        manage_settings: true, manage_game_state: true, view_operations: true,
        view_audit: true, manage_admins: true,
      },
      created_by: access.user_id,
      note: "Initial Studio Super Admin bootstrap from existing Aviator Super Admin",
      updated_at: new Date().toISOString(),
    }).select("user_id,role,status,permissions").maybeSingle();
    if (inserted) {
      await db.from("aviator_studio_admin_audit").insert({
        actor_user_id: access.user_id,
        target_user_id: access.user_id,
        action: "studio_super_admin_bootstrap",
        before_state: null,
        after_state: inserted,
        reason: "Initial Studio Super Admin bootstrap from existing Aviator Super Admin",
      });
      studioAdmin = inserted;
    } else {
      const { data: raced } = await db.from("aviator_studio_admins")
        .select("user_id,role,status,permissions").eq("user_id", access.user_id).maybeSingle();
      studioAdmin = raced;
    }
  }

  if (!studioAdmin || studioAdmin.status !== "active") return null;
  const granted = studioAdmin.role === "studio_super_admin" ||
    studioAdmin.permissions?.[permission] === true;
  if (!granted) return null;
  return {
    id: access.user_id,
    token,
    role: studioAdmin.role,
    permissions: studioAdmin.permissions ?? {},
  };
}

export { boundedMultiplier } from "./aviator-studio-fairness-core.ts";
import { boundedMultiplier } from "./aviator-studio-fairness-core.ts";

async function studioSeedKey() {
  if (!serviceKey) throw new Error("STUDIO_SERVER_KEY_UNAVAILABLE");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode("aviator-studio-seed-v1:" + serviceKey));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptServerSeed(seed: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await studioSeedKey();
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(seed));
  const toHex = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, "0")).join("");
  return { ciphertext: toHex(new Uint8Array(encrypted)), iv: toHex(iv) };
}
export const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, "0")).join("");
};
export const randomHex = (length: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, v => v.toString(16).padStart(2, "0")).join("");
};

export async function decryptServerSeed(ciphertext: string, ivHex: string) {
  const fromHex = (value: string) => new Uint8Array(value.match(/.{2}/g)?.map(v => parseInt(v,16)) ?? []);
  const key = await studioSeedKey();
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:fromHex(ivHex)},key,fromHex(ciphertext));
  return new TextDecoder().decode(plain);
}


const bridgeUrl = supabaseUrl + "/functions/v1/universal-gaming-bridge";
async function studioBridgeCredential(): Promise<string> {
  const { data, error } = await db.rpc("aviator_studio_runtime_secrets");
  const key = data?.game_api_key;
  if (error || typeof key !== "string" || key.length < 32) throw new Error("STUDIO_BRIDGE_CREDENTIAL_UNAVAILABLE");
  return key;
}
async function studioSessionKey() {
  if (!serviceKey) throw new Error("STUDIO_SERVER_KEY_UNAVAILABLE");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode("aviator-studio-bridge-session-v1:" + serviceKey));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}
function hexToBytes(value: string) {
  if (!/^(?:[a-f0-9]{2})+$/i.test(value)) throw new Error("STUDIO_SESSION_CIPHERTEXT_INVALID");
  return new Uint8Array(value.match(/.{2}/g)!.map(pair => parseInt(pair, 16)));
}
async function encryptBridgeSessionToken(token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await studioSessionKey();
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(token));
  return { token_ciphertext: bytesToHex(new Uint8Array(cipher)), token_iv: bytesToHex(iv) };
}
async function decryptBridgeSessionToken(ciphertext: string, ivHex: string) {
  const key = await studioSessionKey();
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: hexToBytes(ivHex) }, key, hexToBytes(ciphertext));
  return new TextDecoder().decode(plain);
}
export async function ensureStudioBridgeSession(userId: string, playerToken: string) {
  const { data: cached, error: lookupError } = await db.from("aviator_studio_player_sessions")
    .select("bridge_session_id,token_ciphertext,token_iv,expires_at")
    .eq("player_user_id", userId).maybeSingle();
  if (lookupError) throw new Error("STUDIO_SESSION_LOOKUP_FAILED");
  if (cached && Date.parse(cached.expires_at) > Date.now() + 60000) {
    try {
      const sessionToken = await decryptBridgeSessionToken(cached.token_ciphertext, cached.token_iv);
      return { sessionId: cached.bridge_session_id as string, sessionToken };
    } catch {
      throw new Error("STUDIO_SESSION_DECRYPT_FAILED");
    }
  }
  // Never replace an expired/missing session while an operation still depends on it.
  const { data: unresolvedBets, error: unresolvedError } = await db.from("aviator_studio_bets")
    .select("id").eq("player_user_id", userId)
    .in("status", ["pending_debit", "accepted", "cancel_pending", "settlement_pending"]).limit(1);
  if (unresolvedError) throw new Error("STUDIO_SESSION_RECOVERY_LOOKUP_FAILED");
  if ((unresolvedBets ?? []).length > 0) throw new Error("STUDIO_SESSION_RECONCILIATION_REQUIRED");
  const gameKey = await studioBridgeCredential();
  const response = await fetch(bridgeUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-game-key": gameKey, "Authorization": "Bearer " + playerToken },
    body: JSON.stringify({ action: "create_session", ttl_seconds: 3600 }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || typeof payload?.session_id !== "string" ||
      typeof payload?.session_token !== "string" || typeof payload?.expires_at !== "string") {
    throw new Error(payload?.error ?? "STUDIO_BRIDGE_SESSION_CREATE_FAILED");
  }
  const encrypted = await encryptBridgeSessionToken(payload.session_token);
  const { error: saveError } = await db.from("aviator_studio_player_sessions").upsert({
    player_user_id: userId,
    bridge_session_id: payload.session_id,
    token_ciphertext: encrypted.token_ciphertext,
    token_iv: encrypted.token_iv,
    expires_at: payload.expires_at,
    updated_at: new Date().toISOString(),
  }, { onConflict: "player_user_id" });
  if (saveError) {
    await fetch(bridgeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-game-key": gameKey,
        "x-bridge-session": payload.session_token },
      body: JSON.stringify({ action: "close_session" }),
    }).catch(() => null);
    throw new Error("STUDIO_SESSION_PERSIST_FAILED");
  }
  return { sessionId: payload.session_id as string, sessionToken: payload.session_token as string };
}
export async function studioBridgeRequest(sessionToken: string, action: string, payload: Record<string, unknown>) {
  const gameKey = await studioBridgeCredential();
  const response = await fetch(bridgeUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-game-key": gameKey, "x-bridge-session": sessionToken },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

export async function loadStudioBridgeSession(userId: string) {
  const { data, error } = await db.from("aviator_studio_player_sessions")
    .select("bridge_session_id,token_ciphertext,token_iv,expires_at")
    .eq("player_user_id", userId).maybeSingle();
  if (error || !data || Date.parse(data.expires_at) <= Date.now() + 5000) return null;
  try {
    return { sessionId: data.bridge_session_id as string,
      sessionToken: await decryptBridgeSessionToken(data.token_ciphertext, data.token_iv) };
  } catch { return null; }
}
