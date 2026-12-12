import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const encoder = new TextEncoder();
const toHex = (value: ArrayBuffer) =>
  Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, "0")).join("");

async function sha256(value: string) {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function calculateBaseCrash(serverSeed: string, clientSeed: string, nonce: number, algorithm: string, minCrash: number | null) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(serverSeed),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(clientSeed + ":" + nonce + ":" + algorithm),
  );
  const digest = toHex(signature);
  const sampleInteger = BigInt("0x" + digest.slice(0, 13));
  const uniform = Number(sampleInteger) / 4503599627370496;
  let sample = uniform;
  if (algorithm === "aviator-hmac-sha256-min-v2") {
    if (minCrash === null) throw new Error("MISSING_MINIMUM_RULE");
    const minimumCents = Math.round((minCrash + 0.01) * 100);
    const lowerUniform = 1 - 99 / minimumCents;
    sample = lowerUniform + (1 - lowerUniform) * uniform;
  } else if (algorithm !== "aviator-hmac-sha256-v1") {
    throw new Error("UNSUPPORTED_PROOF_ALGORITHM");
  }
  const raw = 99 / (1 - sample);
  const minimumCents = algorithm === "aviator-hmac-sha256-min-v2" && minCrash !== null
    ? Math.round((minCrash + 0.01) * 100) : 100;
  const baseCents = Math.max(minimumCents, Math.min(100000, Math.floor(raw)));
  return {
    digest,
    sampleHex: digest.slice(0, 13),
    sampleDecimal: sampleInteger.toString(10),
    baseCrash: Number((baseCents / 100).toFixed(2)),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json({ error: "PROOF_SERVICE_UNAVAILABLE" }, 503);

  const body = await req.json().catch(() => null);
  const roundId = typeof body?.round_id === "string" ? body.round_id.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId)) {
    return json({ error: "INVALID_ROUND_ID" }, 400);
  }

  const { data: round, error } = await db
    .from("aviator_rounds")
    .select("id,round_no,phase,crashed_at,server_seed,server_seed_hash,client_seed,nonce,base_crash_multiplier,crash_multiplier,config_snapshot,proof_algorithm")
    .eq("id", roundId)
    .maybeSingle();

  if (error) return json({ error: "ROUND_PROOF_LOOKUP_FAILED" }, 503);
  if (!round) return json({ error: "ROUND_NOT_FOUND" }, 404);
  if (round.phase !== "crashed" || !round.crashed_at) {
    return json({ error: "PROOF_NOT_REVEALED", message: "The server seed is revealed only after this round has crashed." }, 409);
  }

  try {
    const serverSeed = String(round.server_seed ?? "");
    const clientSeed = String(round.client_seed ?? "");
    const nonce = Number(round.nonce);
    if (!serverSeed || !clientSeed || !Number.isSafeInteger(nonce) || nonce < 0) {
      return json({ error: "ROUND_PROOF_INCOMPLETE" }, 422);
    }
    if (round.proof_algorithm !== "aviator-hmac-sha256-v1" && round.proof_algorithm !== "aviator-hmac-sha256-min-v2") {
      return json({ error: "UNSUPPORTED_PROOF_ALGORITHM", algorithm: round.proof_algorithm }, 422);
    }

    const committedHash = await sha256(serverSeed);
    const calculated = await calculateBaseCrash(serverSeed, clientSeed, nonce, round.proof_algorithm, round.config_snapshot?.min_crash_multiplier == null ? null : Number(round.config_snapshot.min_crash_multiplier));
    const configuredMinimum = round.config_snapshot?.min_crash_multiplier == null
      ? null
      : Number(round.config_snapshot.min_crash_multiplier);
    if (configuredMinimum !== null && (!Number.isFinite(configuredMinimum) || configuredMinimum < 1 || configuredMinimum > 1000)) {
      return json({ error: "INVALID_ROUND_RULE_SNAPSHOT" }, 422);
    }
    const expectedFinal = round.proof_algorithm === "aviator-hmac-sha256-min-v2"
      ? calculated.baseCrash
      : Number(Math.max(calculated.baseCrash, configuredMinimum === null ? 1 : configuredMinimum + 0.01).toFixed(2));
    const storedBase = Number(round.base_crash_multiplier);
    const storedFinal = Number(round.crash_multiplier);
    const commitmentValid = committedHash.toLowerCase() === String(round.server_seed_hash).toLowerCase();
    const baseResultValid = calculated.baseCrash.toFixed(2) === storedBase.toFixed(2);
    const finalResultValid = expectedFinal.toFixed(2) === storedFinal.toFixed(2);
    const verified = commitmentValid && baseResultValid && finalResultValid;

    return json({
      round: {
        id: round.id,
        round_no: Number(round.round_no),
        crashed_at: round.crashed_at,
        crash_multiplier: storedFinal,
        base_crash_multiplier: storedBase,
      },
      proof: {
        server_seed: serverSeed,
        server_seed_hash: String(round.server_seed_hash),
        client_seed: clientSeed,
        nonce,
        algorithm: round.proof_algorithm,
        digest: calculated.digest,
        sample_hex: calculated.sampleHex,
        sample_decimal: calculated.sampleDecimal,
        calculated_base_crash: calculated.baseCrash,
        configured_min_crash_multiplier: configuredMinimum,
        calculated_final_crash: expectedFinal,
      },
      verification: {
        verified,
        commitment_valid: commitmentValid,
        base_result_valid: baseResultValid,
        final_result_valid: finalResultValid,
        message: verified ? "Verified — commitment and crash result match." : "Verification failed — stored proof does not match the calculated result.",
      },
    });
  } catch {
    return json({ error: "PROOF_VERIFICATION_FAILED" }, 500);
  }
});
