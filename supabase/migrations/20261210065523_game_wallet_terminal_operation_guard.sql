create unique index game_wallet_one_terminal_operation_per_bet_idx
on public.game_wallet_operations(related_bet_ledger_id)
where operation_type in ('settlement_credit','refund');
comment on index public.game_wallet_one_terminal_operation_per_bet_idx
is 'A successful bet can be settled or refunded only once, including zero-payout settlements.';
