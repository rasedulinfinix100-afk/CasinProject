-- Add indexes for Studio-owned foreign keys only.
create index if not exists aviator_studio_bets_debit_operation_idx
  on public.aviator_studio_bets (debit_bridge_operation_id)
  where debit_bridge_operation_id is not null;
create index if not exists aviator_studio_bets_settlement_operation_idx
  on public.aviator_studio_bets (settlement_bridge_operation_id)
  where settlement_bridge_operation_id is not null;
create index if not exists aviator_studio_bets_refund_operation_idx
  on public.aviator_studio_bets (refund_bridge_operation_id)
  where refund_bridge_operation_id is not null;
create index if not exists aviator_studio_bets_bridge_session_idx
  on public.aviator_studio_bets (bridge_session_id)
  where bridge_session_id is not null;
