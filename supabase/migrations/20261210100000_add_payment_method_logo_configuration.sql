ALTER TABLE public.deposit_payment_methods
  ADD COLUMN IF NOT EXISTS logo_url text NULL,
  ADD COLUMN IF NOT EXISTS logo_path text NULL;
ALTER TABLE public.withdrawal_method_settings
  ADD COLUMN IF NOT EXISTS logo_url text NULL,
  ADD COLUMN IF NOT EXISTS logo_path text NULL;

ALTER TABLE public.deposit_payment_methods
  DROP CONSTRAINT IF EXISTS deposit_payment_methods_logo_source_check;
ALTER TABLE public.deposit_payment_methods
  ADD CONSTRAINT deposit_payment_methods_logo_source_check CHECK (
    (logo_url IS NULL OR (logo_url ~* '^https?://' AND length(logo_url)<=2048))
    AND (logo_path IS NULL OR (logo_path LIKE '/images/%' AND logo_path NOT LIKE '%..%' AND length(logo_path)<=512))
    AND NOT (NULLIF(trim(logo_url),'') IS NOT NULL AND NULLIF(trim(logo_path),'') IS NOT NULL)
  );
ALTER TABLE public.withdrawal_method_settings
  DROP CONSTRAINT IF EXISTS withdrawal_method_settings_logo_source_check;
ALTER TABLE public.withdrawal_method_settings
  ADD CONSTRAINT withdrawal_method_settings_logo_source_check CHECK (
    (logo_url IS NULL OR (logo_url ~* '^https?://' AND length(logo_url)<=2048))
    AND (logo_path IS NULL OR (logo_path LIKE '/images/%' AND logo_path NOT LIKE '%..%' AND length(logo_path)<=512))
    AND NOT (NULLIF(trim(logo_url),'') IS NOT NULL AND NULLIF(trim(logo_path),'') IS NOT NULL)
  );

ALTER TABLE public.withdrawal_admin_audit
  DROP CONSTRAINT IF EXISTS withdrawal_admin_audit_action_check;
ALTER TABLE public.withdrawal_admin_audit
  ADD CONSTRAINT withdrawal_admin_audit_action_check CHECK (
    action IN ('withdrawal_approved','withdrawal_rejected','withdrawal_admin_role_changed',
      'withdrawal_policy_updated','withdrawal_paid_out','withdrawal_user_blocked',
      'withdrawal_user_unblocked','withdrawal_method_logo_updated')
  );

CREATE OR REPLACE FUNCTION public.withdrawal_admin_save_method_logo(
  p_admin_id uuid, p_method_code text, p_logo_url text, p_logo_path text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_before jsonb; v_after jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.withdrawal_admin_roles
    WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN
    RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501';
  END IF;
  IF p_method_code NOT IN ('bkash','nagad','rocket','upay')
    OR (NULLIF(trim(p_logo_url),'') IS NOT NULL AND (p_logo_url !~* '^https?://' OR length(p_logo_url)>2048))
    OR (NULLIF(trim(p_logo_path),'') IS NOT NULL AND (p_logo_path NOT LIKE '/images/%' OR p_logo_path LIKE '%..%' OR length(p_logo_path)>512))
    OR (NULLIF(trim(p_logo_url),'') IS NOT NULL AND NULLIF(trim(p_logo_path),'') IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid logo configuration' USING ERRCODE='22023';
  END IF;
  SELECT to_jsonb(m) INTO v_before FROM public.withdrawal_method_settings m
    WHERE method_code=p_method_code FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'Withdrawal method not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.withdrawal_method_settings SET
    logo_url=NULLIF(trim(p_logo_url),''), logo_path=NULLIF(trim(p_logo_path),''),
    updated_by=p_admin_id, updated_at=now()
    WHERE method_code=p_method_code RETURNING to_jsonb(withdrawal_method_settings.*) INTO v_after;
  INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state)
    VALUES(p_admin_id,'withdrawal_method_logo_updated',NULL,v_before,v_after);
  RETURN v_after;
END $$;
REVOKE ALL ON FUNCTION public.withdrawal_admin_save_method_logo(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_save_method_logo(uuid,text,text,text) TO service_role;
