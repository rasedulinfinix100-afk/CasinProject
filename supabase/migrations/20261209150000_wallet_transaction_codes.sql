-- Stable human-readable Deposit / Withdrawal transaction IDs.
-- Existing UUID primary keys remain unchanged and continue to back all foreign keys/ledger references.
-- IDs are assigned once, backfilled for existing requests, unique, and immutable by application convention.

ALTER TABLE public.deposit_requests ADD COLUMN IF NOT EXISTS transaction_code text;
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS transaction_code text;

CREATE OR REPLACE FUNCTION public.generate_wallet_transaction_code(p_prefix text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code text;
  v_exists boolean;
BEGIN
  IF p_prefix NOT IN ('DP','WD') THEN
    RAISE EXCEPTION 'Invalid transaction ID prefix';
  END IF;
  LOOP
    v_code := p_prefix || lpad(floor(random() * 10000000000)::bigint::text, 10, '0');
    IF p_prefix = 'DP' THEN
      SELECT EXISTS(
        SELECT 1 FROM public.deposit_requests WHERE transaction_code = v_code
      ) INTO v_exists;
    ELSE
      SELECT EXISTS(
        SELECT 1 FROM public.withdrawal_requests WHERE transaction_code = v_code
      ) INTO v_exists;
    END IF;
    EXIT WHEN NOT v_exists;
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE ALL ON FUNCTION public.generate_wallet_transaction_code(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_wallet_transaction_code(text) TO service_role;

UPDATE public.deposit_requests
SET transaction_code = public.generate_wallet_transaction_code('DP')
WHERE transaction_code IS NULL;
UPDATE public.withdrawal_requests
SET transaction_code = public.generate_wallet_transaction_code('WD')
WHERE transaction_code IS NULL;

ALTER TABLE public.deposit_requests
  ALTER COLUMN transaction_code SET DEFAULT public.generate_wallet_transaction_code('DP'),
  ALTER COLUMN transaction_code SET NOT NULL;
ALTER TABLE public.withdrawal_requests
  ALTER COLUMN transaction_code SET DEFAULT public.generate_wallet_transaction_code('WD'),
  ALTER COLUMN transaction_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS deposit_requests_transaction_code_uidx
  ON public.deposit_requests(transaction_code);
CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_requests_transaction_code_uidx
  ON public.withdrawal_requests(transaction_code);
ALTER TABLE public.deposit_requests
  ADD CONSTRAINT deposit_requests_transaction_code_format_chk
  CHECK (transaction_code ~ '^DP[0-9]{10}$');
ALTER TABLE public.withdrawal_requests
  ADD CONSTRAINT withdrawal_requests_transaction_code_format_chk
  CHECK (transaction_code ~ '^WD[0-9]{10}$');

-- Return the public transaction ID when a Deposit is submitted or replayed idempotently.
CREATE OR REPLACE FUNCTION public.deposit_create_request(
  p_user_id uuid, p_method_code text, p_amount numeric,
  p_payment_reference text, p_sender_account text, p_idempotency_key text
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
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount,2) THEN
    RAISE EXCEPTION 'Invalid deposit amount' USING ERRCODE='22023';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing FROM public.deposit_requests
  WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.amount<>p_amount
      OR v_existing.payment_reference<>trim(p_payment_reference)
      OR v_existing.method_code_snapshot<>p_method_code
      OR v_existing.sender_account<>trim(p_sender_account) THEN
      RAISE EXCEPTION 'Idempotency key reused with different request data' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object(
      'deposit_id',v_existing.id,'transaction_id',v_existing.transaction_code,
      'status',v_existing.status,'reused',true
    );
  END IF;
  SELECT * INTO m FROM public.deposit_payment_methods
  WHERE code=p_method_code AND is_active=true AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment method unavailable' USING ERRCODE='22023'; END IF;
  IF p_amount<m.min_amount OR p_amount>m.max_amount THEN
    RAISE EXCEPTION 'Amount outside method limits' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_payment_reference,''))) NOT BETWEEN 3 AND 120
    OR length(trim(coalesce(p_sender_account,''))) NOT BETWEEN 5 AND 40 THEN
    RAISE EXCEPTION 'Payment reference and sender account are required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  v_bonus:=CASE WHEN m.bonus_enabled
    THEN least(round(p_amount*m.bonus_percent/100,2),m.bonus_max_amount) ELSE 0 END;
  v_multiplier:=CASE WHEN v_bonus>0
    THEN cfg.turnover_multiplier_with_bonus ELSE cfg.turnover_multiplier_without_bonus END;
  INSERT INTO public.deposit_requests(
    user_id,method_id,method_code_snapshot,method_name_snapshot,amount,
    payment_reference,sender_account,idempotency_key,bonus_percent_snapshot,
    bonus_amount_snapshot,turnover_multiplier_snapshot,min_amount_snapshot,max_amount_snapshot
  ) VALUES (
    p_user_id,m.id,m.code,m.name,p_amount,trim(p_payment_reference),trim(p_sender_account),
    p_idempotency_key,CASE WHEN v_bonus>0 THEN m.bonus_percent ELSE 0 END,
    v_bonus,v_multiplier,m.min_amount,m.max_amount
  ) RETURNING id INTO v_id;
  RETURN jsonb_build_object(
    'deposit_id',v_id,
    'transaction_id',(SELECT transaction_code FROM public.deposit_requests WHERE id=v_id),
    'status','pending','bonus_preview',v_bonus,'reused',false
  );
END;
$$;

-- Return the public transaction ID when a Withdrawal is submitted or replayed idempotently.
CREATE OR REPLACE FUNCTION public.withdrawal_create_request(
  p_user_id uuid, p_method text, p_account text, p_account_name text,
  p_amount numeric, p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_balance numeric(14,2);
  v_reserved numeric(14,2);
  v_existing public.withdrawal_requests%ROWTYPE;
  v_id uuid;
  p public.withdrawal_policy%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR p_method NOT IN ('bkash','nagad','rocket','upay') THEN
    RAISE EXCEPTION 'Invalid withdrawal details' USING ERRCODE='22023';
  END IF;
  IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) THEN
    RAISE EXCEPTION 'Enter a valid withdrawal amount' USING ERRCODE='22023';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_account,'')))<>11 OR trim(p_account) !~ '^01[3-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Enter a valid Bangladesh mobile wallet number' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.wallet_accounts WHERE user_id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_existing FROM public.withdrawal_requests
  WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.payout_method<>p_method
      OR v_existing.destination_account<>trim(p_account)
      OR v_existing.amount<>p_amount THEN
      RAISE EXCEPTION 'Idempotency key reused with different request details' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object(
      'withdrawal_id',v_existing.id,'transaction_id',v_existing.transaction_code,
      'status',v_existing.status,'reused',true
    );
  END IF;
  SELECT * INTO p FROM public.withdrawal_policy WHERE id=true;
  IF NOT COALESCE(p.is_enabled,false) THEN
    RAISE EXCEPTION '%',COALESCE(NULLIF(p.disabled_reason,''),'Withdrawal is currently disabled')
      USING ERRCODE='42501';
  END IF;
  IF p_amount<p.min_amount OR p_amount>p.max_amount THEN
    RAISE EXCEPTION 'Withdrawal amount must be between % and % BDT',p.min_amount,p.max_amount
      USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.withdrawal_method_settings
    WHERE method_code=p_method AND is_enabled) THEN
    RAISE EXCEPTION 'This withdrawal method is currently unavailable' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT 1 FROM public.withdrawal_user_blocks
    WHERE user_id=p_user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked from withdrawals' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT 1 FROM public.deposit_turnovers
    WHERE user_id=p_user_id AND status IN ('active','queued')) THEN
    RAISE EXCEPTION 'Withdrawal is locked until your turnover is completed' USING ERRCODE='42501';
  END IF;
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
  SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests
    WHERE user_id=p_user_id AND status='pending';
  IF p_amount>v_balance-v_reserved THEN
    RAISE EXCEPTION 'Insufficient available wallet balance' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.withdrawal_requests(
    user_id,payout_method,destination_account,amount,idempotency_key
  ) VALUES(p_user_id,p_method,trim(p_account),p_amount,p_idempotency_key)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object(
    'withdrawal_id',v_id,
    'transaction_id',(SELECT transaction_code FROM public.withdrawal_requests WHERE id=v_id),
    'status','pending','reserved_amount',p_amount,'reused',false
  );
END;
$$;

-- Player Withdrawal history includes the same stable human-readable transaction ID.
CREATE OR REPLACE FUNCTION public.withdrawal_player_history(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_balance numeric(14,2);
  v_reserved numeric(14,2);
  v_items jsonb;
  v_blocked boolean;
  v_turnovers jsonb;
BEGIN
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
  SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests
    WHERE user_id=p_user_id AND status='pending';
  SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
  FROM (
    SELECT id,transaction_code,payout_method,amount,status,rejection_reason,created_at,reviewed_at,paid_out_at
    FROM public.withdrawal_requests WHERE user_id=p_user_id
    ORDER BY created_at DESC LIMIT 50
  ) q;
  SELECT EXISTS(SELECT 1 FROM public.deposit_turnovers
    WHERE user_id=p_user_id AND status IN ('active','queued')) INTO v_blocked;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('status',status,'remaining',remaining_amount)),'[]'::jsonb)
    INTO v_turnovers FROM public.deposit_turnovers
    WHERE user_id=p_user_id AND status IN ('active','queued');
  RETURN jsonb_build_object(
    'balance',COALESCE(v_balance,0),'reserved_amount',v_reserved,
    'available_balance',greatest(COALESCE(v_balance,0)-v_reserved,0),
    'turnover_blocked',v_blocked,'blocking_turnovers',v_turnovers,'requests',v_items
  );
END;
$$;

-- Admin list RPCs accept a server-side search term so older records beyond the first page remain findable.
DROP FUNCTION IF EXISTS public.deposit_admin_list_requests(uuid,text);
CREATE FUNCTION public.deposit_admin_list_requests(
  p_admin_id uuid, p_status text DEFAULT 'pending', p_search text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_requests jsonb;
  v_pending bigint;
  v_approved bigint;
  v_rejected bigint;
  v_pending_amount numeric(14,2);
  v_today_start timestamptz;
  v_search text := NULLIF(trim(p_search),'');
BEGIN
  IF NOT public.deposit_is_main_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Deposit admin permission required' USING ERRCODE='42501';
  END IF;
  IF p_status NOT IN ('pending','approved','rejected','all') THEN
    RAISE EXCEPTION 'Invalid deposit status filter' USING ERRCODE='22023';
  END IF;
  v_today_start := date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka';
  SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb)
  INTO v_requests
  FROM (
    SELECT d.id,d.transaction_code,d.user_id,d.method_name_snapshot,d.amount,d.payment_reference,
      d.sender_account,d.status,d.rejection_reason,d.created_at,d.reviewed_at,
      d.bonus_amount_snapshot,p.game_id
    FROM public.deposit_requests d
    LEFT JOIN public.profiles p ON p.id=d.user_id
    WHERE (p_status='all' OR d.status=p_status)
      AND (v_search IS NULL OR d.transaction_code=upper(v_search)
        OR d.transaction_code ILIKE '%'||v_search||'%'
        OR p.game_id ILIKE '%'||v_search||'%'
        OR d.payment_reference ILIKE '%'||v_search||'%'
        OR d.sender_account ILIKE '%'||v_search||'%')
    ORDER BY d.created_at DESC
    LIMIT CASE WHEN v_search IS NULL THEN 100 ELSE 200 END
  ) q;
  SELECT count(*) INTO v_pending FROM public.deposit_requests WHERE status='pending';
  SELECT count(*) INTO v_approved FROM public.deposit_requests WHERE status='approved' AND reviewed_at>=v_today_start;
  SELECT count(*) INTO v_rejected FROM public.deposit_requests WHERE status='rejected' AND reviewed_at>=v_today_start;
  SELECT COALESCE(sum(amount),0) INTO v_pending_amount FROM public.deposit_requests WHERE status='pending';
  RETURN jsonb_build_object('requests',v_requests,'stats',jsonb_build_object(
    'pending',v_pending,'approved_today',v_approved,'rejected_today',v_rejected,'pending_amount',v_pending_amount));
END;
$$;
REVOKE ALL ON FUNCTION public.deposit_admin_list_requests(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_admin_list_requests(uuid,text,text) TO service_role;

DROP FUNCTION IF EXISTS public.withdrawal_admin_list(uuid,text);
CREATE FUNCTION public.withdrawal_admin_list(
  p_admin_id uuid, p_status text DEFAULT 'pending', p_search text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_items jsonb;
  v_pending bigint;
  v_approved bigint;
  v_rejected bigint;
  v_paid bigint;
  v_pending_amount numeric(14,2);
  v_day timestamptz;
  v_policy jsonb;
  v_methods jsonb;
  v_search text := NULLIF(trim(p_search),'');
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM public.withdrawal_admin_roles
    WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')
  ) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
  IF p_status NOT IN ('pending','approved','paid_out','rejected','all') THEN
    RAISE EXCEPTION 'Invalid status filter' USING ERRCODE='22023';
  END IF;
  v_day:=date_trunc('day',now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka';
  SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb)
  INTO v_items
  FROM (
    SELECT w.id,w.transaction_code,w.user_id,p.game_id,p.phone,w.payout_method,w.destination_account,
      w.amount,w.status,w.rejection_reason,w.admin_note,w.created_at,w.reviewed_at,w.paid_out_at,
      COALESCE((SELECT sum(d.amount) FROM public.deposit_requests d
        WHERE d.user_id=w.user_id AND d.status='approved'),0) AS lifetime_deposit_total,
      COALESCE((SELECT sum(x.amount) FROM public.withdrawal_requests x
        WHERE x.user_id=w.user_id AND x.status='paid_out'),0) AS lifetime_withdrawal_total,
      EXISTS(SELECT 1 FROM public.withdrawal_user_blocks ub
        WHERE ub.user_id=w.user_id AND ub.is_blocked) AS user_withdrawal_blocked,
      (SELECT ub.reason FROM public.withdrawal_user_blocks ub
        WHERE ub.user_id=w.user_id AND ub.is_blocked) AS user_withdrawal_block_reason
    FROM public.withdrawal_requests w
    LEFT JOIN public.profiles p ON p.id=w.user_id
    WHERE (p_status='all' OR w.status=p_status)
      AND (v_search IS NULL OR w.transaction_code=upper(v_search)
        OR w.transaction_code ILIKE '%'||v_search||'%'
        OR p.game_id ILIKE '%'||v_search||'%'
        OR w.destination_account ILIKE '%'||v_search||'%'
        OR w.user_id::text ILIKE '%'||v_search||'%')
    ORDER BY w.created_at DESC
    LIMIT CASE WHEN v_search IS NULL THEN 200 ELSE 200 END
  ) q;
  SELECT count(*) INTO v_pending FROM public.withdrawal_requests WHERE status='pending';
  SELECT count(*) INTO v_approved FROM public.withdrawal_requests WHERE status='approved' AND reviewed_at>=v_day;
  SELECT count(*) INTO v_rejected FROM public.withdrawal_requests WHERE status='rejected' AND reviewed_at>=v_day;
  SELECT count(*) INTO v_paid FROM public.withdrawal_requests WHERE status='paid_out' AND paid_out_at>=v_day;
  SELECT COALESCE(sum(amount),0) INTO v_pending_amount FROM public.withdrawal_requests WHERE status='pending';
  SELECT to_jsonb(p) INTO v_policy FROM public.withdrawal_policy p WHERE id=true;
  SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY method_code),'[]'::jsonb) INTO v_methods
    FROM public.withdrawal_method_settings m;
  RETURN jsonb_build_object(
    'requests',v_items,
    'stats',jsonb_build_object('pending',v_pending,'approved_today',v_approved,
      'rejected_today',v_rejected,'paid_out_today',v_paid,'pending_amount',v_pending_amount),
    'policy',v_policy,'methods',v_methods
  );
END;
$$;
REVOKE ALL ON FUNCTION public.withdrawal_admin_list(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_list(uuid,text,text) TO service_role;

COMMENT ON COLUMN public.deposit_requests.transaction_code IS 'Immutable player/admin-facing transaction ID, format DP plus 10 digits.';
COMMENT ON COLUMN public.withdrawal_requests.transaction_code IS 'Immutable player/admin-facing transaction ID, format WD plus 10 digits.';

CREATE OR REPLACE FUNCTION public.prevent_wallet_transaction_code_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.transaction_code IS DISTINCT FROM OLD.transaction_code THEN
    RAISE EXCEPTION 'Transaction ID is immutable';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_wallet_transaction_code_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_wallet_transaction_code_change() TO service_role;
CREATE TRIGGER deposit_transaction_code_immutable
  BEFORE UPDATE OF transaction_code ON public.deposit_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_wallet_transaction_code_change();
CREATE TRIGGER withdrawal_transaction_code_immutable
  BEFORE UPDATE OF transaction_code ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_wallet_transaction_code_change();
