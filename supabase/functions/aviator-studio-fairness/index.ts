import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const encoder = new TextEncoder();
const hexBytes = (value: string) =>
  new Uint8Array(value.match(/.{2}/g)?.map(v => parseInt(v, 16)) ?? []);
async function seedKey() {
  if (!serviceKey) throw new Error("STUDIO_SERVER_KEY_UNAVAILABLE");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode("aviator-studio-seed-v1:" + serviceKey));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["decrypt"]);
}
async function decryptServerSeed(ciphertext: string, ivHex: string) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: hexBytes(ivHex) }, await seedKey(), hexBytes(ciphertext));
  return new TextDecoder().decode(plain);
}
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, "0")).join("");
};
async function boundedMultiplier(serverSeed: string, roundId: string, clientSeed: string, nonce: number, minimum: number, maximum: number) {
  const minUnits = Math.round(minimum * 100), maxUnits = Math.round(maximum * 100);
  if (!Number.isSafeInteger(minUnits) || !Number.isSafeInteger(maxUnits) || minUnits < 100 || maxUnits < minUnits || maxUnits > 100000 || !Number.isSafeInteger(nonce) || nonce < 0) throw new Error("INVALID_CRASH_BOUNDS");
  const range = BigInt(maxUnits - minUnits + 1), space = 1n << 256n, limit = space - (space % range);
  const key = await crypto.subtle.importKey("raw", encoder.encode(serverSeed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  for (let counter = 0; counter < 1000; counter++) {
    const message = `aviator-studio-bounded-v1|${roundId}|${clientSeed}|${nonce}|${counter}`;
    const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
    let candidate = 0n;
    for (const byte of new Uint8Array(digest)) candidate = (candidate << 8n) | BigInt(byte);
    if (candidate < limit) return Number(BigInt(minUnits) + (candidate % range)) / 100;
  }
  throw new Error("RESULT_GENERATION_RETRY_LIMIT");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const roundNo = Number(body.round_no);
  if (!Number.isSafeInteger(roundNo) || roundNo < 1) return reply({ error: "INVALID_ROUND_NUMBER" }, 400);
  const { data: round, error } = await db.from("aviator_studio_rounds")
    .select("round_no,phase,server_seed_hash,client_seed,nonce,crash_multiplier,min_crash_multiplier,max_crash_multiplier,algorithm_version,distribution_mode,proof_status,config_snapshot,settled_at")
    .eq("round_no", roundNo).maybeSingle();
  if (error || !round) return reply({ error: "ROUND_NOT_FOUND" }, 404);
  if (round.phase !== "SETTLED" || round.proof_status !== "revealed") {
    return reply({ round_no: roundNo, proof_status: "pending", server_seed_hash: round.server_seed_hash,
      min_crash_multiplier: round.min_crash_multiplier, max_crash_multiplier: round.max_crash_multiplier,
      algorithm_version: round.algorithm_version });
  }
  const { data: secretRow, error: secretError } = await db.from("aviator_studio_rounds")
    .select("id,server_seed_ciphertext,server_seed_iv").eq("round_no", roundNo).single();
  if (secretError || !secretRow) return reply({ error: "PROOF_SECRET_UNAVAILABLE" }, 503);
  try {
    const serverSeed = await decryptServerSeed(secretRow.server_seed_ciphertext, secretRow.server_seed_iv);
    const commitment = await sha256(serverSeed);
    if (round.algorithm_version !== "aviator-studio-bounded-v1" || round.distribution_mode !== "uniform_bounded_v1") throw new Error("UNSUPPORTED_ALGORITHM_VERSION");
    const reproduced = await boundedMultiplier(serverSeed, secretRow.id, round.client_seed, Number(round.nonce),
      Number(round.min_crash_multiplier), Number(round.max_crash_multiplier));
    const verified = commitment === round.server_seed_hash && reproduced === Number(round.crash_multiplier);
    return reply({ round_no: roundNo, proof_status: verified ? "verified" : "failed", server_seed: serverSeed,
      server_seed_hash: round.server_seed_hash, client_seed: round.client_seed, nonce: round.nonce,
      min_crash_multiplier: round.min_crash_multiplier, max_crash_multiplier: round.max_crash_multiplier,
      algorithm_version: round.algorithm_version, distribution_mode: round.distribution_mode,
      crash_multiplier: round.crash_multiplier, verified }, verified ? 200 : 409);
  } catch {
    return reply({ error: "PROOF_VERIFICATION_UNAVAILABLE" }, 503);
  }
});
