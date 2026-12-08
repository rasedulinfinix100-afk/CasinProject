# CasinProject — Master Roadmap

Last reviewed: 2026-12-09
Repository: https://github.com/rasedulinfinix100-afk/CasinProject
Primary branch: `main`

## Project architecture decisions

- Frontend hosting: GitHub Pages (static site).
- Frontend stack: React + TypeScript + Vite.
- Backend: Supabase Edge Functions; each function entrypoint is named `index.ts`.
- Supabase Project 1 (Central User System): `fvoufgrczbtjryguyekk` — confirmed by the project owner on 2026-12-09.
- Supabase Project 2 (Gaming System): separate project; not yet connected/identified.
- Central User System owns Auth, user profile, Game ID, wallet, deposits, withdrawals and financial ledger.
- Gaming System owns game registry/configuration, rounds, bets, results, histories and game sessions.
- All wallet operations from games must pass through a secure Universal Gaming Bridge. Gaming services must never directly mutate the central wallet.
- Never expose Supabase secret/service-role keys in browser code or Vite `VITE_*` variables.
- All GitHub changes go directly to `main`; do not create branches.
- Each frontend component is maintained in a separate file.
- Signup fields: mobile number, password, confirm password. Backend generates unique Game ID in the format `GiD` + nine digits.
- Login identifier: mobile number or Game ID, with password.
- Forgot Password is deferred.
- Security/audit logs must not contain passwords, OTPs, access tokens or secrets. Keep essential financial/security audit records; avoid unnecessary log queries.

## Phase 01 — Foundation & Architecture

- [x] Confirm GitHub repository and main branch access.
- [x] Add React, TypeScript and Vite project foundation.
- [x] Add GitHub Pages workflow.
- [x] Add environment example and project documentation.
- [x] Create initial Landing, Signup and Login UI components.
- [x] GitHub Actions build and Pages deployment succeeded (Run #4, 2026-12-09).
- [x] Confirm Supabase Project 1: `fvoufgrczbtjryguyekk`.
- [ ] Identify/connect the separate Supabase Gaming Project 2.
- [ ] Add final deployment smoke test against the public Pages URL.

## Phase 02 — Central User System (Project 1)

- [ ] Audit Auth settings, phone provider/confirmation settings and project configuration.
- [ ] Design and review user profile schema and unique Game ID generation.
- [ ] Save reviewed SQL migration to GitHub before execution.
- [ ] Create profile table, constraints, indexes and secure RLS policies.
- [ ] Implement profile creation/Game ID assignment on successful Auth signup.
- [ ] Implement phone + password signup and session handling.
- [ ] Confirm phone verification/SMS requirements and configure provider only when credentials and user policy are available.
- [ ] Implement and test mobile-number login.
- [ ] Implement secure Game ID + password login without exposing service-role credentials.
- [ ] Test duplicate mobile, Game ID uniqueness, invalid credentials, session refresh and account isolation.

## Phase 03 — Universal Gaming Bridge

- [ ] Define trusted service-to-service authentication and request signing.
- [ ] Define idempotency keys and duplicate-request protection.
- [ ] Define atomic debit/credit workflow, transaction ledger and reconciliation.
- [ ] Define retry, timeout, rollback/compensation and recovery behavior.
- [ ] Ensure gaming project cannot directly update central wallet tables.
- [ ] Security review and integration tests.

## Phase 04 — Central Gaming System (Project 2)

- [ ] Connect and audit the separate Gaming Supabase project.
- [ ] Design game registry/configuration, sessions, rounds, bets, results and history.
- [ ] Apply migrations with RLS and least-privilege policies.
- [ ] Add gaming Edge Functions with `index.ts` entrypoints.
- [ ] Integrate Universal Gaming Bridge.

## Phase 05 — First Game Development

- [ ] Confirm the first game and its rules/UI.
- [ ] Implement game UI as separate components.
- [ ] Implement server-authoritative round lifecycle and result calculation.
- [ ] Integrate bets, history and central wallet through the bridge.
- [ ] End-to-end game tests.

## Phase 06 — Security & Release Testing

- [ ] Authentication and authorization tests.
- [ ] RLS and cross-user isolation tests.
- [ ] Wallet concurrency, idempotency and reconciliation tests.
- [ ] Abuse/rate-limit and input validation tests.
- [ ] Error handling, recovery and audit review.
- [ ] Production smoke tests and release checklist.

## Phase 07 — Multi-game Expansion

- [ ] Add further games using the shared bridge and central wallet.
- [ ] Reuse account, session, history and security patterns.
- [ ] Regression and load testing for each new game.

## Current verified status

- Frontend source and deployment workflow are committed to `main`.
- GitHub Actions Run #4: build job SUCCESS; deploy job SUCCESS.
- Supabase Project 1 is ACTIVE_HEALTHY, with zero public tables and zero Edge Functions at the last audit.
- Auth/database/backend implementation has not yet been deployed.
