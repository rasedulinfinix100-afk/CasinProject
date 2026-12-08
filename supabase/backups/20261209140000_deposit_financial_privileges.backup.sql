-- Tighten Deposit financial write permissions. Trusted SECURITY DEFINER RPCs remain the only
-- write path for wallet balances, ledger rows, deposit state and turnover progress.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.wallet_accounts, public.wallet_ledger,
  public.deposit_requests, public.deposit_turnovers, public.deposit_turnover_events
  FROM service_role;
GRANT SELECT ON TABLE public.wallet_accounts, public.wallet_ledger,
  public.deposit_requests, public.deposit_turnovers, public.deposit_turnover_events
  TO service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.deposit_admin_roles
  FROM service_role;
GRANT SELECT ON TABLE public.deposit_admin_roles TO service_role;
