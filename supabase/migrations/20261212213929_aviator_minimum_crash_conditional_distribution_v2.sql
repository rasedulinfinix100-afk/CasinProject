CREATE OR REPLACE FUNCTION public.aviator_create_round(
  p_server_seed text, p_server_seed_hash text, p_client_seed text, p_nonce bigint,
  p_base_crash_multiplier numeric, p_crash_multiplier numeric, p_betting_seconds integer DEFAULT 8
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_game public.bridge_games%rowtype;
  v_settings jsonb;
  v_threshold numeric;
  v_max_win numeric;
  v_round public.aviator_rounds%rowtype;
  v_now timestamptz := clock_timestamp();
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
  v_max_win := coalesce((v_settings->>'maximum_win_bdt')::numeric,100000);
  if p_server_seed !~ '^[a-f0-9]{64}$' or p_server_seed_hash !~ '^[a-f0-9]{64}$'
     or p_client_seed !~ '^[a-f0-9]{32}$' or p_nonce<0 or p_nonce>4294967295
     or p_base_crash_multiplier<1 or p_base_crash_multiplier>1000
     or p_crash_multiplier<>p_base_crash_multiplier or p_crash_multiplier>1000
     or p_betting_seconds<3 or p_betting_seconds>30
     or (v_threshold is not null and p_crash_multiplier<v_threshold+0.01) then
    raise exception 'Invalid Aviator round parameters' using errcode='22023';
  end if;
  insert into public.aviator_rounds(
    phase,betting_closes_at,server_seed,server_seed_hash,client_seed,nonce,
    base_crash_multiplier,crash_multiplier,config_snapshot,proof_algorithm
  ) values (
    'waiting',v_now+make_interval(secs=>p_betting_seconds),p_server_seed,p_server_seed_hash,
    p_client_seed,p_nonce,p_base_crash_multiplier,p_crash_multiplier,
    jsonb_build_object(
      'min_crash_multiplier',v_threshold,
      'min_bet_bdt',coalesce((v_settings->>'min_bet_bdt')::numeric,1),
      'max_bet_bdt',coalesce((v_settings->>'max_bet_bdt')::numeric,25000),
      'maximum_win_bdt',v_max_win,
      'rule_disclosure',case when v_threshold is null then 'normal_server_generated_distribution'
        else 'conditional_distribution_no_crash_through_threshold' end
    ),
    case when v_threshold is null then 'aviator-hmac-sha256-v1' else 'aviator-hmac-sha256-min-v2' end
  ) returning * into v_round;
  delete from public.aviator_rounds where id in (select id from public.aviator_rounds order by round_no desc offset 5000);
  return to_jsonb(v_round);
end;
$function$;

REVOKE ALL ON FUNCTION public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aviator_create_round(text,text,text,bigint,numeric,numeric,integer) TO service_role;
