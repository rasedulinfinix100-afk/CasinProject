import "jsr:@supabase/functions-js/edge-runtime.d.ts";

export type RewardSettlementStatus = "settled" | "cashed_out" | "lost" | "completed";

export interface RewardSettlementEvent {
  game_key: string;
  source_bet_id: string;
  player_user_id: string;
  bet_amount_bdt: number;
  returned_amount_bdt: number;
  source_status: RewardSettlementStatus;
  settled_at: string;
}

export interface RewardSettlementDelivery {
  ok: boolean;
  duplicate?: boolean;
  processed?: number;
  error?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GAME_KEY = /^[a-z0-9][a-z0-9_-]{1,63}$/;

export async function sendRewardSettlement(event: RewardSettlementEvent): Promise<RewardSettlementDelivery> {
  const endpoint = Deno.env.get("REWARD_ENGINE_FUNCTION_URL") ?? "";
  const publishableKey = Deno.env.get("REWARD_ENGINE_PUBLISHABLE_KEY") ?? "";
  const gameSecret = Deno.env.get("REWARD_GAME_SERVER_KEY") ?? "";

  if (!endpoint.startsWith("https://") || !endpoint.endsWith("/functions/v1/reward-engine-api") ||
      publishableKey.length < 20 || gameSecret.length < 32 || gameSecret.length > 256) {
    return { ok: false, error: "REWARD_DELIVERY_CONFIGURATION_MISSING" };
  }

  const gameKey = String(event.game_key ?? "").trim().toLowerCase();
  const betAmount = Number(event.bet_amount_bdt);
  const returnedAmount = Number(event.returned_amount_bdt);
  if (!GAME_KEY.test(gameKey) || !UUID.test(event.source_bet_id) || !UUID.test(event.player_user_id) ||
      !Number.isFinite(betAmount) || betAmount <= 0 || !Number.isFinite(returnedAmount) || returnedAmount < 0 ||
      !["settled", "cashed_out", "lost", "completed"].includes(event.source_status) ||
      !Number.isFinite(Date.parse(event.settled_at))) {
    return { ok: false, error: "INVALID_REWARD_SETTLEMENT_EVENT" };
  }

  const payload = {
    action: "settlement_event",
    game_key: gameKey,
    source_bet_id: event.source_bet_id,
    player_user_id: event.player_user_id,
    bet_amount_bdt: Math.round((betAmount + Number.EPSILON) * 100) / 100,
    returned_amount_bdt: Math.round((returnedAmount + Number.EPSILON) * 100) / 100,
    source_status: event.source_status,
    settled_at: event.settled_at,
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": publishableKey,
          "x-reward-game-key": gameSecret,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result?.accepted === true) {
        return {
          ok: true,
          duplicate: Number(result.duplicates ?? 0) > 0,
          processed: Number(result.processed ?? 0),
        };
      }
      if (response.status < 500) {
        return { ok: false, error: String(result?.error ?? "REWARD_EVENT_REJECTED") };
      }
    } catch {
      // Retry transient network/time-out failures; do not log bet or player data.
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
  }
  return { ok: false, error: "REWARD_EVENT_DELIVERY_FAILED" };
}
