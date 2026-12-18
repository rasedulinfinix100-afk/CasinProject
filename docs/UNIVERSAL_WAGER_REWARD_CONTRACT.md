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