import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const P1_URL = "https://fvoufgrczbtjryguyekk.supabase.co";
const P1_PUBLISHABLE_KEY = "sb_publishable_DmR9YH1jYVCPF-MsV6UNNg_BPuY6Msd";
const P2_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(P2_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PAGE_SIZE = 1000;
const MAX_ROWS = 50000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const TZ_OFFSET_MS = 6 * 60 * 60 * 1000; // Bangladesh Standard Time, UTC+06:00
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

type EventRow = {
  id: string;
  game_key: string;
  bet_amount_bdt: number | string;
  returned_amount_bdt: number | string;
  rebate_amount_bdt: number | string | null;
  settled_at: string;
};

function authenticate(token: string) {
  if (token.length < 40 || token.length > 8192) return Promise.resolve(null);
  return fetch(P1_URL + "/auth/v1/user", {
    headers: { apikey: P1_PUBLISHABLE_KEY, Authorization: "Bearer " + token },
  }).then(async (response) => {
    if (!response.ok) return null;
    const user = await response.json().catch(() => null);
    return user && typeof user.id === "string" && UUID.test(user.id) ? user : null;
  }).catch(() => null);
}

function validDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function localDateParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")) };
}
function dateString(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}
function bdMidnightUtc(date: string) {
  return new Date(Date.parse(date + "T00:00:00Z") - TZ_OFFSET_MS).toISOString();
}
function nextDate(date: string) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function periodBounds() {
  const p = localDateParts();
  const today = dateString(p.year, p.month, p.day);
  const weekday = new Date(today + "T00:00:00Z").getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const mondayDate = new Date(Date.parse(today + "T00:00:00Z"));
  mondayDate.setUTCDate(mondayDate.getUTCDate() - daysSinceMonday);
  const weekStart = mondayDate.toISOString().slice(0, 10);
  const monthStart = dateString(p.year, p.month, 1);
  return {
    today: { start: bdMidnightUtc(today), end: bdMidnightUtc(nextDate(today)) },
    this_week: { start: bdMidnightUtc(weekStart), end: bdMidnightUtc(nextDate(today)) },
    this_month: { start: bdMidnightUtc(monthStart), end: bdMidnightUtc(nextDate(today)) },
    timezone: "Asia/Dhaka",
    local_date: today,
  };
}
function numeric(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}
function summarize(rows: EventRow[]) {
  let totalBet = 0, totalReturn = 0, totalRebate = 0;
  let wins = 0, losses = 0, breakEven = 0;
  const games = new Map<string, { total_bets: number; total_bet_bdt: number; total_return_bdt: number; net_profit_loss_bdt: number; winning_bets: number; losing_bets: number; break_even_bets: number }>();
  for (const row of rows) {
    const bet = numeric(row.bet_amount_bdt);
    const returned = numeric(row.returned_amount_bdt);
    const rebate = numeric(row.rebate_amount_bdt);
    totalBet += bet;
    totalReturn += returned;
    totalRebate += rebate;
    const pnl = returned - bet;
    if (pnl > 0) wins++;
    else if (pnl < 0) losses++;
    else breakEven++;
    const key = row.game_key || "unknown";
    const g = games.get(key) ?? { total_bets: 0, total_bet_bdt: 0, total_return_bdt: 0, net_profit_loss_bdt: 0, winning_bets: 0, losing_bets: 0, break_even_bets: 0 };
    g.total_bets++;
    g.total_bet_bdt += bet;
    g.total_return_bdt += returned;
    g.net_profit_loss_bdt += pnl;
    if (pnl > 0) g.winning_bets++;
    else if (pnl < 0) g.losing_bets++;
    else g.break_even_bets++;
    games.set(key, g);
  }
  const net = totalReturn - totalBet;
  return {
    total_bets: rows.length,
    total_bet_bdt: round(totalBet),
    total_return_bdt: round(totalReturn),
    net_profit_loss_bdt: round(net),
    result: net > 0 ? "profit" : net < 0 ? "loss" : "break_even",
    winning_bets: wins,
    losing_bets: losses,
    break_even_bets: breakEven,
    total_rebate_bdt_separate: round(totalRebate),
    game_wise: Object.fromEntries([...games.entries()].map(([key, g]) => [key, {
      ...g,
      total_bet_bdt: round(g.total_bet_bdt),
      total_return_bdt: round(g.total_return_bdt),
      net_profit_loss_bdt: round(g.net_profit_loss_bdt),
      result: g.net_profit_loss_bdt > 0 ? "profit" : g.net_profit_loss_bdt < 0 ? "loss" : "break_even",
    }])),
  };
}
function round(n: number) { return Math.round((n + Number.EPSILON) * 100) / 100; }

async function readAllPlayerEvents(userId: string): Promise<EventRow[]> {
  const all: EventRow[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await db.from("reward_bet_events")
      .select("id,game_key,bet_amount_bdt,returned_amount_bdt,rebate_amount_bdt,settled_at")
      .eq("player_user_id", userId)
      .not("settled_at", "is", null)
      .order("settled_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error("PROFIT_LOSS_READ_FAILED");
    const batch = (data ?? []) as EventRow[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) return all;
  }
  throw new Error("PLAYER_EVENT_LIMIT_EXCEEDED");
}

function inBounds(rows: EventRow[], start: string, end: string) {
  const startMs = Date.parse(start), endMs = Date.parse(end);
  return rows.filter((r) => {
    const t = Date.parse(r.settled_at);
    return Number.isFinite(t) && t >= startMs && t < endMs;
  });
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
  const hasStart = body.start_date != null && body.start_date !== "";
  const hasEnd = body.end_date != null && body.end_date !== "";
  if (hasStart !== hasEnd || (hasStart && (!validDateOnly(body.start_date) || !validDateOnly(body.end_date)))) {
    return reply({ error: "INVALID_DATE_RANGE_USE_YYYY_MM_DD" }, 400);
  }
  if (hasStart && body.start_date > body.end_date) return reply({ error: "START_DATE_AFTER_END_DATE" }, 400);

  try {
    const rows = await readAllPlayerEvents(user.id);
    const periods = periodBounds();
    const response: Record<string, unknown> = {
      currency: "BDT",
      timezone: periods.timezone,
      local_date: periods.local_date,
      formula: "total_return_bdt - total_bet_bdt",
      definitions: {
        winning_bet: "returned_amount_bdt > bet_amount_bdt",
        losing_bet: "returned_amount_bdt < bet_amount_bdt",
        break_even_bet: "returned_amount_bdt = bet_amount_bdt",
        rebate: "reported separately and excluded from wager net profit/loss",
        bonus_and_refund: "excluded from this wager-only report",
      },
      all_time: summarize(rows),
      today: summarize(inBounds(rows, periods.today.start, periods.today.end)),
      this_week: summarize(inBounds(rows, periods.this_week.start, periods.this_week.end)),
      this_month: summarize(inBounds(rows, periods.this_month.start, periods.this_month.end)),
      source: "reward_bet_events",
      read_only: true,
    };
    if (hasStart) {
      const start = bdMidnightUtc(body.start_date);
      const end = bdMidnightUtc(nextDate(body.end_date));
      response.custom_range = {
        start_date: body.start_date,
        end_date: body.end_date,
        ...summarize(inBounds(rows, start, end)),
      };
    }
    return reply(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "PROFIT_LOSS_UNAVAILABLE";
    return reply({ error: message }, message === "PLAYER_EVENT_LIMIT_EXCEEDED" ? 413 : 503);
  }
});
