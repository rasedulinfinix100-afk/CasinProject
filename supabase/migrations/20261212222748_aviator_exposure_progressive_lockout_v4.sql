alter table public.aviator_exposure_attempts
 add column if not exists lockout_level smallint not null default 0 check (lockout_level between 0 and 8);
create or replace function public.aviator_exposure_consume_attempt(p_source_hash text,p_max_attempts integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_now timestamptz:=clock_timestamp();v_attempts integer;v_window timestamptz;v_locked timestamptz;v_level smallint;v_lock_minutes integer;
begin
 if p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid source hash';end if;
 if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>10000 then raise exception 'invalid attempt limit';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_source_hash,0));
 select failed_attempts,window_started_at,locked_until,lockout_level into v_attempts,v_window,v_locked,v_level from public.aviator_exposure_attempts where source_hash=p_source_hash for update;
 if not found then
  insert into public.aviator_exposure_attempts(source_hash,failed_attempts,window_started_at,updated_at,lockout_level) values(p_source_hash,0,v_now,v_now,0) on conflict(source_hash) do nothing;
  select failed_attempts,window_started_at,locked_until,lockout_level into v_attempts,v_window,v_locked,v_level from public.aviator_exposure_attempts where source_hash=p_source_hash for update;
 end if;
 if v_locked is not null and v_locked>v_now then return jsonb_build_object('allowed',false,'locked_until',v_locked,'lockout_level',v_level);end if;
 if v_window<v_now-interval '15 minutes' then v_attempts:=0;v_window:=v_now;v_locked:=null;end if;
 v_attempts:=v_attempts+1;
 if v_attempts>p_max_attempts then v_level:=least(coalesce(v_level,0)+1,8);v_lock_minutes:=least((15*power(2,v_level-1))::integer,1440);v_locked:=v_now+make_interval(mins=>v_lock_minutes);else v_locked:=null;end if;
 update public.aviator_exposure_attempts set failed_attempts=v_attempts,window_started_at=v_window,locked_until=v_locked,lockout_level=v_level,updated_at=v_now where source_hash=p_source_hash;
 return jsonb_build_object('allowed',v_attempts<=p_max_attempts and (v_locked is null or v_locked<=v_now),'attempts',v_attempts,'locked_until',v_locked,'lockout_level',v_level);
end $$;
revoke all on function public.aviator_exposure_consume_attempt(text,integer) from public,anon,authenticated;
grant execute on function public.aviator_exposure_consume_attempt(text,integer) to service_role;
