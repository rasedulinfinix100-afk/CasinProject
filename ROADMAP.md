# CasinProject — Master Roadmap

Last reviewed: 2026-12-09
Repository: https://github.com/rasedulinfinix100-afk/CasinProject
Primary branch: `main`

## Project architecture decisions

- Frontend hosting: GitHub Pages (static site).
- Frontend framework: Next.js App Router + TypeScript (`app/` directory).
- Hosting: GitHub Pages using Next.js static export (`output: 'export'`) with repository `basePath`; server-only Next.js features are not used on GitHub Pages. Backend operations use Supabase Edge Functions.
- Backend: Supabase Edge Functions; each function entrypoint is named `index.ts`.
- Supabase Project 1 (Central User System): `fvoufgrczbtjryguyekk` — confirmed by the project owner on 2026-12-09.
- Supabase Project 2 (Gaming System): separate project; not yet connected/identified.
- Central User System owns Auth, user profile, Game ID, wallet, deposits, withdrawals and financial ledger.
- Gaming System owns game registry/configuration, rounds, bets, results, histories and game sessions.
- All wallet operations from games must pass through a secure Universal Gaming Bridge. Gaming services must never directly mutate the central wallet.
- Never expose Supabase secret/service-role keys in browser code or client-side environment variables.
- All GitHub changes go directly to `main`; do not create branches.
- Each frontend component is maintained in a separate file.
- Signup fields: mobile number, password, confirm password. Backend generates unique Game ID in the format `GiD` + nine digits.
- Login identifier: mobile number or Game ID, with password.
- Forgot Password is deferred.
- Security/audit logs must not contain passwords, OTPs, access tokens or secrets. Keep essential financial/security audit records; avoid unnecessary log queries.

## Phase 01 — Foundation & Architecture

- [x] Confirm GitHub repository and main branch access.
- [x] Add Next.js App Router foundation (`app/`, `next.config.ts`, Next scripts and static export configuration).
- [x] Add GitHub Pages workflow.
- [x] Add environment example and project documentation.
- [x] Add Landing route and User Account Signup/Login routes under `app/User/Account/` with reusable UI in root `components/`.
- [x] Initial GitHub Pages deployment succeeded with the temporary Vite scaffold (Run #4).
- [ ] Verify Next.js static export build and GitHub Pages deployment after framework migration.
- [x] Confirm Supabase Project 1: `fvoufgrczbtjryguyekk`.
- [ ] Identify/connect the separate Supabase Gaming Project 2.
- [ ] Add final deployment smoke test against the public Pages URL.

## Phase 02 — Central User System (Project 1)

- [x] Audit project status, public tables, migrations, Edge Functions, publishable key availability and security issues.
- [ ] Verify Supabase Phone Confirmation is disabled (SMS provider is not required).
- [x] Design and review user profile schema and unique Game ID generation.
- [x] Save reviewed SQL migration to GitHub before execution.
- [x] Create profile table, unique constraints, Game ID format constraint and owner-only SELECT RLS policy.
- [x] Implement Auth user trigger to create profile and collision-safe Game ID.
- [x] Connect Signup UI to phone/password signUp flow with no SMS/OTP prompt; actual signup test remains pending.
- [x] Record policy: phone number + password only; no SMS/OTP on signup or login.
- [x] Add mobile-number/password login UI integration; live authentication test remains pending.
- [x] Implement and deploy Game ID + password Edge Function; service-role key remains server-side.
- [ ] Test duplicate mobile, Game ID uniqueness, invalid credentials, session refresh and account isolation using a test account (no phone verification/SMS).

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

- Next.js App Router routes, including `/User/Account/login/` and `/User/Account/signup/`, and root `components/`, `lib/`, and `styles/` structure are committed to `main`; static export build/deployment verification for the latest route change remains pending.
- GitHub Actions Run #4: the earlier Vite build/deploy succeeded; no Next.js deployment has yet been verified.
- Authentication policy: no SMS/OTP for signup or login. Supabase Phone Confirmation still needs dashboard verification.
- Supabase Project 1 is ACTIVE_HEALTHY. Phase 02 created `public.profiles` with RLS and deployed `auth-gid-login` Edge Function (verify_jwt=false; handler validates input and delegates password verification to Supabase Auth).\n- Supabase security advisor reports a pre-existing exposed `public.rls_auto_enable()` SECURITY DEFINER function warning; not modified.
- Central profile migration and `auth-gid-login` Edge Function are deployed; real signup/login verification is still pending.
