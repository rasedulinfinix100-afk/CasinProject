-- See Supabase migration history: create_central_wallet_withdrawal_system
-- This migration was applied to the Central Supabase project in this task.
-- It adds dedicated Withdrawal roles, requests, audit, and trusted RPCs.
-- Existing Deposit/Auth/Profile/Wallet/Turnover objects are not altered.

CREATE TABLE public.withdrawal_admin_roles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('main_admin','withdrawal_admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL REFERENCES public.profiles(id)
);
INSERT INTO public.withdrawal_admin_roles(user_id,role,is_active)
SELECT user_id,'main_admin',true FROM public.deposit_admin_roles WHERE role='main_admin' AND is_active=true
ON CONFLICT(user_id) DO NOTHING;
CREATE TABLE public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  payout_method text NOT NULL CHECK (payout_method IN ('bkash','nagad','rocket','bank')),
  destination_account text NOT NULL CHECK (char_length(trim(destination_account)) BETWEEN 8 AND 34),
  account_holder_name text NULL CHECK (account_holder_name IS NULL OR char_length(trim(account_holder_name)) BETWEEN 2 AND 80),
  amount numeric(14,2) NOT NULL CHECK (amount > 0), status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  rejection_reason text NULL, admin_note text NULL, reviewed_by uuid NULL REFERENCES public.profiles(id), reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(), idempotency_key text NOT NULL, UNIQUE(user_id,idempotency_key)
);
CREATE INDEX withdrawal_requests_status_created_idx ON public.withdrawal_requests(status,created_at DESC);
CREATE INDEX withdrawal_requests_user_created_idx ON public.withdrawal_requests(user_id,created_at DESC);
CREATE INDEX withdrawal_admin_roles_active_idx ON public.withdrawal_admin_roles(role,is_active);
CREATE TABLE public.withdrawal_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL CHECK (action IN ('withdrawal_approved','withdrawal_rejected','withdrawal_admin_role_changed')),
  target_id uuid NULL, before_state jsonb NULL, after_state jsonb NULL, reason text NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.withdrawal_admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.withdrawal_admin_roles,public.withdrawal_requests,public.withdrawal_admin_audit FROM PUBLIC,anon,authenticated;
GRANT ALL ON TABLE public.withdrawal_admin_roles,public.withdrawal_requests,public.withdrawal_admin_audit TO service_role;

-- Trusted RPC source is maintained in the database migration history for this deployment.
-- Functions: withdrawal_create_request, withdrawal_player_history, withdrawal_admin_list, withdrawal_review_request.
-- Each function is SECURITY DEFINER, has a fixed search_path, and is executable by service_role only.
