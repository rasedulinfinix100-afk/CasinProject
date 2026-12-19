ALTER TABLE public.reward_bet_events ADD COLUMN IF NOT EXISTS central_turnover_synced_at timestamptz NULL;
CREATE INDEX IF NOT EXISTS reward_bet_events_central_sync_idx ON public.reward_bet_events(player_user_id, settled_at) WHERE central_turnover_synced_at IS NULL;
