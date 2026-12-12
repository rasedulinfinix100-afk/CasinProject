import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
const randomHex = (length: number) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
};
const sha256 = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type Round = {
  id: string; round_no: number; phase: "waiting"|"flying"|"crashed";
  betting_closes_at: string; started_at: string|null; crashed_at: string|null;
  server_seed: string; server_seed_hash: string; client_seed: string; nonce: number;
  base_crash_multiplier: number; crash_multiplier: number;
  config_snapshot: Record<string, unknown>; proof_algorithm: string;
};

async function crashPoint(serverSeed: string, clientSeed: string, nonce: number, minCrash: number | null) {
  const algorithm = minCrash === null ? "aviator-hmac-sha256-v1" : "aviator-hmac-sha256-min-v2";
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(serverSeed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC", key, encoder.encode(clientSeed + ":" + nonce + ":" + algorithm),
  );
  const digest = hex(signature);
  const sampleInteger = BigInt("0x" + digest.slice(0, 13));
  const uniform = Number(sampleInteger) / 4503599627370496;
  let sample = uniform;
  if (minCrash !== null) {
    const minimumCents = Math.round((minCrash + 0.01) * 100);
    const lowerUniform = 1 - 99 / minimumCents;
    sample = lowerUniform + (1 - lowerUniform) * uniform;
  }
  const raw = 99 / (1 - sample);
  const minimumCents = minCrash === null ? 100 : Math.round((minCrash + 0.01) * 100);
  const baseCents = Math.max(minimumCents, Math.min(100000, Math.floor(raw)));
  return Number((baseCents / 100).toFixed(2));
}

async function readGameSettings() {
  const { data, error } = await db.from("bridge_games").select("status,config")
    .eq("game_key", "aviator").single();
  if (error || !data) throw new Error("AVIATOR_REGISTRATION_UNAVAILABLE");
  const settings = data.config?.aviator ?? {};
  return {
    registrationStatus: data.status,
    enabled: settings.game_enabled === true,
    paused: settings.maintenance_mode === true || settings.emergency_stop === true,
    minCrash: settings.min_crash_multiplier == null ? null : Number(settings.min_crash_multiplier),
  };
}

async function ensureRound(): Promise<Round|null> {
  const { data: active, error: activeError } = await db.from("aviator_rounds").select("*")
    .in("phase", ["waiting","flying"]).order("round_no", { ascending: false }).limit(1).maybeSingle();
  if (activeError) throw new Error("AVIATOR_ROUND_LOOKUP_FAILED");
  if (active) {
    let current = active as Round;
    const now = Date.now();
    if (current.phase === "waiting" && now >= Date.parse(current.betting_closes_at)) {
      const { data, error } = await db.rpc("aviator_start_flight", { p_round_id: current.id });
      if (error) throw new Error("AVIATOR_FLIGHT_START_FAILED");
      current = data as Round;
    }
    if (current.phase === "flying" && current.started_at) {
      const elapsed = Math.max(0, now - Date.parse(current.started_at));
      const crashDuration = Math.log(Number(current.crash_multiplier)) / 0.085 * 1000;
      if (elapsed >= crashDuration) {
        const { data, error } = await db.rpc("aviator_finalize_round", { p_round_id: current.id });
        if (error) throw new Error("AVIATOR_ROUND_FINALIZE_FAILED");
        current = data as Round;
      }
    }
    return current;
  }

  const game = await readGameSettings();
  if (!game.enabled || game.paused) return null;

  const serverSeed = randomHex(32);
  const clientSeed = randomHex(16);
  const nonceBytes = new Uint32Array(1);
  crypto.getRandomValues(nonceBytes);
  const nonce = nonceBytes[0];
  const base = await crashPoint(serverSeed, clientSeed, nonce, game.minCrash);
  const finalCrash = base;
  const { data, error } = await db.rpc("aviator_create_round", {
    p_server_seed: serverSeed,
    p_server_seed_hash: await sha256(serverSeed),
    p_client_seed: clientSeed,
    p_nonce: nonce,
    p_base_crash_multiplier: base,
    p_crash_multiplier: finalCrash,
    p_betting_seconds: 8,
  });
  if (error) {
    if (error.code === "55000") return null;
    throw new Error("AVIATOR_ROUND_CREATE_FAILED");
  }
  return data as Round;
}

async function reconcileStaleLosses() {
  const { data: activeBets, error } = await db.from("aviator_bets")
    .select("round_id").eq("status", "active").limit(200);
  if (error || !activeBets?.length) return;
  const roundIds = [...new Set(activeBets.map((bet: any) => String(bet.round_id)))];
  for (const roundId of roundIds) {
    const { data: round } = await db.from("aviator_rounds").select("phase").eq("id", roundId).maybeSingle();
    if (round?.phase === "crashed") await settleCrashedBets(roundId);
  }
}

async function settleAutoCashouts(roundId: string) {
  if (!supabaseUrl || !serviceKey || !anonKey) return;
  const delays = [250, 750, 1500, 3000, 5000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    try {
      const response = await fetch(supabaseUrl + "/functions/v1/aviator-player-api", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": serviceKey, "Authorization": "Bearer " + serviceKey },
        body: JSON.stringify({ action: "settle_auto_cashouts", round_id: roundId }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result && Number(result.failed ?? 0) === 0) return;
    } catch {}
    if (attempt < delays.length - 1) await sleep(delays[attempt]);
  }
}

async function settleCrashedBets(roundId: string) {
  if (!supabaseUrl || !serviceKey || !anonKey) return;
  const delays = [250, 750, 1500, 3000, 5000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    try {
      const response = await fetch(supabaseUrl + "/functions/v1/aviator-player-api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": serviceKey,
          "Authorization": "Bearer " + serviceKey,
        },
        body: JSON.stringify({ action: "settle_crashed_round", round_id: roundId }),
      });
      const result = await response.json().catch(() => null);
      const lossesComplete = Number(result?.failed ?? 0) === 0;
      const autoCashoutsComplete = Number(result?.auto_failed ?? 0) === 0;
      if (response.ok && result && lossesComplete && autoCashoutsComplete) return;
    } catch {}
    if (attempt < delays.length - 1) await sleep(delays[attempt]);
  }
}

function publicEvent(round: Round, now: number) {
  const base = {
    round_id: round.id,
    round_no: round.round_no,
    server_seed_hash: round.server_seed_hash,
    client_seed: round.client_seed,
    nonce: round.nonce,
    proof_algorithm: round.proof_algorithm,
    config_snapshot: round.config_snapshot,
    server_time: new Date(now).toISOString(),
  };
  if (round.phase === "waiting") {
    return {
      ...base, phase: "waiting",
      countdown: Math.max(0, Math.ceil((Date.parse(round.betting_closes_at) - now) / 1000)),
      multiplier: 1, flight_elapsed_ms: 0,
    };
  }
  if (round.phase === "flying" && round.started_at) {
    const elapsed = Math.max(0, now - Date.parse(round.started_at));
    return {
      ...base, phase: "flying", countdown: 0,
      multiplier: Number(Math.exp(0.085 * elapsed / 1000).toFixed(4)),
      flight_elapsed_ms: elapsed,
    };
  }
  return {
    ...base, phase: "crashed", countdown: 0,
    multiplier: Number(round.crash_multiplier),
    crash_at: Number(round.crash_multiplier),
    base_crash_at: Number(round.base_crash_multiplier),
    flight_elapsed_ms: round.started_at ? Math.max(0, Date.parse(round.crashed_at ?? new Date(now).toISOString()) - Date.parse(round.started_at)) : 0,
    server_seed: round.server_seed,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "METHOD_NOT_ALLOWED" }), { status: 405, headers: cors });
  if (!supabaseUrl || !serviceKey) return new Response(JSON.stringify({ error: "ENGINE_CONFIGURATION_UNAVAILABLE" }), { status: 503, headers: cors });
  const body = await req.json().catch(() => null);
  if (!body || body.action !== "stream") return new Response(JSON.stringify({ error: "UNKNOWN_ACTION" }), { status: 400, headers: cors });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let cancelled = false;
      const send = (value: unknown) => {
        if (!cancelled) controller.enqueue(encoder.encode("data: " + JSON.stringify(value) + "\n\n"));
      };
      req.signal.addEventListener("abort", () => { cancelled = true; }, { once: true });
      (async () => {
        const { data: recentHistory } = await db.from("aviator_rounds")
          .select("round_no,crash_multiplier,server_seed,server_seed_hash,client_seed,nonce,base_crash_multiplier,config_snapshot,proof_algorithm")
          .eq("phase", "crashed")
          .order("round_no", { ascending: false })
          .limit(25);
        send({
          phase: "history",
          items: (recentHistory ?? []).map((item: { round_no: number; crash_multiplier: number }) => ({
            id: item.round_no, multiplier: Number(item.crash_multiplier),
          })),
          latest_proof: recentHistory?.[0] ? {
            round_no: recentHistory[0].round_no,
            crash_at: Number(recentHistory[0].crash_multiplier),
            base_crash_at: Number(recentHistory[0].base_crash_multiplier),
            server_seed: recentHistory[0].server_seed,
            server_seed_hash: recentHistory[0].server_seed_hash,
            client_seed: recentHistory[0].client_seed,
            nonce: recentHistory[0].nonce,
            config_snapshot: recentHistory[0].config_snapshot,
            proof_algorithm: recentHistory[0].proof_algorithm,
          } : null,
        });
        // Do not reconcile every historical crashed round on player stream startup.
        // That serial backfill delayed the first live round and repeatedly invoked
        // the internal settlement endpoint. Historical recovery is handled separately.
        let round = await ensureRound();
        if (!round) {
          send({ phase: "disabled", message: "Aviator is currently disabled or under maintenance." });
          controller.close();
          return;
        }
        while (!cancelled) {
          const now = Date.now();
          if (round.phase === "waiting") {
            if (now >= Date.parse(round.betting_closes_at)) {
              const { data, error } = await db.rpc("aviator_start_flight", { p_round_id: round.id });
              if (error) throw new Error("AVIATOR_FLIGHT_START_FAILED");
              round = data as Round;
              send(publicEvent(round, Date.now()));
              continue;
            }
            send(publicEvent(round, now));
            await sleep(100);
            continue;
          }
          if (round.phase === "flying" && round.started_at) {
            // Execute saved Auto Cash Out targets on the trusted server, before crash finalization.
            const {data:autoCashouts,error:autoCashoutError}=await db.rpc("aviator_process_auto_cashouts",{p_round_id:round.id});
            if(!autoCashoutError && autoCashouts?.length) void settleAutoCashouts(round.id);
            const elapsed = Math.max(0, now - Date.parse(round.started_at));
            const currentMultiplier = Math.exp(0.085 * elapsed / 1000);
            const crashDuration = Math.log(Number(round.crash_multiplier)) / 0.085 * 1000;
            if (elapsed >= crashDuration || currentMultiplier >= Number(round.crash_multiplier)) {
              const { data, error } = await db.rpc("aviator_finalize_round", { p_round_id: round.id });
              if (error) throw new Error("AVIATOR_ROUND_FINALIZE_FAILED");
              round = data as Round;
              if (round.phase === "crashed") {
                await settleCrashedBets(round.id);
                send(publicEvent(round, Date.now()));
                break;
              }
            } else {
              send(publicEvent(round, now));
            }
            await sleep(100);
            continue;
          }
          if (round.phase === "crashed") {
            await settleCrashedBets(round.id);
            send(publicEvent(round, now));
            break;
          }
        }
        if (!cancelled) controller.close();
      })().catch(() => {
        send({ phase: "error", message: "Aviator server stream failed. Please reconnect." });
        if (!cancelled) controller.close();
      });
    },
    cancel() {},
  });
  return new Response(stream, {
    status: 200,
    headers: {
      ...cors,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
