import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, reply, corsHeaders } from "../_shared/aviator-studio.ts";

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
  // Seed reveal endpoint is intentionally withheld until encrypted-seed decryption and independent verifier are configured.
  return reply({round_no:roundNo,proof_status:"reveal_pending_configuration",server_seed_hash:round.server_seed_hash,min_crash_multiplier:round.min_crash_multiplier,max_crash_multiplier:round.max_crash_multiplier,algorithm_version:round.algorithm_version,crash_multiplier:round.crash_multiplier});
});
