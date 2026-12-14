-- Aviator Studio only: make an already-claimed cancellation safely resumable.
-- No Project 1 wallet objects or Universal Bridge code are modified.
create or replace function public.aviator_studio_claim_cancel(p_player_user_id uuid, p_bet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  b public.aviator_studio_bets%rowtype;
  r public.aviator_studio_rounds%rowtype;
begin
  select * into b
  from public.aviator_studio_bets
  where id=p_bet_id and player_user_id=p_player_user_id;
  if not found then return jsonb_build_object('ok',false,'error','BET_NOT_FOUND'); end if;
  if b.status='refunded' then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status='cancel_pending' then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status<>'accepted' or b.debit_bridge_operation_id is null then
    return jsonb_build_object('ok',false,'error','BET_NOT_CANCEL_ELIGIBLE');
  end if;

  -- Lock the round first, then re-read/lock the bet to serialize cancellation
  -- against the round transition and any competing player action.
  select * into r from public.aviator_studio_rounds where id=b.round_id for update;
  if not found or r.phase<>'BETTING_OPEN' or clock_timestamp()>=r.betting_closes_at then
    return jsonb_build_object('ok',false,'error','CANCELLATION_CLOSED');
  end if;
  select * into b from public.aviator_studio_bets
  where id=p_bet_id and player_user_id=p_player_user_id for update;
  if not found then return jsonb_build_object('ok',false,'error','BET_NOT_FOUND'); end if;
  if b.status='cancel_pending' or b.status='refunded' then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status<>'accepted' or b.debit_bridge_operation_id is null then
    return jsonb_build_object('ok',false,'error','BET_NOT_CANCEL_ELIGIBLE');
  end if;
  update public.aviator_studio_bets
     set status='cancel_pending',updated_at=clock_timestamp()
   where id=b.id and status='accepted'
   returning * into b;
  if not found then return jsonb_build_object('ok',false,'error','CANCEL_ALREADY_CLAIMED'); end if;
  return jsonb_build_object('ok',true,'replayed',false,'bet',to_jsonb(b));
end;
$function$;

revoke all on function public.aviator_studio_claim_cancel(uuid,uuid) from public, anon, authenticated;
grant execute on function public.aviator_studio_claim_cancel(uuid,uuid) to service_role;
