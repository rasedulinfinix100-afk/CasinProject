-- CasinProject: password-only mobile authentication using internal email identities.
-- Backup of the previous profile migration is stored in supabase/backups/.
-- Does not modify wallet, deposits, withdrawals, ledger, or Gaming project.

begin;

alter table public.profiles
  add constraint profiles_phone_format
  check (phone ~ '^\+8801[3-9][0-9]{8}$');

create or replace function private.handle_new_casinproject_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  phone_value text;
  candidate_game_id text;
  attempt integer := 0;
  inserted_game_id text;
begin
  phone_value := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.phone), '')
  );

  if phone_value is null or phone_value !~ '^\+8801[3-9][0-9]{8}$' then
    raise exception 'A valid verified-format Bangladesh mobile number is required';
  end if;

  loop
    candidate_game_id := 'GiD' || lpad(floor(random() * 1000000000)::bigint::text, 9, '0');
    insert into public.profiles (id, phone, game_id)
    values (new.id, phone_value, candidate_game_id)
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

commit;
