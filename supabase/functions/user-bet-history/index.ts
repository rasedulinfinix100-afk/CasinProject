import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P1_PUBLISHABLE_KEY = "sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd";
const P2_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(P2_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const PAGE_SIZE = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

type GameKey = "aviator" | "aviator_studio" | "jackpot_a";
type Cursor = { created_at: string; id: string };
type BetRecord = {
  id: string;
  game_key: GameKey;
  game_name: string;
  created_at: string;
  bet_amount_bdt: number;
  status: string;
  multiplier: number | null;
  payout_bdt: number;
  round_no: number | null;
  slot_no: number | null;
  result_label: string | null;
};

async function authenticate(token: string) {
  if (token.length < 40 || token.length > 8192) return null;
  const response = await fetch(P1_URL + "/auth/v1/user", {
    headers: { apikey: P1_PUBLISHABLE_KEY, Authorization: "Bearer " + token },
  }).catch(() => null);
  if (!response?.ok) return null;
  const user = await response.json().catch(() => null);
  return user && typeof user.id === "string" && UUID.test(user.id) ? user : null;
}

function decodeCursor(value: unknown): Cursor | null | false {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > 1024) return false;
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const parsed = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    if (typeof parsed?.created_at !== "string" || !Number.isFinite(Date.parse(parsed.created_at)) ||
        typeof parsed?.id !== "string" || !UUID.test(parsed.id)) return false;
    return { created_at: parsed.created_at, id: parsed.id };
  } catch {
    return false;
  }
}
function encodeCursor(record: BetRecord) {
  const bytes = new TextEncoder().encode(JSON.stringify({ created_at: record.created_at, id: record.id }));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function applyCursor(query: any, cursor: Cursor | null) {
  if (!cursor) return query;
  return query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
}
function numberOrZero(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}
function normalize(game: GameKey, row: any): BetRecord {
  if (game === "aviator") {
    return {
      id: row.id, game_key: game, game_name: "Aviator", created_at: row.created_at,
      bet_amount_bdt: numberOrZero(row.stake_bdt), status: row.status,
      multiplier: row.cashout_multiplier == null ? null : numberOrZero(row.cashout_multiplier),
      payout_bdt: numberOrZero(row.payout_bdt), round_no: numberOrZero(row.round_no),
      slot_no: numberOrZero(row.slot_no), result_label: row.status === "cashed_out" && row.cashout_multiplier != null
        ? numberOrZero(row.cashout_multiplier).toFixed(2) + "x" : null,
    };
  }
  if (game === "aviator_studio") {
    return {
      id: row.id, game_key: game, game_name: "Aviator Studio", created_at: row.created_at,
      bet_amount_bdt: numberOrZero(row.stake_bdt), status: row.status,
      multiplier: row.cashout_multiplier == null ? null : numberOrZero(row.cashout_multiplier),
      payout_bdt: numberOrZero(row.payout_bdt), round_no: numberOrZero(row.round_no),
      slot_no: numberOrZero(row.slot_no), result_label: row.cashout_multiplier == null
        ? null : numberOrZero(row.cashout_multiplier).toFixed(2) + "x",
    };
  }
  return {
    id: row.id, game_key: game, game_name: "Jackpot A", created_at: row.created_at,
    bet_amount_bdt: numberOrZero(row.stake_bdt), status: row.status,
    multiplier: null, payout_bdt: numberOrZero(row.payout_bdt), round_no: null,
    slot_no: null, result_label: row.segment_index == null ? null
      : "Segment " + (numberOrZero(row.segment_index) + 1) + " · Prize ৳" + numberOrZero(row.prize_bdt).toLocaleString("en-US"),
  };
}

async function readGame(game: GameKey, userId: string, cursor: Cursor | null) {
  const table = game === "aviator" ? "aviator_bets" : game === "aviator_studio" ? "aviator_studio_bets" : "jackpot_a_spins";
  const columns = game === "aviator"
    ? "id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at"
    : game === "aviator_studio"
      ? "id,round_no,slot_no,stake_bdt,status,cashout_multiplier,payout_bdt,created_at"
      : "id,stake_bdt,status,segment_index,prize_bdt,payout_bdt,created_at";
  let query = db.from(table).select(columns).eq("player_user_id", userId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE + 1);
  query = applyCursor(query, cursor);
  const { data, error } = await query;
  if (error) throw new Error("BET_HISTORY_READ_FAILED");
  return (data ?? []).map((row: any) => normalize(game, row)) as BetRecord[];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!P2_URL || !SERVICE_KEY) return reply({ error: "FUNCTION_CONFIGURATION_UNAVAILABLE" }, 503);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "SIGN_IN_REQUIRED" }, 401);
  const user = await authenticate(authorization.slice(7));
  if (!user) return reply({ error: "SIGN_IN_REQUIRED" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "INVALID_JSON" }, 400);
  const game = String(body.game ?? "all");
  if (!["all", "aviator", "aviator_studio", "jackpot_a"].includes(game)) {
    return reply({ error: "INVALID_GAME_FILTER" }, 400);
  }
  const cursor = decodeCursor(body.cursor);
  if (cursor === false) return reply({ error: "INVALID_PAGE_CURSOR" }, 400);

  try {
    const games: GameKey[] = game === "all" ? ["aviator", "aviator_studio", "jackpot_a"] : [game as GameKey];
    const batches = await Promise.all(games.map((key) => readGame(key, user.id, cursor)));
    const merged = batches.flat().sort((a, b) => {
      const dateOrder = Date.parse(b.created_at) - Date.parse(a.created_at);
      if (dateOrder !== 0) return dateOrder;
      return b.id.localeCompare(a.id);
    });
    const hasMore = merged.length > PAGE_SIZE;
    const bets = merged.slice(0, PAGE_SIZE);
    return reply({
      bets,
      next_cursor: hasMore && bets.length ? encodeCursor(bets[bets.length - 1]) : null,
      has_more: hasMore,
      page_size: PAGE_SIZE,
    });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "BET_HISTORY_UNAVAILABLE" }, 503);
  }
});
