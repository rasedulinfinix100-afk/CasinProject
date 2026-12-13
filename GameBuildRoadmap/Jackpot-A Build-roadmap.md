# Jackpot A — Wheel Lottery Build Roadmap

- Repository: `rasedulinfinix100-afk/CasinProject`
- Branch: `main` only
- Player route: `app/PlayGames/Lotteryjackpot/Jackpota/`
- Admin route: `app/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Jackpot-A/`
- Supabase Project 2: `CasinProject-Gaming` (`tvmzoquucfxtqddmftid`)
- Shared settlement: existing `universal-gaming-bridge` contract `1.0.0`
- Started: 2026-12-13
- Current status: 21-sector player UI, selectable prize rows, per-row betting limits, server-side selection/payout logic, Admin interface, Project 2 spin ledger and both dedicated Edge Functions have been implemented. The game and both matching wallet/Bridge registrations remain disabled. Real-money conformance and latest GitHub Pages build verification are still required.

## Approved game rules

- Wheel contains exactly 21 sectors in this order:
  1. ৳10,000
  2. ৳0
  3. ৳100
  4. ৳0
  5. ৳9,000
  6. ৳0
  7. ৳200
  8. ৳0
  9. ৳8,000
  10. ৳0
  11. ৳300
  12. ৳0
  13. ৳7,000
  14. ৳0
  15. ৳400
  16. ৳0
  17. ৳6,000
  18. ৳0
  19. ৳100
  20. ৳0
  21. ৳5,000
- The wheel has eleven prize sectors and ten separate, non-adjacent zero sectors. Zero sectors are fixed at zero-based indexes 1, 3, 5, 7, 9, 11, 13, 15, 17 and 19.
- Players can select one or more non-zero prize rows by tapping their wheel sectors. Zero rows cannot be selected.
- One Bet Amount applies to each selected row. Total Stake = Bet Amount × number of selected rows.
- Undo removes the most recently selected row. ×2 doubles the Bet Amount on every selected row before Spin.
- Once Spin is submitted, selection, Undo, ×2 and bet editing are locked; the spin cannot be cancelled or undone.
- The wheel outcome is chosen by the trusted server across all 21 sectors. If it lands on one of the selected rows, only that winning row pays; if it lands on an unselected prize row or any zero row, payout is ৳0.
- Initial Base Bet: ৳100; Admin can change it.
- Gross payout formula: `Payout = Winning Row Bet × Segment Prize ÷ Base Bet`.
- Doubling the Bet Amount therefore doubles the payout for the same winning row. The browser does not calculate or authorize wallet credit.
- Initial per-prize-row min/max bet: ৳1 / ৳10,000. Admin can configure each prize row independently.
- Initial maximum payout: ৳1,000,000.
- Spin duration default: 7,200 ms; Admin can set 4,000–15,000 ms.
- Each accepted spin stores the selected rows and immutable configuration snapshot; a later Admin change cannot alter an in-progress spin.

## Published default odds and House Edge

- Default probabilities are integer basis points (10,000 bps = 100%).
- ৳10,000 row: 0.95%.
- Each of the two ৳100 rows: 4.55%.
- The other eight non-zero prize rows: 0.10% each.
- Five zero rows: 8.92% each; five zero rows: 8.91% each.
- Total probability across all 21 sectors: 100.00%.
- Per-row theoretical RTP = segment probability × segment prize ÷ Base Bet. The highest default row RTP is 95.00%; the minimum theoretical House Edge for any selectable row is 5.00%.
- When multiple rows are selected, the expected RTP over the total stake is the stake-weighted average of those selected rows' RTP values and cannot exceed 95%.
- Admin configuration is rejected if probabilities do not total exactly 100%, the ten zero sectors move/change, a prize row has invalid min/max bet, or any sector has zero probability, or any selectable row's RTP exceeds 95%.
- House Edge is a long-run mathematical expectation, not a guarantee that the house wins every spin or that a particular player loses. Outcomes use server-side cryptographically secure randomness and the published odds.

## Repository implementation

- [x] Add static-export player route and responsive full-screen game shell.
- [x] Add independent Header, Wheel, Bottom Bar, Settings, Result and Information Modal components.
- [x] Make all 21 sectors interactive; only the eleven prize rows can be selected.
- [x] Add selected-row summary, bet per selected row, total stake, Undo-last-selection, ×2 and Spin.
- [x] Validate selected-row bet ranges in the UI; use the strictest intersecting limits when multiple rows are selected.
- [x] Lock row selection and bet controls while a submitted spin is processing.
- [x] Add published per-row odds, maximum row RTP, minimum House Edge and Game Limits presentation.
- [x] Add My Spin History and request-ID recovery after refresh/network interruption; unresolved requests block new stakes until reconciled.
- [x] Extend the shared account-state provider with the existing profile Full Name field; the game does not make a separate direct Project 1 profile-table query.
- [x] Add separate Jackpot A Admin route and sidebar entry.
- [x] Add Admin controls for Game ON/OFF, Maintenance, Emergency Stop, Base Bet, global defaults, each prize row's min/max bet, each sector's prize/probability, maximum payout, spin duration and audit reason.
- [ ] Replace temporary CSS action glyphs with the owner's final Undo / ×2 / Spin PNG assets if supplied.
- [x] Add Admin-controlled Background Music / Wheel Sound availability flags and disable player toggles while the flags are off.
- [ ] Add the owner's audio files and implement/verify actual playback; the files are not yet supplied and the availability flags remain off.
- [ ] Browser-review wheel selection targets, pointer alignment, result modal and all controls on Android, 320px–desktop, and reduced-motion settings.

## Project 2 data and security

- [x] Add `public.jackpot_a_spins` as the single dedicated spin/settlement history table. RLS is enabled; anon/authenticated table access is revoked; service_role only.
- [x] Add unique per-player request IDs and one unresolved-spin guard per player.
- [x] Persist total stake, Base Bet, selected-row bets, immutable config snapshot, server seed hash/seed, selected outcome, prize, gross payout, debit and settlement operation IDs, and encrypted Bridge-session token for recovery.
- [x] Add service-role-only `jackpot_a_runtime_secrets` to retrieve the game API key and AES-256-GCM session-encryption key from Vault.
- [x] Add service-role-only `jackpot_a_admin_config_update` with server-side 21-sector/order/zero-position, per-row limits, probability, maximum row RTP and payout-cap validation; keep a bounded Admin audit history in the existing game registry config.
- [x] Apply Project 2 migrations: `20261213150000_jackpot_a_core_v1`, `20261213160000_jackpot_a_integrity_v2`, `20261213170000_jackpot_a_zero_segment_positions_v3`, `20261213180000_jackpot_a_multi_row_betting_v4`, and `20261213190000_jackpot_a_zero_index_fix_v5`, `20261213200000_jackpot_a_audio_controls_v6`, and `20261213210000_jackpot_a_positive_odds_v7`.
- [x] Provision the Jackpot A game API key and session-encryption key in Project 2 Vault; only the key hash is stored in the two game-registration records.
- [x] Add matching Project 2 `bridge_games` and Project 1 `game_wallet_clients` rows with the same game UUID and API-key hash.
- [x] Verify the two registration hashes match.
- [ ] Keep both registrations disabled until end-to-end conformance tests pass.
- [ ] Activate both registration rows together only after conformance testing; keep Game ON false until the owner approves live operation.
- [ ] Verify RLS/grants, game Admin access, player Auth, wallet balance read, multi-row total debit, selected-row payout, unselected-row/zero payout, duplicate request replay, ambiguous network recovery and refresh recovery.
- [ ] Confirm no direct Project 1 wallet/ledger access exists in the game runtime. All monetary operations must use the shared Universal Gaming Bridge and the existing approved Project 1 wallet adapter.
- [ ] No real-money spin, wallet debit, wallet credit or refund has been executed during initial setup; the spin table and Jackpot A Bridge operation count remain zero.

## Edge Functions

- [x] Deploy Project 2 `jackpot-a-api` v4 (player Auth, config, balance, multi-row stake validation, idempotent debit/settlement, recovery, and release of reservations after definitive pre-debit rejection).
- [x] Deploy Project 2 `jackpot-a-admin-control` v3 (Main Admin/Game Admin permission check, config update and operations view).
- [x] Reuse the existing Universal Gaming Bridge; do not create a Jackpot-specific Bridge.
- [x] Do not change the existing Bridge, Aviator functions, Project 1 wallet API, Project 1 wallet tables or existing financial RPCs.
- [ ] Test the deployed Edge Functions with a real signed-in player and the authorized Main Admin.
- [ ] Test multi-row debit and selected-row / unselected-row / zero-row settlement against the Project 1 wallet ledger and Project 2 Bridge journal before enabling registrations.

## Initial verification record — 2026-12-13

- [x] Project 2 reports `jackpot-a-api` ACTIVE v3 and `jackpot-a-admin-control` ACTIVE v3.
- [x] Both game registrations use the same UUID and SHA-256 key hash; both statuses are `disabled`.
- [x] Project 2 reports the game API key and session-encryption key are present in Vault (secret values were not returned or exposed).
- [x] Project 2 spin table exists, RLS is enabled, spin row count is 0, and Jackpot A Bridge operation count is 0.
- [x] Initial 21-sector Admin configuration accepted; maximum row RTP 95.00% and minimum House Edge 5.00%.
- [x] GitHub Actions Run #1840 completed the Next.js static export, verified the Jackpot A player/Admin HTML artifacts, and successfully deployed commit `8414d378bc7021ae00b6beea3a70c3dabedf0de5` to GitHub Pages (`https://rasedulinfinix100-afk.github.io/CasinProject/`).
- [x] GitHub Actions Run #1859 completed the Next.js static export, verified player/Admin route artifacts, and successfully deployed commit `bef2fd0d0bb385148a2e3b2574abade41d7d5b29` to GitHub Pages.
- [ ] Owner Android visual review, supplied audio/PNG assets and playback integration, signed-in Admin review and real-money conformance tests remain pending.

## Visual reference implementation — 2026-12-13

- [x] Rebuild the wheel artwork as layered SVG: dark navy star field, red metallic outer rim, gold trim and rivets, multicolor prize wedges, metallic gold center hub, fixed gold pointer and red pedestal/stand.
- [x] Keep the 21 sector order, selection hit targets, selected-row highlight, prize labels and server-result rotation behavior unchanged.
- [x] Replace text/CSS action controls with dedicated glossy Undo (red), ×2 Double (purple) and Spin (blue) artwork assets; each image is inside its original functional button callback.
- [x] Keep Undo disabled with no selected row, ×2 disabled when doubling would exceed the selected rows' max bet, and Spin disabled while busy/spinning or with no selected rows.
- [ ] Owner Android visual review of the updated reference wheel and responsive action buttons.
- [ ] Replace the recreated SVG button artwork with the owner's original PNG files if exact pixel-identical PNG rendering is required; current committed button artwork is SVG, not the original uploaded PNG binaries.
- [ ] Verify the next GitHub Actions static-export and Pages deployment after this visual update.
- Audio remains deferred; no audio assets or playback behavior were added.

## Jackpot A — Compact single-screen UI revision (2026-12-13)

- [x] Reorder action controls to Undo (left), Spin (center), ×2 (right); callbacks and disable guards remain connected to the existing selection/bet/spin logic.
- [x] Remove the wheel caption, segment count/RTP topline, selected-row summary card, payout-preview card, House Edge explanatory text and persistent paused banner from the player screen.
- [x] Keep the top bar, wheel, action row, total stake, wallet balance and per-row bet control as the primary play surface.
- [x] Replace the fixed-bottom overlay with a compact in-flow bottom control area; constrain the game page to 100svh and hide page scrolling on mobile.
- [x] Add a dark navy/blue starfield glow treatment behind the wheel as a temporary CSS-rendered background.
- [ ] Integrate the exact owner-supplied wheel_background-1.png, undo_button.png, double_x2_button.png and spin_button.png binaries. The current GitHub text-file write interface did not transfer these binary uploads into repository assets; previous SVG button artwork remains in use, so do not describe the supplied PNGs as integrated yet.
- [ ] Run the static export/build and inspect the deployed Android layout at the owner's viewport; adjust wheel and controls if any clipping/scrolling remains.
- [ ] After exact PNG assets are added, update the bottom button image sources and background asset path, then verify image loading from GitHub Pages.

## Owner-approved exact red/gold reference wheel — 2026-12-13

- [x] Rebuild the 21-sector wheel artwork in layered SVG to match the owner's latest reference: glossy red metallic bezel, twin gold trim rings, illuminated circular bulbs, white zero sectors, prize-specific vivid colors, yellow prize labels with shadow, black zero labels, gold center hub, fixed gold triangular pointer with crown bulb, and glossy red/gold pedestal.
- [x] Keep the exact approved 21 prize/zero order and retain interactive selection only on non-zero sectors.
- [x] Move the visual sector centers so sector index 0 is centered beneath the fixed top pointer at rest.
- [x] Update the server-result rotation offset to use the new centered-sector geometry, so the winning server index aligns under the pointer.
- [x] Keep the stand and pointer fixed while only the wheel disk rotates.
- [ ] Verify the new wheel in the Android browser after a successful GitHub Pages deployment; check the pointer, all 21 tap targets, text legibility, and spin result alignment.
- [ ] Compare the rendered wheel against the supplied reference screenshot and tune scale/spacing if needed.
## Jackpot A — Wheel label alignment correction (2026-12-13)

- [x] Rotate the 21 prize/zero labels radially so they follow each narrow wedge and no longer collide tangentially with adjacent labels.
- [x] Correct the prize-sector palette to the supplied reference sequence: blue, orange, purple, blue, red, pink, purple, green, red, blue, brown; all ten zero wedges remain white.
- [x] Preserve black zero labels, yellow prize labels, interactive non-zero selection, fixed pointer and stand, and server-index-to-pointer alignment.
- [x] Refine the dark navy/blue starfield stage lighting in CSS.
- [ ] Verify label legibility and tap-target alignment on the deployed Android page after the next successful Actions run.
- [ ] Owner-supplied PNG binaries have not yet been committed to public assets; the page continues using the existing SVG button artwork and CSS/SVG wheel illustration. Do not claim PNG assets are live.
## Jackpot A — Premium metallic rim and pedestal refinement (2026-12-13)

- [x] Deepen the outer red bezel with additional dark undercut, polished gold/chrome pinstripes and specular highlight rings.
- [x] Rework the red pedestal with layered shadow, sculpted support, reflective glass-like highlight and multi-tone gold edging.
- [x] Strengthen wheel/stand contact shadow and blue stage bounce light for greater depth on mobile.
- [ ] Verify the visual result on Android after Actions deployment; the supplied screenshot is the pre-change baseline.

## Jackpot A — Immersive full-screen wheel scene (2026-12-13)

- [x] Extend the navy casino environment behind the entire game stage with radial spotlight, vignette, ambient blue floor glow and subtle star twinkle, visually joining the wheel and the rest of the interface.
- [x] Add a low-intensity blue halo and floor reflection directly behind/under the wheel stand so the artwork no longer appears to float as a detached sticker.
- [x] Increase responsive wheel footprint within the available mobile viewport while preserving the compact action/balance controls.
- [x] Add a subtle staggered breathing animation to the wheel's LED bulbs and a glossy hub highlight; no audio was added.
- [ ] Verify the new scene on Android after Pages deployment; tune wheel size, stage light and stand contact if the owner still sees separation.

## Jackpot A — Corrective visual rebuild (2026-12-13)

- [x] Replace the blue-dominant detached glow treatment with a unified black, deep-burgundy and warm-gold casino environment matching the red/gold wheel and pedestal palette.
- [x] Add wheel-face radial lighting, soft upper specular reflection, rim specular bands and warm under-stand contact reflection directly in the SVG scene.
- [x] Replace blue floor glow with amber/red floor bounce and deepen contact shadows so the wheel/stand read as one object in the scene.
- [ ] Confirm the deployed result on Android; no visual success claim until owner screenshot confirms the scene.

## Jackpot A — Modern 3D bezel and sculpted center hub (2026-12-13)

- [x] Replace the multi-line vintage red/gold rim appearance with a contemporary precision-machined bezel: dark titanium outer shell, broad champagne-gold bevel, deep inset red race and controlled specular arcs.
- [x] Rebuild the center hub as a layered raised 3D assembly with dark socket, machined metallic collar, gold radial-gradient dome, concentric rings and glass-like specular reflection; remove the appearance of a simple flat CSS button.
- [x] Recess each LED in a dark metallic socket with a refined lens, keeping the existing animated glow behavior.
- [ ] Owner Android review is still required to confirm the new bezel and center hub visually match the intended modern premium direction.

## Jackpot A — Minimal black neon wheel bezel (2026-12-13)

- [x] Remove the previous vintage red/champagne multi-ring bezel, gold studs and perimeter bulbs.
- [x] Replace it with the supplied reference direction: a wide matte-black/graphite outer band, thin multicolor neon gradient edge, and narrow inner pink/cyan/yellow gradient line.
- [x] Preserve the existing 21-sector geometry, selection hit areas, rotation, pointer, center hub, betting and payout logic; only the perimeter artwork is changed.
- [ ] Verify visual result on Android after GitHub Pages deployment.

## Jackpot A — Black/neon pedestal integration and background PNG status (2026-12-13)

- [x] Remove the legacy red/gold pedestal palette and restyle support/base in graphite black with restrained pink/cyan neon edge reflections to match the new bezel.
- [x] Replace warm red floor bounce with restrained cyan/pink ambient reflection and deeper contact shadows.
- [ ] The owner's blue starfield background PNG exists in the working upload set (`wheel_background-1.png`, 430×855) but is not yet present in the GitHub repository. It has not been wired into the live page; the page still uses CSS background layers. Do not claim otherwise.
- [ ] Commit the exact owner-supplied PNG into `public/images/jackpot-a/` and set it as the game-stage background, preserving `cover` positioning and mobile-safe crop.
- [ ] Verify stand finish and background on Android after deployment.

## Jackpot A — Main background reference restored (2026-12-13)

- [x] Added `public/images/jackpot-a/main-background.webp`, optimized from the owner's exact 430×855 background PNG.
- [x] Restored the reference image on `.jackpot-a-main` with `background-size: cover`, centered, no-repeat.
- [x] No existing color codes, component styling, wheel design, button assets, layout or game logic changed; only the main-stage background image reference was added.

## Jackpot A — Bottom Bar, one-shot bootstrap and data-driven loader (2026-12-13)

- [x] Bottom Bar summary layout: Balance left, Total Bet right; row-count shown with Total Bet; Bet Per Selected Row remains in its own compact input.
- [x] Bottom Bar uses dark graphite surfaces and restrained cyan/magenta accents sampled from the existing black-neon wheel finish. Wheel SVG, sector colors, wheel border, stand, action button art, game rules and payout logic are unchanged.
- [x] Add JackpotALoading.tsx: a smiling 3D-cartoon-inspired host presses a Spin button while the illustrated prize wheel rotates. CSS animation runs only while initialLoading is true; there is no fixed-duration timer or auto-dismiss.
- [x] Add bootstrap to Project 2 jackpot-a-api v6. One authenticated request returns game settings, Project 1 wallet balance and the player's recent spin history; any unresolved spin is reconciled through the existing idempotent Bridge flow.
- [x] Frontend stores the bootstrap payload under a user-specific sessionStorage key. Navigating away and re-entering in the same tab restores the payload without repeating the initial config/balance/history API calls.
- [x] A force-bootstrap marker bypasses the cache after an interrupted spin; the pending request ID is passed to bootstrap so a just-settled result can be recovered after navigation/reload.
- [x] Removed the additional history request after spin animation; the confirmed spin is inserted into local history and the balance/cache are updated from the server response.
- [ ] Verify deployed build and run a signed-in, non-wager bootstrap read test; verify same-tab re-entry makes no new bootstrap call; verify pending-spin recovery and Android visual behavior. No wallet debit, credit or refund was executed.


## Loading animation redesign — premium real-wheel sequence (2026-12-13)

- [x] Replace the temporary cartoon-host loader with the actual Jackpot A 21-sector wheel component (JackpotAWheel) so the loading visual uses the same approved wheel artwork, prize labels, pointer, rim and stand.
- [x] Rotate the real wheel continuously while the loading overlay is active.
- [x] Add a deliberately abrupt mid-rotation vanish: the complete wheel assembly becomes invisible at the animation phase boundary without easing out or slowing the wheel first.
- [x] During the hidden phase, show two pulsing neon energy rings and brief light particles; then reveal the still-rotating wheel.
- [x] Add a bright sweep across the wheel after reveal, plus a subtle pointer highlight and ambient loading indicators.
- [x] Keep the animation sequence looping for as long as the existing data-driven initialLoading state remains true. The visual sequence does not control or fake data completion.
- [x] Loading still ends only when the existing bootstrap request succeeds or a valid same-tab session cache is restored; no fixed timeout, progress timer, extra API request, database migration, Project 1 change, Bridge change, or wallet/settlement behavior was added.
- [ ] Verify the visual sequence on Android Chrome and verify that it remains visible during a genuinely pending bootstrap, then disappears after successful bootstrap.
- [ ] Run the GitHub Actions build and confirm GitHub Pages deployment before marking the redesign live.
- Implementation files: app/PlayGames/Lotteryjackpot/Jackpota/Components/JackpotALoading.tsx and app/PlayGames/Lotteryjackpot/Jackpota/Components/styles/jackpot-a.css.


## Bottom bar refinement — slim full-width wheel palette (2026-12-13)

- [x] Remove the complete BET PER SELECTED ROW (BDT) card, label and numeric input from the player bottom bar.
- [x] Retain Balance on the left and Total Bet with selected-row count on the right.
- [x] Make the bottom bar a flat, edge-to-edge fixed strip attached to the bottom of the screen, including mobile safe-area padding.
- [x] Reduce vertical thickness and compact the Undo, Spin and ×2 image controls.
- [x] Apply a darkened color-grade derived from the wheel's actual blue, white, orange, purple, red, pink and brown segment colors; retain readable white text.
- [x] Keep the existing bet calculation and ×2 behavior; no API, wallet, game outcome, database, Project 1, Project 2 or Universal Bridge behavior changed.
- [ ] Verify balance/total bet alignment and button usability on Android Chrome at narrow viewport widths.
- [ ] Confirm GitHub Actions build and GitHub Pages deployment.
- Files: app/PlayGames/Lotteryjackpot/Jackpota/Components/JackpotABottomBar.tsx, JackpotAGame.tsx and Components/styles/jackpot-a.css.


## Separate Jackpot A action dock above the bottom bar (2026-12-13)

- [x] Move Undo, Spin and Double (×2) out of the wallet bottom bar into a separate action dock directly above it.
- [x] Keep the slim, full-width, wheel-color-grade bottom bar limited to Balance and Total Bet / selected-row count.
- [x] Preserve all three button handlers, disabled states, button artwork and existing bet/spin behavior.
- [ ] Verify the visual gap, dock placement and tap targets on Android Chrome at narrow viewport widths.
- No API, wallet, game outcome, database, Project 1, Project 2 or Universal Bridge changes.


## Header settings — top-down viewport panel (2026-12-14)

- [x] Keep the header gear button as the entry point for Game Settings.
- [x] Change the settings overlay to a full-width, top-aligned panel that slides downward from the top edge of the viewport.
- [x] Add a dark blurred backdrop, rounded lower corners, sticky settings title row and viewport-height scrolling limit.
- [x] Preserve backdrop click, close button, audio toggles, history, rules and game-limit actions.
- [x] Respect reduced-motion preferences.
- [ ] Verify opening/closing animation, Android viewport safe-area and scroll behavior after deployment.
- No wallet, spin, odds, API, database, Project 1, Project 2 or Universal Bridge behavior changed.
