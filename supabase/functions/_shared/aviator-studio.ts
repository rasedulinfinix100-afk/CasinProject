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

export async function requireStudioAdmin(req: Request, permission: string) {
  // The existing game-admin-access endpoint validates Project 1 Auth tokens
  // itself. Do not first validate that token against Project 2 Auth.
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.length < 40 || token.length > 8192) return null;
  const response = await fetch(supabaseUrl + "/functions/v1/game-admin-access", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: anonKey, Authorization: "Bearer " + token },
    body: JSON.stringify({ action: "check", game_key: "aviator", required_permission: permission }),
  }).catch(() => null);
  if (!response?.ok) return null;
  const access = await response.json().catch(() => null);
  if (!access?.authorized || typeof access.user_id !== "string") return null;
  return { id: access.user_id, token, role: access.role,
    permissions: { [permission]: true, manage_admins: access.role === "super_admin" } };
}

export async function boundedMultiplier(
  serverSeed: string, roundId: string, clientSeed: string, nonce: number,
  minimum: number, maximum: number,
) {
  const minUnits = Math.round(minimum * 100);
  const maxUnits = Math.round(maximum * 100);
  if (!Number.isSafeInteger(minUnits) || !Number.isSafeInteger(maxUnits) ||
      minUnits < 100 || maxUnits < minUnits || maxUnits > 100000) {
    throw new Error("INVALID_CRASH_BOUNDS");
  }
  const range = BigInt(maxUnits - minUnits + 1);
  const space = 1n << 256n;
  const limit = space - (space % range);
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(serverSeed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  for (let counter = 0; counter < 1000; counter++) {
    const message = `aviator-studio-bounded-v1|${roundId}|${clientSeed}|${nonce}|${counter}`;
    const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
    const bytes = new Uint8Array(digest);
    let candidate = 0n;
    for (const byte of bytes) candidate = (candidate << 8n) | BigInt(byte);
    if (candidate < limit) {
      const selected = BigInt(minUnits) + (candidate % range);
      return Number(selected) / 100;
    }
  }
  throw new Error("RESULT_GENERATION_RETRY_LIMIT");
}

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
