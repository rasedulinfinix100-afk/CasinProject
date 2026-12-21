create or replace function public.withdrawal_cron_control(p_admin_id uuid, p_enabled boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cron
as $$
declare
  v_active boolean;
begin
  if p_admin_id is null or not exists (
    select 1
    from public.withdrawal_admin_roles r
    where r.user_id = p_admin_id
      and r.is_active = true
      and r.role in ('main_admin', 'withdrawal_admin')
  ) then
    raise exception 'Withdrawal Admin permission required';
  end if;

  if p_enabled is not null then
    perform cron.alter_job(2, active => p_enabled);
  end if;

  select j.active into v_active
  from cron.job j
  where j.jobid = 2;

  if not found then
    raise exception 'Withdrawal cron job 2 was not found';
  end if;

  return jsonb_build_object('job_id', 2, 'active', v_active, 'schedule', '5 seconds');
end;
$$;

revoke all on function public.withdrawal_cron_control(uuid, boolean) from public, anon, authenticated;
grant execute on function public.withdrawal_cron_control(uuid, boolean) to service_role;
