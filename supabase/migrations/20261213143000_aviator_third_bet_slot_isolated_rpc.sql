-- Add an independent third Aviator bet slot without changing the existing
-- slot-1/slot-2 RPC functions or their financial settlement behavior.
ALTER TABLE public.aviator_bets
  DROP CONSTRAINT IF EXISTS aviator_bets_slot_no_check;
ALTER TABLE public.aviator_bets
  ADD CONSTRAINT aviator_bets_slot_no_check CHECK (slot_no IN (1, 2, 3));

ALTER TABLE public.aviator_bet_intents
  DROP CONSTRAINT IF EXISTS aviator_bet_intents_slot_no_check;
ALTER TABLE public.aviator_bet_intents
  ADD CONSTRAINT aviator_bet_intents_slot_no_check CHECK (slot_no IN (1, 2, 3));

CREATE OR REPLACE FUNCTION public.aviator_reserve_bet_intent_slot3(
  p_client_request_id text,
  p_player_user_id uuid,
  p_round_id uuid,
  p_slot_no smallint,
  p_stake_bdt numeric,
  p_bridge_session_id uuid,
  p_session_ciphertext text,
  p_session_iv text
)
RETURNS public.aviator_bet_intents
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_round public.aviator_rounds%rowtype;
  v_intent public.aviator_bet_intents%rowtype;
  v_min numeric;
  v_max numeric;
begin
  if p_client_request_id is null or length(p_client_request_id) not between 8 and 128
     or p_player_user_id is null or p_round_id is null or p_slot_no <> 3
     or p_stake_bdt is null or p_stake_bdt <= 0 or p_stake_bdt <> round(p_stake_bdt,2)
     or p_bridge_session_id is null or coalesce(p_session_ciphertext,'')='' or coalesce(p_session_iv,'')='' then
    raise exception 'INVALID_BET_INPUT' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_player_user_id::text||':'||p_round_id::text||':'||p_slot_no::text,0));

  select * into v_intent from public.aviator_bet_intents
   where player_user_id=p_player_user_id and client_request_id=p_client_request_id for update;
  if found then
    if v_intent.round_id<>p_round_id or v_intent.slot_no<>p_slot_no or v_intent.stake_bdt<>p_stake_bdt then
      raise exception 'CLIENT_REQUEST_ID_REUSED' using errcode='23505';
    end if;
    if v_intent.status in ('failed','refunded') then
      raise exception 'PREVIOUS_BET_REQUEST_TERMINAL' using errcode='55000';
    end if;
    return v_intent;
  end if;

  select * into v_round from public.aviator_rounds where id=p_round_id for update;
  if not found or v_round.phase<>'waiting' or clock_timestamp()>=v_round.betting_closes_at then
    raise exception 'BETTING_CLOSED' using errcode='55000';
  end if;
  v_min:=coalesce((v_round.config_snapshot->>'min_bet_bdt')::numeric,1);
  v_max:=coalesce((v_round.config_snapshot->>'max_bet_bdt')::numeric,25000);
  if p_stake_bdt<v_min or p_stake_bdt>v_max then raise exception 'BET_OUT_OF_RANGE' using errcode='22023'; end if;
  if exists(select 1 from public.aviator_bets where round_id=p_round_id and player_user_id=p_player_user_id and slot_no=p_slot_no and status='active') then
    raise exception 'SLOT_ALREADY_HAS_ACTIVE_BET' using errcode='23505';
  end if;
  insert into public.aviator_bet_intents(
    client_request_id,player_user_id,round_id,slot_no,stake_bdt,bridge_session_id,
    bridge_session_token_ciphertext,bridge_session_token_iv,status
  ) values (
    p_client_request_id,p_player_user_id,p_round_id,p_slot_no,p_stake_bdt,p_bridge_session_id,
    p_session_ciphertext,p_session_iv,'pending_debit'
  ) returning * into v_intent;
  return v_intent;
end;
$function$;

CREATE OR REPLACE FUNCTION public.aviator_record_debited_bet_slot3(
  p_round_id uuid,
  p_player_user_id uuid,
  p_slot_no smallint,
  p_stake_bdt numeric,
  p_debit_operation_id uuid,
  p_client_request_id text,
  p_bridge_session_id uuid,
  p_session_ciphertext text,
  p_session_iv text
)
RETURNS public.aviator_bets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_round public.aviator_rounds%rowtype;
  v_intent public.aviator_bet_intents%rowtype;
  v_bet public.aviator_bets%rowtype;
  v_min numeric;
  v_max numeric;
  v_status text;
begin
  if p_player_user_id is null or p_debit_operation_id is null or p_slot_no <> 3
     or p_stake_bdt is null or p_stake_bdt<=0 or p_stake_bdt<>round(p_stake_bdt,2)
     or p_client_request_id is null or length(p_client_request_id) not between 8 and 128 then
    raise exception 'INVALID_BET_INPUT' using errcode='22023';
  end if;

  select * into v_bet from public.aviator_bets
   where player_user_id=p_player_user_id and client_request_id=p_client_request_id;
  if found then return v_bet; end if;

  select * into v_round from public.aviator_rounds where id=p_round_id for update;
  if not found then raise exception 'ROUND_NOT_FOUND' using errcode='P0002'; end if;

  select * into v_intent from public.aviator_bet_intents
   where player_user_id=p_player_user_id and client_request_id=p_client_request_id for update;
  if not found or v_intent.round_id<>p_round_id or v_intent.slot_no<>p_slot_no
     or v_intent.stake_bdt<>p_stake_bdt or v_intent.bridge_session_id<>p_bridge_session_id
     or v_intent.status not in ('pending_debit','debited')
     or v_intent.created_at>=v_round.betting_closes_at then
    raise exception 'BET_RESERVATION_INVALID' using errcode='55000';
  end if;

  if exists(select 1 from public.aviator_bets where round_id=p_round_id and player_user_id=p_player_user_id and slot_no=p_slot_no and status='active') then
    raise exception 'SLOT_ALREADY_HAS_ACTIVE_BET' using errcode='23505';
  end if;

  v_min:=coalesce((v_round.config_snapshot->>'min_bet_bdt')::numeric,1);
  v_max:=coalesce((v_round.config_snapshot->>'max_bet_bdt')::numeric,25000);
  if p_stake_bdt<v_min or p_stake_bdt>v_max then raise exception 'BET_OUT_OF_RANGE' using errcode='22023'; end if;

  v_status:=case when v_round.phase='crashed' then 'lost' else 'active' end;
  insert into public.aviator_bets(
    round_id,round_no,player_user_id,slot_no,stake_bdt,debit_operation_id,status,
    client_request_id,bridge_session_id,bridge_session_token_ciphertext,bridge_session_token_iv,
    auto_cashout_multiplier
  ) values (
    p_round_id,v_round.round_no,p_player_user_id,p_slot_no,p_stake_bdt,p_debit_operation_id,v_status,
    p_client_request_id,p_bridge_session_id,p_session_ciphertext,p_session_iv,
    v_intent.auto_cashout_multiplier
  ) returning * into v_bet;
  return v_bet;
end;
$function$;

REVOKE ALL ON FUNCTION public.aviator_reserve_bet_intent_slot3(text,uuid,uuid,smallint,numeric,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aviator_record_debited_bet_slot3(uuid,uuid,smallint,numeric,uuid,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aviator_reserve_bet_intent_slot3(text,uuid,uuid,smallint,numeric,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.aviator_record_debited_bet_slot3(uuid,uuid,smallint,numeric,uuid,text,uuid,text,text) TO service_role;
