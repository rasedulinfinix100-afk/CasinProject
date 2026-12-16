# Aviator Studio — Independent Game Build Roadmap

Last reviewed: 2026-12-15
Repository: https://github.com/rasedulinfinix100-afk/CasinProject
Branch: `main`
Frontend routes:
- `app/PlayGames/AviatorStudio/`
- `app/PlayGames/AviatorStudio/Components/`
Backend project: Supabase Project 2 (`tvmzoquucfxtqddmftid`)

## 1. Architecture rules — owner-approved

- Aviator Studio is a new, independent game. Existing Aviator game functions, APIs, database tables, RPCs, game logic, UI components and admin-control functions are reference material only; they must not be imported, called, shared or modified for Aviator Studio.
- Create new Aviator Studio-specific Edge Function entrypoints (`index.ts`) and isolated game logic, configuration, data and admin controls.
- The Universal Gaming Bridge is the only planned shared game integration service, and only for its generic, approved session/identity/wallet contract. Do not create a second Bridge. Do not modify the existing Bridge or Project 1 wallet/auth/financial logic without separate explicit authorization.
- Do not call existing `game-admin-access` for Aviator Studio. Create an independent Aviator Studio admin authorization path and permissions/audit model so Studio administration is isolated from existing games.
- Keep all GitHub changes on `main`; do not create branches.
- Never expose service-role keys, Bridge credentials, session tokens or other secrets to the browser.
- No real wallet debit/credit testing or settlement until the separate Studio integration is approved and safely testable.
- Keep database writes, logs, queries and retained records to the minimum required for security, idempotency, recovery, audit and game operation. Do not add analytics/event logs without a demonstrated requirement.

## 2. Reference audit — read-only inspection completed

### User-provided UI references
- Two Android mobile screenshots supplied on 2026-12-15 are the visual reference.
- Game header: Aviator branding, wallet balance in BDT, menu button and recent multiplier strip.
- Main stage: dark star-field background, large live multiplier, red rising curve/filled area and aircraft graphic.
- Two independent bet panels are visible. Each has decrement/current amount/increment, quick amounts (200, 500, 1K, 2K), a large green BET button showing the selected BDT amount, Autoplay and Auto Cash Out controls.
- Bottom game statistics: Total Bets and Total Win BDT.
- Bottom navigation in the supplied browser capture is browser/site chrome; confirm the actual CasinProject navigation integration separately before implementation.
- Menu overlay reference: Animation toggle, Dark Mode toggle, Free Bets, My Bets, Rules and Limits.
- These screenshots define visual direction only; they do not define the Studio game's round algorithm, multiplier distribution, bet rules, payout rules or fairness model.

### Existing Aviator Admin Control — reference only
Read-only source review of:
- `components/admin/AviatorAdminControl.tsx`
- `app/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Aviator-Control/page.tsx`
- Supabase Edge Function `aviator-admin-control` (ACTIVE, version 11)
- Supabase Edge Function `game-admin-access` (ACTIVE, version 7)

Observed control pattern:
1. Game registration status and real-wallet safety notice.
2. Game ON/OFF switch.
3. Maintenance Mode switch.
4. Emergency Stop switch.
5. Minimum Bet and Maximum Bet (BDT) fields with server-side validation.
6. Maximum Win / maximum gross payout (BDT) field and server-side cap behavior.
7. Optional no-crash-through multiplier setting (Aviator-specific; not automatically adopted for Studio).
8. Live operations summary: recent rounds, active bets, cashed-out bets, lost bets, refunded bets and pending recovery.
9. Recent Bets and Recent Rounds history views.
10. Game Admin Management: list, grant and revoke; roles include game_admin, game_operator and game_auditor; per-admin permissions include manage_settings, view_audit, manage_games and manage_admins; changes require a reason.
11. Admin audit history and reason-required configuration saves.

Observed backend pattern:
- Edge Function validates admin identity/permission before serving configuration or operations.
- Configuration reads are separated from configuration updates.
- Updates validate an explicit allowlist and pass a reason to a database-side update routine.
- Operations use bounded recent-history reads and count-only queries for summary metrics.
- The current Aviator implementation stores its game settings/audit snapshot under the Aviator entry in `bridge_games.config`; Studio must not write to or reuse that game-specific configuration.
- Current Aviator Admin UI calls both `aviator-admin-control` and `game-admin-access`. Neither will be called by Studio.

### Separate secure multiplier-exposure reference
Read-only source review of:
- `components/admin/AviatorMultiplierExposureAdmin.tsx`
- Supabase Edge Function `aviator-multiplier-exposure` (ACTIVE, version 11)
- Related tables: `aviator_exposure_config`, `aviator_exposure_sessions`, `aviator_exposure_attempts`

Observed pattern includes page enable/hidden controls, credential setup/rotation, separate username/password and two PIN stages, short-lived access sessions, configurable session duration, hashed credential storage, attempt throttling and hidden/404 behavior. These are Aviator-specific existing objects and are not to be reused by Studio. Any Studio equivalent must be separately designed and justified.

### Existing game-specific backend inventory (Project 2)
Read-only inventory confirmed these existing functions; none are approved for Studio reuse:
- `aviator-engine` v14
- `aviator-player-api` v14
- `aviator-admin-control` v11
- `aviator-fairness-proof` v2
- `aviator-virtual-activity` v5
- `aviator-virtual-activity-admin` v1
- `aviator-multiplier-exposure` v11
- `aviator-secret-diagnostic` v3
- `game-admin-access` v7
- `jackpot-a-api` v6 and `jackpot-a-admin-control` v3 are another game's functions and are also not Studio dependencies.
- `universal-gaming-bridge` v13 is the generic shared Bridge; use only its approved generic contract after Studio registration/integration is separately authorized.

Existing Aviator-specific tables inspected include `aviator_rounds`, `aviator_bets`, `aviator_bet_intents`, `aviator_exposure_config`, `aviator_exposure_sessions`, `aviator_exposure_attempts`, and `aviator_virtual_activity_config`. Studio must not read from or write to these game-specific tables.

## 3. Proposed independent Aviator Studio backend

Names below are proposed placeholders; finalize after the Studio game rules are supplied and reviewed.

- `aviator-studio-engine`: server-authoritative Studio round lifecycle, state transitions, multiplier/result generation and recovery coordination.
- `aviator-studio-player-api`: player state, bet placement/cancel, cashout/settlement requests, balance/session lookup through the approved Bridge contract, bet history and idempotent request handling.
- `aviator-studio-admin-control`: independent game switches, maintenance/emergency controls, limits, maximum payout and operational configuration.
- `aviator-studio-admin-access`: Studio-specific admin identity, roles, scopes and permissions; no call to `game-admin-access`.
- `aviator-studio-fairness`: independent fairness commitment/proof and result verification, designed only after the result algorithm is specified.
- `aviator-studio-history`: bounded player/admin history reads if not safely covered by the player/admin APIs.
- `aviator-studio-recovery`: idempotent recovery/reconciliation for interrupted debit, cancellation and settlement workflows, if separate orchestration is required.

Do not create all proposed functions or tables blindly. Select the minimum set after requirements and threat-model review. Each deployed function must have its own `index.ts`.

## 4. Independent data model — pending design

Design only Studio-owned tables/configuration after rules are confirmed. Candidate entities may include:
- Studio round/state records.
- Studio bet and bet-intent records with unique client request IDs.
- Studio configuration with revisioning.
- Studio admin registry and permission/audit records.
- Studio fairness commitments/proofs, if required by the selected algorithm.

Every table must have a clear owner, minimal columns, constraints, indexes, RLS policy and retention policy. No Aviator table reuse. No schema migration is authorized by this roadmap alone.

## 5. Frontend build plan — pending implementation

Create the route and components only under:
- `app/PlayGames/AviatorStudio/`
- `app/PlayGames/AviatorStudio/Components/`

Suggested component boundaries, subject to final UX approval:
- Studio page/game shell and header.
- Recent multiplier strip.
- Game stage/curve/aircraft animation.
- Independent Bet Panel component rendered twice for two slots.
- Bet amount control and quick-amount buttons.
- Autoplay control.
- Auto Cash Out control.
- Game menu and settings overlay.
- Free Bets, My Bets, Rules and Limits views.
- Total Bets / Total Win statistics.
- Studio-specific loading, reconnecting, error and recovery states.

The supplied screenshots are a visual reference, not permission to copy third-party branding/assets or assume the gameplay implementation.

## 6. Verification and acceptance plan — not yet run

### Isolation checks
- Confirm Studio frontend imports no Aviator game component, helper or API client.
- Confirm Studio Edge Functions do not invoke Aviator functions or query Aviator tables/RPCs.
- Confirm Studio admin calls only Studio admin-access/control endpoints.
- Confirm the only shared integration is the approved generic Universal Gaming Bridge contract.
- Compare existing Aviator function versions/checksums before and after Studio work; no changes permitted.

### Backend checks
- Validate authorization, role/scope/permission enforcement and audit reason requirements.
- Validate request schema, amount limits, round-state transitions and server-authoritative outcomes.
- Validate idempotency for duplicate/replayed requests.
- Validate concurrent bets/cashouts, interruption recovery and reconciliation.
- Validate fairness proof and independent verification after the algorithm is defined.
- Verify no secret/session token reaches client responses.
- Verify bounded queries, RLS and minimal retention.

### Frontend checks
- Verify two independent bet slots and their own amount/autoplay/auto-cashout states.
- Verify menu toggles and Free Bets / My Bets / Rules / Limits views.
- Verify 320px, 360px, 390px Android widths and desktop layout.
- Verify reduced-motion and animation-off behavior.
- Verify loading, disconnect, stale round and recovery states.
- Verify no fake success state for wallet operations.

### Deployment checks
- Build/static-export validation.
- New Studio Edge Function deployment verification.
- Studio-only database migration verification.
- End-to-end tests in a safe non-production/test wallet environment.
- Owner visual approval and final production enablement review.

## 7. Current audit result and boundaries

- Completed: screenshot review, current Master Roadmap and Aviator roadmap review, Admin Control frontend/source review, Admin authorization/control source review, secure multiplier exposure pattern review, Project 2 function inventory and table inventory.
- Not performed: live game actions, real debit/credit, settlement, runtime E2E, load tests, browser interaction tests or deployment tests.
- No source code, existing Edge Function, SQL, database table, RPC, Bridge configuration, secret, deployment or game state was changed during this review.
- No test bets, test rounds, extra audit rows or log queries were generated by this review.
- Implementation remains blocked on the new Studio game's complete gameplay/rules specification and a separate implementation authorization.


## 8. Aviator Studio gameplay and betting specification — design baseline 2026-12-15

Status: complete design baseline for Phase 2 planning. Values below are Studio defaults, not copied from Aviator. Any change to these defaults must be explicit, versioned and audit logged before implementation.

### 8.1 Game identity and round model

- Game display name: Aviator Studio.
- Game key: `aviator_studio`.
- Currency: BDT only; amounts use numeric precision to 2 decimal places.
- A player may use two independent betting slots in the same round. Each slot has its own stake, autoplay setting and optional auto-cashout target.
- Round states: `BETTING_OPEN` -> `BETTING_LOCKED` -> `RUNNING` -> `CRASHED` -> `SETTLED` -> next round.
- Default betting-open duration: 8 seconds.
- Default post-settlement intermission: 2 seconds.
- The server is authoritative for round state, timestamps, multiplier, crash point, cashout acceptance, payout and settlement. Browser animation is presentation only.
- A round must never accept a bet after the server-side betting-close timestamp/state transition.

### 8.2 Default betting values

| Setting | Studio default |
|---|---:|
| Default stake per slot | BDT 150 |
| Minimum stake | BDT 1.00 |
| Maximum stake per slot | BDT 10,000.00 |
| Maximum gross payout per bet | BDT 1,000,000.00 |
| Quick stake buttons | 200, 500, 1,000, 2,000 BDT |
| Number of slots | 2 |
| Auto-cashout minimum | 1.01x |
| Currency | BDT |

- Amount validation is server-side; UI validation is not trusted.
- Amounts must be finite, positive, BDT, within configured limits and rounded to at most two decimals.
- Total stake for two slots is checked independently against available balance through the approved Bridge flow.
- Each slot has independent amount +/- controls, quick amounts, Autoplay and Auto Cash Out.
- A slot can have only one accepted bet per round.
- The default maximum payout is gross payout including stake. Net profit is gross payout minus stake.
- If a requested payout would exceed the configured gross payout cap, the server caps the gross payout and calculates the effective cashout multiplier from the capped payout.
- A lower user-selected auto-cashout target takes precedence over the maximum payout cap.

### 8.3 Bet, cancel, cashout and autoplay

- Bet placement is accepted only during `BETTING_OPEN`, for the authenticated player and active Studio Bridge session.
- A bet is not shown as accepted until the server has confirmed the debit operation and persisted the bet as accepted.
- Cancel is allowed only before `BETTING_LOCKED`. Cancel requests after lock are rejected. Refund is issued at most once and only for a confirmed debit.
- Once `RUNNING` starts, the slot action changes from Cancel to Cash Out.
- Manual cashout succeeds only if the server receives and validates it while the round is running and before the crash transition. The server-recorded multiplier is authoritative.
- Auto Cash Out is optional per slot. Its target must be at least 1.01x and no higher than the configured safety ceiling. When the server multiplier reaches the target, the server attempts the cashout without depending on browser activity.
- If crash is committed before the cashout is accepted, the bet is lost; a client-side animation or click timestamp cannot override server order.
- Autoplay schedules a new bet for that same slot in future rounds only. It does not bypass game status, round window, limits, balance, idempotency or responsible server checks.
- Autoplay stops on user request, insufficient funds, rejected bet, disabled/maintenance/emergency state, session expiry or configured consecutive-round cap.
- Duplicate/replayed requests return the original operation/result and must never debit, refund or credit twice.
- Disconnection does not cancel an accepted bet. Server-side auto cashout and settlement continue independently of the browser.

### 8.4 Crash curve and deterministic result

- Multiplier display starts at 1.00x after the round enters `RUNNING`.
- Proposed curve presentation: `M(t) = floor(100 * exp(0.00006 * elapsed_ms)) / 100`, where elapsed time is measured by the server. The client interpolates visually but cannot determine the outcome.
- Result distribution v1: no house-edge or RTP target. Use the owner's selected bounded uniform multiplier algorithm in Section 15; do not use the earlier crash-distribution formula.
- A server-seed hash is committed before betting opens. After the round settles, the seed is revealed with round ID, client seed/nonce and algorithm version so a verifier can reproduce the crash result.
- The distribution algorithm is fixed and versioned for the initial Studio release. No house edge or RTP target is applied or promised.
- Admins may configure an optional minimum and/or maximum crash multiplier for future rounds only. Both values and unset states must be shown in Rules/Fairness before betting opens and included in the immutable round snapshot/proof. The server generates the actual result within the disclosed interval; Admin cannot choose the exact result. No house-edge/RTP restriction applies. No hidden override, forced per-player outcome or Admin-selected exact crash point is allowed.
- Any future algorithm change requires a new version, disclosure, independent verification and a separate owner-approved roadmap change.

### 8.5 Payout and wallet rules

- Gross payout = accepted stake × accepted cashout multiplier, rounded down to two decimal places, then constrained by the configured gross payout cap.
- A losing bet has zero payout.
- A cashout/settlement credit is issued only once for a successfully accepted cashout.
- A confirmed debit must end in exactly one terminal outcome: refunded, lost, or paid/settled.
- All wallet debit, refund and payout operations go through the existing Universal Gaming Bridge generic contract and its registered Studio identity/scopes. Studio must not directly write Project 1 wallet tables or ledger.
- Do not alter Project 1 `game-wallet-api`, wallet schema, ledger, referral turnover or existing financial logic.
- Until Studio is registered and the Bridge contract/scopes are separately verified for it, real-money bet actions remain disabled. No fake-success debit/credit response is permitted.

### 8.6 Player UI behavior from supplied screenshots

- Header: Studio title/logo, BDT balance and menu.
- Recent multiplier strip above the game stage.
- Dark star-field game stage with large multiplier, rising red curve/area and aircraft animation.
- Two independent bet panels with amount decrement/current amount/increment, quick amounts, green BET button, Autoplay and Auto Cash Out.
- During accepted bet: show server-confirmed status and stake; during running show Cash Out; after round show Won/Lost/Refunded status and result.
- Footer statistics: Total Bets and Total Win BDT. These are clearly defined server-backed aggregate values, not invented/demo values.
- Menu: Animation toggle, Dark Mode toggle, Free Bets, My Bets, Rules and Limits.
- Free Bets entry remains disabled/hidden until a genuine promotional-credit policy and funding source are approved. No fabricated free-credit balance.
- Animation and dark mode are client presentation preferences and do not affect server outcomes.
- Rules and Limits screens must disclose min/max stake, payout cap, cashout behavior, round lifecycle, fairness verification and current game availability.
- Responsive design targets Android widths 320px, 360px and 390px first.

## 9. Admin Control specification — Studio-only

Mirror the existing Admin Control information architecture, not its functions, API, authorization or data. Studio gets a separate Admin route/component and separate Edge Functions.

### 9.1 Admin sections and controls

1. **Registration & safety status** — Studio game key, Bridge registration status, contract/scope readiness, real-wallet safety state.
2. **Game Operations** — Game ON/OFF, Maintenance Mode and Emergency Stop.
3. **Betting Limits** — minimum stake, maximum stake and per-bet gross maximum payout.
4. **Round Timing** — betting-open duration and intermission duration within safe bounded ranges.
5. **Autoplay Safety** — maximum consecutive autoplay rounds and server-side stop conditions.
6. **Live Operations** — recent rounds, active bets, cashed-out bets, lost bets, refunded bets and pending recovery counts.
7. **Recent Bets** — bounded recent list with round, slot, player reference, stake, status, cashout multiplier and payout.
8. **Recent Rounds** — bounded recent list with round number, phase, crash result, proof status and timestamps.
9. **Studio Admin Management** — list/grant/revoke Studio-only admins, role, status, permissions and reason.
10. **Admin Audit** — configuration/admin changes, actor, target, before/after state, reason and timestamp.

### 9.2 Roles and permissions

- Roles: `studio_super_admin`, `studio_admin`, `studio_operator`, `studio_auditor`.
- Permissions: `manage_settings`, `manage_game_state`, `view_operations`, `view_audit`, `manage_admins`.
- Super Admin is the only role allowed to grant/revoke other admins or assign super-admin role.
- Configuration and access changes require a reason of 5–500 characters and are audit recorded.
- Studio Admin authorization validates the current Project 1 Auth user identity and then checks the Studio-owned admin registry. It must not call existing `game-admin-access` or rely on existing `game_admins` rows.
- Game ON/OFF, maintenance and emergency stop may prevent new rounds/bets, but must not abandon already-debited bets. Existing cashouts, refunds and settlement recovery must remain available.
- Emergency Stop must stop new betting safely and preserve settlement/refund/recovery paths.
- Admin cannot edit a live round's crash point, force cashout, change an individual player's result or modify fairness seeds. Crash-bound changes apply only to future rounds and must be disclosed to players before betting opens.

## 10. Independent Aviator Studio Edge Functions — minimum set

Create each function as a separate new Supabase Edge Function with its own `index.ts`. No Studio function imports, calls or shares source with Aviator or Jackpot A game-specific functions.

1. `aviator-studio-engine`
   - Round creation and lifecycle transitions.
   - Server clock and multiplier progression.
   - Crash result generation, commitment/reveal and round finalization.
   - Server-side auto-cashout processing.
   - Safe round recovery and transition coordination.

2. `aviator-studio-player-api`
   - Player/session validation through Studio's registered generic Bridge session.
   - Balance/status read through approved Bridge contract.
   - Bet placement, cancel, manual cashout and autoplay preferences.
   - My Bets/history and player-visible round proof.
   - Idempotent operation requests and safe client response mapping.

3. `aviator-studio-admin-control`
   - Read/update Studio settings.
   - Game ON/OFF, maintenance, emergency stop, limits and timing.
   - Bounded operations summary, recent bets/rounds and audit view.
   - Reason-required, revision-checked configuration saves.

4. `aviator-studio-admin-access`
   - Verify Project 1 Auth identity.
   - Studio-only admin roles, permissions, grant/revoke and authorization.
   - No dependency on existing `game-admin-access` or `game_admins`.

5. `aviator-studio-fairness`
   - Public commitment/proof lookup and deterministic verification.
   - No privileged endpoint to reveal an unsettled future round result.

History and recovery are included in the Player API/Engine/Admin Control where practical; do not create separate History or Recovery functions unless implementation evidence proves a separate deployable boundary is necessary.

## 11. Database design — Studio-owned tables only

### 11.1 Mandatory no-small-table rule

- Do not create a table solely for 4–5 columns.
- Prefer a complete, well-normalized table with all fields required for the entity's lifecycle, integrity, relationships, constraints, timestamps and recovery.
- Do not split one entity across multiple tiny tables merely to mirror function boundaries.
- Do not create separate tables for quick amounts, menu toggles, autoplay preferences, auto-cashout preferences, recent history, statistics or fairness proofs when these can safely live in the main Studio configuration, bet or round records.
- Do not create a Studio copy of generic Bridge sessions or Bridge operations.
- Do not create demo/virtual player rows or synthetic bet history.

### 11.2 Shared generic Bridge tables — use only via existing contract

The existing generic tables `bridge_games`, `bridge_sessions` and `bridge_operations` remain shared Bridge infrastructure. Studio may use them only through the approved generic Bridge contract and Studio's own game registration/scopes. Do not alter their schema or existing rows for Aviator/Aviator Studio during this phase. Studio-specific game configuration and operational records must remain isolated from the existing Aviator config namespace.

### 11.3 Proposed Studio tables (five tables, each deliberately comprehensive)

**A. `aviator_studio_config`** — one active configuration row with revision control; expected 15+ columns:
- id, game_enabled, maintenance_mode, emergency_stop
- min_bet_bdt, max_bet_bdt, maximum_gross_payout_bdt
- betting_duration_ms, intermission_duration_ms
- max_autoplay_rounds, max_auto_cashout_multiplier
- algorithm_version, distribution_mode, min_crash_multiplier (nullable; default 1.00), max_crash_multiplier (nullable; default 1000.00), disclosure_text_version
- revision, updated_by, update_reason, created_at, updated_at

**B. `aviator_studio_rounds`** — authoritative round and fairness record; expected 18+ columns:
- id, round_no, phase
- betting_opens_at, betting_closes_at, started_at, crashed_at, settled_at
- server_seed_ciphertext, server_seed_iv, server_seed_hash
- client_seed, nonce, crash_multiplier
- algorithm_version, distribution_mode, min_crash_multiplier, max_crash_multiplier, config_snapshot
- proof_status, created_at, updated_at

Server seed is encrypted at rest and never returned before settlement/reveal. Public read policies expose only safe commitment/proof fields for eligible rounds.

**C. `aviator_studio_bets`** — unified bet intent + accepted bet + settlement lifecycle; expected 20+ columns, no separate tiny bet-intent table:
- id, round_id, round_no, player_user_id, slot_no
- client_request_id, stake_bdt, status
- auto_cashout_multiplier, cashout_multiplier, payout_bdt
- debit_bridge_operation_id, settlement_bridge_operation_id, refund_bridge_operation_id
- bridge_session_id, debit_claimed_at, settlement_claimed_at, settled_at
- failure_code, created_at, updated_at

Use unique constraints for player + round + slot and player + client_request_id as appropriate. Enforce one terminal state and link money operations to existing Bridge operation IDs. Do not store raw Bridge session tokens in this table.

**D. `aviator_studio_admins`** — Studio-specific authorization registry; expected 10+ columns:
- user_id, role, status, permissions, created_by
- created_at, updated_at, revoked_at, note, last_authorized_at

**E. `aviator_studio_admin_audit`** — complete admin/config audit record; expected 9+ columns:
- id, actor_user_id, target_user_id, action
- before_state, after_state, reason
- request_id, created_at

The five Studio tables above are the complete initial logical model. Do not add a separate history, autoplay, auto-cashout, fairness, demo activity, multiplier exposure, or per-setting table. If a future verified requirement demands another entity, document why it cannot fit these records and obtain approval before migration.

### 11.4 Database security and constraints

- Enable RLS on every Studio table; deny direct browser writes.
- Service-role access remains server-only. Public/player reads must be mediated by Studio APIs or narrowly scoped safe views/RPCs.
- Add foreign keys from Studio bet rows to Studio rounds and generic Bridge operation/session IDs where supported.
- Add unique idempotency constraints, valid phase/status checks, BDT-only amount constraints, positive stake, 2-decimal precision and bounded slot number (1 or 2).
- Add indexes for round phase/number, player history, status/recovery scans, unique request IDs and recent admin audit ordering.
- Use atomic database routines for race-sensitive state changes, debit claims, cashout claims, cancellation/refund claims and settlement claims. These routines must be Studio-prefixed and must not call Aviator RPCs.
- Keep config snapshots immutable per round so later Admin changes do not alter an active round.
- No schema changes are authorized by this design document alone.

## 12. Phase 2 build and test sequence

1. Freeze and review this specification; confirm any owner-requested value changes before implementation.
2. Produce Studio-only SQL migration and security review. Verify every proposed table has more than 5 useful columns and that no existing object is altered.
3. Create Studio-specific RPCs/constraints and test with no real-money wallet calls.
4. Implement the five independent Edge Functions and verify they do not invoke any Aviator/Jackpot A function or query any game-specific table from those games.
5. Add Studio game registration and generic Bridge scopes only after separate explicit approval; do not change the Bridge function or Project 1.
6. Build the mobile-first frontend at the two approved paths, including both independent betting panels and menu/settings/history/rules/limits.
7. Build the Studio Admin route using the same information architecture as the reference Admin panel but new Studio-only endpoints and authorization.
8. Run static build, unit tests, deterministic fairness test vectors, concurrency/idempotency/recovery tests, role/permission tests, RLS checks, responsive tests and safe test-wallet E2E.
9. Keep Game ON disabled until all security, Bridge, payout, fairness and end-to-end acceptance checks pass.

## 13. Decisions and items explicitly not included

- No Admin-selected exact next-round multiplier, hidden result exposure, forced outcome or player-specific result. Optional min/max crash bounds are disclosed and server-enforced for future rounds. House edge and RTP are not configured or promised.
- No fake/demo activity represented as genuine player activity.
- No Free Bets/promo credits until a real promotional-credit policy and funding/settlement rules are separately specified.
- No separate tables for 4–5 fields, quick amounts, UI preferences, history cache, stats, autoplay or fairness proof.
- No real-money production enablement before approved Bridge registration and end-to-end reconciliation tests.
- No existing Aviator/Jackpot A source, function, schema, RPC or UI reuse.


## 14. Owner-confirmed Admin crash-bound control — 2026-12-15

Owner confirmed that Admin-configured Minimum/Maximum Crash Multiplier values must be publicly visible to players in the Rules or Fairness page.

- Admin may set Minimum only, Maximum only, both, or neither (unset).
- Bounds apply to future rounds only; they cannot modify a round after betting opens.
- The server generates and enforces the result. Admin settings constrain the permitted result range but do not select the exact result.
- The configured minimum and maximum (including whether each is unset), algorithm version and distribution mode are snapshotted per round and publicly disclosed before betting opens.
- Any bound change is reason-required and recorded in Studio Admin Audit.
- Maximum cap behavior: outcomes above the configured maximum are capped at that maximum; cashout/crash boundary ordering must be deterministic and covered by fairness test vectors.
- House edge and RTP target are removed entirely at the owner's instruction. No 1% adjustment, minimum restriction or RTP claim is permitted. A minimum of 10.00x or other configured value is allowed when it does not exceed the configured maximum.
- Owner has rejected all house-edge/RTP targeting; no such setting or disclosure is to be implemented.


## 15. Owner decision — house edge removed; proceed with bounded server-side result (2026-12-15)

Owner explicitly rejected and cancelled the 1% house-edge model. This decision supersedes every earlier 1% house-edge/RTP reference in this roadmap.

### Result algorithm v1
- All outcomes are generated and finalized server-side. The browser only renders the multiplier/curve and submits player actions.
- No house-edge adjustment, 1% instant-crash rule, RTP target, expected-return promise or hidden probability manipulation is used.
- Defaults when Admin leaves a bound unset: minimum 1.00x and maximum 1000.00x. Admin may set minimum only, maximum only, both, or neither.
- Validate: 1.00 <= minimum <= maximum <= 1000.00 (BDT game safety ceiling expressed as multiplier cap); reject invalid or inverted intervals.
- Convert bounds to integer hundredths: min_units = round(min_x * 100), max_units = round(max_x * 100).
- For each round, commit SHA-256(server_seed) before betting opens. After round settlement reveal server_seed, round ID, client seed, nonce, algorithm version and the exact bound snapshot.
- Derive deterministic HMAC-SHA256 candidate blocks from server_seed as key and the message `aviator-studio-bounded-v1|<round_id>|<client_seed>|<nonce>|<counter>`.
- Use unbiased rejection sampling to select an integer uniformly from [min_units, max_units], avoiding modulo bias; crash multiplier = selected_units / 100.
- The server stores the selected crash multiplier before/at the authoritative crash transition. Players can independently reproduce the selection after seed reveal.
- If minimum equals maximum, the result is necessarily that exact value; this must be visibly disclosed before betting opens.
- The Admin-configured bounds apply only to future rounds and are included in the immutable round config snapshot and public Rules/Fairness display before betting opens.
- A maximum cap is not applied after the draw as a hidden post-processing step; the draw range itself is bounded by the published interval.
- Cashout is accepted only if the server atomically records it before the crash transition. At the crash multiplier itself, the crash transition wins; no cashout at or after the crash point is accepted.
- This algorithm is a uniform bounded multiplier draw, not a traditional crash-game probability curve. Do not describe it as having a house edge or RTP guarantee.

### Phase 2 authorization
- Owner has instructed to proceed with the next implementation phase. Create only Studio-owned files, SQL migrations and Edge Functions; do not modify existing Aviator/Jackpot A code, shared Bridge implementation/configuration or Project 1 wallet/auth/financial logic.
- Before real-money activation, independently test deterministic reproducibility, unbiased range selection, bounds, cashout/crash race ordering, idempotency, recovery and all public disclosures. Keep Studio disabled until the separate Bridge registration/contract readiness and safe end-to-end checks are approved.


## 16. Phase 2 implementation progress — 2026-12-15

### Created on GitHub main (not deployed)
- [x] Studio-only migration file: `supabase/migrations/20261215010000_aviator_studio_core_v1.sql`.
- [x] Five comprehensive Studio tables defined in the new migration; no table is created solely for 4–5 columns.
- [x] RLS enabled and direct anon/authenticated table grants revoked on the five new Studio tables; only the Studio audit identity sequence receives an explicit service-role sequence grant.
- [x] Studio-only server helper: `supabase/functions/_shared/aviator-studio.ts`, including Auth/admin checks, seed encryption/decryption, SHA-256 and bounded HMAC rejection-sampling result generation.
- [x] Five independent function entrypoints created: `aviator-studio-engine`, `aviator-studio-player-api`, `aviator-studio-admin-control`, `aviator-studio-admin-access`, `aviator-studio-fairness`.
- [x] Player API does not return the crash multiplier while a round is open/locked/running.
- [x] Real bet/cancel/cashout requests fail closed with `STUDIO_BRIDGE_NOT_REGISTERED`; no debit/credit is attempted.
- [x] Admin cannot enable Studio unless the seed encryption key, engine secret and active Studio Bridge registration/scopes are present.
- [x] Player UI shell created at `app/PlayGames/AviatorStudio/` with two independent bet panels, amount controls, menu, Rules, Limits and disabled wallet actions.
- [x] Independent Admin UI created at `app/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Aviator-Studio-Control/`.
- [x] Studio frontend request helper created at `lib/aviatorStudio.ts`.
- [ ] Run TypeScript/Next production build and fix all compiler/runtime issues.
- [ ] Run SQL migration in an isolated test project and verify RLS, indexes, constraints and rollback plan.
- [ ] Implement/verify atomic bet reservation, cancel, cashout, refund and settlement routines after the generic Bridge registration/contract is approved.
- [ ] Complete a proper Admin bootstrap procedure and verify first Super Admin setup.
- [ ] Configure required Studio-only secrets; do not reuse or expose Project 1/Project 2 service keys in the browser.
- [ ] Deploy the five Studio Edge Functions only after build, security and migration tests pass.
- [ ] Complete independent fairness test vectors, crash/cashout concurrency, idempotency, recovery and safe test-wallet E2E.
- [ ] Obtain separate approval before creating the `aviator_studio` Bridge registration/scopes; do not modify the existing Bridge function or Project 1 wallet logic.

### Explicit current state
- Source files and migration are committed to GitHub `main` only.
- The migration has not been applied to Supabase.
- No new Edge Function has been deployed.
- No existing function, table, SQL, RPC, Bridge configuration, Project 1 wallet/auth/financial logic or existing game frontend was modified.
- No live wallet transactions, test bets, or unnecessary database log queries were run.
- Studio remains disabled and real-money betting is unavailable until all gates above are completed.


### Follow-up hardening notes
- [x] Use a dedicated Studio-only helper and AES-256-GCM seed encryption; seed reveal is available only after the round is settled and the fairness endpoint independently reproduces the commitment/result.
- [x] Keep the live crash multiplier out of the Player API response until the round is crashed/settled.
- [x] Record the crash boundary timestamp from the server start time and deterministic curve duration, not from delayed polling time.
- [x] Enforce configured intermission before creating the next round.
- [x] Prevent Admin Game ON until Studio-only seed/engine secrets and an active Studio Bridge registration with required scopes exist.
- [x] Remove duplicate Admin audit fetch from the Admin UI.
- [ ] Add and verify a first-Super-Admin bootstrap procedure using the one-time Studio bootstrap identity secret.
- [ ] Configure Studio-only secrets: `AVIATOR_STUDIO_SEED_ENCRYPTION_KEY` (32-byte hex), `AVIATOR_STUDIO_ENGINE_SECRET` (high-entropy secret), and `AVIATOR_STUDIO_BOOTSTRAP_ADMIN_USER_ID` (authorized initial Project 1 Auth UUID). Secret values must never be committed to GitHub.
- [ ] Verify the HMAC rejection-sampling implementation with deterministic vectors and cross-check an independent verifier implementation.
- [ ] Run the production build and Edge Function type checks in the project CI/runtime before deployment.


## 17. Database application and CI verification — 2026-12-15

- [x] Applied `aviator_studio_core_v1` to Project 2 (`tvmzoquucfxtqddmftid`); Supabase recorded migration version `20261214202339`.
- [x] Applied `aviator_studio_fk_indexes_v1`; Supabase recorded migration version `20261214202423`.
- [x] Verified all five Studio tables exist, RLS is enabled, config has exactly one default row, and rounds/bets/admin/audit tables have zero rows.
- [x] Verified `anon` and `authenticated` have no direct SELECT privilege on Studio bets; `service_role` has required server-side access.
- [x] Added CI route assertions for both Aviator Studio Player and Admin static-export pages.
- [ ] Latest GitHub Pages build/deploy run `49384440580` is pending; wait for and inspect its result.
- [ ] Do not deploy Studio Edge Functions until engine scheduling is protected from per-player request amplification, atomic bet/cashout/refund/settlement and recovery are implemented, required secrets are configured, and a one-time initial Studio Super Admin bootstrap is completed.
- [ ] Do not activate the game or create the `aviator_studio` Bridge registration until the above controls and an approved safe-wallet test plan are ready.

### Safety status
- Project 2 schema only has been extended with Studio-owned tables/indexes.
- No existing Project 2 function, existing game table, Universal Bridge code/config, or Project 1 resource was changed.
- No Studio Edge Function has been deployed; no Studio bet, round, admin or audit data has been generated.


## 18. Owner authorization — reuse existing Admin authentication and no manually managed Studio secrets (2026-12-15)

The owner confirmed that Studio must follow the existing Aviator Admin authentication pattern and must not require a separately supplied Auth UUID or owner-managed Studio secrets.

- [x] Read-only inspected Project 2 `game-admin-access` v7 and the existing AdminShell access check. Existing flow validates the Project 1 Auth access token, then checks the Project 2 `game_admins` registry, game scope and requested permission.
- [x] Updated Studio Admin authorization helper to call the existing `game-admin-access` check for the existing `aviator` admin scope and the requested permission. No new owner UUID bootstrap is needed.
- [x] Updated Studio Admin page to use the existing AdminShell `requireAviatorAdmin` gate.
- [x] Removed the one-time `AVIATOR_STUDIO_BOOTSTRAP_ADMIN_USER_ID` bootstrap requirement.
- [x] Removed the separately managed `AVIATOR_STUDIO_ENGINE_SECRET` dependency; internal tick requests use the existing Project 2 service-role credential server-to-server only.
- [x] Changed Studio server-seed encryption to derive its AES-256 key from the existing Project 2 service-role credential; no new manually entered seed key is required. **Operational note:** rotating the Project 2 service-role key requires a planned seed-encryption key-version migration before rotation; do not rotate it while unsettled Studio seeds exist.
- [ ] Run build and deploy verification for the latest commits.
- [ ] Complete server-side bet/cancel/cashout/refund/settlement and recovery; player money actions remain fail-closed.
- [ ] Implement a lease/throttle for engine ticks before enabling repeated player polling to invoke the engine.
- [ ] Register `aviator_studio` as a new game in the existing Universal Gaming Bridge without changing the Bridge function or existing game registrations.
- [ ] Run deterministic fairness, concurrency, idempotency and safe test-wallet end-to-end tests.

### Explicit current availability
Studio Admin authentication now follows the existing Game Admin check, but Studio Edge Functions have not yet been deployed. Player bet/cancel/cashout are still deliberately disabled, no Studio Bridge game registration exists, and the game must remain OFF. The static frontend build/deploy must pass before the owner is asked to check the published route.


## 19. Owner-authorized continuation and Auth correction — 2026-12-15

- [x] Owner explicitly authorized continuing the remaining Aviator Studio work.
- [x] Re-read the latest master roadmap and this feature roadmap from `main` before making changes.
- [x] Read-only verified the deployed Project 2 `game-admin-access` v7 contract: it validates Project 1 Auth bearer tokens itself, then checks the existing Project 2 `game_admins` registry, game scope and requested permission.
- [x] Corrected Studio `requireStudioAdmin` so it forwards the Project 1 bearer token directly to `game-admin-access`, instead of incorrectly validating it first against Project 2 Auth. Commit: `4d417525b5f3a2c47505f506325684bbc4df26e6`.
- [x] Corrected Studio player `authenticatedUser` to validate player sessions against Project 1 Auth (the issuer), not Project 2 Auth. It uses the existing Project 1 publishable key and does not expose any service-role credential. Commit: `fcf9fe226b227c4d5cc22774d11c971686773dab`.
- [x] Confirmed Project 2 has no `aviator_studio` Bridge registration; only existing `aviator` (active) and `jackpot_a` (disabled) registrations were present. Existing Bridge v13 already forwards approved money operations to Project 1 `game-wallet-api`; the Bridge implementation itself was not modified.
- [ ] Verify GitHub Actions build/deploy for commit `fcf9fe226b227c4d5cc22774d11c971686773dab`.
- [ ] Add a Studio-only engine lease/throttle so per-player state polling cannot drive unbounded round-engine database work.
- [ ] Complete server-authoritative atomic bet reservation, cancellation/refund, manual and automatic cashout, loss settlement, idempotency and interrupted-operation recovery using only the generic Bridge contract.
- [ ] Create and securely provision the dedicated `aviator_studio` Bridge registration/credential and required scopes; do not reuse the existing Aviator API key and do not alter Bridge function code or existing registrations.
- [ ] Deploy Studio Edge Functions only after the above server workflows are implemented and reviewed.
- [ ] Verify HMAC rejection-sampling test vectors and independent proof reproduction; verify round/cashout race ordering, duplicate requests, concurrency and recovery.
- [ ] Run safe end-to-end tests only with a dedicated non-production Project 1 test account/wallet; no live player funds and no real-money tests.
- [ ] Verify Studio UI/Admin routes and all player/admin actions on mobile and desktop. Keep Studio OFF until every gate passes.

### Current verified status
- The two Auth issuer-validation defects above have been corrected in source on `main`.
- GitHub Actions for the latest helper correction was pending at the time of this update.
- No Studio Edge Function has been deployed, no `aviator_studio` Bridge registration has been created, and no player bet, round or wallet operation has been generated.
- Project 1 wallet/Auth/SQL and the deployed Universal Gaming Bridge function remain unchanged.
- Studio remains OFF. The remaining unchecked items are genuine implementation and test gates, not completed work.


## 20. Studio engine lease/throttle — 2026-12-15

- [x] Added Studio-only `engine_lease_until` field to the existing singleton config row; no extra table was created.
- [x] Added service-role-only atomic `aviator_studio_try_acquire_engine_lease(integer)` routine with a bounded 250–5000 ms lease duration.
- [x] Updated the Studio engine to acquire a 900 ms lease before round creation/phase advancement. Concurrent player state polls can still read current state but cannot all advance the round engine.
- [x] Applied Project 2 migration `aviator_studio_engine_lease_v1` successfully.
- [ ] Verify the Studio engine deployment and the latest GitHub Pages workflow.
- [ ] Finish atomic wallet lifecycle, dedicated Bridge registration/credential, recovery, fairness vectors, concurrency/race tests and safe account E2E before enabling Studio money actions.

**Safety:** Studio remains disabled. This change does not touch Project 1, the existing Universal Gaming Bridge, or any existing Aviator/Jackpot A logic. No bet or wallet operation was generated.


## 21. Dedicated Studio Bridge identity provisioned — 2026-12-15

- [x] Re-read the current master and Studio feature roadmaps before integration work.
- [x] Read the live Project 2 Universal Gaming Bridge v13 source and confirm the generic contract actions and required scopes.
- [x] Create a dedicated random `aviator_studio` API credential; plaintext is stored only in Project 2 Vault, not GitHub or browser code.
- [x] Create Project 2 `bridge_games` registration with Game ID `88ecf6e5-2674-4037-9962-769d3c015ef1`, matching credential hash, and scopes `session:create`, `session:close`, `bet:debit`, `settlement:credit`, `refund`, `operation:read`.
- [x] Create the matching Project 1 `game_wallet_clients` registration row with the same Game ID and credential hash. This is a new allowlist row only; no Project 1 SQL, wallet function, RPC, ledger or financial logic was changed.
- [x] Keep both registration rows disabled; no wallet operation or Bridge session was invoked.
- [x] Add and apply Project 2 migration `20261215030000_aviator_studio_bridge_secret_rpc_v1.sql`, exposing the Vault-held credential only through service-role-only `aviator_studio_runtime_secrets()`.
- [ ] Wire Studio Player API session creation, token encryption, bet debit and operation-status recovery.
- [ ] Implement and verify atomic cancel/refund, manual/automatic cashout, crash-loss settlement and retry/reconciliation.
- [ ] Complete fairness Deno execution, independent verification, concurrency/idempotency/race tests and safe test-account E2E.
- [ ] Deploy the updated Studio functions and run final Admin/player browser tests. Do not enable Game ON until all gates pass.

**Safety status:** Project 2 registration is disabled; Project 1 matching allowlist row is disabled; Studio config remains `game_enabled=false`. No Studio session, bet, debit, refund, credit or settlement has been executed. The deployed Universal Gaming Bridge v13 source and existing game registrations are unchanged.


## 22. Studio Bet Debit Recovery and Cancel/Refund — 2026-12-15

- [x] Player API resumes an interrupted Bet Debit by checking the same Bridge idempotency key and retrying only the exact same operation payload; it never creates a second debit for the same Studio bet.
- [x] Player API claims cancellation through the Studio-only atomic routine and sends the refund through the existing Universal Gaming Bridge using the successful debit operation ID as `related_operation_id`.
- [x] Persist the Bridge refund operation ID and finalize a bet as `refunded` only after the Bridge reports `succeeded`; pending/failed responses remain resumable and are never reported as refunded.
- [x] Updated `aviator_studio_claim_cancel` so an existing `cancel_pending` claim can be resumed after an interrupted request, without reopening the betting cutoff or issuing another claim.
- [x] Applied Project 2-only migration `aviator_studio_cancel_recovery_v2` (version `20261214212636`). Project 1 SQL/wallet logic and the deployed Universal Gaming Bridge implementation were not changed.
- [x] Deployed `aviator-studio-player-api` version 3 with the Bet Debit recovery and Cancel/Refund path.
- [ ] Verify the GitHub Pages workflow for the migration-source commit.
- [ ] Complete controlled Bridge-backed integration tests for accepted Bet Debit, duplicate Bet retry, Cancel/Refund success, interrupted Refund recovery, and cancellation cutoff/race ordering. Do not enable the Bridge registration or Studio Game merely to bypass the outstanding safety gates.

**Current safety state:** Studio config remains OFF; dedicated Studio Bridge registrations remain disabled; no Studio bets, sessions, or wallet operations were created during this work. This implementation is deployed but has not yet passed a live Bridge-backed end-to-end test. Cash Out/Win Credit remains fail-closed and is outside this completed first task.


## 23. Manual Cash Out and Win Credit — 2026-12-15

- [x] Added Studio-only migration `aviator_studio_cashout_recovery_v1` to make a claimed cashout resumable and return the exact persisted payout for duplicate requests.
- [x] The claim routine serializes on the round row, checks the server-side live multiplier against the committed crash point, applies the configured maximum gross payout cap, and stores the effective multiplier and gross BDT payout once.
- [x] Added Player API source handling for manual Cash Out: deterministic per-bet settlement idempotency key, Bridge operation-status lookup/retry, successful Bet Debit operation as `related_operation_id`, and final `cashed_out` state only after Bridge reports `succeeded`.
- [x] Applied the migration in Project 2 only. No Project 1 wallet/API/financial logic or Universal Gaming Bridge code was modified.
- [ ] **Deployment blocked:** Supabase deployment of Player API v4 was rejected by the platform safety checks. The currently deployed Player API remains v3; the manual Cash Out/Win Credit source is on `main` but is not live.
- [ ] Frontend still has disabled BET controls and no manual Cash Out action/state wiring; UI integration is required before frontend testing.
- [ ] Run Bridge-backed tests for exact multiplier payout, duplicate Cash Out requests, pending Credit recovery, concurrent Cash Out requests, and crash-vs-cashout ordering after deployment.

**Safety state:** Studio remains OFF; Studio Bridge registration remains disabled; no Studio bets, player sessions or wallet operations were created. This step is implemented in source/migration but is not complete or verified until API deployment, frontend wiring and integration tests pass.


## 24. Crash Loss Settlement and Pending Win Recovery — 2026-12-15

- [x] Add Project 2-only atomic routine `aviator_studio_settle_crashed_round`: it locks the crashed round, converts only debit-confirmed `accepted` bets to `lost`, and leaves cashout/refund/debit pending states untouched.
- [x] Use the same round-row lock order as manual Cash Out, so a Cash Out claim that wins the lock while the round is RUNNING is persisted first; once the crash transition wins, later Cash Out claims are rejected and the accepted bet is settled as lost.
- [x] Extend the Studio Engine source to retry `settlement_pending` win credits using the original Bridge session, persisted payout, successful debit operation reference and deterministic `studio-win-<bet-id>` idempotency key. Finalize `cashed_out` only after Bridge reports `succeeded`.
- [x] Apply the isolated Project 2 migration `aviator_studio_crash_loss_settlement_v1`; no Project 1 SQL, wallet logic or Universal Gaming Bridge source was changed.
- [ ] **Deployment blocked:** the Studio Engine source update is committed on `main`, but the deployed Engine remains the prior version. Do not claim crash-loss settlement or pending-credit recovery is live until the updated Engine is deployed through the approved deployment path.
- [ ] Pending Bridge operations tied to expired/replaced sessions remain fail-closed for manual reconciliation; do not create a new session and attempt to reuse an operation from a different Bridge session.
- [ ] Verify the race ordering, loss-only state transition, repeated engine ticks, successful/pending/failed Bridge credit recovery, idempotent replay and round finalization with safe Bridge-backed tests before enabling Studio.
- [ ] Studio and both Bridge registrations remain disabled; no real debit, credit, refund or settlement was executed during this implementation.


## 25. Player Frontend and backend settlement rollout — 2026-12-15

This section supersedes the earlier Phase 2 statuses in sections 22–24 where later deployment versions now exist.

### Deployed Studio functions
- [x] `aviator-studio-player-api` ACTIVE v7: authenticated balance read via the existing Project 1 player-balance endpoint, current-round player bets, Bet Debit, Cancel/Refund, Manual Cash Out/Win Credit, history recovery and Admin-configured Auto Cash Out target validation.
- [x] `aviator-studio-engine` ACTIVE v4: 900ms atomic tick lease, authoritative round transitions, server-side Auto Cash Out claim processing, retry of pending Win Credits on every tick, and crash-loss settlement under the existing round lock.
- [x] `aviator-studio-admin-control` ACTIVE v4: validation for bet limits, maximum gross payout, betting/intermission duration, Auto Bet round cap, Auto Cash Out cap and disclosed crash bounds.
- [x] `aviator-studio-admin-access` ACTIVE v2: Studio-owned roles and permissions enforced after existing Project 1 Auth/Aviator Admin identity validation.
- [x] `aviator-studio-fairness` remains ACTIVE v1; it verifies only settled-round commitments/results and does not disclose unsettled results.

### Player Frontend
- [x] Connect live BDT balance to the existing read-only Project 1 balance endpoint; no Project 1 change or direct wallet write.
- [x] Connect current-round state and the signed-in player's two independent bet slots.
- [x] Wire Bet Debit, retry of interrupted Debit with the same client request ID, Cancel/Refund, Manual Cash Out/Win Credit and pending-operation retry.
- [x] Add editable BDT stake amount and quick amounts; the minimum BDT 1.00 can be entered directly for controlled testing.
- [x] Add Auto Bet per slot with per-round duplicate guard and Admin-configured maximum autoplay-round stop.
- [x] Add Auto Cash Out target; validate against the Admin-configured maximum and process on the server Engine tick.
- [x] Add My Bets history, Rules, Limits and settled-round fairness proof UI.
- [x] GitHub Actions run `49404752559` passed the four Deno fairness tests, Next.js production build, static artifact checks and GitHub Pages deployment.

### Security and isolation verification
- [x] Keep Project 1 wallet/Auth/SQL/financial logic unchanged; only call its existing balance-read endpoint.
- [x] Keep the existing Universal Gaming Bridge source and all other game registrations unchanged.
- [x] Reject Bridge session replacement while unresolved Studio Debit/Refund/Win Credit operations still depend on the previous session.
- [x] Keep Studio roles/permissions separate from the existing Aviator Admin identity gateway.
- [x] Verify Studio RLS and deny direct anon/authenticated reads on protected Studio tables.
- [x] Confirm Studio Game OFF, Studio Bridge registration disabled, and no Studio rounds, bets or player sessions generated.

### Remaining production gates
- [ ] Autonomous Engine scheduler is still required. Current Engine ticks are initiated by Player API state requests; this does not guarantee Auto Cash Out/settlement continues when every browser disconnects.
- [ ] Project 2 PostgreSQL 17.12 supports one-second pg_cron schedules, but pg_cron/pg_net are not installed. `cron.log_statement` and `cron.log_run` are currently ON and postmaster-scoped. Disabling these before a one-second scheduler requires a brief Project 2 database restart; obtain explicit owner approval first because it may briefly interrupt existing Project 2 games.
- [ ] Complete authenticated Player Frontend and Bridge-backed tests using a dedicated non-production Project 1 test account/wallet. Use BDT 1.00 controlled stakes; do not use live player funds.
- [ ] Do not enable either Studio Bridge registration or Studio Game ON until scheduler, security, fairness, concurrency, idempotency, recovery and safe-wallet E2E gates pass.
- [ ] No real-money Studio wallet operation has been executed.


## 26. Apply the existing Aviator live-stream pattern to Studio — 2026-12-15

### Implementation on GitHub main
- [x] Owner explicitly approved applying the existing Aviator's long-lived SSE stream pattern to Aviator Studio.
- [x] Backups created before edits under `backups/2026-12-15/aviator-studio-before-sse/` for Player API, frontend component and request helper.
- [x] Added authenticated `action: "stream"` to Studio Player API. The server-side stream advances only the Studio Engine using Project 2's existing service-role credential and publishes Studio-only round/config/current-player-bet snapshots.
- [x] Updated Studio frontend to consume the stream, reconnect after interruption, keep the multiplier visually smooth using a client-side display clock, and fall back to existing state polling if the stream endpoint is not yet deployed.
- [x] The stream withholds the pre-generated crash multiplier until the round is CRASHED/SETTLED.
- [x] No existing Aviator or Jackpot A code/SQL/RPC/function, Project 1 wallet/auth/financial logic, or Universal Gaming Bridge source was changed.

### Deployment and verification gates
- [ ] Supabase deployment of the updated Player API was rejected by the deployment tool; deployed Player API remains v7. Do not claim SSE is live until a successful deployment reports the new version.
- [ ] Verify the authenticated SSE stream and reconnect/fallback behavior with Studio OFF and Bridge registration disabled before enabling gameplay.
- [ ] This intentionally follows the existing Aviator's connected-browser stream model. If all browsers disconnect, the stream stops; autonomous background operation would still require a separate scheduler. The SSE approach itself does not require a Project 2 database restart, and no restart was performed.
- [ ] No Bridge-backed wallet operation or real-money test was executed.


## Aviator Studio video-reference visual update — 2026-12-15

- [x] Read the latest Master Roadmap and Aviator Studio roadmap on `main` before editing.
- [x] Confirmed the requested target is only `app/PlayGames/AviatorStudio/`; original Aviator files are explicitly out of scope.
- [x] Backed up Studio CSS and component before edits under `backups/2026-12-15/aviator-studio-video-reference-design-before/`.
- [x] Applied the supplied video-reference visual styling to the Studio flight stage, starfield, multiplier/flight curve, bet cards, amount controls, quick amount buttons, green BET action and gray Autoplay / Auto Cash Out controls.
- [x] Removed the Studio component's own bottom Home / Rules-plus / My Bets navigation markup. Rules and My Bets remain available through the existing Studio menu.
- [x] Hid the shared site `.bottom-nav` only while `.aviator-studio-page` is mounted. Other routes retain the shared footer.
- [x] Changes are limited to Studio frontend presentation files: `AviatorStudioGame.tsx` (removal of bottom navigation markup only) and `aviator-studio.css` (visual styling and Studio-scoped footer hiding).
- [x] Existing bet state, Bet/Cancel/Cash Out handlers, Auto Bet, Auto Cash Out state/validation, stream/polling, multiplier clock, fairness, menu/modal behavior and API calls were not changed.
- [ ] Verify GitHub Actions build/deploy and inspect the rendered Studio UI on Android; make any further visual adjustments only within `app/PlayGames/AviatorStudio/`.
- **Strict isolation:** no file under `app/PlayGames/Aviator/` was edited for this Studio update. No backend, Supabase, SQL, Bridge, Wallet or Project 1 resource was changed.


## Exact video-reference refinement — Aviator Studio only (2026-12-15)

- [x] Re-opened and reviewed the owner's uploaded 14.23-second reference video frame-by-frame.
- [x] Reworked Studio's waiting view to use the existing Aviator aircraft body/propeller artwork, animated propeller, waiting label/progress bar and partner brand lockup. Assets are reused by URL only; no original Aviator source files were changed.
- [x] Added the missing round-result presentation: when the existing Studio round phase is `CRASHED` or `SETTLED`, the stage displays `FLEW AWAY!` and the server-provided `round.crash_multiplier` in the large red reference style. No result value is generated or inferred on the client.
- [x] Reworked the two Studio bet cards to match the reference proportions: compact dark amount selector, bright green BET amount button, four small circular quick amounts, and two gray rounded Autoplay / Auto Cash Out controls.
- [x] Matched the dark starfield stage, red flight curve and aircraft image composition to the video.
- [x] Kept the Studio-specific bottom Home / plus / tabs navigation removed, and kept the shared site footer hidden only while Studio is mounted.
- [x] UI changes use existing round phase, multiplier and bet state only. No bet request handlers, cancel/cashout logic, Auto Bet or Auto Cash Out processing, server stream, API contracts, fairness logic, or settlement behavior were changed.
- [x] Safety backup before this refinement: `backups/2026-12-15/aviator-studio-video-reference-exact-pass-before/`.
- [x] Commit comparison confirms this refinement changed only `app/PlayGames/AviatorStudio/Components/AviatorStudioGame.tsx`, `app/PlayGames/AviatorStudio/Components/aviator-studio.css`, and the two Studio safety-backup files. No `app/PlayGames/Aviator/` file was touched.
- [ ] GitHub Actions build/deploy and Android visual verification pending.


## Aviator Studio mobile one-screen fit correction (2026-12-15)

- [x] Compared the owner's two Android screenshots: the reference original Aviator view shows the full flight stage, both bet cards and totals without scrolling; Studio had an oversized stage and clipped the lower betting UI.
- [x] Backed up the Studio stylesheet before this correction at `backups/2026-12-15/aviator-studio-fit-to-screen-before/aviator-studio.css`.
- [x] Changed only `app/PlayGames/AviatorStudio/Components/aviator-studio.css`: mobile Studio page now uses a viewport-height flex composition with compact header/history, a flexible flight stage, compact two bet cards, and visible totals.
- [x] Kept the existing waiting, live multiplier/flight curve and crash-result components; only their mobile sizing/spacing was adjusted.
- [x] No Studio component markup, React state, bet handlers, amount logic, Autoplay/Auto Cash Out logic, API calls, server stream, fairness, settlement, database, Bridge, Wallet, or SQL was changed.
- [x] No files under `app/PlayGames/Aviator/` were modified.
- [ ] GitHub Actions build/deploy and Android verification of the full no-scroll screen remain pending.


## Aviator Studio isolated sandbox execution and recovery tests — 2026-12-16

- [x] Added `supabase/functions/_shared/aviator-studio-sandbox.test.ts`: a standalone in-memory state-machine harness for Auto Bet (two slots and round cap), Auto Cash Out target-before-crash, Cancel/Refund retry, crash-loss settlement, pending Win Credit recovery, and phase/race rejection.
- [x] The harness has no Supabase client, environment secrets, Auth calls, network access, Bridge requests, Wallet calls, SQL, or database writes. Each scenario asserts zero Bridge calls and zero database writes.
- [x] Added the sandbox test command to the GitHub Pages CI workflow so the tests run on every main-branch deployment.
- [x] No Universal Gaming Bridge source/configuration, Project 1, existing Aviator, Studio live Engine/Player API, or Project 2 database was changed for this sandbox harness.
- [ ] Verify the new CI run completes successfully, including the sandbox tests and production static build/deploy.
- [ ] This is deterministic in-memory lifecycle coverage, not a live PostgreSQL RPC/concurrency test and not proof of Bridge-backed settlement. Keep the Studio Game and its Bridge registration disabled until separate isolated database tests and all production gates pass.
- [ ] Autonomous background Engine scheduling and browser-independent Auto Bet remain outstanding. Do not install a scheduler or deploy Bridge-calling Engine changes as part of sandbox verification.


## Project 2 sandbox runner deployment — 2026-12-16

- [x] Added and deployed the separate Project 2 Edge Function `aviator-studio-sandbox` v1 (ACTIVE, JWT required).
- [x] Function is self-contained and runs five deterministic scenarios entirely in memory: Auto Bet slots/round cap, Auto Cash Out before crash, Cancel/Refund recovery, Crash loss settlement/Win Credit recovery, and invalid phase rejection.
- [x] Source contains no imports of Studio shared helpers and no Supabase client, environment-secret reads, fetch/network calls, Bridge calls, Wallet calls, or database writes.
- [x] The function reports `mode: in_memory_only` and explicit zero Bridge calls / zero database writes.
- [ ] Invoke the deployed function with an authorized Project 2 JWT and verify its five-result response. Deployment status is confirmed; runtime invocation has not yet been performed in this session.
- [ ] GitHub Actions run for the latest commit must pass the Deno sandbox test, Next.js build, static artifact verification and Pages deployment.
- [ ] This isolated runner validates the lifecycle model only. It does not execute Project 2 SQL RPCs or prove production concurrency/settlement behavior.


## Aviator Studio cashout race correction applied — 2026-12-16

- [x] Applied the existing Studio-only migration `20261216010000_aviator_studio_cashout_race_v1.sql` to Project 2.
- [x] The `aviator_studio_claim_cashout` RPC now atomically claims eligible auto-cashout bets whose configured target time occurred before the committed crash point when a manual cashout request arrives late; then it commits the round crash transition.
- [x] Migration changes only the Aviator Studio cashout RPC in Project 2. No Bridge source/configuration, Project 1, original Aviator, wallet API, or other game schema was changed.
- [x] Read-only config check after migration: Studio config row exists, game_enabled=true, maintenance_mode=false, emergency_stop=false, revision=10.
- [ ] Do not treat this as a complete live bet/cashout/settlement verification. The currently deployed Studio Engine is still v6; the newer repository Engine source has not been deployed because its automatic pending-operation recovery can invoke Bridge operations for old unresolved test-account records. Preserve existing live state until a controlled, forward-only activation rule is in place.


## Aviator Studio Cash Out multiplier time-unit fix (2026-12-16)
- Fixed `aviator_studio_claim_cashout`: SQL uses elapsed time in seconds, so the curve coefficient is `0.06` per second (equivalent to `0.00006` per millisecond used by the Studio browser/engine).
- Applied Project 2 migration `aviator_studio_cashout_curve_rate_v1`; verified the deployed RPC no longer contains the seconds/milliseconds mismatch.
- Read-only math check: 3.62 seconds => 1.24x; 47.86 seconds => 17.67x, matching the recorded round crash point.
- No historical bet or balance was modified. No Universal Gaming Bridge, Project 1, or original Aviator changes.
- Live wallet settlement was not invoked as part of verification.


## 27. Engine v7 / Player API v10 rollout and Frontend failure investigation — 2026-12-17

### Source and reported deployment
- [x] Re-read this detailed roadmap and the Master `ROADMAP.md` before recording the rollout.
- [x] Reviewed current GitHub `main` source for Engine, Player API, Studio frontend component, stylesheet, route and request/stream helper.
- [x] Engine v7 was reported deployed. Source provides the long-lived Engine SSE stream, 900ms lease acquisition, authoritative round progression, auto-cashout processing and pending-win recovery.
- [x] Player API v10 was reported successfully deployed by the owner. It proxies one upstream Engine SSE connection per authenticated player connection, enriches frames with that player's current-round bets, and aborts upstream when the client disconnects.
- [x] The Player API `state` action is now read-only and does not call Engine `tick`; the live stream is therefore the current round-progression driver for connected players.
- [x] Frontend source uses the SSE stream, reconnects after stream termination/error, refreshes balance every 15 seconds, and runs a 2-second state fallback only while its `streamConnected` flag is false.
- [x] Owner reported on 2026-12-17 that the Aviator Studio frontend game is not working despite the deployment report.

### Verified source-level risks (not yet confirmed as the live root cause)
- [x] Frontend sets `streamConnected = true` as soon as `aviatorStudioStream()` returns HTTP response headers, before parsing the first valid SSE frame. A hanging/empty HTTP 200 stream can suppress the 2-second fallback indefinitely.
- [x] Player API queries the signed-in player's current-round bets for every upstream Engine SSE frame (nominally every 900ms).
- [x] Each Engine stream connection performs lease, active-round and config reads on each 900ms loop; lease ownership gates mutations, not those reads. Multiple player connections can therefore multiply read traffic.
- [ ] Capture the exact user-visible frontend error and Network response status/body for `aviator-studio-player-api` `action: "stream"`.
- [ ] Verify Engine SSE response status, first frame, ongoing frame cadence and whether each frame contains a valid round/config object.
- [ ] Verify Project 2 deployed versions match the reported Engine v7 and Player API v10, and inspect only the minimum necessary invocation/error evidence (avoid log spam).
- [ ] Determine whether the stream is hanging before its first frame, failing authentication, failing upstream Engine invocation, returning an Engine error frame, or failing the per-player bet lookup.
- [ ] Correct only the confirmed Studio issue after explicit approval; preserve existing request contracts and all financial idempotency/claim semantics.
- [ ] Run static build/type checks, authenticated SSE smoke test, reconnect test, round/multiplier update test and safe non-production functional tests before marking the frontend working.
- [ ] Separately verify Bet, Auto Bet, Cancel/Refund, manual Cash Out, Auto Cash Out, Win Credit, crash-loss settlement and recovery. Deploy success is not proof that these flows work.
- [ ] No live-wallet test or real-money debit/credit/refund was performed as part of this investigation.
- [x] This entry records investigation and rollout status only; no code, SQL, migration, Supabase function, deployment, Bridge, wallet or bet data was changed.

**Current gate:** Frontend is reported not working. Root cause and live runtime status remain unverified. Keep production-readiness and all end-to-end acceptance gates open.


### 27.1. Mobile stuck-screen capture and Project 2 live stream evidence — 2026-12-17
- [x] Reviewed the owner's 6.35-second mobile recording: balance and previous multiplier history load; the aircraft stage remains at `WAITING FOR THE NEXT ROUND` throughout the capture.
- [x] Confirmed from the Project 2 deployment inventory that Engine v7 and Player API v10 are ACTIVE.
- [x] Read-only function-edge logs confirm HTTP 200 responses with `text/event-stream; charset=utf-8` for both Engine and Player API.
- [x] Sampled request durations show Engine SSE finishing in about 713 ms and Player API SSE finishing in about 906 ms, with repeated short-lived requests/reconnects. This supports a stream-lifecycle failure rather than a balance-loading failure.
- [x] Balance and prior round-history display are visible in the owner's recording; do not change those unrelated paths.
- [ ] Isolate why the SSE responses close after approximately one 900ms engine interval. Inspect client disconnect propagation, upstream reader completion, and Edge runtime stream lifetime without verbose logging.
- [ ] Capture/verify the first Engine SSE frame and distinguish a valid active-round payload from a structured Engine error payload.
- [ ] Make no code or configuration change until the exact termination point is established and the owner approves the targeted Studio-only fix.
- [x] Investigation was read-only: no Edge Function, SQL, Bridge, wallet, bet, balance, or deployment was modified.

**Status:** Frontend remains stuck on the waiting screen. Engine v7 / Player API v10 are deployed, but their SSE connections are closing prematurely in the sampled logs. Exact root cause and corrective change remain pending.


## Aviator Studio — Stream watchdog recovery (2026-12-17)
- [x] Confirmed the frontend previously marked the SSE connection healthy immediately after receiving HTTP response headers, before receiving a valid round/config event.
- [x] Updated `app/PlayGames/AviatorStudio/Components/AviatorStudioGame.tsx` so the stream is considered healthy only after a valid state event arrives.
- [x] Added a 3-second valid-event watchdog: when state events stop, abort the stale connection, run the existing read-only player state refresh, and allow the existing reconnect path to reopen the stream.
- [x] Normalize CRLF line endings and ignore malformed SSE JSON frames without crashing the stream parser.
- [ ] Verify on the deployed site that a valid event arrives after initial load and that rounds continue advancing after refresh.
- [ ] Verify stream reconnect, Round transitions, Auto Bet, Cancel/Refund, Manual/Auto Cash Out, Win Credit, and crash-loss settlement end-to-end; this frontend-only change does not certify financial flows.
- [x] No bet/debit/credit/refund/settlement code, SQL, database objects, Edge Functions, Bridge, Project 1, or Original Aviator code was changed.
- [ ] Run and confirm the GitHub Pages build/deployment for the commit containing this change.


## Aviator Studio — replace fragile live stream dependency (2026-12-17)
- [x] Read-only Project 2 configuration check: `game_enabled=true`, `maintenance_mode=false`, `emergency_stop=false`; current admin timing values are 8000ms betting and 2000ms intermission. Admin OFF switches are not the cause of the stuck round.
- [x] Read-only round check found latest observed round #318 remained `BETTING_OPEN` with no `started_at`, while previous rounds were settled. This confirms the Engine progression was not being driven reliably after the live stream ended.
- [x] Updated `supabase/functions/aviator-studio-player-api/index.ts`: authenticated `state` requests now invoke the existing service-authenticated Engine `tick` action before returning the existing authoritative state.
- [x] Updated `supabase/functions/aviator-studio-engine/index.ts`: a tick that does not acquire the existing lease now returns immediately, avoiding unnecessary round/config reads by concurrent non-owner pollers.
- [x] Updated `app/PlayGames/AviatorStudio/Components/AviatorStudioGame.tsx`: removed dependence on long-lived nested SSE streams and added serialized 1-second state polling; the existing local multiplier animation still interpolates from the server round start timestamp.
- [ ] Deploy updated Player API v11 and Engine v8 to Project 2 after explicit deployment approval.
- [ ] Verify live round progression, aircraft animation, button enable/disable, betting window, cashout and settlement recovery after deployment.
- [ ] Run controlled low-risk functional checks for Bet/Debit, Cancel/Refund, Auto Bet, Manual/Auto Cash Out, Win Credit and crash-loss settlement; do not claim financial flows verified until reconciled.
- [x] No SQL/schema/table/cron change, Bridge change, Project 1 change, Original Aviator change, or direct wallet/ledger mutation was made. No Edge Function deployment was performed in this code-preparation step.


## Aviator Studio — deployment completed (2026-12-17)
- [x] Project 2 Player API deployed successfully as version 11.
- [x] Project 2 Engine deployed successfully as version 8.
- [x] Deployment used the repository's current shared Studio helper files; no SQL/schema or wallet changes were applied.
- [ ] Confirm GitHub Pages build and live frontend update.
- [ ] Confirm a fresh round advances from betting-open to running and settles; then verify player betting/cashout flows.


## Aviator Studio — post-deployment verification (2026-12-17)
- [x] Project 2 reports `aviator-studio-player-api` v11 ACTIVE and `aviator-studio-engine` v8 ACTIVE.
- [x] Read-only database verification after deployment observed round #325 in `RUNNING` with `started_at` populated; prior rounds #321–#324 were `SETTLED`. This demonstrates the Engine tick path is advancing rounds again.
- [ ] GitHub Pages Actions run for the latest frontend commit was not returned by the workflow-run lookup; Pages deployment and live browser rendering remain unverified.
- [ ] Confirm user-facing game UI updates live, then reconcile Bet/Debit, Cancel/Refund, Auto Bet, Cash Out, Win Credit and crash-loss settlement with the intended test transactions.
- [x] No Project 1, wallet ledger, SQL/schema, Bridge, or Original Aviator modifications.


## Aviator Studio — Auto Cash Out investigation (2026-12-17)
- [x] Read-only reconciliation of the authenticated player's Studio bets: 39 total; 13 cashed_out (payout total ৳2,686.50); 21 lost (stake total ৳3,150); 5 refunded (stake total ৳750); no unresolved statuses at query time.
- [x] Auto-target audit: 17 bets carried an auto_cashout_multiplier; 4 paid exactly at target, 4 lost despite the recorded crash multiplier exceeding their target, 6 crashed below target, and 2 were refunded. One additional target-configured bet cashed out manually below target.
- [x] Confirmed code-order defect in Engine v8: it transitions RUNNING to CRASHED before running the RUNNING-only Auto Cash Out scan. If the tick crosses the crash point, eligible auto bets can be skipped and then marked lost by crash settlement.
- [x] Committed a focused Engine patch that runs eligible Auto Cash Out claims before the crash transition: commit `bd40174a91823e488710025150585a5fea023833`.
- [ ] Deploy of the patched Engine was blocked by the deployment safety gate; Project 2 remains on Engine v8. Do not claim the fix is live until deployment is completed and verified.
- [x] Read-only API log summary: Player API v11 had 130 HTTP 200 requests (avg ~913ms, max ~4314ms), 137 OPTIONS/204 preflights, 2 HTTP 409 responses, 1 HTTP 202 response and 1 transient 520 with no version tag in the queried log window. Engine v8 had 84 HTTP 200 requests (avg ~432ms, max ~3760ms). No request bodies, secrets, or client identifiers were copied into the roadmap.
- [ ] After Engine patch deployment, verify auto cashout target crossing, Win Credit, and crash settlement using a controlled test and reconcile the resulting bet records.
- [x] No SQL, schema, wallet, Bridge, Project 1, or Original Aviator change was made.
