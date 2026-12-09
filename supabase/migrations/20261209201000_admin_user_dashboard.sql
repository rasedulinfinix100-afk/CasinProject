-- Admin User Dashboard: isolated role, read APIs, profile correction, ledger adjustments and audit.
-- Additive only. Existing Auth, Deposit, Withdrawal and wallet RPCs are not replaced.

CREATE TABLE IF NOT EXISTS public.user_management_admin_roles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user_manager' CHECK (role = 'user_manager'),
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES public.profiles(id)
);
COMMENT ON TABLE public.user_management_admin_roles IS
  'User-management staff role only. Main Admin is recognized through the existing active Deposit AND Withdrawal main_admin assignments.';

CREATE TABLE IF NOT EXISTS public.admin_user_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id),
  target_user_id uuid REFERENCES public.profiles(id),
  action text NOT NULL CHECK (action IN ('profile_updated','wallet_credit','wallet_debit','user_manager_granted','user_manager_revoked')),
  before_state jsonb,
  after_state jsonb,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 500),
  reference_id uuid,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_user_audit_target_created_idx
  ON public.admin_user_audit(target_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS admin_user_audit_actor_created_idx
  ON public.admin_user_audit(actor_id,created_at DESC);

ALTER TABLE public.user_management_admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_management_admin_roles, public.admin_user_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.user_management_admin_roles, public.admin_user_audit TO service_role;

-- Promote only the already verified account that currently holds BOTH scoped Main Admin roles.
INSERT INTO public.user_management_admin_roles(user_id,role,is_active,granted_by)
SELECT d.user_id,'user_manager',true,d.user_id
FROM public.deposit_admin_roles d
JOIN public.withdrawal_admin_roles w ON w.user_id=d.user_id
WHERE d.role='main_admin' AND d.is_active
  AND w.role='main_admin' AND w.is_active
ON CONFLICT(user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_user_has_permission(p_admin_id uuid,p_permission text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
  SELECT CASE
    WHEN p_permission IN ('read','profile_edit','role_manage','financial_adjust')
      AND EXISTS (
        SELECT 1 FROM public.deposit_admin_roles d
        JOIN public.withdrawal_admin_roles w ON w.user_id=d.user_id
        WHERE d.user_id=p_admin_id AND d.role='main_admin' AND d.is_active
          AND w.role='main_admin' AND w.is_active
      ) THEN true
    WHEN p_permission IN ('read','profile_edit')
      AND EXISTS (
        SELECT 1 FROM public.user_management_admin_roles r
        WHERE r.user_id=p_admin_id AND r.role='user_manager' AND r.is_active
      ) THEN true
    ELSE false
  END;
$$;
REVOKE ALL ON FUNCTION public.admin_user_has_permission(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_has_permission(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_user_dashboard_summary(p_admin_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'read') THEN
    RAISE EXCEPTION 'User dashboard permission required' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object(
    'total_users',(SELECT count(*) FROM public.profiles),
    'new_users_30d',(SELECT count(*) FROM public.profiles WHERE created_at>=now()-interval '30 days'),
    'existing_users',(SELECT count(*) FROM public.profiles WHERE created_at<now()-interval '30 days'),
    'pending_deposit_count',(SELECT count(*) FROM public.deposit_requests WHERE status='pending'),
    'pending_deposit_amount',(SELECT coalesce(sum(amount),0) FROM public.deposit_requests WHERE status='pending'),
    'pending_withdrawal_count',(SELECT count(*) FROM public.withdrawal_requests WHERE status='pending'),
    'pending_withdrawal_amount',(SELECT coalesce(sum(amount),0) FROM public.withdrawal_requests WHERE status='pending'),
    'lifetime_deposit',(SELECT coalesce(sum(amount),0) FROM public.deposit_requests WHERE status='approved'),
    'lifetime_withdrawal',(SELECT coalesce(sum(amount),0) FROM public.withdrawal_requests WHERE status='paid_out'),
    'currency','BDT','new_user_window_days',30,'timezone','Asia/Dhaka'
  ) INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_list(
  p_admin_id uuid,p_query text DEFAULT NULL,p_filter text DEFAULT 'all',
  p_page integer DEFAULT 1,p_page_size integer DEFAULT 20
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  v_query text:=lower(trim(coalesce(p_query,'')));
  v_digits text:=regexp_replace(coalesce(p_query,''),'[^0-9]','','g');
  v_page integer:=greatest(coalesce(p_page,1),1);
  v_size integer:=least(greatest(coalesce(p_page_size,20),1),50);
  v_users jsonb;
  v_total bigint;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'read') THEN
    RAISE EXCEPTION 'User dashboard permission required' USING ERRCODE='42501';
  END IF;
  IF p_filter NOT IN ('all','new','existing') THEN
    RAISE EXCEPTION 'Invalid user filter' USING ERRCODE='22023';
  END IF;
  WITH filtered AS (
    SELECT p.id,p.game_id,p.phone,p.full_name,p.email,p.created_at,p.submitted_at,
      CASE WHEN u.deleted_at IS NOT NULL THEN 'deleted'
           WHEN u.banned_until IS NOT NULL AND u.banned_until>now() THEN 'banned'
           ELSE 'active' END AS account_status
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id=p.id
    WHERE (p_filter='all'
      OR (p_filter='new' AND p.created_at>=now()-interval '30 days')
      OR (p_filter='existing' AND p.created_at<now()-interval '30 days'))
      AND (v_query='' OR lower(p.game_id) LIKE '%'||v_query||'%'
        OR lower(coalesce(p.full_name,'')) LIKE '%'||v_query||'%'
        OR (v_digits<>'' AND regexp_replace(p.phone,'[^0-9]','','g') LIKE '%'||v_digits||'%'))
  )
  SELECT count(*) INTO v_total FROM filtered;
  WITH filtered AS (
    SELECT p.id,p.game_id,p.phone,p.full_name,p.email,p.created_at,p.submitted_at,
      CASE WHEN u.deleted_at IS NOT NULL THEN 'deleted'
           WHEN u.banned_until IS NOT NULL AND u.banned_until>now() THEN 'banned'
           ELSE 'active' END AS account_status
    FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id
    WHERE (p_filter='all'
      OR (p_filter='new' AND p.created_at>=now()-interval '30 days')
      OR (p_filter='existing' AND p.created_at<now()-interval '30 days'))
      AND (v_query='' OR lower(p.game_id) LIKE '%'||v_query||'%'
        OR lower(coalesce(p.full_name,'')) LIKE '%'||v_query||'%'
        OR (v_digits<>'' AND regexp_replace(p.phone,'[^0-9]','','g') LIKE '%'||v_digits||'%'))
  )
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb)
    INTO v_users FROM (
      SELECT * FROM filtered ORDER BY created_at DESC
      LIMIT v_size OFFSET (v_page-1)*v_size
    ) x;
  RETURN jsonb_build_object('users',v_users,'total',v_total,'page',v_page,'page_size',v_size,
    'total_pages',ceil(v_total::numeric/v_size));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_detail(p_admin_id uuid,p_target_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  v_profile jsonb;v_wallet numeric(14,2);v_deposits jsonb;v_withdrawals jsonb;
  v_ledger jsonb;v_audit jsonb;v_summary jsonb;v_status text;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'read') THEN
    RAISE EXCEPTION 'User dashboard permission required' USING ERRCODE='42501';
  END IF;
  SELECT to_jsonb(p) INTO v_profile FROM public.profiles p WHERE p.id=p_target_user_id;
  IF v_profile IS NULL THEN RAISE EXCEPTION 'User not found' USING ERRCODE='P0002'; END IF;
  SELECT CASE WHEN u.deleted_at IS NOT NULL THEN 'deleted'
    WHEN u.banned_until IS NOT NULL AND u.banned_until>now() THEN 'banned' ELSE 'active' END
    INTO v_status FROM auth.users u WHERE u.id=p_target_user_id;
  SELECT balance INTO v_wallet FROM public.wallet_accounts WHERE user_id=p_target_user_id;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_deposits
    FROM (SELECT id,transaction_code,method_name_snapshot,amount,status,rejection_reason,created_at,reviewed_at
      FROM public.deposit_requests WHERE user_id=p_target_user_id ORDER BY created_at DESC LIMIT 100) x;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_withdrawals
    FROM (SELECT id,transaction_code,payout_method,amount,status,rejection_reason,admin_note,created_at,reviewed_at,paid_out_at
      FROM public.withdrawal_requests WHERE user_id=p_target_user_id ORDER BY created_at DESC LIMIT 100) x;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_ledger
    FROM (SELECT id,entry_type,amount,balance_after,reference_type,reference_id,description,created_at,created_by
      FROM public.wallet_ledger WHERE user_id=p_target_user_id ORDER BY created_at DESC LIMIT 100) x;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_audit
    FROM (SELECT id,actor_id,action,before_state,after_state,reason,reference_id,created_at
      FROM public.admin_user_audit WHERE target_user_id=p_target_user_id ORDER BY created_at DESC LIMIT 100) x;
  SELECT jsonb_build_object(
    'lifetime_deposit',coalesce(sum(amount) FILTER(WHERE status='approved'),0),
    'pending_deposit_count',count(*) FILTER(WHERE status='pending'),
    'pending_deposit_amount',coalesce(sum(amount) FILTER(WHERE status='pending'),0)
  ) INTO v_summary FROM public.deposit_requests WHERE user_id=p_target_user_id;
  v_summary:=v_summary||(
    SELECT jsonb_build_object(
      'lifetime_withdrawal',coalesce(sum(amount) FILTER(WHERE status='paid_out'),0),
      'pending_withdrawal_count',count(*) FILTER(WHERE status='pending'),
      'pending_withdrawal_amount',coalesce(sum(amount) FILTER(WHERE status='pending'),0)
    ) FROM public.withdrawal_requests WHERE user_id=p_target_user_id
  );
  RETURN jsonb_build_object('profile',v_profile,'account_status',coalesce(v_status,'unknown'),
    'wallet_balance',coalesce(v_wallet,0),'summary',v_summary,
    'deposits',v_deposits,'withdrawals',v_withdrawals,'ledger',v_ledger,'adjustments',v_audit);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_update_profile(
  p_admin_id uuid,p_target_user_id uuid,p_fields jsonb,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_before jsonb;v_after jsonb;v_patch jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'profile_edit') THEN
    RAISE EXCEPTION 'Profile edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id=p_admin_id THEN
    RAISE EXCEPTION 'Invalid target user' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
    OR p_fields IS NULL OR jsonb_typeof(p_fields)<>'object'
    OR p_fields='{}'::jsonb
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_fields) k
      WHERE k NOT IN ('full_name','email','full_address','birth_date')) THEN
    RAISE EXCEPTION 'Invalid profile fields or reason' USING ERRCODE='22023';
  END IF;
  SELECT to_jsonb(p) INTO v_before FROM public.profiles p WHERE p.id=p_target_user_id FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'User not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.profiles SET
    full_name=CASE WHEN p_fields?'full_name' THEN nullif(trim(p_fields->>'full_name'),'') ELSE full_name END,
    email=CASE WHEN p_fields?'email' THEN nullif(trim(p_fields->>'email'),'') ELSE email END,
    full_address=CASE WHEN p_fields?'full_address' THEN nullif(trim(p_fields->>'full_address'),'') ELSE full_address END,
    birth_date=CASE WHEN p_fields?'birth_date' THEN nullif(p_fields->>'birth_date','')::date ELSE birth_date END,
    updated_at=now()
  WHERE id=p_target_user_id;
  SELECT to_jsonb(p) INTO v_after FROM public.profiles p WHERE p.id=p_target_user_id;
  INSERT INTO public.admin_user_audit(actor_id,target_user_id,action,before_state,after_state,reason)
    VALUES(p_admin_id,p_target_user_id,'profile_updated',v_before,v_after,trim(p_reason));
  RETURN jsonb_build_object('updated',true,'profile',v_after);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_wallet_adjustment(
  p_admin_id uuid,p_target_user_id uuid,p_direction text,p_amount numeric,
  p_reason text,p_idempotency_key text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_balance numeric(14,2);v_after numeric(14,2);v_reference uuid:=gen_random_uuid();
  v_existing public.wallet_ledger%ROWTYPE;v_type text;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'financial_adjust') THEN
    RAISE EXCEPTION 'Financial adjustment permission required' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id=p_admin_id
    OR p_direction NOT IN ('credit','debit')
    OR p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2)
    OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
    OR p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 120 THEN
    RAISE EXCEPTION 'Invalid adjustment details' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing FROM public.wallet_ledger WHERE idempotency_key='admin-adjustment:'||p_idempotency_key;
  IF FOUND THEN
    IF v_existing.user_id<>p_target_user_id OR v_existing.amount<>p_amount
      OR v_existing.entry_type<>CASE WHEN p_direction='credit' THEN 'admin_credit' ELSE 'admin_debit' END THEN
      RAISE EXCEPTION 'Idempotency key reused with different adjustment details' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('adjusted',true,'already_applied',true,
      'ledger_id',v_existing.id,'balance_after',v_existing.balance_after);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_target_user_id) THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE='P0002';
  END IF;
  INSERT INTO public.wallet_accounts(user_id,balance) VALUES(p_target_user_id,0)
    ON CONFLICT(user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_target_user_id FOR UPDATE;
  IF p_direction='debit' AND v_balance<p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance for debit' USING ERRCODE='22023';
  END IF;
  v_after:=CASE WHEN p_direction='credit' THEN v_balance+p_amount ELSE v_balance-p_amount END;
  UPDATE public.wallet_accounts SET balance=v_after,updated_at=now() WHERE user_id=p_target_user_id;
  v_type:=CASE WHEN p_direction='credit' THEN 'admin_credit' ELSE 'admin_debit' END;
  INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    VALUES(p_target_user_id,v_type,p_amount,v_after,'admin_adjustment',v_reference,
      'admin-adjustment:'||p_idempotency_key,trim(p_reason),p_admin_id);
  INSERT INTO public.admin_user_audit(actor_id,target_user_id,action,before_state,after_state,reason,reference_id,idempotency_key)
    VALUES(p_admin_id,p_target_user_id,CASE WHEN p_direction='credit' THEN 'wallet_credit' ELSE 'wallet_debit' END,
      jsonb_build_object('balance',v_balance),jsonb_build_object('balance',v_after,'amount',p_amount,'direction',p_direction),
      trim(p_reason),v_reference,p_idempotency_key);
  RETURN jsonb_build_object('adjusted',true,'already_applied',false,'ledger_reference',v_reference,
    'amount',p_amount,'direction',p_direction,'balance_before',v_balance,'balance_after',v_after);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_roles_list(p_admin_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_roles jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'role_manage') THEN
    RAISE EXCEPTION 'Role management requires Main Admin' USING ERRCODE='42501';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'user_id',r.user_id,'game_id',p.game_id,'full_name',p.full_name,'phone',p.phone,
    'role',r.role,'is_active',r.is_active,'granted_at',r.granted_at,'granted_by',r.granted_by
  ) ORDER BY r.granted_at DESC),'[]'::jsonb) INTO v_roles
  FROM public.user_management_admin_roles r JOIN public.profiles p ON p.id=r.user_id;
  RETURN jsonb_build_object('roles',v_roles);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_role_set(
  p_admin_id uuid,p_target_user_id uuid,p_granted boolean,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_before jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'role_manage') THEN
    RAISE EXCEPTION 'Role management requires Main Admin' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id=p_admin_id
    OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid role change' USING ERRCODE='22023';
  END IF;
  SELECT to_jsonb(r) INTO v_before FROM public.user_management_admin_roles r WHERE user_id=p_target_user_id;
  IF p_granted THEN
    IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_target_user_id) THEN
      RAISE EXCEPTION 'User not found' USING ERRCODE='P0002';
    END IF;
    INSERT INTO public.user_management_admin_roles(user_id,role,is_active,granted_by)
      VALUES(p_target_user_id,'user_manager',true,p_admin_id)
    ON CONFLICT(user_id) DO UPDATE SET is_active=true,granted_by=p_admin_id,granted_at=now();
  ELSE
    DELETE FROM public.user_management_admin_roles WHERE user_id=p_target_user_id;
  END IF;
  INSERT INTO public.admin_user_audit(actor_id,target_user_id,action,before_state,after_state,reason)
    VALUES(p_admin_id,p_target_user_id,CASE WHEN p_granted THEN 'user_manager_granted' ELSE 'user_manager_revoked' END,
      v_before,CASE WHEN p_granted THEN jsonb_build_object('role','user_manager','is_active',true) ELSE jsonb_build_object('role',null) END,
      trim(p_reason));
  RETURN jsonb_build_object('user_id',p_target_user_id,'granted',p_granted);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_user_dashboard_summary(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_list(uuid,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_detail(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_update_profile(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_wallet_adjustment(uuid,uuid,text,numeric,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_roles_list(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_user_role_set(uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_dashboard_summary(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_list(uuid,text,text,integer,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_detail(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_update_profile(uuid,uuid,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_wallet_adjustment(uuid,uuid,text,numeric,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_roles_list(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_role_set(uuid,uuid,boolean,text) TO service_role;
