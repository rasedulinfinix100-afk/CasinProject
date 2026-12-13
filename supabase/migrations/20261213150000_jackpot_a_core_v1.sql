
create table if not exists public.jackpot_a_spins (
  id uuid primary key default gen_random_uuid(),
  player_user_id uuid not null,
  client_request_id text not null check (char_length(client_request_id) between 8 and 128),
  stake_bdt numeric(14,2) not null check (stake_bdt > 0 and stake_bdt = round(stake_bdt,2)),
  base_bet_bdt numeric(14,2) not null check (base_bet_bdt > 0 and base_bet_bdt = round(base_bet_bdt,2)),
  config_snapshot jsonb not null check (jsonb_typeof(config_snapshot)='object'),
  segment_index smallint,
  prize_bdt numeric(14,2),
  payout_bdt numeric(14,2),
  status text not null default 'pending_debit'
    check (status in ('pending_debit','debited','settlement_pending','settled','failed')),
  server_seed text not null check (server_seed ~ '^[a-f0-9]{64}$'),
  server_seed_hash text not null check (server_seed_hash ~ '^[a-f0-9]{64}$'),
  nonce bigint not null default 0 check (nonce >= 0),
  debit_operation_id uuid,
  settlement_operation_id uuid,
  bridge_session_id uuid,
  bridge_session_token_ciphertext text,
  bridge_session_token_iv text,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (player_user_id, client_request_id)
);

create unique index if not exists jackpot_a_one_unresolved_spin_per_player
  on public.jackpot_a_spins(player_user_id)
  where status in ('pending_debit','debited','settlement_pending');

create index if not exists jackpot_a_spins_player_history_idx
  on public.jackpot_a_spins(player_user_id, created_at desc);

alter table public.jackpot_a_spins enable row level security;
revoke all on public.jackpot_a_spins from public, anon, authenticated;
grant all on public.jackpot_a_spins to service_role;

create or replace function public.jackpot_a_runtime_secrets()
returns jsonb
language sql
security definer
set search_path = public, vault
as $function$
  select jsonb_build_object(
    'game_api_key',(select decrypted_secret from vault.decrypted_secrets where name='jackpot_a_game_api_key_v1' limit 1),
    'session_encryption_key',(select decrypted_secret from vault.decrypted_secrets where name='jackpot_a_session_encryption_key_v1' limit 1)
  );
$function$;
revoke all on function public.jackpot_a_runtime_secrets() from public, anon, authenticated;
grant execute on function public.jackpot_a_runtime_secrets() to service_role;

create or replace function public.jackpot_a_admin_config_update(
  p_admin_id uuid,
  p_settings jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_game public.bridge_games%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_audit jsonb;
  v_segments jsonb;
  v_segment jsonb;
  v_sum integer := 0;
  v_zero_count integer := 0;
  v_prize_count integer := 0;
  v_expected numeric := 0;
  v_base numeric;
  v_min numeric;
  v_max numeric;
  v_max_payout numeric;
  v_max_prize numeric := 0;
  v_rtp numeric;
  v_revision integer;
  v_now timestamptz := clock_timestamp();
begin
  if p_admin_id is null or jsonb_typeof(p_settings)<>'object'
     or p_reason is null or char_length(trim(p_reason))<5 or char_length(trim(p_reason))>500 then
    raise exception 'Invalid Jackpot A Admin configuration request' using errcode='22023';
  end if;

  if jsonb_typeof(p_settings->'game_enabled')<>'boolean'
     or jsonb_typeof(p_settings->'maintenance_mode')<>'boolean'
     or jsonb_typeof(p_settings->'emergency_stop')<>'boolean'
     or jsonb_typeof(p_settings->'base_bet_bdt')<>'number'
     or jsonb_typeof(p_settings->'min_bet_bdt')<>'number'
     or jsonb_typeof(p_settings->'max_bet_bdt')<>'number'
     or jsonb_typeof(p_settings->'maximum_payout_bdt')<>'number'
     or jsonb_typeof(p_settings->'spin_duration_ms')<>'number'
     or jsonb_typeof(p_settings->'segments')<>'array'
     or jsonb_array_length(p_settings->'segments')<>17 then
    raise exception 'Invalid Jackpot A setting types or segment count' using errcode='22023';
  end if;

  v_base := (p_settings->>'base_bet_bdt')::numeric;
  v_min := (p_settings->>'min_bet_bdt')::numeric;
  v_max := (p_settings->>'max_bet_bdt')::numeric;
  v_max_payout := (p_settings->>'maximum_payout_bdt')::numeric;
  if v_base<=0 or v_base>100000 or v_base<>round(v_base,2)
     or v_min<0.01 or v_min>100000 or v_min<>round(v_min,2)
     or v_max<v_min or v_max>100000 or v_max<>round(v_max,2)
     or v_max_payout<v_min or v_max_payout>100000000 or v_max_payout<>round(v_max_payout,2)
     or (p_settings->>'spin_duration_ms')::integer not between 4000 and 15000 then
    raise exception 'Jackpot A limits are outside the permitted range' using errcode='22023';
  end if;

  v_segments := p_settings->'segments';
  for v_segment in select value from jsonb_array_elements(v_segments)
  loop
    if jsonb_typeof(v_segment->'index')<>'number'
       or jsonb_typeof(v_segment->'prize_bdt')<>'number'
       or jsonb_typeof(v_segment->'probability_bps')<>'number' then
      raise exception 'Invalid segment configuration' using errcode='22023';
    end if;
    if (v_segment->>'index')::integer not between 0 and 16
       or (v_segment->>'probability_bps')::integer<0
       or (v_segment->>'probability_bps')::integer>10000
       or (v_segment->>'prize_bdt')::numeric<0
       or (v_segment->>'prize_bdt')::numeric<>round((v_segment->>'prize_bdt')::numeric,2) then
      raise exception 'Invalid segment value' using errcode='22023';
    end if;
    v_sum := v_sum + (v_segment->>'probability_bps')::integer;
    if (v_segment->>'prize_bdt')::numeric=0 then v_zero_count:=v_zero_count+1;
    else v_prize_count:=v_prize_count+1; end if;
    v_expected := v_expected +
      ((v_segment->>'prize_bdt')::numeric * (v_segment->>'probability_bps')::integer / 10000);
    v_max_prize := greatest(v_max_prize,(v_segment->>'prize_bdt')::numeric);
  end loop;

  if v_sum<>10000 or v_zero_count<>6 or v_prize_count<>11 then
    raise exception 'Odds must total 10000 basis points with exactly six zero and eleven prize segments' using errcode='22023';
  end if;
  if v_expected > v_base * 0.95 then
    raise exception 'Published odds exceed the 95 percent RTP ceiling' using errcode='22023';
  end if;
  v_rtp := round((v_expected / v_base) * 100,4);
  if v_max>0 and (v_max * v_max_prize / v_base)>v_max_payout then
    raise exception 'Maximum bet would exceed the configured maximum payout' using errcode='22023';
  end if;

  select * into v_game from public.bridge_games where game_key='jackpot_a' for update;
  if not found then raise exception 'Jackpot A registration not found' using errcode='P0002'; end if;
  if (p_settings->>'game_enabled')::boolean and v_game.status<>'active' then
    raise exception 'Game registration must be active before Game ON' using errcode='22023';
  end if;

  v_old := coalesce(v_game.config->'jackpot_a','{}'::jsonb);
  v_revision := coalesce((v_old->>'revision')::integer,0)+1;
  v_new := jsonb_build_object(
    'game_enabled',(p_settings->>'game_enabled')::boolean,
    'maintenance_mode',(p_settings->>'maintenance_mode')::boolean,
    'emergency_stop',(p_settings->>'emergency_stop')::boolean,
    'base_bet_bdt',v_base,
    'min_bet_bdt',v_min,
    'max_bet_bdt',v_max,
    'maximum_payout_bdt',v_max_payout,
    'spin_duration_ms',(p_settings->>'spin_duration_ms')::integer,
    'segments',v_segments,
    'rtp_percent',v_rtp,
    'house_edge_percent',round(100-v_rtp,4),
    'revision',v_revision,
    'updated_at',v_now
  );

  v_audit := coalesce(v_game.config->'jackpot_a_admin_audit','[]'::jsonb)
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
  set config=jsonb_set(
        jsonb_set(coalesce(config,'{}'::jsonb),'{jackpot_a}',v_new,true),
        '{jackpot_a_admin_audit}',v_audit,true
      ),
      updated_at=v_now
  where id=v_game.id;

  return jsonb_build_object('settings',v_new,'audit_entries_retained',jsonb_array_length(v_audit));
end;
$function$;
revoke all on function public.jackpot_a_admin_config_update(uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.jackpot_a_admin_config_update(uuid,jsonb,text) to service_role;
