-- Correct CasinProject account details storage: extend public.profiles.
-- The previously created public.user_account_details table was verified empty (0 rows).
-- Move the feature to public.profiles and remove the unused empty table.
begin;

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists email text,
  add column if not exists full_address text,
  add column if not exists birth_date date,
  add column if not exists submitted_at timestamptz;

alter table public.profiles
  add constraint profiles_full_name_length check (full_name is null or char_length(trim(full_name)) between 2 and 120),
  add constraint profiles_email_length check (email is null or char_length(trim(email)) between 3 and 254),
  add constraint profiles_full_address_length check (full_address is null or char_length(trim(full_address)) between 5 and 500),
  add constraint profiles_birth_date_not_future check (birth_date is null or birth_date <= current_date),
  add constraint profiles_details_all_or_none check (
    (full_name is null and email is null and full_address is null and birth_date is null and submitted_at is null)
    or
    (full_name is not null and email is not null and full_address is not null and birth_date is not null and submitted_at is not null)
  );

revoke update on table public.profiles from authenticated;
grant update (full_name, email, full_address, birth_date) on table public.profiles to authenticated;

drop policy if exists "Users can submit own profile details once" on public.profiles;
create policy "Users can submit own profile details once"
  on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function private.enforce_profile_details_one_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    if (new.id is distinct from old.id
      or new.phone is distinct from old.phone
      or new.game_id is distinct from old.game_id
      or new.created_at is distinct from old.created_at) then
      raise exception 'Core account identity fields cannot be changed by users';
    end if;

    if old.full_name is not null or old.email is not null
      or old.full_address is not null or old.birth_date is not null
      or old.submitted_at is not null then
      raise exception 'Personal details have already been submitted and are locked';
    end if;

    if new.full_name is null or new.email is null
      or new.full_address is null or new.birth_date is null then
      raise exception 'All personal detail fields are required';
    end if;

    new.submitted_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_profile_details_one_time() from public, anon, authenticated;
drop trigger if exists enforce_profile_details_one_time_before_update on public.profiles;
create trigger enforce_profile_details_one_time_before_update
  before update on public.profiles
  for each row execute function private.enforce_profile_details_one_time();

-- This table was newly created for this feature and verified to contain zero rows.
drop table if exists public.user_account_details;

commit;