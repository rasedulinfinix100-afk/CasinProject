-- Targeted server-side Auto Cash Out support. Additive only.
alter table public.aviator_bet_intents add column if not exists auto_cashout_multiplier numeric(10,2);
alter table public.aviator_bets add column if not exists auto_cashout_multiplier numeric(10,2);
alter table public.aviator_bet_intents add constraint aviator_bet_intents_auto_cashout_range check (auto_cashout_multiplier is null or auto_cashout_multiplier between 1.01 and 1000000) not valid;
alter table public.aviator_bets add constraint aviator_bets_auto_cashout_range check (auto_cashout_multiplier is null or auto_cashout_multiplier between 1.01 and 1000000) not valid;

create or replace function public.aviator_set_bet_auto_cashout_intent(p_player_user_id uuid,p_client_request_id text,p_auto_cashout_multiplier numeric)
returns public.aviator_bet_intents language plpgsql security definer set search_path=public,pg_temp as $$
declare v_intent public.aviator_bet_intents%rowtype;
begin
 if p_player_user_id is null or p_client_request_id is null or (p_auto_cashout_multiplier is not null and (p_auto_cashout_multiplier<1.01 or p_auto_cashout_multiplier>1000000 or p_auto_cashout_multiplier<>round(p_auto_cashout_multiplier,2))) then raise exception 'INVALID_AUTO_CASHOUT_TARGET' using errcode='22023'; end if;
 select * into v_intent from public.aviator_bet_intents where player_user_id=p_player_user_id and client_request_id=p_client_request_id for update;
 if not found then raise exception 'BET_INTENT_NOT_FOUND' using errcode='P0002'; end if;
 if v_intent.status not in ('pending_debit','debited') then raise exception 'BET_INTENT_NOT_EDITABLE' using errcode='55000'; end if;
 update public.aviator_bet_intents set auto_cashout_multiplier=p_auto_cashout_multiplier,updated_at=clock_timestamp() where id=v_intent.id returning * into v_intent;
 return v_intent;
end; $$;

create or replace function public.aviator_record_debited_bet(p_round_id uuid,p_player_user_id uuid,p_slot_no smallint,p_stake_bdt numeric,p_debit_operation_id uuid,p_client_request_id text default null,p_bridge_session_id uuid default null,p_session_ciphertext text default null,p_session_iv text default null)
returns public.aviator_bets language plpgsql security definer set search_path=public,pg_temp as $$
declare v_round public.aviator_rounds%rowtype; v_intent public.aviator_bet_intents%rowtype; v_bet public.aviator_bets%rowtype; v_min numeric; v_max numeric; v_status text;
begin
 if p_player_user_id is null or p_debit_operation_id is null or p_slot_no not in (1,2) or p_stake_bdt is null or p_stake_bdt<=0 or p_stake_bdt<>round(p_stake_bdt,2) or p_client_request_id is null or length(p_client_request_id) not between 8 and 128 then raise exception 'INVALID_BET_INPUT' using errcode='22023'; end if;
 select * into v_bet from public.aviator_bets where player_user_id=p_player_user_id and client_request_id=p_client_request_id;
 if found then return v_bet; end if;
 select * into v_round from public.aviator_rounds where id=p_round_id for update;
 if not found then raise exception 'ROUND_NOT_FOUND' using errcode='P0002'; end if;
 select * into v_intent from public.aviator_bet_intents where player_user_id=p_player_user_id and client_request_id=p_client_request_id for update;
 if not found or v_intent.round_id<>p_round_id or v_intent.slot_no<>p_slot_no or v_intent.stake_bdt<>p_stake_bdt or v_intent.bridge_session_id<>p_bridge_session_id or v_intent.status not in ('pending_debit','debited') or v_intent.created_at>=v_round.betting_closes_at then raise exception 'BET_RESERVATION_INVALID' using errcode='55000'; end if;
 if exists(select 1 from public.aviator_bets where round_id=p_round_id and player_user_id=p_player_user_id and slot_no=p_slot_no and status='active') then raise exception 'SLOT_ALREADY_HAS_ACTIVE_BET' using errcode='23505'; end if;
 v_min:=coalesce((v_round.config_snapshot->>'min_bet_bdt')::numeric,1); v_max:=coalesce((v_round.config_snapshot->>'max_bet_bdt')::numeric,25000);
 if p_stake_bdt<v_min or p_stake_bdt>v_max then raise exception 'BET_OUT_OF_RANGE' using errcode='22023'; end if;
 v_status:=case when v_round.phase='crashed' then 'lost' else 'active' end;
 insert into public.aviator_bets(round_id,round_no,player_user_id,slot_no,stake_bdt,debit_operation_id,status,client_request_id,bridge_session_id,bridge_session_token_ciphertext,bridge_session_token_iv,auto_cashout_multiplier)
 values(p_round_id,v_round.round_no,p_player_user_id,p_slot_no,p_stake_bdt,p_debit_operation_id,v_status,p_client_request_id,p_bridge_session_id,p_session_ciphertext,p_session_iv,v_intent.auto_cashout_multiplier)
 returning * into v_bet;
 return v_bet;
end; $$;

create or replace function public.aviator_process_auto_cashouts(p_round_id uuid)
returns setof public.aviator_bets language plpgsql security definer set search_path=public,pg_temp as $$
declare v_round public.aviator_rounds%rowtype; v_now timestamptz:=clock_timestamp();
begin
 select * into v_round from public.aviator_rounds where id=p_round_id for update;
 if not found or v_round.started_at is null or v_round.phase not in ('flying','crashed') then return; end if;
 return query
 with due as (
  select b.id,b.auto_cashout_multiplier as target from public.aviator_bets b
  where b.round_id=p_round_id and b.status='active' and b.auto_cashout_multiplier is not null
   and b.auto_cashout_multiplier<v_round.crash_multiplier
   and v_round.started_at+make_interval(secs=>ln(b.auto_cashout_multiplier::double precision)/0.085)<=v_now
  for update
 )
 update public.aviator_bets b set cashout_multiplier=due.target,payout_bdt=floor(b.stake_bdt*due.target*100)::numeric/100,status='cashed_out',
  cashed_out_at=v_round.started_at+make_interval(secs=>ln(due.target::double precision)/0.085),
  settlement_claimed_at=null,settlement_operation_id=null,settled_at=null
 from due where b.id=due.id returning b.*;
end; $$;

revoke all on function public.aviator_set_bet_auto_cashout_intent(uuid,text,numeric) from public,anon,authenticated;
grant execute on function public.aviator_set_bet_auto_cashout_intent(uuid,text,numeric) to service_role;
revoke all on function public.aviator_process_auto_cashouts(uuid) from public,anon,authenticated;
grant execute on function public.aviator_process_auto_cashouts(uuid) to service_role;
