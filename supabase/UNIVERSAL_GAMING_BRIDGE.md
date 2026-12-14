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

## Historical / Superseded: Critical wallet settlement gate (pre-API state)

> **Historical status — superseded on 2026-12-10.** The statements in this section describe the Bridge before the separately authorized Project 1 `game-wallet-api` adapter was implemented and deployed. They are retained for architectural history only and must not be read as the current integration status.

At that earlier stage, Project 1 had no approved atomic game debit / payout-credit interface. The Bridge therefore failed closed: money-operation attempts were recorded as `blocked_wallet_unavailable` and returned HTTP 503 with `WALLET_INTERFACE_UNAVAILABLE`. No funds were moved, and games were required not to treat blocked operations as successful bets or wins.

The safety rule remains current: never bypass the approved API with direct Project 1 table access, a Project 1 service-role key shared with Project 2, admin-adjustment/referral routines, or a Project 2 shadow balance.

**Current status:** The isolated Project 1 `game-wallet-api` is now deployed and the Project 2 Universal Bridge is wired to call it. The previous blanket statement that Project 1 has no Wallet API and that all money operations return HTTP 503 is no longer current. Real-money end-to-end readiness is still pending game registration and conformance testing; see the sections below.


## Project 1 isolated game wallet adapter (2026-12-10)

A separate Project 1 Edge Function, `game-wallet-api`, is deployed. It is the only new Project 1 Edge Function for gaming; existing Auth, Profile, Deposit, Withdrawal, Admin, Referral and Support functions are not replaced or edited.

- Project 1 endpoint: `https://fvoufgrczbtjryguyekk.supabase.co/functions/v1/game-wallet-api`.
- Project 1 additive migration: `20261210065215_game_wallet_api_atomic_v1`.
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

## Aviator operational guard deployment status — 2026-12-11

The GitHub `main` source contains an Aviator-specific fail-closed guard for `create_session`, `wallet_authorize`, `bet_debit`, `settlement_credit` and `refund`. It requires the matching game registration to be active, `config.aviator.game_enabled=true`, and both maintenance and emergency-stop flags to be false.

**Deployment verification:** the currently deployed Project 2 `universal-gaming-bridge` is version 10 and its live source does not yet contain this guard. The source difference was isolated, but deployment of the reviewed guard was not completed in the latest audit. Therefore do not treat this guard as active in production and do not enable Aviator registrations until a verified deployment is completed.

The current Aviator registrations in both Project 2 `bridge_games` and Project 1 `game_wallet_clients` remain disabled. No sessions, bets, wallet operations or financial transactions were created during the audit.
 
## Aviator Player API and real-wallet frontend — 2026-12-11

- Project 2 `aviator-player-api` v3 is the only browser-facing money-operation API for Aviator. It authenticates the user's Project 1 JWT, holds the game API key server-side in Vault, creates Bridge sessions, and routes all money operations through the Universal Gaming Bridge.
- Project 1 `game-wallet-player-balance` v1 is a separate authenticated read-only endpoint. It returns only the authenticated user's Central Wallet balance.
- The frontend does not receive the game API key, Project 1 service-role key, Bridge session token or session encryption key.
- Bridge session tokens are AES-256-GCM encrypted before persistence. The encryption key and raw game key are held in Project 2 Vault and exposed only through the service-role-only `aviator_runtime_secrets` RPC.
- Bet debit uses a durable `aviator_bet_intents` row and idempotency key before the wallet debit. Bet record failure triggers a full-stake Bridge refund attempt and remains marked for retry/reconciliation if not confirmed.
- Cashout uses the server-side round lock/cashout RPC, then credits the server-calculated payout through Bridge `settlement_credit`.
- On crash, Engine v9 calls the private Player API to settle every still-active bet as a zero-payout `settlement_credit`. The Bridge guard intentionally allows settlement/refund while Game ON is false or maintenance/emergency stop is active; new sessions and new bet debits are blocked in those states.
- Project 1 and Project 2 Aviator API-key hashes were verified identical. Both registration rows are deliberately left `disabled` and `config.aviator.game_enabled=false` until an owner-approved authenticated end-to-end test is completed.
- Current deployed versions: Bridge v12, Engine v9, Player API v3, Admin Control v9, Game Admin Access v6, Project 1 Game Wallet API v2, Project 1 Player Balance API v1.
- No live wallet transaction has been executed as part of this implementation. End-to-end real-money conformance testing remains the final gate before activation.

### Current registration and activation state — 2026-12-11
- The Project 1 `game_wallet_clients` and Project 2 `bridge_games` Aviator registration rows are now both `active`; the SHA-256 hashes match.
- Project 2 `config.aviator.game_enabled=false`; maintenance and emergency stop are false. Bridge v12 therefore blocks new sessions/debits until Game ON is explicitly enabled, while allowing already-debited settlement/refund operations through.
- Player API v5 adds recovery of interrupted debit intents and pending refunds on the authenticated bet-history/retry path.
- Game Admin Access v7 verifies the Project 1 JWT directly and authorizes access using the Project 2 `game_admins` registry, with granular `manage_settings` and `manage_admins` checks.
- RLS and grants were rechecked: Aviator/Bridge tables have RLS enabled, no anon/authenticated policies or SELECT grants; runtime-secret and settlement RPCs are service-role only.
- No wallet transaction has been executed. Owner-controlled end-to-end testing remains required before Game ON.


### Crash-loss recovery hardening — 2026-12-11
- Project 2 Aviator Engine v9 now scans for active bets attached to already-crashed rounds whenever a new stream connection starts. Any missed zero-payout settlement is retried through the same Bridge session and idempotency key. This complements the immediate crash-time settlement call.
 
### Recovery and final test gate — 2026-12-11
- Project 2 Player API v5 distinguishes terminal debit rejections from retryable Bridge/network failures. The bet-history path inspects operation status and recovers confirmed debits or retries a full-stake refund.
- Project 2 Engine v9 scans active bets on crashed rounds at stream reconnect so a transient settlement failure is not permanently abandoned.
- Project 1 and Project 2 Aviator registration rows are active, with matching API-key hashes. Project 2 Game ON remains false until the owner completes the controlled authenticated test.
- No financial test operation has been executed; no wallet balance or ledger data was changed.


### Admin recovery monitoring — 2026-12-11
- Aviator Admin Control v10 now reports pending debit/record/refund recovery intents alongside active, cashed-out, lost and refunded bet counts. The Admin Panel shows this as a separate Recovery Pending metric.


## Referral Transfer Turnover settlement integration — 2026-12-15

- Project 1 owns the isolated `referral-turnover-processor` Edge Function and the additive `referral_transfer_turnover_events` event table / `referral_transfer_process_game_turnover(...)` RPC.
- Project 2's single `universal-gaming-bridge` invokes the processor only after a `settlement_credit` operation has been finalized as succeeded.
- The processor does not trust client-supplied stake, payout or player identity. It asks the Bridge to verify the successful settlement and its related successful bet for the authenticated game/session, then uses the verified bet stake, settlement return amount and player UUID.
- Contribution is settled net loss: `greatest(stake_amount - returned_amount, 0)`. A full losing bet (zero return) contributes its full stake; a win / zero net loss contributes nothing.
- Event keys are deterministic per game + successful settlement operation; the new event table enforces uniqueness and the RPC applies each event atomically at most once.
- If the processor is unavailable after wallet settlement succeeds, the Bridge reports the wallet operation as succeeded and the Referral Turnover callback as retry-required (HTTP 503). Replaying the same settlement request retries the isolated processor; wallet settlement idempotency prevents a second debit/credit.
- Existing Project 1 `game_wallet_apply_operation()`, `game-wallet-api`, Referral functions and the Project 2 Bridge's existing wallet/auth/debit/credit logic are not replaced. The Bridge source change is limited to the additional verification and processor callback path.
- Project 1 service-role credentials are not shared with Project 2.
- Backups before implementation are stored under `backups/2026-12-15/`: live Bridge v12 source, main-branch Bridge source and pre-change master roadmap.
- Deployed Project 1 processor: ACTIVE v1. Deployed Project 2 Universal Bridge: ACTIVE v13.
- Pending: run a controlled non-production loss/win/idempotency test and verify the existing ৳320 active referral turnover progresses correctly before declaring the feature fully verified.
