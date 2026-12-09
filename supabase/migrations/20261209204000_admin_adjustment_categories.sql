ALTER TABLE public.admin_user_audit
  ADD COLUMN IF NOT EXISTS category text
  CHECK (category IS NULL OR category IN ('deposit_adjustment','withdrawal_adjustment','wallet_adjustment'));

DROP FUNCTION IF EXISTS public.admin_user_wallet_adjustment(uuid,uuid,text,numeric,text,text);
CREATE OR REPLACE FUNCTION public.admin_user_wallet_adjustment(
  p_admin_id uuid,p_target_user_id uuid,p_direction text,p_amount numeric,
  p_reason text,p_idempotency_key text,p_category text DEFAULT 'wallet_adjustment'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  v_balance numeric(14,2);v_after numeric(14,2);v_reference uuid:=gen_random_uuid();
  v_existing public.wallet_ledger%ROWTYPE;v_type text;
BEGIN
  v_type:=CASE WHEN p_direction='credit' THEN 'admin_credit' ELSE 'admin_debit' END;
  IF NOT public.admin_user_has_permission(p_admin_id,'financial_adjust') THEN
    RAISE EXCEPTION 'Financial adjustment permission required' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id=p_admin_id
    OR p_direction NOT IN ('credit','debit')
    OR p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2)
    OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
    OR p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 120
    OR p_category NOT IN ('deposit_adjustment','withdrawal_adjustment','wallet_adjustment') THEN
    RAISE EXCEPTION 'Invalid adjustment details' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing FROM public.wallet_ledger WHERE idempotency_key='admin-adjustment:'||p_idempotency_key;
  IF FOUND THEN
    IF v_existing.user_id<>p_target_user_id OR v_existing.amount<>p_amount OR v_existing.entry_type<>v_type THEN
      RAISE EXCEPTION 'Idempotency key reused with different adjustment details' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('adjusted',true,'already_applied',true,'ledger_id',v_existing.id,'balance_after',v_existing.balance_after);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_target_user_id) THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE='P0002';
  END IF;
  INSERT INTO public.wallet_accounts(user_id,balance) VALUES(p_target_user_id,0) ON CONFLICT(user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_target_user_id FOR UPDATE;
  IF p_direction='debit' AND v_balance<p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance for debit' USING ERRCODE='22023';
  END IF;
  v_after:=CASE WHEN p_direction='credit' THEN v_balance+p_amount ELSE v_balance-p_amount END;
  UPDATE public.wallet_accounts SET balance=v_after,updated_at=now() WHERE user_id=p_target_user_id;
  INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    VALUES(p_target_user_id,v_type,p_amount,v_after,'admin_adjustment',v_reference,
      'admin-adjustment:'||p_idempotency_key,initcap(replace(p_category,'_',' '))||' · '||trim(p_reason),p_admin_id);
  INSERT INTO public.admin_user_audit(actor_id,target_user_id,action,before_state,after_state,reason,reference_id,idempotency_key,category)
    VALUES(p_admin_id,p_target_user_id,CASE WHEN p_direction='credit' THEN 'wallet_credit' ELSE 'wallet_debit' END,
      jsonb_build_object('balance',v_balance),jsonb_build_object('balance',v_after,'amount',p_amount,'direction',p_direction),
      trim(p_reason),v_reference,p_idempotency_key,p_category);
  RETURN jsonb_build_object('adjusted',true,'already_applied',false,'ledger_reference',v_reference,
    'amount',p_amount,'direction',p_direction,'category',p_category,'balance_before',v_balance,'balance_after',v_after);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_user_wallet_adjustment(uuid,uuid,text,numeric,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_wallet_adjustment(uuid,uuid,text,numeric,text,text,text) TO service_role;