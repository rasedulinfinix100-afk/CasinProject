import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const avatarFiles = [
  "av-1.png","av-2.png","av-3.png","av-4.png","av-5.png","av-6.png","av-7.png","av-8.png",
  "av-9.png","av-10.png","av-11.png","av-12.png","av-13.png","av-14.png","av-15.png","av-16.png",
  "av-17.png","av-18.png","av-19.png","av-20.png","av-21.png","av-22.png","av-23.png","av-24.png",
  "av-25.png","av-26.png","av-27.png","av-28.png","av-30.png","av-33.png","av-34.png","av-35.png",
  "av-36.png","av-37.png","av-38.png","av-39.png","av-40.png","av-41.png","av-42.png","av-43.png",
  "av-44.png","av-45.png","av-46.png","av-47.png","av-48.png","av-49.png","av-50.png","av-51.png",
  "av-52.png","av-53.png","av-54.png","av-55.png","av-56.png","av-57.png","av-58.png","av-59.png",
  "av-60.png","av-61.png","av-62.png","av-63.png","av-64.png","av-65.png","av-66.png","av-67.png",
  "av-68.png","av-69.png","av-70.png","av-71.png","av-72.png",
];
function hash32(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function random01(seed: number): number {
  let x = seed >>> 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  return (x >>> 0) / 4294967296;
}
function countForRound(roundNo: number): number {
  // Restore the server-side virtual participant range: 500–2,500 per round.
  return Math.round(1500 + 1000 * Math.sin(roundNo * 0.075));
}

// Vary the high-stake cohort between 3 and 11 participants each round.
// Alternating disjoint ranges guarantees adjacent rounds never have the same count.
function largeBetCountForRound(roundNo: number): number {
  const value = random01(hash32("large-bets:" + roundNo));
  // Alternate disjoint ranges so each round varies from its neighbour:
  // even rounds: 11–27; odd rounds: 28–45.
  return Math.floor(roundNo) % 2 === 0
    ? 11 + Math.floor(value * 17)
    : 28 + Math.floor(value * 18);
}
function buildVirtualActivity(round: any, visibleOnly = false) {
  const roundNo = Number(round.round_no);
  const count = countForRound(roundNo);
  const largeBetCount = largeBetCountForRound(roundNo);
  const seed = hash32(String(round.id) + ":" + String(roundNo));
  const elapsedMs = round.started_at ? Math.max(0, Date.now() - Date.parse(round.started_at)) : 0;
  const liveMultiplier = round.phase === "flying" ? Math.max(1, Math.exp(0.085 * elapsedMs / 1000)) : 1;
  const crashMultiplier = round.phase === "crashed" ? Number(round.crash_multiplier) : null;
  const visibleRows = [];
  let allCashedOut = 0, allActive = 0, allLost = 0;

  for (let index = 1; index <= (visibleOnly ? 80 : count); index++) {
    const participantSeed = (seed ^ Math.imul(index, 0x9e3779b1)) >>> 0;
    const isLargeBet = index <= largeBetCount;
    // The first round-specific cohort carries the larger sample stakes.
    // All values stay within the owner's requested BDT 2,000–10,000 range.
    const stake = isLargeBet
      ? 2000 + Math.floor(random01(participantSeed ^ 0x51ed270b) * 8001)
      : 1 + Math.floor(random01(participantSeed ^ 0x51ed270b) * 500);
    const staysUntilCrash = !isLargeBet && random01(participantSeed ^ 0x6d2b79f5) < 0.18;
    // Large sample bets use earlier cash-out targets so they are commonly
    // visible as cashed out once the live multiplier reaches those targets.
    const target = staysUntilCrash
      ? 1001
      : isLargeBet
        ? Number((1.05 + random01(participantSeed ^ 0x2c1b3c6d) * 0.5).toFixed(2))
        : Number((1.05 + Math.pow(random01(participantSeed ^ 0x2c1b3c6d), 3) * 2.45).toFixed(2));
    const avatar = avatarFiles[Math.floor(random01(participantSeed ^ 0x165667b1) * avatarFiles.length)];
    let status = "active";
    if (round.phase === "flying" && target <= liveMultiplier) status = "cashed_out";
    if (round.phase === "crashed") status = target < Number(crashMultiplier) ? "cashed_out" : "lost";
    const payout = status === "cashed_out" ? Number((stake * target).toFixed(2)) : 0;
    if (status === "cashed_out") allCashedOut++;
    else if (status === "lost") allLost++;
    else allActive++;
    const virtualId = "VIRTUAL GiD" + String(roundNo).padStart(7, "0") + String(index).padStart(5, "0");
    if (index <= 80) visibleRows.push({
      id: virtualId, round_no: roundNo, slot_no: 1, player_label: virtualId, avatar,
      stake_bdt: stake, status, cashout_multiplier: status === "cashed_out" ? target : null,
      payout_bdt: payout, activity_type: "virtual",
    });
  }
  // Show the highest stakes first so the larger sample bets are immediately visible.
  visibleRows.sort((a: any, b: any) =>
    b.stake_bdt - a.stake_bdt || a.id.localeCompare(b.id)
  );

  // The Home Page displays this complete 80-row list. Its headline total and
  // bet-status counts are intentionally calculated from exactly these rows,
  // so Total win BDT always equals the sum of the visible Cash Out payouts.
  const displayedSummary = visibleRows.reduce((totals: any, row: any) => {
    totals.stake_total += row.stake_bdt;
    if (row.status === "cashed_out") {
      totals.cashed_out++;
      totals.cashout_total += row.payout_bdt;
    } else if (row.status === "lost") {
      totals.lost++;
    } else {
      totals.active++;
    }
    return totals;
  }, { cashed_out: 0, active: 0, lost: 0, cashout_total: 0, stake_total: 0 });

  return {
    round_id: round.id, round_no: roundNo, phase: round.phase, virtual_bets: visibleRows,
    summary: {
      // Preserve the full server-side participant count for the in-game player badge.
      players: count,
      cashed_out: allCashedOut,
      active: allActive,
      lost: allLost,
      cashout_total: Number(displayedSummary.cashout_total.toFixed(2)),
      stake_total: Number(displayedSummary.stake_total.toFixed(2)),
      displayed_rows: visibleRows.length,
      displayed_cashed_out: displayedSummary.cashed_out,
      total_rows: count,
      round_players: count,
      large_bet_players: largeBetCount,
    },
  };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!supabaseUrl || !serviceKey) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);
  const body = await req.json().catch(() => null);
  const roundId = typeof body?.round_id === "string" ? body.round_id : "";
  const view = body?.view === "previous" ? "previous" : "current";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId))
    return reply({ error: "INVALID_ROUND_ID" }, 400);
  const { data: config, error: configError } = await db.from("aviator_virtual_activity_config")
    .select("enabled").eq("id", 1).single();
  if (configError || !config) return reply({ error: "VIRTUAL_ACTIVITY_CONFIG_UNAVAILABLE" }, 503);
  if (config.enabled !== true) {
    return reply({
      round_id: roundId,
      phase: "disabled",
      virtual_bets: [],
      summary: { players: 0, cashed_out: 0, active: 0, lost: 0, cashout_total: 0, stake_total: 0, displayed_rows: 0, total_rows: 0 },
    });
  }

  const { data: round, error } = await db.from("aviator_rounds")
    .select("id,round_no,phase,started_at,crash_multiplier").eq("id", roundId).maybeSingle();
  if (error || !round) return reply({ error: "ROUND_NOT_FOUND" }, 404);
  if (view === "previous") {
    const previousLookup = round.phase === "crashed"
      ? { data: round, error: null }
      : await db.from("aviator_rounds")
        .select("id,round_no,phase,started_at,crash_multiplier")
        .eq("phase", "crashed")
        .lt("round_no", round.round_no)
        .order("round_no", { ascending: false })
        .limit(1)
        .maybeSingle();
    const previousRound = previousLookup.data;
    const previousError = previousLookup.error;
    if (previousError) return reply({ error: "PREVIOUS_ROUND_LOOKUP_FAILED" }, 503);
    if (!previousRound) return reply({
      round_id: null, round_no: null, phase: "no_previous", result_multiplier: null,
      virtual_bets: [],
      summary: { players: 0, cashed_out: 0, active: 0, lost: 0, cashout_total: 0, stake_total: 0, displayed_rows: 0, total_rows: 0 },
    });
    const activity = buildVirtualActivity(previousRound, true);
    return reply({ ...activity, view: "previous", result_multiplier: Number(previousRound.crash_multiplier) });
  }
  if (!["waiting", "flying", "crashed"].includes(round.phase)) {
    return reply({ round_id: round.id, round_no: round.round_no, phase: round.phase, virtual_bets: [],
      summary: { players: 0, cashed_out: 0, active: 0, lost: 0, cashout_total: 0, stake_total: 0, displayed_rows: 0, total_rows: 0 } });
  }
  return reply(buildVirtualActivity(round));
});
