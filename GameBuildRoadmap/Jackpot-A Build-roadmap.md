# Jackpot A — Wheel Lottery Build Roadmap

- Repository: `rasedulinfinix100-afk/CasinProject`
- Branch: `main` only
- Player route: `app/PlayGames/Lotteryjackpot/Jackpota/`
- Admin route: `app/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Jackpot-A/`
- Supabase Project 2: `CasinProject-Gaming` (`tvmzoquucfxtqddmftid`)
- Shared settlement: existing `universal-gaming-bridge` contract `1.0.0`
- Started: 2026-12-13
- Current status: isolated frontend, Admin interface, Project 2 spin ledger, configuration validation and both dedicated Edge Functions have been added. The game and both matching wallet/Bridge registrations remain disabled. Real-money conformance and latest GitHub Pages build verification are still required.

## Approved game rules

- Wheel contains exactly 17 sectors in this order:
  1. ৳10,000
  2. ৳0
  3. ৳100
  4. ৳9,000
  5. ৳0
  6. ৳200
  7. ৳8,000
  8. ৳0
  9. ৳300
  10. ৳7,000
  11. ৳0
  12. ৳400
  13. ৳6,000
  14. ৳0
  15. ৳100
  16. ৳5,000
  17. ৳0
- Six zero sectors are separate and fixed at wheel indexes 1, 4, 7, 10, 13 and 16 (zero-based).
- Eleven prize sectors retain the original amounts and order.
- Initial Base Bet: ৳100; it is configurable in Jackpot A Admin.
- Gross payout formula: `Payout = Bet Amount × Segment Prize ÷ Base Bet`.
- The amount submitted to the server is the actual stake. Doubling the stake therefore doubles the same segment's payout; the client never calculates or authorizes the wallet credit.
- Initial min/max stake: ৳1 / ৳10,000. Initial maximum payout: ৳1,000,000.
- Spin duration default: 7,200 ms; Admin can set 4,000–15,000 ms.
- Every in-progress spin keeps the immutable configuration snapshot recorded when it was accepted.

## Published default odds and house edge

- Default probability values are stored as integer basis points (10,000 bps = 100%).
- Segment #1 (৳10,000): 0.50%.
- Each of the two ৳100 sectors: 4.55%.
- The other eight non-zero prize sectors: 0.10% each.
- The six zero sectors: 14.94%, 14.94%, 14.93%, 14.93%, 14.93%, 14.93%.
- Total probability: 100.00%.
- With Base Bet ৳100, default theoretical RTP is 95.00%; published theoretical House Edge is 5.00%.
- Admin configuration is rejected if probabilities do not total exactly 100%, if the six zero sectors are moved/changed, or if theoretical RTP exceeds 95%.
- House Edge is a long-run mathematical expectation, not a guarantee that the house wins every spin or that a particular player loses. Results are generated server-side with cryptographically secure randomness and the published odds.

## Repository implementation

- [x] Add static-export player route and responsive full-screen game shell.
- [x] Add independent Header, Wheel, Bottom Bar, Settings, Result and Information Modal components.
- [x] Add Balance, Bet Amount, Undo, ×2 and Spin controls. Undo/amount controls are disabled while a submitted spin is being processed.
- [x] Add published segment odds, RTP/House Edge and Game Limits presentation.
- [x] Add My Spin History presentation and sessionStorage request-ID recovery after refresh/network interruption.
- [x] Extend the shared account-state provider with the existing profile Full Name field; the game does not make a separate direct Project 1 profile-table query.
- [x] Add separate Jackpot A Admin route and sidebar entry.
- [x] Add Admin controls for Game ON/OFF, Maintenance, Emergency Stop, Base Bet, stake limits, maximum payout, spin duration, 17 prizes, probabilities, RTP and audit reason.
- [ ] Replace temporary CSS action glyphs with the owner's final Undo / ×2 / Spin PNG assets if supplied.
- [ ] Connect the Background Music and Wheel Sound toggles to the owner's supplied audio files; audio assets have not yet been added.
- [ ] Browser-review the wheel and all modals on Android, 320px–desktop, and reduced-motion settings.

## Project 2 data and security

- [x] Add `public.jackpot_a_spins` as the single dedicated spin/settlement history table. RLS is enabled; anon/authenticated table access is revoked; service_role only.
- [x] Add unique per-player request IDs and one unresolved-spin guard per player.
- [x] Persist stake, Base Bet, immutable config snapshot, server seed hash/seed, selected segment, prize, gross payout, debit and settlement operation IDs, and encrypted Bridge-session token for recovery.
- [x] Add service-role-only `jackpot_a_runtime_secrets` to retrieve the game API key and AES-256-GCM session-encryption key from Vault.
- [x] Add service-role-only `jackpot_a_admin_config_update` with server-side odds/RTP/segment/limit validation and a bounded Admin audit history in the existing game registry config.
- [x] Apply Project 2 migrations: `20261213150000_jackpot_a_core_v1`, `20261213160000_jackpot_a_integrity_v2`, and `20261213170000_jackpot_a_zero_segment_positions_v3`.
- [x] Provision the Jackpot A game API key and session encryption key in Project 2 Vault; only the key hash is stored in the two game-registration records.
- [x] Add matching Project 2 `bridge_games` and Project 1 `game_wallet_clients` rows with the same game UUID and API-key hash.
- [x] Verify the two registration hashes match.
- [ ] Keep both registrations disabled until end-to-end conformance tests pass.
- [ ] Activate both registration rows together only after conformance testing; keep Game ON false until the owner approves live operation.
- [ ] Verify RLS/grants, game Admin access, player Auth, wallet balance read, debit, positive payout, zero payout, duplicate request replay, ambiguous network recovery and refresh recovery.
- [ ] Confirm no direct Project 1 wallet/ledger access exists in the game runtime. All monetary operations must use the shared Universal Gaming Bridge and the existing approved Project 1 wallet adapter.
- [ ] No real-money spin, wallet debit, wallet credit or refund has been executed during initial setup; the spin table and Jackpot A Bridge operation count remain zero.

## Edge Functions

- [x] Deploy Project 2 `jackpot-a-api` v2 (player Auth, config, balance, history, idempotent debit/settlement and recovery).
- [x] Deploy Project 2 `jackpot-a-admin-control` v2 (Main Admin/Game Admin permission check, config update and operations view).
- [x] Reuse the existing Universal Gaming Bridge; do not create a Jackpot-specific Bridge.
- [x] Do not change the existing Bridge, Aviator functions, Project 1 wallet API, Project 1 wallet tables or existing financial RPCs.
- [ ] Test the deployed Edge Functions with a real signed-in player and the authorized Main Admin.
- [ ] Test positive and zero payout settlement against the Project 1 wallet ledger and Project 2 Bridge journal before enabling registrations.

## Initial verification record — 2026-12-13

- [x] Project 2 reports both Jackpot A Edge Functions ACTIVE (v2).
- [x] Both game registrations use the same UUID and SHA-256 key hash; both statuses are `disabled`.
- [x] Project 2 reports the game API key and session-encryption key are present in Vault (secret values were not returned or exposed).
- [x] Project 2 spin table exists, RLS is enabled, spin row count is 0, and Jackpot A Bridge operation count is 0.
- [x] Initial Admin configuration RPC accepted the default 17-sector configuration and computed RTP 95.00% / House Edge 5.00%.
- [ ] Latest GitHub Actions static export and Pages deployment must complete successfully after the final Jackpot A commits.
- [ ] Owner Android visual review and real-money conformance tests remain pending.
