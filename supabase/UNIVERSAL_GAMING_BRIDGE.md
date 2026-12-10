# Universal Gaming Bridge (Project 2)

- Supabase project: `CasinProject-Gaming` (`tvmzoquucfxtqddmftid`).
- Single Edge Function: `universal-gaming-bridge`, contract `1.0.0`.
- All present and future games use this one endpoint. Add a game by registering a row in `bridge_games` and issuing a separate game credential; do not deploy another bridge function or create per-game bridge tables.
- Shared tables: `bridge_games`, `bridge_sessions`, `bridge_operations`.
- Project 1 identity is verified through its Auth `/auth/v1/user` endpoint using only the public anon key. No Project 1 service-role credential is used or copied.
- Game API keys are stored only as SHA-256 hashes. Session tokens are returned once and stored only as hashes.
- Bridge endpoints are server-to-server. Never put a game API key or session token in browser code.
- RLS is enabled and direct anon/authenticated table grants are revoked.

## Actions

POST JSON to the Project 2 Edge Function URL with `x-game-key`.

- `health`: public operational status.
- `create_session`: requires the Project 1 player JWT in Authorization: Bearer and a registered active game credential. Optional `ttl_seconds` 60–43200.
- `close_session`: requires `x-bridge-session`.
- `bet_debit`, `settlement_credit`, `refund`: require session, BDT amount, external event ID and idempotency key.
- `operation_status`: lookup by idempotency key within the authenticated session.

## New game onboarding (no new Bridge function)

1. Generate a high-entropy random game API key in the game's trusted server environment.
2. Compute SHA-256 of that key in the trusted provisioning environment; never place the plaintext key in SQL, source control, logs or browser code.
3. Insert one row into `bridge_games` with the new `game_key`, display name, SHA-256 hash, contract version, approved scopes and status initially `disabled`.
4. After conformance testing, enable the row and store the plaintext API key only in that game's server-side secret store.
5. Integrate with the same `universal-gaming-bridge` endpoint and versioned contract. No new Bridge Edge Function or shared Bridge table is required.

## Critical wallet settlement gate

Project 1 remains unchanged. Its wallet ledger allows `game_debit` and `game_credit` entry types, but the read-only audit found no approved atomic game debit / payout-credit RPC or Edge Function. The current Bridge therefore records money-operation attempts as `blocked_wallet_unavailable` and returns HTTP 503 with `WALLET_INTERFACE_UNAVAILABLE`. No funds are moved and no game must treat a blocked operation as a successful bet or win.

Do not bypass this gate with direct Project 1 table access, a Project 1 service-role key, admin-adjustment/referral routines, or a Project 2 shadow balance. Real-money bet debit, win credit, refunds and Project 1 turnover event delivery are not production-enabled until an approved Project 1 wallet interface exists. This is an explicit fail-closed safety boundary, not a completed financial settlement integration.
