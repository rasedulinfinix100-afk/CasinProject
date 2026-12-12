CREATE OR REPLACE FUNCTION public.aviator_admin_config_update(p_admin_id uuid, p_settings jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_game public.bridge_games%rowtype; v_old jsonb; v_new jsonb; v_audit jsonb;
  v_min_bet numeric; v_max_bet numeric; v_min_crash numeric; v_max_win numeric; v_revision integer;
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
     or jsonb_typeof(p_settings->'maximum_win_bdt')<>'number'
     or not (p_settings ? 'min_crash_multiplier')
     or jsonb_typeof(p_settings->'min_crash_multiplier') not in ('number','null') then
    raise exception 'Invalid Aviator setting types' using errcode='22023';
  end if;
  v_min_bet := (p_settings->>'min_bet_bdt')::numeric;
  v_max_bet := (p_settings->>'max_bet_bdt')::numeric;
  v_max_win := (p_settings->>'maximum_win_bdt')::numeric;
  v_min_crash := case when jsonb_typeof(p_settings->'min_crash_multiplier')='null' then null else (p_settings->>'min_crash_multiplier')::numeric end;
  if v_min_bet<1 or v_min_bet>25000 or v_min_bet<>round(v_min_bet,2)
     or v_max_bet<v_min_bet or v_max_bet>25000 or v_max_bet<>round(v_max_bet,2)
     or v_max_win<v_max_bet or v_max_win>100000000 or v_max_win<>round(v_max_win,2)
     or (v_min_crash is not null and (v_min_crash<1.01 or v_min_crash>999.99 or v_min_crash<>round(v_min_crash,2))) then
    raise exception 'Aviator setting is outside the permitted range' using errcode='22023';
  end if;
  select * into v_game from public.bridge_games where game_key='aviator' for update;
  if not found then raise exception 'Aviator game registration not found' using errcode='P0002'; end if;
  v_old := coalesce(v_game.config->'aviator',jsonb_build_object(
    'game_enabled',false,'maintenance_mode',false,'emergency_stop',false,
    'min_bet_bdt',1,'max_bet_bdt',25000,'maximum_win_bdt',100000,'min_crash_multiplier',null,'revision',0
  ));
  v_revision := coalesce((v_old->>'revision')::integer,0)+1;
  v_new := jsonb_build_object(
    'game_enabled',(p_settings->>'game_enabled')::boolean,
    'maintenance_mode',(p_settings->>'maintenance_mode')::boolean,
    'emergency_stop',(p_settings->>'emergency_stop')::boolean,
    'min_bet_bdt',v_min_bet,'max_bet_bdt',v_max_bet,'maximum_win_bdt',v_max_win,
    'min_crash_multiplier',v_min_crash,'revision',v_revision,'updated_at',v_now
  );
  v_audit := coalesce(v_game.config->'aviator_admin_audit','[]'::jsonb)
    || jsonb_build_array(jsonb_build_object('actor_id',p_admin_id,'action','configuration_updated',
      'reason',trim(p_reason),'before',v_old,'after',v_new,'created_at',v_now));
  if jsonb_array_length(v_audit)>100 then
    select coalesce(jsonb_agg(entry order by ordinality),'[]'::jsonb) into v_audit
    from jsonb_array_elements(v_audit) with ordinality as entries(entry,ordinality)
    where ordinality>jsonb_array_length(v_audit)-100;
  end if;
  update public.bridge_games
  set config=jsonb_set(jsonb_set(coalesce(config,'{}'::jsonb),'{aviator}',v_new,true),'{aviator_admin_audit}',v_audit,true),
      updated_at=v_now where id=v_game.id;
  return jsonb_build_object('settings',v_new,'audit_entries_retained',jsonb_array_length(v_audit));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aviator_cashout_bet_v2(p_bet_id uuid, p_player_user_id uuid, p_server_received_at timestamp with time zone)
 RETURNS aviator_bets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_round_id uuid; v_round public.aviator_rounds%rowtype; v_bet public.aviator_bets%rowtype;
  v_crash_at timestamptz; v_multiplier numeric; v_cap numeric; v_cap_at timestamptz;
  v_max_win numeric; v_payout numeric; v_cashout_at timestamptz;
begin
  if p_server_received_at is null or p_server_received_at>clock_timestamp()+interval '2 seconds' then
    raise exception 'INVALID_SERVER_RECEIVED_AT' using errcode='22023';
  end if;
  select round_id into v_round_id from public.aviator_bets where id=p_bet_id and player_user_id=p_player_user_id;
  if not found then raise exception 'BET_NOT_FOUND' using errcode='P0002'; end if;
  select * into v_round from public.aviator_rounds where id=v_round_id for update;
  if not found or v_round.started_at is null then raise exception 'ROUND_NOT_STARTED' using errcode='55000'; end if;
  v_crash_at:=v_round.started_at+make_interval(secs=>ln(v_round.crash_multiplier::double precision)/0.085);
  if p_server_received_at<v_round.started_at or p_server_received_at>=v_crash_at then
    raise exception 'ROUND_ALREADY_CRASHED' using errcode='55000';
  end if;
  select * into v_bet from public.aviator_bets where id=p_bet_id and player_user_id=p_player_user_id for update;
  if not found then raise exception 'BET_NOT_FOUND' using errcode='P0002'; end if;
  if v_bet.status='cashed_out' then return v_bet; end if;
  if v_bet.status='lost' then
    if v_bet.settlement_operation_id is null then raise exception 'BET_LOSS_SETTLEMENT_NOT_FINAL' using errcode='55000'; end if;
  elsif v_bet.status<>'active' then raise exception 'BET_NOT_ACTIVE' using errcode='55000';
  end if;
  v_max_win:=coalesce((v_round.config_snapshot->>'maximum_win_bdt')::numeric,100000);
  v_cap:=floor(v_max_win/v_bet.stake_bdt*100)::numeric/100;
  if v_cap<1 then raise exception 'INVALID_ROUND_MAXIMUM_WIN' using errcode='55000'; end if;
  v_cap_at:=v_round.started_at+make_interval(secs=>ln(v_cap::double precision)/0.085);
  v_multiplier:=floor(exp(0.085*extract(epoch from (p_server_received_at-v_round.started_at)))*100)::numeric/100;
  v_cashout_at:=p_server_received_at;
  if p_server_received_at>=v_cap_at or v_multiplier>=v_cap then
    v_multiplier:=v_cap; v_cashout_at:=v_cap_at;
  end if;
  if v_multiplier<1 or v_multiplier>=v_round.crash_multiplier then raise exception 'ROUND_ALREADY_CRASHED' using errcode='55000'; end if;
  v_payout:=least(v_max_win,floor(v_bet.stake_bdt*v_multiplier*100)::numeric/100);
  update public.aviator_bets set cashout_multiplier=v_multiplier,payout_bdt=v_payout,status='cashed_out',
    cashed_out_at=v_cashout_at,settlement_operation_id=null,settled_at=null,settlement_claimed_at=null
  where id=p_bet_id returning * into v_bet;
  return v_bet;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aviator_create_round(p_server_seed text, p_server_seed_hash text, p_client_seed text, p_nonce bigint, p_base_crash_multiplier numeric, p_crash_multiplier numeric, p_betting_seconds integer DEFAULT 8)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_game public.bridge_games%rowtype; v_settings jsonb; v_threshold numeric; v_max_win numeric;
  v_round public.aviator_rounds%rowtype; v_now timestamptz:=clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtext('aviator-round-engine-v1'));
  select * into v_round from public.aviator_rounds where phase in ('waiting','flying') order by round_no desc limit 1;
  if found then return to_jsonb(v_round); end if;
  select * into v_round from public.aviator_rounds where phase='crashed' order by round_no desc limit 1;
  if found and v_round.crashed_at>v_now-interval '1500 milliseconds' then return to_jsonb(v_round); end if;
  select * into v_game from public.bridge_games where game_key='aviator' for update;
  if not found then raise exception 'Aviator registration missing' using errcode='P0002'; end if;
  v_settings:=coalesce(v_game.config->'aviator','{}'::jsonb);
  if coalesce((v_settings->>'game_enabled')::boolean,false) is not true
     or coalesce((v_settings->>'maintenance_mode')::boolean,false)
     or coalesce((v_settings->>'emergency_stop')::boolean,false) then
    raise exception 'Aviator game is disabled or paused' using errcode='55000';
  end if;
  v_threshold:=case when v_settings->>'min_crash_multiplier' is null then null else (v_settings->>'min_crash_multiplier')::numeric end;
  v_max_win:=coalesce((v_settings->>'maximum_win_bdt')::numeric,100000);
  if p_server_seed !~ '^[a-f0-9]{64}$' or p_server_seed_hash !~ '^[a-f0-9]{64}$'
     or p_client_seed !~ '^[a-f0-9]{32}$' or p_nonce<0 or p_nonce>4294967295
     or p_base_crash_multiplier<1 or p_base_crash_multiplier>1000
     or p_crash_multiplier<p_base_crash_multiplier or p_crash_multiplier>1000
     or p_betting_seconds<3 or p_betting_seconds>30
     or (v_threshold is not null and p_crash_multiplier<=v_threshold) then
    raise exception 'Invalid Aviator round parameters' using errcode='22023';
  end if;
  insert into public.aviator_rounds(
    phase,betting_closes_at,server_seed,server_seed_hash,client_seed,nonce,
    base_crash_multiplier,crash_multiplier,config_snapshot
  ) values (
    'waiting',v_now+make_interval(secs=>p_betting_seconds),p_server_seed,p_server_seed_hash,
    p_client_seed,p_nonce,p_base_crash_multiplier,p_crash_multiplier,
    jsonb_build_object('min_crash_multiplier',v_threshold,
      'min_bet_bdt',coalesce((v_settings->>'min_bet_bdt')::numeric,1),
      'max_bet_bdt',coalesce((v_settings->>'max_bet_bdt')::numeric,25000),
      'maximum_win_bdt',v_max_win,
      'rule_disclosure',case when v_threshold is null then 'normal_server_generated_distribution' else 'disclosed_no_crash_through_threshold' end)
  ) returning * into v_round;
  delete from public.aviator_rounds where id in (select id from public.aviator_rounds order by round_no desc offset 5000);
  return to_jsonb(v_round);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aviator_process_auto_cashouts(p_round_id uuid)
 RETURNS SETOF aviator_bets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_round public.aviator_rounds%rowtype; v_now timestamptz:=clock_timestamp();
begin
  select * into v_round from public.aviator_rounds where id=p_round_id for update;
  if not found or v_round.started_at is null or v_round.phase not in ('flying','crashed') then return; end if;
  return query
  with candidates as (
    select b.id,b.stake_bdt,
      floor(coalesce((v_round.config_snapshot->>'maximum_win_bdt')::numeric,100000)/b.stake_bdt*100)::numeric/100 as cap_target,
      b.auto_cashout_multiplier
    from public.aviator_bets b
    where b.round_id=p_round_id and b.status='active'
    for update
  ), due as (
    select c.id,
      least(coalesce(c.auto_cashout_multiplier,999999999::numeric),c.cap_target) as target,
      least(coalesce((v_round.config_snapshot->>'maximum_win_bdt')::numeric,100000),
        floor(c.stake_bdt*least(coalesce(c.auto_cashout_multiplier,999999999::numeric),c.cap_target)*100)::numeric/100) as payout
    from candidates c
    where least(coalesce(c.auto_cashout_multiplier,999999999::numeric),c.cap_target)<v_round.crash_multiplier
      and v_round.started_at+make_interval(secs=>ln(least(coalesce(c.auto_cashout_multiplier,999999999::numeric),c.cap_target)::double precision)/0.085)<=v_now
  )
  update public.aviator_bets b
     set cashout_multiplier=due.target,payout_bdt=due.payout,status='cashed_out',
         cashed_out_at=v_round.started_at+make_interval(secs=>ln(due.target::double precision)/0.085),
         settlement_claimed_at=null,settlement_operation_id=null,settled_at=null
    from due where b.id=due.id
  returning b.*;
end;
$function$
;

revoke all on function public.aviator_admin_config_update(uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) from public,anon,authenticated;
revoke all on function public.aviator_process_auto_cashouts(uuid) from public,anon,authenticated;
revoke all on function public.aviator_cashout_bet_v2(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.aviator_admin_config_update(uuid,jsonb,text) to service_role;
grant execute on function public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) to service_role;
grant execute on function public.aviator_process_auto_cashouts(uuid) to service_role;
grant execute on function public.aviator_cashout_bet_v2(uuid,uuid,timestamptz) to service_role;
