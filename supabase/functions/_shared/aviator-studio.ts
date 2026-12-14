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
export const engineSecret = Deno.env.get("AVIATOR_STUDIO_ENGINE_SECRET") ?? "";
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
  const { data, error } = await authDb.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, token };
}

export async function requireStudioAdmin(req: Request, permission: string) {
  const user = await authenticatedUser(req);
  if (!user) return null;
  const { data, error } = await db.from("aviator_studio_admins")
    .select("user_id,role,status,permissions")
    .eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (error || !data) return null;
  const perms = data.permissions ?? {};
  const allowed = data.role === "studio_super_admin" || perms[permission] === true;
  if (!allowed) return null;
  return { ...user, role: data.role, permissions: perms };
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

export async function encryptServerSeed(seed: string) {
  const secret = Deno.env.get("AVIATOR_STUDIO_SEED_ENCRYPTION_KEY") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error("STUDIO_SEED_ENCRYPTION_NOT_CONFIGURED");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const rawKey = new Uint8Array(secret.match(/.{2}/g)!.map(v => parseInt(v, 16)));
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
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
  const secret = Deno.env.get("AVIATOR_STUDIO_SEED_ENCRYPTION_KEY") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error("STUDIO_SEED_ENCRYPTION_NOT_CONFIGURED");
  const fromHex = (value: string) => new Uint8Array(value.match(/.{2}/g)?.map(v => parseInt(v,16)) ?? []);
  const key = await crypto.subtle.importKey("raw", fromHex(secret), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:fromHex(ivHex)},key,fromHex(ciphertext));
  return new TextDecoder().decode(plain);
}
