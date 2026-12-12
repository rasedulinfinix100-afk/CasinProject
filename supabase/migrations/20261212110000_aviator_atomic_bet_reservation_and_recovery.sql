-- Durable Aviator bet reservation and serialized intent recovery.
alter table public.aviator_bet_intents
  add column if not exists recovery_claimed_at timestamptz;

create unique index if not exists aviator_bet_intents_slot_reservation_unique
  on public.aviator_bet_intents(round_id, player_user_id, slot_no)
  where status in ('pending_debit','debited','refund_pending');

create or replace function public.aviator_reserve_bet_intent(
  p_client_request_id text,
  p_player_user_id uuid,
  p_round_id uuid,
  p_slot_no smallint,
  p_stake_bdt numeric,
  p_bridge_session_id uuid,
  p_session_ciphertext text,
  p_session_iv text
) returns public.aviator_bet_intents
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_round public.aviator_rounds%rowtype;
  v_intent public.aviator_bet_intents%rowtype;
  v_min numeric; v_max numeric;
begin
  if p_client_request_id is null or length(p_client_request_id) not between 8 and 128
     or p_player_user_id is null or p_round_id is null or p_slot_no not in (1,2)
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
$$;

create or replace function public.aviator_claim_bet_intent_recovery(p_intent_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.aviator_bet_intents
     set recovery_claimed_at=clock_timestamp()
   where id=p_intent_id
     and status in ('pending_debit','debited','refund_pending')
     and (recovery_claimed_at is null or recovery_claimed_at < clock_timestamp()-interval '45 seconds');
  return found;
end;
$$;

create or replace function public.aviator_release_bet_intent_recovery(p_intent_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.aviator_bet_intents set recovery_claimed_at=null where id=p_intent_id;
  return found;
end;
$$;

create or replace function public.aviator_record_debited_bet(
  p_round_id uuid,p_player_user_id uuid,p_slot_no smallint,p_stake_bdt numeric,p_debit_operation_id uuid,
  p_client_request_id text default null,p_bridge_session_id uuid default null,
  p_session_ciphertext text default null,p_session_iv text default null
) returns public.aviator_bets
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_round public.aviator_rounds%rowtype;
  v_intent public.aviator_bet_intents%rowtype;
  v_bet public.aviator_bets%rowtype;
  v_min numeric; v_max numeric; v_status text;
begin
  if p_player_user_id is null or p_debit_operation_id is null or p_slot_no not in (1,2)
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
    client_request_id,bridge_session_id,bridge_session_token_ciphertext,bridge_session_token_iv
  ) values (
    p_round_id,v_round.round_no,p_player_user_id,p_slot_no,p_stake_bdt,p_debit_operation_id,v_status,
    p_client_request_id,p_bridge_session_id,p_session_ciphertext,p_session_iv
  ) returning * into v_bet;
  return v_bet;
end;
$$;

revoke all on function public.aviator_reserve_bet_intent(text,uuid,uuid,smallint,numeric,uuid,text,text) from public,anon,authenticated;
revoke all on function public.aviator_claim_bet_intent_recovery(uuid) from public,anon,authenticated;
revoke all on function public.aviator_release_bet_intent_recovery(uuid) from public,anon,authenticated;
revoke all on function public.aviator_record_debited_bet(uuid,uuid,smallint,numeric,uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.aviator_reserve_bet_intent(text,uuid,uuid,smallint,numeric,uuid,text,text) to service_role;
grant execute on function public.aviator_claim_bet_intent_recovery(uuid) to service_role;
grant execute on function public.aviator_release_bet_intent_recovery(uuid) to service_role;
grant execute on function public.aviator_record_debited_bet(uuid,uuid,smallint,numeric,uuid,text,uuid,text,text) to service_role;
