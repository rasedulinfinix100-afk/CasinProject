-- Make the sender mobile number optional for player Deposit submissions.
-- The transaction reference remains required and unique; bonus and turnover snapshots stay server-authoritative.
ALTER TABLE public.deposit_requests
  ALTER COLUMN sender_account DROP NOT NULL;

ALTER TABLE public.deposit_payment_methods
  ALTER COLUMN required_fields SET DEFAULT '["payment_reference"]'::jsonb;

UPDATE public.deposit_payment_methods
SET required_fields = required_fields - 'sender_account',
    updated_at = now()
WHERE required_fields ? 'sender_account';

CREATE OR REPLACE FUNCTION public.deposit_create_request(
  p_user_id uuid,
  p_method_code text,
  p_amount numeric,
  p_payment_reference text,
  p_sender_account text,
  p_idempotency_key text,
  p_accept_bonus boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  m public.deposit_payment_methods%ROWTYPE;
  cfg public.deposit_control_settings%ROWTYPE;
  v_bonus numeric(14,2);
  v_multiplier numeric(10,2);
  v_id uuid;
  v_existing public.deposit_requests%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) THEN
    RAISE EXCEPTION 'Invalid deposit amount' USING ERRCODE='22023';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.deposit_requests
  WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.amount<>p_amount OR v_existing.payment_reference<>trim(p_payment_reference) THEN
      RAISE EXCEPTION 'Idempotency key reused with different request' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('deposit_id',v_existing.id,'status',v_existing.status,
      'bonus_preview',v_existing.bonus_amount_snapshot,'reused',true);
  END IF;

  SELECT * INTO m FROM public.deposit_payment_methods
  WHERE code=p_method_code AND is_active=true AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment method unavailable' USING ERRCODE='22023'; END IF;
  IF p_amount<m.min_amount OR p_amount>m.max_amount THEN
    RAISE EXCEPTION 'Amount outside method limits' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_payment_reference,''))) NOT BETWEEN 3 AND 120 THEN
    RAISE EXCEPTION 'A valid payment reference is required' USING ERRCODE='22023';
  END IF;

  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  v_bonus := CASE WHEN coalesce(p_accept_bonus,false) AND m.bonus_enabled
    THEN least(round(p_amount*m.bonus_percent/100,2),m.bonus_max_amount) ELSE 0 END;
  v_multiplier := CASE WHEN v_bonus>0
    THEN cfg.turnover_multiplier_with_bonus ELSE cfg.turnover_multiplier_without_bonus END;

  INSERT INTO public.deposit_requests(
    user_id,method_id,method_code_snapshot,method_name_snapshot,amount,payment_reference,
    sender_account,idempotency_key,bonus_percent_snapshot,bonus_amount_snapshot,
    turnover_multiplier_snapshot,min_amount_snapshot,max_amount_snapshot
  ) VALUES (
    p_user_id,m.id,m.code,m.name,p_amount,trim(p_payment_reference),
    nullif(trim(coalesce(p_sender_account,'')),''),p_idempotency_key,
    CASE WHEN v_bonus>0 THEN m.bonus_percent ELSE 0 END,
    v_bonus,v_multiplier,m.min_amount,m.max_amount
  ) RETURNING id INTO v_id;

  RETURN jsonb_build_object('deposit_id',v_id,'status','pending','bonus_preview',v_bonus,
    'bonus_accepted',v_bonus>0,'reused',false);
END;
$$;

REVOKE ALL ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.deposit_create_request(
  p_user_id uuid,p_method_code text,p_amount numeric,p_payment_reference text,
  p_sender_account text,p_idempotency_key text
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.deposit_create_request(
    p_user_id,p_method_code,p_amount,p_payment_reference,p_sender_account,p_idempotency_key,false
  );
$$;
REVOKE ALL ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text) TO service_role;
