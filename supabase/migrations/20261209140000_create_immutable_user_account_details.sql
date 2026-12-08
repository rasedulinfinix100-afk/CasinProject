-- CasinProject: immutable user-submitted account details.
-- Project: fvoufgrczbtjryguyekk
-- Review before execution. Existing public.profiles and auth flows are not modified.
-- End users may SELECT their own row and INSERT once; no UPDATE or DELETE policy is provided.
-- Admin corrections are performed through a trusted admin/service-role workflow only.

begin;

create table if not exists public.user_account_details (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  phone text not null,
  email text not null check (char_length(trim(email)) between 3 and 254),
  full_address text not null check (char_length(trim(full_address)) between 5 and 500),
  birth_date date not null,
  submitted_at timestamptz not null default now(),
  constraint user_account_details_birth_date_not_future check (birth_date <= current_date)
);

alter table public.user_account_details enable row level security;
revoke all on table public.user_account_details from anon, authenticated;
grant select, insert on table public.user_account_details to authenticated;

drop policy if exists "Users can read own account details" on public.user_account_details;
create policy "Users can read own account details"
  on public.user_account_details
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can submit account details once" on public.user_account_details;
create policy "Users can submit account details once"
  on public.user_account_details
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Populate the phone number from the canonical profile row, never from browser input.
create or replace function private.set_account_details_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  canonical_phone text;
begin
  if (select auth.uid()) is distinct from new.user_id then
    raise exception 'Not authorized to submit these account details';
  end if;

  select p.phone into canonical_phone
  from public.profiles as p
  where p.id = new.user_id;

  if canonical_phone is null then
    raise exception 'Account phone number is unavailable';
  end if;

  new.phone := canonical_phone;
  return new;
end;
$$;

revoke all on function private.set_account_details_phone() from public, anon, authenticated;

drop trigger if exists set_account_details_phone_before_insert on public.user_account_details;
create trigger set_account_details_phone_before_insert
  before insert on public.user_account_details
  for each row execute function private.set_account_details_phone();

commit;
