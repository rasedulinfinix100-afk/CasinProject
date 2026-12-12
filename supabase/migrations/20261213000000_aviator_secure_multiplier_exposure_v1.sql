-- Isolated Aviator secure multiplier exposure access control.
-- Project 2 only. No existing game, wallet, Bridge, or Admin function is modified.

create table if not exists public.aviator_exposure_config (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  hidden boolean not null default true,
  username_salt text,
  username_hash text,
  password_salt text,
  password_hash text,
  pin1_salt text,
  pin1_hash text,
  pin2_salt text,
  pin2_hash text,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aviator_exposure_credentials_hex check (
    (username_salt is null or username_salt ~ '^[a-f0-9]{32}$') and
    (username_hash is null or username_hash ~ '^[a-f0-9]{64}$') and
    (password_salt is null or password_salt ~ '^[a-f0-9]{32}$') and
    (password_hash is null or password_hash ~ '^[a-f0-9]{64}$') and
    (pin1_salt is null or pin1_salt ~ '^[a-f0-9]{32}$') and
    (pin1_hash is null or pin1_hash ~ '^[a-f0-9]{64}$') and
    (pin2_salt is null or pin2_salt ~ '^[a-f0-9]{32}$') and
    (pin2_hash is null or pin2_hash ~ '^[a-f0-9]{64}$')
  ),
  constraint aviator_exposure_credentials_pairing check (
    (username_salt is null) = (username_hash is null) and
    (password_salt is null) = (password_hash is null) and
    (pin1_salt is null) = (pin1_hash is null) and
    (pin2_salt is null) = (pin2_hash is null)
  )
);

create table if not exists public.aviator_exposure_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  stage text not null check (stage in ('stage1','active')),
  source_hash text not null check (source_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists aviator_exposure_sessions_expiry_idx
  on public.aviator_exposure_sessions (expires_at);

create table if not exists public.aviator_exposure_attempts (
  source_hash text primary key check (source_hash ~ '^[a-f0-9]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.aviator_exposure_config enable row level security;
alter table public.aviator_exposure_sessions enable row level security;
alter table public.aviator_exposure_attempts enable row level security;

revoke all on table public.aviator_exposure_config from anon, authenticated;
revoke all on table public.aviator_exposure_sessions from anon, authenticated;
revoke all on table public.aviator_exposure_attempts from anon, authenticated;
grant all on table public.aviator_exposure_config to service_role;
grant all on table public.aviator_exposure_sessions to service_role;
grant all on table public.aviator_exposure_attempts to service_role;

create or replace function public.aviator_exposure_consume_attempt(p_source_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_attempts integer;
  v_window timestamptz;
  v_locked timestamptz;
begin
  if p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid source hash';
  end if;

  select failed_attempts, window_started_at, locked_until
    into v_attempts, v_window, v_locked
    from public.aviator_exposure_attempts
    where source_hash = p_source_hash
    for update;

  if not found then
    insert into public.aviator_exposure_attempts
      (source_hash, failed_attempts, window_started_at, updated_at)
    values (p_source_hash, 1, v_now, v_now)
    on conflict (source_hash) do nothing;

    select failed_attempts, window_started_at, locked_until
      into v_attempts, v_window, v_locked
      from public.aviator_exposure_attempts
      where source_hash = p_source_hash
      for update;
  else
    if v_locked is not null and v_locked > v_now then
      return jsonb_build_object('allowed', false, 'locked_until', v_locked);
    end if;

    if v_window < v_now - interval '15 minutes' then
      v_attempts := 0;
      v_window := v_now;
      v_locked := null;
    end if;

    v_attempts := v_attempts + 1;
    if v_attempts > 10 then
      v_locked := v_now + interval '15 minutes';
    else
      v_locked := null;
    end if;

    update public.aviator_exposure_attempts
      set failed_attempts = v_attempts,
          window_started_at = v_window,
          locked_until = v_locked,
          updated_at = v_now
      where source_hash = p_source_hash;
  end if;

  return jsonb_build_object(
    'allowed', coalesce(v_attempts, 1) <= 10 and (v_locked is null or v_locked <= v_now),
    'attempts', coalesce(v_attempts, 1),
    'locked_until', v_locked
  );
end;
$$;

revoke all on function public.aviator_exposure_consume_attempt(text) from public, anon, authenticated;
grant execute on function public.aviator_exposure_consume_attempt(text) to service_role;

comment on table public.aviator_exposure_config is 'Isolated configuration and salted credential verifiers for the Aviator secure multiplier exposure page. Service-role only.';
comment on table public.aviator_exposure_sessions is 'Short-lived hashed stage-one and 10-minute active grants for the isolated Aviator multiplier exposure page. Service-role only.';
comment on table public.aviator_exposure_attempts is 'Hashed-source attempt throttling for the isolated Aviator multiplier exposure page. Service-role only.';
