import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders, decryptServerSeed, sha256, boundedMultiplier, weightedCrashMultiplier } from "../_shared/aviator-studio.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({error:"METHOD_NOT_ALLOWED"},405);
  const body = await req.json().catch(()=>null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({error:"INVALID_JSON"},400);
  const roundNo = Number(body.round_no);
  if (!Number.isSafeInteger(roundNo) || roundNo<1) return reply({error:"INVALID_ROUND_NUMBER"},400);
  const {data:round,error}=await db.from("aviator_studio_rounds")
    .select("round_no,phase,server_seed_hash,client_seed,nonce,crash_multiplier,min_crash_multiplier,max_crash_multiplier,algorithm_version,distribution_mode,proof_status,config_snapshot,settled_at")
    .eq("round_no",roundNo).maybeSingle();
  if(error||!round) return reply({error:"ROUND_NOT_FOUND"},404);
  if(round.phase!=="SETTLED"||round.proof_status!=="revealed")
    return reply({round_no:roundNo,proof_status:"pending",server_seed_hash:round.server_seed_hash,min_crash_multiplier:round.min_crash_multiplier,max_crash_multiplier:round.max_crash_multiplier,algorithm_version:round.algorithm_version});
  const {data:secretRow,error:secretError}=await db.from("aviator_studio_rounds")
    .select("id,server_seed_ciphertext,server_seed_iv").eq("round_no",roundNo).single();
  if(secretError||!secretRow) return reply({error:"PROOF_SECRET_UNAVAILABLE"},503);
  try {
    const serverSeed=await decryptServerSeed(secretRow.server_seed_ciphertext,secretRow.server_seed_iv);
    const commitment=await sha256(serverSeed);
    const reproduced = round.algorithm_version === "aviator-studio-crash-1pct-v2"
      ? await weightedCrashMultiplier(serverSeed, secretRow.id, round.client_seed, Number(round.nonce), Number(round.min_crash_multiplier), Number(round.max_crash_multiplier))
      : round.algorithm_version === "aviator-studio-bounded-v1"
        ? await boundedMultiplier(serverSeed, secretRow.id, round.client_seed, Number(round.nonce), Number(round.min_crash_multiplier), Number(round.max_crash_multiplier))
        : (() => { throw new Error("UNSUPPORTED_ALGORITHM_VERSION"); })();
    const verified=commitment===round.server_seed_hash && reproduced===Number(round.crash_multiplier);
    return reply({
      round_no:roundNo,proof_status:verified?"verified":"failed",server_seed:serverSeed,
      server_seed_hash:round.server_seed_hash,client_seed:round.client_seed,nonce:round.nonce,
      min_crash_multiplier:round.min_crash_multiplier,max_crash_multiplier:round.max_crash_multiplier,
      algorithm_version:round.algorithm_version,distribution_mode:round.distribution_mode,
      crash_multiplier:round.crash_multiplier,verified,
    },verified?200:409);
  } catch {
    return reply({error:"PROOF_VERIFICATION_UNAVAILABLE"},503);
  }
});
