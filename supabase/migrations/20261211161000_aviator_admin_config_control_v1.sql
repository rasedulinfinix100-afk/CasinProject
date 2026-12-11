create or replace function public.aviator_admin_config_update(
  p_admin_id uuid,
  p_settings jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game public.bridge_games%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_audit jsonb;
  v_min_bet numeric;
  v_max_bet numeric;
  v_min_crash numeric;
  v_revision integer;
  v_now timestamptz := now();
begin
  if p_admin_id is null
     or jsonb_typeof(p_settings) <> 'object'
     or p_reason is null
     or char_length(trim(p_reason)) < 5
     or char_length(trim(p_reason)) > 500 then
    raise exception 'Invalid Admin configuration request' using errcode = '22023';
  end if;

  if jsonb_typeof(p_settings->'game_enabled') <> 'boolean'
     or jsonb_typeof(p_settings->'maintenance_mode') <> 'boolean'
     or jsonb_typeof(p_settings->'emergency_stop') <> 'boolean'
     or jsonb_typeof(p_settings->'min_bet_bdt') <> 'number'
     or jsonb_typeof(p_settings->'max_bet_bdt') <> 'number'
     or not (p_settings ? 'min_crash_multiplier')
     or (jsonb_typeof(p_settings->'min_crash_multiplier') not in ('number','null')) then
    raise exception 'Invalid Aviator setting types' using errcode = '22023';
  end if;

  v_min_bet := (p_settings->>'min_bet_bdt')::numeric;
  v_max_bet := (p_settings->>'max_bet_bdt')::numeric;
  v_min_crash := case when jsonb_typeof(p_settings->'min_crash_multiplier') = 'null'
                      then null else (p_settings->>'min_crash_multiplier')::numeric end;

  if v_min_bet < 1 or v_min_bet > 25000 or v_min_bet <> round(v_min_bet,2)
     or v_max_bet < v_min_bet or v_max_bet > 25000 or v_max_bet <> round(v_max_bet,2)
     or (v_min_crash is not null and (v_min_crash < 1.01 or v_min_crash > 1000 or v_min_crash <> round(v_min_crash,2))) then
    raise exception 'Aviator setting is outside the permitted range' using errcode = '22023';
  end if;

  select * into v_game
  from public.bridge_games
  where game_key = 'aviator'
  for update;

  if not found then
    raise exception 'Aviator game registration not found' using errcode = 'P0002';
  end if;

  v_old := coalesce(v_game.config->'aviator', jsonb_build_object(
    'game_enabled', false,
    'maintenance_mode', false,
    'emergency_stop', false,
    'min_bet_bdt', 1,
    'max_bet_bdt', 25000,
    'min_crash_multiplier', null,
    'revision', 0
  ));
  v_revision := coalesce((v_old->>'revision')::integer,0) + 1;

  v_new := jsonb_build_object(
    'game_enabled', (p_settings->>'game_enabled')::boolean,
    'maintenance_mode', (p_settings->>'maintenance_mode')::boolean,
    'emergency_stop', (p_settings->>'emergency_stop')::boolean,
    'min_bet_bdt', v_min_bet,
    'max_bet_bdt', v_max_bet,
    'min_crash_multiplier', v_min_crash,
    'revision', v_revision,
    'updated_at', v_now
  );

  v_audit := coalesce(v_game.config->'aviator_admin_audit','[]'::jsonb)
    || jsonb_build_array(jsonb_build_object(
      'actor_id', p_admin_id,
      'action', 'configuration_updated',
      'reason', trim(p_reason),
      'before', v_old,
      'after', v_new,
      'created_at', v_now
    ));
  if jsonb_array_length(v_audit) > 100 then
    select coalesce(jsonb_agg(entry order by ordinality),'[]'::jsonb)
      into v_audit
    from jsonb_array_elements(v_audit) with ordinality as entries(entry,ordinality)
    where ordinality > jsonb_array_length(v_audit) - 100;
  end if;

  update public.bridge_games
  set config = jsonb_set(
        jsonb_set(coalesce(config,'{}'::jsonb),'{aviator}',v_new,true),
        '{aviator_admin_audit}',v_audit,true
      ),
      updated_at = v_now
  where id = v_game.id;

  return jsonb_build_object('settings',v_new,'audit_entries_retained',jsonb_array_length(v_audit));
end;
$$;

revoke all on function public.aviator_admin_config_update(uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.aviator_admin_config_update(uuid,jsonb,text) to service_role;
