drop index if exists public.reward_turnover_events_claim_idx;
create index if not exists reward_bet_events_rebate_claim_idx on public.reward_bet_events(rebate_claim_id) where rebate_claim_id is not null;
