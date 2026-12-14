-- Aviator Studio only: atomic crash-loss settlement and round finalization.
create or replace function public.aviator_studio_settle_crashed_round(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $function$
declare
  r public.aviator_studio_rounds%rowtype;
  lost_count integer := 0;
  remaining_count integer := 0;
  pending_win_count integer := 0;
  pending_debit_count integer := 0;
  pending_refund_count integer := 0;
  stamp timestamptz := clock_timestamp();
begin
  select * into r from public.aviator_studio_rounds
    where id=p_round_id for update;
  if not found then
    return jsonb_build_object('ok',false,'error','ROUND_NOT_FOUND');
  end if;
  if r.phase not in ('CRASHED','SETTLED') then
    return jsonb_build_object('ok',false,'error','ROUND_NOT_CRASHED');
  end if;

  -- A successful debit is already recorded for every accepted bet.
  -- The round row lock serializes this transition against the cashout claim,
  -- which takes the same lock before it can claim a win.
  if r.phase='CRASHED' then
    update public.aviator_studio_bets
      set status='lost', payout_bdt=0, settled_at=stamp, updated_at=stamp
      where round_id=p_round_id
        and status='accepted'
        and debit_bridge_operation_id is not null;
    get diagnostics lost_count = row_count;
  end if;

  select
    count(*) filter (where status='settlement_pending'),
    count(*) filter (where status='pending_debit'),
    count(*) filter (where status='cancel_pending'),
    count(*) filter (where status in ('accepted','settlement_pending','pending_debit','cancel_pending'))
  into pending_win_count,pending_debit_count,pending_refund_count,remaining_count
  from public.aviator_studio_bets where round_id=p_round_id;

  if r.phase='CRASHED' and remaining_count=0 then
    update public.aviator_studio_rounds
      set phase='SETTLED', settled_at=coalesce(settled_at,stamp),
          proof_status='revealed', updated_at=stamp
      where id=p_round_id and phase='CRASHED';
  end if;

  return jsonb_build_object(
    'ok',true,'lost_count',lost_count,'pending_win_count',pending_win_count,
    'pending_debit_count',pending_debit_count,'pending_refund_count',pending_refund_count,
    'remaining_count',remaining_count
  );
end;
$function$;

revoke all on function public.aviator_studio_settle_crashed_round(uuid) from public,anon,authenticated;
grant execute on function public.aviator_studio_settle_crashed_round(uuid) to service_role;
