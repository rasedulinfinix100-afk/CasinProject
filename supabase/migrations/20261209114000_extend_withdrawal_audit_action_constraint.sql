-- Extend the audit action constraint to cover every Withdrawal admin workflow.
-- This fixes policy saves and prevents block/unblock and Paid Out audit writes from failing.
ALTER TABLE public.withdrawal_admin_audit
  DROP CONSTRAINT IF EXISTS withdrawal_admin_audit_action_check;

ALTER TABLE public.withdrawal_admin_audit
  ADD CONSTRAINT withdrawal_admin_audit_action_check
  CHECK (action = ANY (ARRAY[
    'withdrawal_approved'::text,
    'withdrawal_rejected'::text,
    'withdrawal_admin_role_changed'::text,
    'withdrawal_policy_updated'::text,
    'withdrawal_paid_out'::text,
    'withdrawal_user_blocked'::text,
    'withdrawal_user_unblocked'::text
  ]));
