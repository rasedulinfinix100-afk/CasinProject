-- Read-only pre-change inventory for Admin User Dashboard implementation.
-- Central Supabase: fvoufgrczbtjryguyekk, captured 2026-12-09.
-- Source-level rollback reference only; NOT a full database backup.

-- Existing Main Admin identity was confirmed by matching the active main_admin rows
-- in both existing scoped role tables. No existing role rows are modified here.
-- Existing profile guard remains unchanged:
CREATE OR REPLACE FUNCTION private.enforce_profile_details_one_time()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is not null then
    if new.id is distinct from old.id or new.phone is distinct from old.phone
      or new.game_id is distinct from old.game_id or new.created_at is distinct from old.created_at then
      raise exception 'Core account identity fields cannot be changed by users';
    end if;
    if old.full_name is not null or old.email is not null
      or old.full_address is not null or old.birth_date is not null
      or old.submitted_at is not null then
      raise exception 'Personal details have already been submitted and are locked';
    end if;
    if new.full_name is null or new.email is null or new.full_address is null or new.birth_date is null then
      raise exception 'All personal detail fields are required';
    end if;
    new.submitted_at := now();
  end if;
  return new;
end;
$function$;
-- Existing scoped role tables, wallet tables, ledger and audit tables were inventoried
-- with information_schema/pg_catalog before this additive migration.
-- Existing profile RLS policies are self-only. No existing policy is changed.
-- Existing wallet_ledger is append-only and its UPDATE/DELETE trigger is unchanged.
