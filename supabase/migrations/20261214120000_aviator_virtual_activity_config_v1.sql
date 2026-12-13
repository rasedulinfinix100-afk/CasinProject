-- Isolated Virtual Activity switch. Project 2 only.
-- Stores one boolean setting; no participant, bet, payout, or log data.

create table if not exists public.aviator_virtual_activity_config (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.aviator_virtual_activity_config (id, enabled)
values (1, false)
on conflict (id) do nothing;

alter table public.aviator_virtual_activity_config enable row level security;
revoke all on table public.aviator_virtual_activity_config from anon, authenticated;
grant all on table public.aviator_virtual_activity_config to service_role;

comment on table public.aviator_virtual_activity_config is
'Single Project 2 switch for clearly labelled Aviator virtual activity. Stores only enabled state and admin updater; no virtual player or bet records.';
