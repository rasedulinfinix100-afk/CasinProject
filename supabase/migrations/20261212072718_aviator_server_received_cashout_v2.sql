-- Migration source: deployed to CasinProject-Gaming.
-- See aviator_cashout_bet_v2 definition committed alongside this file.
create or replace function public.aviator_cashout_bet_v2(p_bet_id uuid,p_player_user_id uuid,p_server_received_at timestamptz)
returns public.aviator_bets language plpgsql security definer set search_path=public,pg_temp as $$
declare v_round_id uuid; v_round public.aviator_rounds%rowtype; v_bet public.aviator_bets%rowtype; v_crash_at timestamptz; v_multiplier numeric;
begin
 if p_server_received_at is null or p_server_received_at>clock_timestamp()+interval '2 seconds' then raise exception 'INVALID_SERVER_RECEIVED_AT' using errcode='22023'; end if;
 select round_id into v_round_id from public.aviator_bets where id=p_bet_id and player_user_id=p_player_user_id;
 if not found then raise exception 'BET_NOT_FOUND' using errcode='P0002'; end if;
 select * into v_round from public.aviator_rounds where id=v_round_id for update;
 if not found or v_round.started_at is null then raise exception 'ROUND_NOT_STARTED' using errcode='55000'; end if;
 v_crash_at:=v_round.started_at+make_interval(secs=>ln(v_round.crash_multiplier::double precision)/0.085);
 if p_server_received_at<v_round.started_at or p_server_received_at>=v_crash_at then raise exception 'ROUND_ALREADY_CRASHED' using errcode='55000'; end if;
 select * into v_bet from public.aviator_bets where id=p_bet_id and player_user_id=p_player_user_id for update;
 if not found then raise exception 'BET_NOT_FOUND' using errcode='P0002'; end if;
 if v_bet.status='cashed_out' then return v_bet; end if;
 if v_bet.status='lost' then if v_bet.settlement_operation_id is null then raise exception 'BET_LOSS_SETTLEMENT_NOT_FINAL' using errcode='55000'; end if;
 elsif v_bet.status<>'active' then raise exception 'BET_NOT_ACTIVE' using errcode='55000'; end if;
 v_multiplier:=floor(exp(0.085*extract(epoch from(p_server_received_at-v_round.started_at)))*100)::numeric/100;
 if v_multiplier<1 or v_multiplier>=v_round.crash_multiplier then raise exception 'ROUND_ALREADY_CRASHED' using errcode='55000'; end if;
 update public.aviator_bets set cashout_multiplier=v_multiplier,payout_bdt=floor(stake_bdt*v_multiplier*100)::numeric/100,status='cashed_out',cashed_out_at=p_server_received_at,settlement_operation_id=null,settled_at=null,settlement_claimed_at=null where id=p_bet_id returning * into v_bet;
 return v_bet;
end; $$;
revoke all on function public.aviator_cashout_bet_v2(uuid,uuid,timestamptz) from public;
revoke all on function public.aviator_cashout_bet_v2(uuid,uuid,timestamptz) from anon,authenticated;
grant execute on function public.aviator_cashout_bet_v2(uuid,uuid,timestamptz) to service_role;
