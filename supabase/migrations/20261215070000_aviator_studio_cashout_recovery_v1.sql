-- Aviator Studio only: make manual cashout claims resumable and single-winner.
create or replace function public.aviator_studio_claim_cashout(
  p_player_user_id uuid,
  p_bet_id uuid,
  p_target_multiplier numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $function$
declare
  b public.aviator_studio_bets%rowtype;
  r public.aviator_studio_rounds%rowtype;
  c public.aviator_studio_config%rowtype;
  now_at timestamptz:=clock_timestamp();
  crash_at timestamptz;
  current_mult numeric;
  gross numeric;
  effective_mult numeric;
begin
  select * into b from public.aviator_studio_bets
    where id=p_bet_id and player_user_id=p_player_user_id;
  if not found then return jsonb_build_object('ok',false,'error','BET_NOT_FOUND'); end if;
  if b.status='cashed_out' then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  -- A previous request may have claimed the cashout but lost its response.
  -- Return the exact persisted payout; never recalculate or create another claim.
  if b.status='settlement_pending' and b.settlement_claimed_at is not null then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status<>'accepted' or b.debit_bridge_operation_id is null then
    return jsonb_build_object('ok',false,'error','BET_NOT_CASHOUT_ELIGIBLE');
  end if;
  select * into r from public.aviator_studio_rounds where id=b.round_id for update;
  if not found or r.phase<>'RUNNING' or r.started_at is null then
    return jsonb_build_object('ok',false,'error','ROUND_NOT_RUNNING');
  end if;
  -- Re-read the bet after obtaining the round lock to serialize against
  -- competing manual cashout, auto cashout and crash processing.
  select * into b from public.aviator_studio_bets
    where id=p_bet_id and player_user_id=p_player_user_id for update;
  if not found then return jsonb_build_object('ok',false,'error','BET_NOT_FOUND'); end if;
  if b.status='cashed_out' then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status='settlement_pending' and b.settlement_claimed_at is not null then
    return jsonb_build_object('ok',true,'replayed',true,'bet',to_jsonb(b));
  end if;
  if b.status<>'accepted' or b.debit_bridge_operation_id is null then
    return jsonb_build_object('ok',false,'error','BET_NOT_CASHOUT_ELIGIBLE');
  end if;
  crash_at:=r.started_at + make_interval(secs=>ln(r.crash_multiplier::double precision)/0.00006);
  if now_at>=crash_at then
    update public.aviator_studio_rounds set phase='CRASHED',crashed_at=crash_at,updated_at=now_at
      where id=r.id and phase='RUNNING';
    return jsonb_build_object('ok',false,'error','ROUND_ALREADY_CRASHED');
  end if;
  current_mult:=floor(exp(0.00006*extract(epoch from (now_at-r.started_at)))*100)/100;
  if p_target_multiplier is not null and current_mult<p_target_multiplier then
    return jsonb_build_object('ok',false,'error','AUTO_CASHOUT_TARGET_NOT_REACHED','current_multiplier',current_mult);
  end if;
  select * into c from public.aviator_studio_config where id=1;
  if not found then return jsonb_build_object('ok',false,'error','STUDIO_CONFIG_UNAVAILABLE'); end if;
  gross:=least(floor((b.stake_bdt*current_mult)*100)/100,c.maximum_gross_payout_bdt);
  effective_mult:=floor((gross/b.stake_bdt)*100)/100;
  update public.aviator_studio_bets set
    status='settlement_pending',
    cashout_multiplier=effective_mult,
    payout_bdt=gross,
    settlement_claimed_at=now_at,
    updated_at=now_at
  where id=b.id and status='accepted'
  returning * into b;
  if not found then return jsonb_build_object('ok',false,'error','CASHOUT_ALREADY_CLAIMED'); end if;
  return jsonb_build_object('ok',true,'replayed',false,'bet',to_jsonb(b));
end;
$function$;
revoke all on function public.aviator_studio_claim_cashout(uuid,uuid,numeric) from public,anon,authenticated;
grant execute on function public.aviator_studio_claim_cashout(uuid,uuid,numeric) to service_role;
