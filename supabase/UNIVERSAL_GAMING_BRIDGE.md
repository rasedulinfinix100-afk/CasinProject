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


## Project 1 isolated game wallet adapter (2026-12-10)

A separate Project 1 Edge Function, `game-wallet-api`, is deployed. It is the only new Project 1 Edge Function for gaming; existing Auth, Profile, Deposit, Withdrawal, Admin, Referral and Support functions are not replaced or edited.

- Project 1 endpoint: `https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/game-wallet-api`.
- Project 1 additive migration: `20261210150000_game_wallet_api_atomic_v1`.
- New objects only: `game_wallet_clients`, `game_wallet_operations`, and `game_wallet_apply_operation`. Existing wallet tables and existing RPCs are used without changing their definitions.
- The RPC serializes operations with a row lock on `wallet_accounts`, prevents spending pending-withdrawal-reserved funds, writes immutable `game_debit`/`game_credit` ledger entries, and uses per-game idempotency plus external-event uniqueness.
- A settlement validates the originating successful bet debit and processes both existing Deposit Turnover and Promo Bonus Turnover event functions in the same database transaction. Refunds must reverse the full original stake and cannot follow an already-settled/refunded bet.
- The API checks a SHA-256 game credential allowlist in Project 1 and asks the Project 2 Universal Bridge to validate the active game session before using the authoritative player UUID. No Project 1 service-role key is shared with Project 2.
- The Project 2 Universal Bridge is updated to call this API and now has a session-authorization callback used by the Project 1 API. All games continue using the same Bridge endpoint.

### Game registration requirement

No game is currently registered. Before a game can move real money, its same high-entropy game key must be registered by hash against the same Project 2 `bridge_games.id` in both Project 2 `bridge_games` and Project 1 `game_wallet_clients`; enable matching scopes only after conformance checks. Never store or commit the plaintext key. The existing Project 2 default scope list must include `refund` when refunds are enabled.

### Verification boundary

The new migration is applied and the new API and updated Universal Bridge are deployed. Schema, RLS, grants, migration history and function versions are verified. No game is registered and no live wallet transaction/test bet was run, so real-money game settlement must not yet be described as end-to-end tested or production-ready. The previous fail-closed Bridge core is now wired to the central API, but it will reject unknown/unregistered game keys.


### Additional settlement guard and zero-payout note

- Project 1 migration `20261210065523_game_wallet_terminal_operation_guard` adds a unique guard so each successful bet can have only one terminal settlement or refund, including a zero-payout loss.
- Project 2 migration `20261210065533_allow_zero_payout_game_settlements` changes the operation-journal constraint so a settlement may record a zero payout while debit/refund amounts remain positive.
- The Project 1 API accepts zero-payout settlements and processes turnover. The Project 2 Bridge source in GitHub main now allows amount zero only for settlement_credit, but the deployed Bridge is still version 7 and its live validator still rejects zero. The source update must be deployed before losing bets with a zero payout can complete. Positive-payout debit/settlement/refund paths are wired but still require a registered game and conformance tests.
