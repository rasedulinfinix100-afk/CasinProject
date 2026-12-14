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
