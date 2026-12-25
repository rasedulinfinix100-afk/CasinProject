# SkyCrash Pro — Game Build Roadmap

- Repository: `rasedulinfinix100-afk/CasinProject`
- Branch: `main` only
- Player route: `app/PlayGames/SkyCrashPro/`
- Admin route: `app/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/SkyCrashPro-Control/`
- Gaming Supabase Project 2: `tvmzoquucfxtqddmftid`
- Central User / Wallet Supabase Project 1: `fvoufgrczbtjryguyekk`
- Game key: `skycrash_pro`
- Game UUID: `c6a8e6e0-2e8d-4c65-9c67-3f5e9d9d8a31`
- Contract version: `1.0.0`
- Current operational mode: **registered, deployed, game disabled pending verification and owner live test**
- Core owner constraint: **Do not modify, replace, redeploy, or otherwise change any existing game's function, existing SQL function, existing SQL/table structure, Bridge, Reward Engine, wallet, deposit/withdrawal/turnover logic, or existing financial data.**
- Query minimization: no Supabase log queries, no saved log queries, and no unnecessary polling/diagnostic requests.

> This is the authoritative detailed implementation and test record for SkyCrash Pro. Mark an item complete only after the implementation exists and the stated test evidence is recorded. Keep the owner-facing master `ROADMAP.md` synchronized with this file.

## 1. Scope and non-negotiable architecture

SkyCrash Pro is a separate crash game. It must use Project 2 for its game-specific state and the existing Universal Gaming Bridge for all real-money wallet operations. Project 1 remains the authoritative user identity and wallet system.

The game must never write directly to Project 1 wallet tables, wallet ledger, deposit turnover, promo turnover, withdrawal state, or financial SQL. All debits, settlement credits and refunds must go through the existing Universal Gaming Bridge and its existing Project 1 wallet API.

Existing game/shared services that are protected and must remain unchanged:

- `universal-gaming-bridge` v18
- Project 1 `game-wallet-api` v5
- Project 1 `game-wallet-player-balance` v4
- `reward-engine-api` v23
- `wager-bonus-api` v5
- Existing Aviator, Aviator Studio, Limbo, Jackpot and all other game APIs/engines
- Existing wallet, ledger, deposit, withdrawal, turnover and reward SQL functions

New SkyCrash Pro logic is isolated in three new Edge Functions and four new game tables. Two new SQL functions are additive and game-specific; no existing SQL function is replaced or altered.

## 2. Existing-system audit completed before implementation

- [x] Read the owner-facing master `ROADMAP.md` and the detailed Aviator Crash Game roadmap before implementation.
- [x] Reviewed the existing Universal Gaming Bridge contract: session creation, bet debit, settlement credit, refund, operation status, game scopes and idempotency behavior.
- [x] Reviewed Project 1 `game-wallet-api` authorization and confirmed it requires a matching active `game_wallet_clients` registration, Game UUID and API-key hash.
- [x] Reviewed the existing Game Admin Access API and its `game_admins` role/scope/permission checks.
- [x] Reviewed the Reward Engine `settlement_event` contract and `reward_process_settlement_batch(p_events jsonb)`.
- [x] Reviewed existing turnover paths. Project 1 wallet settlement already processes deposit/promo turnover; Reward Engine also has a separate central-turnover sync path.
- [x] Identified the double-turnover risk if a new game blindly sends an unmarked Reward Engine event after the Bridge settlement. SkyCrash uses a deduplicated reward-event sequence described below.
- [x] No existing game, wallet, Bridge, Reward Engine, deposit, withdrawal or financial function was modified during this audit.

## 3. New database objects — Project 2 only, except the explicitly approved wallet registration row

### New tables

1. `public.skycrash_rounds`
   - One row per round.
   - Stores round number, phase, betting open/close timestamps, start/crash/settlement timestamps, encrypted server seed, seed commitment hash, client seed, nonce, crash point, algorithm version, config snapshot and engine lease.
   - Crash multiplier and revealed server seed are returned to players only after the round crashes.

2. `public.skycrash_bets`
   - One row per accepted/attempted player slot bet.
   - Stores player UUID, round, slot 1 or 2, client request ID, BDT stake, status, optional auto-cashout multiplier, actual cashout multiplier, payout, Bridge debit/settlement/refund operation IDs, Bridge session ID, failure state, settlement timestamp and reward-sync recovery marker.
   - Idempotent client request IDs and a partial unique index protect open slot exposure.

3. `public.skycrash_player_sessions`
   - Stores the player's Project 2 Bridge session ID and AES-GCM encrypted Bridge session token.
   - Raw Bridge session tokens are not returned to the browser or stored in plaintext.

4. `public.skycrash_events`
   - Stores bounded game lifecycle and admin audit events (round created/started/crashed/settled, accepted/refunded bet and admin config changes).
   - This is game audit data, not a Supabase Logs query or saved diagnostic query.

### New SQL functions

- `public.skycrash_claim_cashout(uuid,uuid)`
  - Locks the player's bet and its round.
  - Checks that the bet is active and the round is still running.
  - Calculates the live multiplier from server time, rejects a cashout at/after the server crash point, calculates the payout and applies the configured maximum gross payout cap.
  - Moves the bet to `settlement_pending` atomically.
  - Granted only to `service_role`.

- `public.skycrash_runtime_secrets()`
  - Returns the SkyCrash server-only Bridge/Reward API credential to the Project 2 `service_role`.
  - No browser role or authenticated user can execute it.
  - The browser receives neither the secret nor the secret hash.

### Security

- [x] RLS enabled on all four new tables.
- [x] No `anon` or `authenticated` table grants; service-role access only.
- [x] Cashout and runtime-secret SQL functions are not executable by public/anon/authenticated roles.
- [x] Existing Project 2 tables and policies were not structurally changed.

## 4. Registration

- [x] Added the one owner-approved new row to Project 1 `game_wallet_clients` for the SkyCrash Game UUID, with only the required debit/settlement/refund scopes.
- [x] Added a separate `skycrash_pro` row to Project 2 `bridge_games`, using the same Game UUID and matching API-key hash.
- [x] Added a `skycrash_pro` row to Project 2 `reward_game_registry` with `source_type='push'`.
- [x] Kept the Project 2 Bridge registration active even while the game itself is disabled. This is intentional: emergency stop/maintenance must block new bets without preventing already-accepted bets from being settled/refunded through the Bridge.
- [x] Default config has `game_enabled=false`, `maintenance_mode=false`, `emergency_stop=false`. The game is not open for real-money betting until the owner enables it in Admin Control.
- [x] Registration rows were verified by read-only targeted queries.

## 5. Edge Functions

Exactly three new game Edge Functions are used.

### A. `skycrash-player-api` — deployed ACTIVE v7

Player actions:

- `bootstrap` / `state`: authenticated player, BDT balance, current round, live multiplier, own bets, recent completed rounds and game availability.
- `balance`: reads the Central Wallet balance through the existing Project 1 balance API.
- `bet`: validates BDT amount, slot, request ID and auto-cashout range; creates a pending bet; requests Bridge `bet_debit`; then marks the bet active for the current betting window or queued for the next round.
- `cashout`: calls the new atomic cashout-claim SQL function and then Bridge `settlement_credit` with the original successful debit operation as the related operation.
- `cancel`: only a queued bet can be cancelled; the API calls Bridge `refund` for the original debit.
- `history`: returns the player's own bet history.
- `feed`: returns masked public bet rows without exposing player UUIDs.
- `fairness`: returns the seed commitment before crash and the revealed proof after the round ends.
- Recovery: retries pending debit, settlement and refund operations using the original idempotency key and Bridge session. It never asks the player to submit a duplicate bet to resolve an ambiguous network result.

### B. `skycrash-round-engine` — deployed ACTIVE v2

- `stream`: authenticated Server-Sent Events stream; reconnects after a bounded connection window.
- `state`: returns the safe current round state.
- `tick`: advances the round engine under a short database lease so multiple connected players do not all own round transitions.
- Creates rounds, opens the betting window, starts the live multiplier, executes configured auto-cashouts, detects the server crash point, settles remaining active bets as losses and completes the round after pending wallet operations are resolved.
- Moves queued bets to the next round only after the previous round is settled.
- Retries pending debit, settlement and refund operations (including global queued refunds), and unsynced reward events even during intermission. Session-token and seed encryption keys are derived from the server-only SkyCrash credential, not the rotating Project 2 service-role key.
- No browser-supplied multiplier, crash point, result or payout is trusted.

### C. `skycrash-admin-control` — deployed ACTIVE v4

- `get`: returns config and latest round for authorized game admins.
- `update`: validates and saves only the allowed SkyCrash config fields.
- `operations`: returns recent rounds, bets and pending-operation count.
- `audit`: returns SkyCrash admin audit events.
- `admins`, `grant_admin`, `revoke_admin`: delegates role changes to the existing Game Admin Access API.
- Every action checks Project 1 Auth identity through the existing Game Admin Access API and requires the corresponding SkyCrash scope/permission.
- Emergency stop and maintenance block new bets through game config; the Bridge registration remains active so in-flight operations can still settle.

### Authentication note

The three functions are deployed with gateway JWT verification disabled because player/admin access tokens are issued by Project 1, not Project 2. This is not anonymous application access: every player action validates the Project 1 Auth token in the function; every admin action additionally checks the existing Project 2 Game Admin Access registry. The frontend never receives service-role or game API credentials.

## 6. Round and fairness algorithm

### Round phases

`BETTING_OPEN → RUNNING → CRASHED → SETTLED → INTERMISSION → next BETTING_OPEN`

- During `BETTING_OPEN`, players may place a bet into either independent slot.
- A bet placed after the current round has started is debited and queued for the next round.
- A queued bet may be cancelled before it becomes active; refund uses the Bridge.
- Each slot has independent stake, auto-bet and auto-cashout settings.
- During `RUNNING`, the server computes the live multiplier from elapsed server time.
- A manual or auto cashout must win the atomic server-side claim before the crash point.
- When the server multiplier reaches the committed crash point, the round becomes `CRASHED`; remaining active bets are settled with zero return.
- A round is `SETTLED` only after active/pending bet operations have been resolved.

### Live multiplier

`liveMultiplier = floor(exp(0.00006 × elapsedSeconds) × 100) / 100`

The browser only displays the engine's server state. The browser cannot set the round start time, live multiplier, crash point or settlement result.

### Crash point commitment

- A cryptographically random server seed is generated for each round.
- The server stores the seed encrypted with AES-GCM and publishes `SHA-256(server_seed)` before betting closes.
- The result uses HMAC-SHA256 with the algorithm label `skycrash-hmac-sha256-v1`, round number, client seed and nonce.
- The first 56 digest bits form the uniform sample (U); the base crash result is `floor((0.99 / (1 - U)) × 100) / 100`, bounded by the configured minimum and maximum crash multipliers.
- The seed is revealed only after the round crashes. The proof modal displays the algorithm, commitment hash, revealed seed, client seed and crash multiplier.

## 7. Wallet, settlement, turnover and rewards

### Bet debit

- The player API creates a pending bet with a unique bet UUID.
- The game calls Bridge `bet_debit` using `skycrash:debit:<bet UUID>` as the idempotency key.
- The successful Bridge operation ID is stored on the bet and later used as the related debit for settlement/refund.
- No direct Project 1 wallet SQL/table write is performed by SkyCrash.

### Cashout and loss

- Cashout first claims the bet atomically in Project 2, then calls Bridge `settlement_credit` with the exact calculated/capped payout.
- A loss calls Bridge `settlement_credit` with amount zero and the original debit operation as the related operation. This allows the existing Project 1 wallet settlement path to process the original stake and returned amount through the existing turnover rules.
- The maximum gross payout config is enforced by the server-side cashout SQL function, not just by the UI.

### Reward Engine and duplicate-turnover prevention

- After successful Bridge settlement, SkyCrash inserts the canonical event using the existing `reward_process_settlement_batch` RPC.
- The event's `central_turnover_synced_at` is marked because the Bridge wallet settlement already handled the central deposit/promo turnover event.
- SkyCrash then calls the existing Reward Engine `settlement_event` API using the registered push-game credential. The Reward Engine processes the canonical reward event and reward turnover lock; its central-turnover sync sees the already-marked event and does not add the same net loss a second time.
- `reward_synced_at` on the SkyCrash bet is a recovery marker. If the Reward Engine call fails, the engine retries the event without repeating the wallet settlement.
- Full eligible stake is the reward wager event amount; the Project 1 deposit/promo turnover calculation continues to use its existing net-loss rule. No existing reward or turnover function is changed.

## 8. Player frontend

Player files are separated into the route, API utility, types and components:

- `app/PlayGames/SkyCrashPro/page.tsx`
- `app/PlayGames/SkyCrashPro/skycrash.types.ts`
- `app/PlayGames/SkyCrashPro/skycrashApi.ts`
- `components/SkyCrashProGame.tsx`
- `components/SkyCrashStage.tsx`
- `components/SkyCrashBetSlot.tsx`
- `components/SkyCrashRecentRounds.tsx`
- `components/SkyCrashBetsFeed.tsx`
- `components/SkyCrashFairnessModal.tsx`
- `SkyCrashPro.css`

Player UI includes BDT wallet balance, live round stage, countdown, live multiplier, two independent slots, manual/auto tabs, quick amounts, auto-bet each round, auto-cashout multiplier, queued-bet cancel, manual cashout, recent rounds, masked all/my/top bet feed and fairness proof modal. The full-screen game route hides the global footer using a route-scoped body class and does not change the existing footer component.

## 9. Admin frontend

- Route: `/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/SkyCrashPro-Control/`
- Separate admin component and stylesheet.
- Game enable/disable, maintenance mode and emergency stop.
- Minimum/maximum BDT bet, maximum gross payout, minimum/maximum crash multiplier, max auto-cashout, betting duration, intermission duration and quick bet amounts.
- Recent round and bet operations view, pending-operation count and audit history.
- Game Admin role grant/revoke through the existing Game Admin Access API.
- Game starts disabled; owner must review settings and explicitly enable it for live testing.

## 10. Deployment and verification status

### Completed implementation/deployment

- [x] New Project 2 schema migration applied.
- [x] New cashout cap migration applied.
- [x] New runtime-secret SQL function migration applied.
- [x] Project 1 wallet client registration row added after explicit owner approval.
- [x] Project 2 Bridge and Reward registry rows added.
- [x] Three new Edge Functions deployed and ACTIVE: player API v8, round engine v6, admin control v5.
- [x] Player route and component files committed to `main`.
- [x] Admin control route and component files committed to `main`.
- [x] GitHub Pages workflow updated to require both SkyCrash player and admin static routes in the build artifact.
- [x] Game remains disabled pending verification.

### Not yet marked complete

- [x] GitHub Actions run #3600 completed successfully: Next.js static export, artifact route checks, Pages artifact upload and Pages deployment all passed.
- [x] Static artifact checks verified both `PlayGames/SkyCrashPro/index.html` and `Admin/Rasedul-Rakib-Aiman-Tushar/Panel/SkyCrashPro-Control/index.html`.
- [x] Added a SkyCrash Pro Control shortcut to the main Admin Panel.
- [ ] Owner confirms the custom-domain player and admin routes load in their browser.
- [ ] Verify authenticated bootstrap and admin access using the owner's account.
- [ ] Verify first round creation, betting countdown, live multiplier, crash and next-round transition.
- [ ] Verify two independent slots, queued bet, queued cancel/refund, manual cashout, auto-cashout and auto-bet.
- [ ] Verify wallet balance before/after a controlled minimum-stake test, using the Bridge only.
- [ ] Verify win, loss, payout cap, idempotent retry and pending-operation recovery.
- [ ] Verify Reward Engine event and ensure one bet creates one reward event and one central turnover contribution.
- [ ] Verify fairness proof commitment and post-crash seed reveal.
- [ ] Verify admin enable/disable, maintenance, emergency stop, limits, operations, audit and role access.
- [ ] Owner performs final live test and confirms.

No real-money test bet has been submitted by the build process. Do not enable the game automatically. Do not call the work Live-Test Ready until the remaining verification gates above pass.

## 11. Known limitations / next exact steps

1. The game remains disabled. GitHub Pages build/deployment and static route artifact checks have passed; authenticated browser/API smoke tests still require the owner's signed-in session.
2. The homepage `home_crash_games` tile is not yet registered because that table requires a valid public image/video asset path; no incorrect Aviator asset has been reused for SkyCrash Pro. The direct player route is ready for route testing.
3. GitHub Pages is a static export. The player/admin frontends call the Project 2 Edge Functions at runtime; they do not rely on Next.js server routes.
4. The next engineering step is to finish build/static route verification, correct any build/runtime issues found, then complete authenticated non-mutating smoke tests before asking the owner to enable the game for a small controlled live test.

## 12. Protected-system confirmation

No existing game function, Universal Gaming Bridge, Reward Engine, Project 1 wallet function, deposit/withdrawal/turnover function, existing SQL function, existing table structure or existing financial data was modified for SkyCrash Pro. Only new game-specific tables/functions and the explicitly approved new Project 1 wallet client registration row were added. No Supabase log queries or saved log queries were created.


## 13. Verification update — 2026-12-22

- [x] Runtime credential hash computed from the server-only SkyCrash key was compared with all three registration records; Project 1 wallet client, Project 2 Bridge game and Reward registry all match.
- [x] Project 1 has exactly one SkyCrash wallet client row with `bet:debit`, `settlement:credit`, `refund` scopes.
- [x] Project 2 has exactly one matching SkyCrash Bridge registration and one active push Reward registry entry.
- [x] All four SkyCrash tables have RLS enabled.
- [x] Verified anon cannot read game tables or execute the runtime-secret function; authenticated cannot read bet rows or execute cashout SQL; service_role can execute the runtime-secret function.
- [x] Verified protected Project 1 function versions remain `game-wallet-api v5` and `game-wallet-player-balance v4`.
- [x] Verified protected Project 2 versions remain Universal Bridge v18, Reward Engine v23, Wager Bonus v5, Limbo v18, Aviator engine/player v19, Aviator Studio engine v14/player v16/admin v9, and Game Admin Access v12.
- [x] Current new functions: player API v8, round engine v6, admin control v5 — all ACTIVE.
- [x] Verified game config is disabled while the Bridge registration stays active, so new bets are blocked but already accepted operations can still settle.
- [x] Verified no SkyCrash rounds, bets, player sessions or event rows have been created; no live-money test was run.
- [x] GitHub Pages workflow run #3600 succeeded, including build, static route checks and deployment.
- [ ] Remaining owner-only test: sign in, open both routes, enable only when ready, and complete a minimum-stake end-to-end wallet/reward/turnover test.


## 14. Background engine scheduler + Admin Cron trigger — 2026-12-22

### Implementation
- [x] Installed Project 2 extensions only: `pg_cron 1.6.4` and `pg_net 0.20.4`. Project 1 was not changed.
- [x] Added three additive, SkyCrash-specific SQL functions:
  - `skycrash_cron_tick()` — invokes the round-engine Edge Function through pg_net.
  - `skycrash_set_engine_cron(boolean)` — creates/enables or disables the named `skycrash-pro-engine` job at a one-second cadence.
  - `skycrash_engine_cron_status()` — reports the job's enabled state and schedule.
- [x] Restricted the three functions to `service_role`; no public/anon/authenticated execution.
- [x] Stored the Project 2 endpoint URL, SkyCrash internal scheduler credential and gateway publishable key in Supabase Vault. No scheduler credential is included in the frontend.
- [x] Deployed `skycrash-round-engine` v7 with an internal `cron_tick` action protected by the Vault-backed `x-skycrash-engine-key`.
- [x] Deployed `skycrash-admin-control` v8. The new `cron_control` action requires the existing `manage_settings` permission and records the admin action in SkyCrash game events.
- [x] Added Admin Control status and explicit START ENGINE CRON / STOP ENGINE CRON trigger. Cron state is independent from Game Enabled; the game remains closed to new bets while `game_enabled=false`.
- [x] A one-off, non-scheduled scheduler invocation returned HTTP 200 with `availability: disabled`. It did not create a round, bet, player session or financial operation.
- [x] Read-only verification confirmed both extensions installed, required Vault secret names present, and game config remains disabled.
- [x] Exercised scheduler control start/stop: Start returned enabled=true with a 1-second schedule; Stop returned enabled=false. The job remains stored but inactive.
- [ ] Owner tests the Admin START/STOP trigger in the deployed browser.
- [ ] Verify latest GitHub Pages build and custom-domain route after the latest frontend commits.
- [ ] Complete authenticated player/admin smoke tests, followed by a separately approved controlled minimum-stake live test.

### Important operation note
- The Cron job is intentionally **not started automatically**. It is currently stopped and no active one-second schedule exists.
- Stopping Cron pauses automatic round progression and background pending-operation recovery. Do not stop it while live rounds or unresolved debits/settlements/refunds exist.
- Supabase automatically stores Cron execution history in `cron.job_run_details`; one-second cadence can create frequent scheduler history rows. This is distinct from Supabase Logs queries. No Supabase Logs queries or saved log queries were created.
- Existing Universal Gaming Bridge, Central Wallet, Reward Engine, existing games, turnover/deposit/withdrawal SQL and financial data remain unchanged.

### Current deployed SkyCrash versions
- Player API v8 — unchanged in this scheduler task.
- Round Engine v7 — internal Cron tick action added.
- Admin Control v8 — Cron status and authorized start/stop action added.


## AVIATRIX owner-reference player UI update (2026-12-22)
- [x] Player screen restyled around the supplied AVIATRIX reference: translucent header and result chips, radar/telemetry crash stage, metallic jet SVG with propeller, compact bet deck, drawer, footer actions and utility modals.
- [x] Navy/cyan/blue/gold/red palette and compact mobile-first geometry applied.
- [x] Existing two independent server-side slots preserved through a selectable single-deck interface.
- [x] Existing authenticated player API, Central Wallet Bridge, SSE state, auto bet/cashout, and fairness API preserved; no demo/mock betting or balance code introduced.
- [x] Frontend-only scope. No database, SQL, Edge Function, Bridge, wallet, financial, reward, cron or admin control changes.
- [ ] Verify latest Pages deployment and run authenticated visual/interaction checks. No real-money test bet; game remains disabled.

## Night Sky shared-background alignment (2026-12-22)
- [x] Applied the supplied Night Sky gradient/atmosphere as one shared background layer spanning Header, Results strip and Stage.
- [x] Header and Results strip remain transparent so the same underlying sky scene is visible continuously.
- [x] Kept existing Stage height, flight SVG, HUD, round data and all game interactions unchanged.
- [x] Frontend-only update; no API, engine, wallet, Bridge, SQL, financial or reward logic changed.
- [ ] Verify latest GitHub Pages deployment and owner visual check on mobile.

## Original SkyCrash Stage Image applied (2026-12-22)
- [x] Replaced generated gradient/stars/cloud overlays with the owner's original WEBP asset at `public/images/games/SkyCrashPro/skycrash-stage-background.webp`.
- [x] Background is shared continuously behind Header, Results strip and Stage.
- [x] Uses `background-size: cover` and `background-position: center bottom`: if the portrait image exceeds the shell height, cropping is taken from the top so the lower mountains and horizon remain visible.
- [x] No image filters, tint overlays or box shadows are applied to the original image layer.
- [x] Frontend-only CSS/JSX update; game, wallet, bridge, API, database and financial logic unchanged.
- [ ] Verify deployed mobile rendering.
## Header brand label update (2026-12-22)
- [x] Changed the player header brand text from AVIATRIX to SkyCrashPro.
- [x] Text-only frontend change; no game logic, API, wallet, Bridge or financial code changed.

## Personal Bet History pagination (2026-12-25)
- [x] Reused the existing authenticated `skycrash-player-api` `history` action; it remains scoped to the signed-in player's own bets.
- [x] Added 12-round pagination with offset/has-more metadata. A round can display both of the player's independent slot bets.
- [x] Added each bet's stake, payout, cashout multiplier and its round's crash multiplier to the history response.
- [x] Updated only the SkyCrashPro player History UI and its CSS for compact per-round cards and LOAD MORE.
- [x] Deployed `skycrash-player-api` v15. No SQL/schema migration, wallet/Bridge/reward/round-engine/admin function or financial logic changed.
- [ ] Verify authenticated History first page, Load More, and empty/end-of-history behavior in the deployed browser. No live-money test performed.

## SkyCrashPro Diagnostic Patch — 2026-12-26
- [x] Confirmed a terminal wallet rejection (22023, insufficient available wallet balance) had left one bet in pending_debit, blocking settlement of round 1535.
- [x] Reconciled only that exact rejected bet to rejected after verifying its matching Bridge idempotency record and rejection details. No wallet balance, Bridge operation, or financial ledger was changed.
- [x] Player API v16: terminal insufficient-balance debit responses now reject the game bet instead of leaving it indefinitely pending; queued cancellation now requires a successful conditional status claim and refund finalization remains conditional on refund_pending.
- [x] Round Engine v13: pending debit recovery now marks confirmed terminal insufficient-balance rejections as rejected, allowing round settlement to proceed without changing wallet state.
- [x] Round Engine SSE state now includes only the authenticated player's own recent bet statuses; the player UI consumes these updates so queued-to-active and other bet-status changes are reflected without a separate polling request.
- [x] SkyCrash player UI: independent busy states for Slot 1 and Slot 2.
- [x] SkyCrash Stage: browser multiplier display aligned to the server's 0.00006 × elapsedMilliseconds curve.
- [x] Restricted skycrash_claim_cashout_v2(uuid,uuid) execution to service_role; anon and authenticated execution verified false.
- [x] Verified all existing completed bets still have successful corresponding debit/settlement/refund Bridge operations and reward sync; no integrity exceptions found in that check.
- [ ] Cron remains disabled by the owner's earlier instruction. Round 1535 is still CRASHED until the authorized engine tick runs; no Cron state was changed.
- [ ] Authenticated owner smoke tests for bet placement, queued activation, cancel/refund and cashout remain required. No real-money test was run.
- [ ] Verify the latest GitHub Pages Actions deployment and browser interaction on the live route.
- Protected Universal Gaming Bridge v18, Project 1 wallet APIs, Reward Engine, other games, deposits, withdrawals, turnover and existing financial logic were not modified.


## Frontend SSE / Round Display Verification — 2026-12-26 (deployment follow-up)
- [x] Verified the latest frontend commit `b2d0508202250cda596ab467188effe6c0678aa3` has a successful GitHub Actions build and deploy (run `51832869024`; both jobs completed successfully).
- [x] Re-read the deployed-source files on `main`: the Player component subscribes to the SSE stream, applies the authenticated player's `s.bets` updates, and maintains independent busy state for Slot 1 and Slot 2.
- [x] Re-read the Stage source: browser multiplier uses the server-aligned `0.00006` growth curve and two-decimal floor.
- [x] Backend progression was separately verified: Cron job `skycrash-pro-engine` active at 1-second schedule; recent job runs succeeded; rounds 1535–1538 settled and round 1539 opened in `BETTING_OPEN`. No Cron setting was changed during this follow-up.
- [x] Latest integrity check showed zero `pending_debit` bets and zero unresolved settlement/refund records.
- [ ] A true authenticated browser smoke test (live page rendering, SSE events arriving in the owner's existing signed-in browser, and UI transition visibility) cannot be observed through the connected GitHub/Supabase tools. Owner is already signed in, but no browser-control session is available here; do not mark this as passed without direct observation.
- [ ] No real-money bet, cashout, refund, or wallet operation was used for testing.
- This section supersedes the earlier diagnostic note that described Cron as disabled and round 1535 as still crashed; the later authorized progression check confirmed Cron active and rounds 1535–1538 settled.


## Live Recent Results SSE Fix — 2026-12-26
- [x] Diagnosed stale Recent Results Strip: authenticated round-engine SSE previously returned round, multiplier and player bets but omitted recent settled-round history.
- [x] Deployed `skycrash-round-engine` v14. Its authenticated state/SSE payload now includes the latest 12 `CRASHED/SETTLED` rounds (round number, phase and crash multiplier).
- [x] Updated `app/PlayGames/SkyCrashPro/components/SkyCrashProGame.tsx` so incoming SSE history updates Player state and the Recent Results Strip without page refresh.
- [x] Confirmed deployed Edge Function v14 contains the history query/response field; confirmed GitHub main source contains the SSE history state update.
- [ ] GitHub Actions for frontend commit `4bad31a3ae36ec626b0c6139896a213337e22706` was queued; verify completion before claiming frontend deployment.
- [ ] Live authenticated browser confirmation remains pending: verify a new result appears without refresh. No bet, cashout, wallet or refund action was used.
- Scope boundary: no changes to bet/cashout/settlement logic, wallet/Bridge, Reward Engine, financial SQL or Cron configuration.
