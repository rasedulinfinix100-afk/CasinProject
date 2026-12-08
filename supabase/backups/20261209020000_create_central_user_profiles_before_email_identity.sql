-- CasinProject Phase 02: Central User System
-- Project: fvoufgrczbtjryguyekk
-- Reviewed backup: supabase/migrations/20261209020000_create_central_user_profiles.sql
-- Creates private Game ID generation and an owner-readable public profile.
-- Does not alter wallet, deposits, withdrawals, or any other financial system.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text not null unique,
  game_id text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_game_id_format check (game_id ~ '^GiD[0-9]{9}$')
);

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create or replace function private.handle_new_casinproject_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_game_id text;
  attempt integer := 0;
  inserted_game_id text;
begin
  if new.phone is null or length(trim(new.phone)) = 0 then
    raise exception 'A phone number is required to create a CasinProject profile';
  end if;

  loop
    candidate_game_id := 'GiD' || lpad(floor(random() * 1000000000)::bigint::text, 9, '0');
    insert into public.profiles (id, phone, game_id)
    values (new.id, new.phone, candidate_game_id)
    on conflict (game_id) do nothing
    returning game_id into inserted_game_id;

    exit when inserted_game_id is not null;
    attempt := attempt + 1;
    if attempt >= 25 then
      raise exception 'Unable to allocate a unique Game ID';
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function private.handle_new_casinproject_user() from public, anon, authenticated;

drop trigger if exists on_casinproject_auth_user_created on auth.users;
create trigger on_casinproject_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_casinproject_user();

commit;
