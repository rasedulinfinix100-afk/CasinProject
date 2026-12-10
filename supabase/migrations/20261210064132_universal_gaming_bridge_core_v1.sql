create table public.bridge_games (
  id uuid primary key default gen_random_uuid(),
  game_key text not null unique check (game_key ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  display_name text not null check (char_length(trim(display_name)) between 2 and 100),
  status text not null default 'disabled' check (status in ('active','disabled','suspended')),
  contract_version text not null default '1.0.0',
  api_key_hash text not null check (api_key_hash ~ '^[a-f0-9]{64}$'),
  allowed_scopes text[] not null default array['session:create','session:close','bet:debit','settlement:credit','operation:read'],
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.bridge_sessions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.bridge_games(id) on delete restrict,
  player_user_id uuid not null,
  session_token_hash text not null unique check (session_token_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'active' check (status in ('active','closed','expired','revoked')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  closed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  check (expires_at > issued_at)
);
create index bridge_sessions_player_game_idx on public.bridge_sessions(player_user_id,game_id,issued_at desc);
create index bridge_sessions_expiry_idx on public.bridge_sessions(status,expires_at);
create table public.bridge_operations (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.bridge_games(id) on delete restrict,
  session_id uuid not null references public.bridge_sessions(id) on delete restrict,
  player_user_id uuid not null,
  operation_type text not null check (operation_type in ('bet_debit','settlement_credit','refund')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  external_event_id text not null check (char_length(external_event_id) between 1 and 160),
  related_operation_id uuid references public.bridge_operations(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0 and amount = round(amount,2)),
  currency text not null default 'BDT' check (currency='BDT'),
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'blocked_wallet_unavailable'
    check (status in ('pending','succeeded','failed','blocked_wallet_unavailable')),
  wallet_ledger_reference uuid,
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id,idempotency_key),
  unique(game_id,external_event_id)
);
create index bridge_operations_player_time_idx on public.bridge_operations(player_user_id,created_at desc);
create index bridge_operations_session_idx on public.bridge_operations(session_id,created_at desc);
create index bridge_operations_status_idx on public.bridge_operations(status,created_at);
alter table public.bridge_games enable row level security;
alter table public.bridge_sessions enable row level security;
alter table public.bridge_operations enable row level security;
revoke all on public.bridge_games, public.bridge_sessions, public.bridge_operations from anon, authenticated;
grant all on public.bridge_games, public.bridge_sessions, public.bridge_operations to service_role;
comment on table public.bridge_games is 'Universal registry for all present and future games. Game credentials are SHA-256 hashes; plaintext keys are never stored.';
comment on table public.bridge_sessions is 'Universal game session binding to opaque Project 1 Auth user UUID. No Project 1 profile or wallet data is copied.';
comment on table public.bridge_operations is 'Idempotent game money-operation journal. Money operations fail closed until an approved central Project 1 wallet adapter exists.';
