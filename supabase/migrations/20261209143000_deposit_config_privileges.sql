-- Restrict Deposit configuration and audit table writes to audited SECURITY DEFINER RPCs.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.deposit_control_settings, public.deposit_payment_methods, public.deposit_admin_audit
  FROM service_role;
GRANT SELECT ON TABLE public.deposit_control_settings, public.deposit_payment_methods TO service_role;
REVOKE ALL ON TABLE public.deposit_admin_audit FROM service_role;
