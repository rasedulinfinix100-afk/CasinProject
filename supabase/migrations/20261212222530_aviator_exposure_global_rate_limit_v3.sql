-- Atomic per-source and global attempt throttling for the isolated exposure feature.
drop function if exists public.aviator_exposure_consume_attempt(text);
create or replace function public.aviator_exposure_consume_attempt(p_source_hash text, p_max_attempts integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_now timestamptz:=clock_timestamp();v_attempts integer;v_window timestamptz;v_locked timestamptz;
begin
 if p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid source hash';end if;
 if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>10000 then raise exception 'invalid attempt limit';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_source_hash,0));
 select failed_attempts,window_started_at,locked_until into v_attempts,v_window,v_locked from public.aviator_exposure_attempts where source_hash=p_source_hash for update;
 if not found then
  insert into public.aviator_exposure_attempts(source_hash,failed_attempts,window_started_at,updated_at) values(p_source_hash,0,v_now,v_now) on conflict(source_hash) do nothing;
  select failed_attempts,window_started_at,locked_until into v_attempts,v_window,v_locked from public.aviator_exposure_attempts where source_hash=p_source_hash for update;
 end if;
 if v_locked is not null and v_locked>v_now then return jsonb_build_object('allowed',false,'locked_until',v_locked);end if;
 if v_window<v_now-interval '15 minutes' then v_attempts:=0;v_window:=v_now;v_locked:=null;end if;
 v_attempts:=v_attempts+1;
 if v_attempts>p_max_attempts then v_locked:=v_now+interval '15 minutes';else v_locked:=null;end if;
 update public.aviator_exposure_attempts set failed_attempts=v_attempts,window_started_at=v_window,locked_until=v_locked,updated_at=v_now where source_hash=p_source_hash;
 return jsonb_build_object('allowed',v_attempts<=p_max_attempts and (v_locked is null or v_locked<=v_now),'attempts',v_attempts,'locked_until',v_locked);
end $$;
revoke all on function public.aviator_exposure_consume_attempt(text,integer) from public,anon,authenticated;
grant execute on function public.aviator_exposure_consume_attempt(text,integer) to service_role;
