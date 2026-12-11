-- Enforce that the configured multiplier itself is never a crash point.
-- A configured 20.00x means the server outcome must be at least 20.01x.
create or replace function public.aviator_create_round(
  p_server_seed text,p_server_seed_hash text,p_client_seed text,p_nonce bigint,
  p_base_crash_multiplier numeric,p_crash_multiplier numeric,p_betting_seconds integer default 8
)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_game public.bridge_games%rowtype; v_settings jsonb; v_threshold numeric;
  v_round public.aviator_rounds%rowtype; v_now timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtext('aviator-round-engine-v1'));
  select * into v_round from public.aviator_rounds where phase in ('waiting','flying') order by round_no desc limit 1;
  if found then return to_jsonb(v_round); end if;
  select * into v_round from public.aviator_rounds where phase='crashed' order by round_no desc limit 1;
  if found and v_round.crashed_at > v_now - interval '1500 milliseconds' then return to_jsonb(v_round); end if;
  select * into v_game from public.bridge_games where game_key='aviator' for update;
  if not found then raise exception 'Aviator registration missing' using errcode='P0002'; end if;
  v_settings := coalesce(v_game.config->'aviator','{}'::jsonb);
  if coalesce((v_settings->>'game_enabled')::boolean,false) is not true
     or coalesce((v_settings->>'maintenance_mode')::boolean,false)
     or coalesce((v_settings->>'emergency_stop')::boolean,false) then
    raise exception 'Aviator game is disabled or paused' using errcode='55000';
  end if;
  v_threshold := case when v_settings->>'min_crash_multiplier' is null then null else (v_settings->>'min_crash_multiplier')::numeric end;
  if p_server_seed !~ '^[a-f0-9]{64}$' or p_server_seed_hash !~ '^[a-f0-9]{64}$'
     or p_client_seed !~ '^[a-f0-9]{32}$' or p_nonce < 0 or p_nonce > 4294967295
     or p_base_crash_multiplier < 1 or p_base_crash_multiplier > 1000
     or p_crash_multiplier < p_base_crash_multiplier or p_crash_multiplier > 1000
     or p_betting_seconds < 3 or p_betting_seconds > 30
     or (v_threshold is not null and p_crash_multiplier <= v_threshold) then
    raise exception 'Invalid Aviator round parameters' using errcode='22023';
  end if;
  insert into public.aviator_rounds(
    phase,betting_closes_at,server_seed,server_seed_hash,client_seed,nonce,
    base_crash_multiplier,crash_multiplier,config_snapshot
  ) values (
    'waiting',v_now + make_interval(secs=>p_betting_seconds),p_server_seed,p_server_seed_hash,
    p_client_seed,p_nonce,p_base_crash_multiplier,p_crash_multiplier,
    jsonb_build_object(
      'min_crash_multiplier',v_threshold,
      'min_bet_bdt',coalesce((v_settings->>'min_bet_bdt')::numeric,1),
      'max_bet_bdt',coalesce((v_settings->>'max_bet_bdt')::numeric,25000),
      'rule_disclosure',case when v_threshold is null then 'normal_server_generated_distribution' else 'disclosed_no_crash_through_threshold' end
    )
  ) returning * into v_round;
  delete from public.aviator_rounds where id in (select id from public.aviator_rounds order by round_no desc offset 5000);
  return to_jsonb(v_round);
end;
$$;
revoke all on function public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) from public,anon,authenticated;
grant execute on function public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) to service_role;

create or replace function public.aviator_admin_config_update(
  p_admin_id uuid,p_settings jsonb,p_reason text
)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_game public.bridge_games%rowtype; v_old jsonb; v_new jsonb; v_audit jsonb;
  v_min_bet numeric; v_max_bet numeric; v_min_crash numeric; v_revision integer;
  v_now timestamptz := now();
begin
  if p_admin_id is null or jsonb_typeof(p_settings)<>'object'
     or p_reason is null or char_length(trim(p_reason))<5 or char_length(trim(p_reason))>500 then
    raise exception 'Invalid Admin configuration request' using errcode='22023';
  end if;
  if jsonb_typeof(p_settings->'game_enabled')<>'boolean'
     or jsonb_typeof(p_settings->'maintenance_mode')<>'boolean'
     or jsonb_typeof(p_settings->'emergency_stop')<>'boolean'
     or jsonb_typeof(p_settings->'min_bet_bdt')<>'number'
     or jsonb_typeof(p_settings->'max_bet_bdt')<>'number'
     or not (p_settings ? 'min_crash_multiplier')
     or jsonb_typeof(p_settings->'min_crash_multiplier') not in ('number','null') then
    raise exception 'Invalid Aviator setting types' using errcode='22023';
  end if;
  v_min_bet := (p_settings->>'min_bet_bdt')::numeric;
  v_max_bet := (p_settings->>'max_bet_bdt')::numeric;
  v_min_crash := case when jsonb_typeof(p_settings->'min_crash_multiplier')='null'
                      then null else (p_settings->>'min_crash_multiplier')::numeric end;
  if v_min_bet<1 or v_min_bet>25000 or v_min_bet<>round(v_min_bet,2)
     or v_max_bet<v_min_bet or v_max_bet>25000 or v_max_bet<>round(v_max_bet,2)
     or (v_min_crash is not null and (v_min_crash<1.01 or v_min_crash>999.99 or v_min_crash<>round(v_min_crash,2))) then
    raise exception 'Aviator setting is outside the permitted range' using errcode='22023';
  end if;
  select * into v_game from public.bridge_games where game_key='aviator' for update;
  if not found then raise exception 'Aviator game registration not found' using errcode='P0002'; end if;
  v_old := coalesce(v_game.config->'aviator',jsonb_build_object(
    'game_enabled',false,'maintenance_mode',false,'emergency_stop',false,
    'min_bet_bdt',1,'max_bet_bdt',25000,'min_crash_multiplier',null,'revision',0
  ));
  v_revision := coalesce((v_old->>'revision')::integer,0)+1;
  v_new := jsonb_build_object(
    'game_enabled',(p_settings->>'game_enabled')::boolean,
    'maintenance_mode',(p_settings->>'maintenance_mode')::boolean,
    'emergency_stop',(p_settings->>'emergency_stop')::boolean,
    'min_bet_bdt',v_min_bet,'max_bet_bdt',v_max_bet,
    'min_crash_multiplier',v_min_crash,'revision',v_revision,'updated_at',v_now
  );
  v_audit := coalesce(v_game.config->'aviator_admin_audit','[]'::jsonb)
    || jsonb_build_array(jsonb_build_object(
      'actor_id',p_admin_id,'action','configuration_updated','reason',trim(p_reason),
      'before',v_old,'after',v_new,'created_at',v_now
    ));
  if jsonb_array_length(v_audit)>100 then
    select coalesce(jsonb_agg(entry order by ordinality),'[]'::jsonb) into v_audit
    from jsonb_array_elements(v_audit) with ordinality as entries(entry,ordinality)
    where ordinality>jsonb_array_length(v_audit)-100;
  end if;
  update public.bridge_games
  set config=jsonb_set(jsonb_set(coalesce(config,'{}'::jsonb),'{aviator}',v_new,true),'{aviator_admin_audit}',v_audit,true),
      updated_at=v_now
  where id=v_game.id;
  return jsonb_build_object('settings',v_new,'audit_entries_retained',jsonb_array_length(v_audit));
end;
$$;
revoke all on function public.aviator_admin_config_update(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.aviator_admin_config_update(uuid,jsonb,text) to service_role;
