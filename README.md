# CasinProject

Casino website built with **Next.js App Router**, TypeScript and Supabase.

## Application structure

- `app/` — Next.js routes and layouts
- `components/` — reusable UI components, each in a separate file
- `lib/` — shared clients and utilities
- `styles/` — global styles
- `supabase/migrations/` — reviewed SQL migrations
- `supabase/functions/<function-name>/index.ts` — Supabase Edge Functions

## Routes

- `/` — Landing page
- `/User/Account/login/` — Login with mobile number or Game ID + password
- `/User/Account/signup/` — Signup with mobile number + password + confirmation

Signup and login do not require SMS or OTP. Supabase Phone Confirmation must be disabled for this policy to work. Phone ownership is therefore not verified.

## Development

```bash
npm install
npm run dev
npm run build
```

## Hosting

GitHub Pages uses Next.js static export (`output: 'export'`) and repository base path `/CasinProject`. The static export is uploaded from `out/`. Server-only Next.js features are not used; backend operations run through Supabase Edge Functions.

## Environment

Copy `.env.example` to `.env.local` and provide the Supabase publishable key. Never expose service-role or secret keys in frontend code.

## Roadmap

See [ROADMAP.md](./ROADMAP.md).
