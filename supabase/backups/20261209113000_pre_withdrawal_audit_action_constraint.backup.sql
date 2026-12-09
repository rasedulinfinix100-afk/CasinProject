-- Pre-fix backup: public.withdrawal_admin_audit_action_check
-- Captured from live database on 2026-12-09 before extending the allowed action set.
-- Restore only if intentionally rolling back this constraint change.
ALTER TABLE public.withdrawal_admin_audit
  DROP CONSTRAINT IF EXISTS withdrawal_admin_audit_action_check;

ALTER TABLE public.withdrawal_admin_audit
  ADD CONSTRAINT withdrawal_admin_audit_action_check
  CHECK (action = ANY (ARRAY[
    'withdrawal_approved'::text,
    'withdrawal_rejected'::text,
    'withdrawal_admin_role_changed'::text
  ]));
