# Universal Wager & Reward Contract v1.0.0

This contract lets a registered game send a trusted, already-settled wager to Project 2's independent Reward Engine. It is separate from the game's settlement and wallet path: a Reward Engine failure must never block or reverse a game settlement.

## Endpoint

POST /functions/v1/reward-engine-api

Headers:
- Content-Type: application/json
- apikey: Project 2 publishable/anon key
- x-reward-game-key: server-side game credential

The game credential is registered in the Admin Panel and stored only as a SHA-256 hash in Project 2. Keep the plaintext credential in the game's Edge Function secret store. Never place it in a browser or static frontend.

## Payload

~~~json
{
  "action": "settlement_event",
  "game_key": "example_game",
  "source_bet_id": "11111111-1111-4111-8111-111111111111",
  "player_user_id": "22222222-2222-4222-8222-222222222222",
  "bet_amount_bdt": 100.00,
  "returned_amount_bdt": 0.00,
  "source_status": "settled",
  "settled_at": "2026-12-18T10:00:00Z"
}
~~~

Allowed final statuses: settled, cashed_out, lost, completed. Do not send pending, failed, cancelled or refunded bets. Amounts are BDT with two decimal places. The API validates the registered game key, server credential, UUIDs, amounts and settlement timestamp.

## Idempotency and accounting

- (game_key, source_bet_id) is unique. Repeated settlement notifications are acknowledged as duplicates and never increase Wager or Rebate twice.
- Cumulative Level Wager is the sum of qualified settled Bet Amounts across all active registered games.
- Rebate is calculated per eligible Bet Amount using the rate effective at that Bet's settlement timestamp. The rate is snapshotted on each event and rounded to BDT cents, so a ৳1 Bet at 1% can accrue ৳0.01.
- Level Bonus and Rebate claims are manual and server-authorized. Each Level is claimable only once; each Rebate event is assigned to at most one Rebate claim.
- Each claim snapshots its own turnover multiplier and required amount. Turnover allocation has a global unique key on the source settlement, so one wager cannot satisfy two reward obligations.
- Turnover becomes active only after a wallet credit is independently confirmed. Until that integration is separately authorized, claims remain requested_wallet_pending; Project 1 balances and withdrawal rules are not changed.

## Current adapters

Project 2 currently reconciles settled records from Aviator, Aviator Studio and Limbo. Jackpot A is registered but disabled in the Reward registry. Current game engines are not modified; a player's Level Up page syncs their settled records, and Admin can run a reconciliation. Future games can use this push contract without changing the shared Reward Engine.

## Reusable server-side integration helper

Use `supabase/functions/_shared/reward-settlement.ts` from a game's own Edge Function. Configure these server-side secrets on that game function only:

- `REWARD_ENGINE_FUNCTION_URL`: the full Project 2 URL ending in `/functions/v1/reward-engine-api`.
- `REWARD_ENGINE_PUBLISHABLE_KEY`: Project 2 publishable key.
- `REWARD_GAME_SERVER_KEY`: the plaintext key generated in the Admin Registry. This must never be included in browser bundles or `NEXT_PUBLIC_` variables.

Call `sendRewardSettlement(event)` only after the game's own settlement transaction has committed. Map the final game record to the contract fields: immutable bet UUID, Project 1 player auth UUID, original stake, amount returned to the player, final status and final settlement timestamp. A win/cashout uses the returned amount actually paid; a loss uses zero. Wager is the original eligible stake, not net profit/loss.

The helper makes up to three short server-to-server attempts and treats duplicate acknowledgements as success. It returns a delivery result rather than throwing, so a Reward Engine outage must not reverse or block the game's settled bet. If all attempts fail, the caller must retry from its existing server-side settlement/reconciliation mechanism; do not create a second wager record or change the game's wallet/settlement path. The unique `(game_key, source_bet_id)` key makes retries idempotent.

### Example from a game's Edge Function

```ts
import { sendRewardSettlement } from "../_shared/reward-settlement.ts";

// Run after the game's own final settlement is committed.
const delivery = await sendRewardSettlement({
  game_key: "example_game",
  source_bet_id: settledBet.id,
  player_user_id: settledBet.player_user_id,
  bet_amount_bdt: settledBet.stake_bdt,
  returned_amount_bdt: settledBet.payout_bdt ?? 0,
  source_status: settledBet.status, // settled | cashed_out | lost | completed
  settled_at: settledBet.settled_at,
});

if (!delivery.ok) {
  // Keep the game settlement successful. Retry this same event from the
  // existing server-side reconciliation path; never create a new bet ID.
}
```

This shared helper is the reusable transport layer. A specific game's backend still needs one explicit call at its own final-settlement point; registering an arbitrary game cannot infer that game's private bet table or settlement lifecycle.
