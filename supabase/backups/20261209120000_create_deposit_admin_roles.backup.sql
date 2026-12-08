-- Deposit-scoped Main Admin authorization.
-- This migration intentionally does not alter Supabase Auth users, Auth functions,
-- profile policies, wallet logic, or any non-deposit system.

CREATE TABLE IF NOT EXISTS public.deposit_admin_roles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role = 'main_admin'),
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid NULL REFERENCES public.profiles(id) ON DELETE RESTRICT
);

-- This Deposit system has one active Main Admin at a time.
CREATE UNIQUE INDEX IF NOT EXISTS deposit_admin_roles_single_active_main_admin
  ON public.deposit_admin_roles (role)
  WHERE is_active = true;

ALTER TABLE public.deposit_admin_roles ENABLE ROW LEVEL SECURITY;

-- No browser role can read or mutate admin grants. Trusted Edge Functions use
-- the server-side service-role client after validating the caller's JWT.
REVOKE ALL ON TABLE public.deposit_admin_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.deposit_admin_roles TO service_role;

COMMENT ON TABLE public.deposit_admin_roles IS
  'Deposit-only privileged role assignments. Access is restricted to trusted server-side service-role operations.';
COMMENT ON COLUMN public.deposit_admin_roles.role IS
  'Currently only main_admin is supported for Deposit Management and Deposit Control.';
  
-- Promote only the owner-verified existing account.
INSERT INTO public.deposit_admin_roles (user_id, role, is_active, granted_by)
VALUES ('00bf00c5-ae83-4db4-8f14-bddd960c13f8', 'main_admin', true, NULL)
ON CONFLICT (user_id) DO UPDATE
SET role = EXCLUDED.role,
    is_active = true;
