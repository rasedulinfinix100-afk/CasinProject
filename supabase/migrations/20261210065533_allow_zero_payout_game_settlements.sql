alter table public.bridge_operations drop constraint bridge_operations_amount_check;
alter table public.bridge_operations add constraint bridge_operations_amount_check
check (
  amount = round(amount,2)
  and (
    (operation_type='settlement_credit' and amount>=0)
    or (operation_type in ('bet_debit','refund') and amount>0)
  )
);
comment on constraint bridge_operations_amount_check on public.bridge_operations
is 'Bet debits and refunds must be positive; a settled losing bet may have a zero payout.';
