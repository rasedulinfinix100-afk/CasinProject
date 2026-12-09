-- Additive Withdrawal policy, method controls, user blocks and Paid Out lifecycle.
-- Existing Deposit/Auth/Profile objects and functions are not altered.
ALTER TABLE public.withdrawal_requests DROP CONSTRAINT IF EXISTS withdrawal_requests_payout_method_check;
ALTER TABLE public.withdrawal_requests ADD CONSTRAINT withdrawal_requests_payout_method_check CHECK (payout_method IN ('bkash','nagad','rocket','upay'));
ALTER TABLE public.withdrawal_requests DROP CONSTRAINT IF EXISTS withdrawal_requests_status_check;
ALTER TABLE public.withdrawal_requests ADD CONSTRAINT withdrawal_requests_status_check CHECK (status IN ('pending','approved','paid_out','rejected'));
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS paid_out_by uuid NULL REFERENCES public.profiles(id);
ALTER TABLE public.withdrawal_requests ADD COLUMN IF NOT EXISTS paid_out_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS public.withdrawal_policy (
 id boolean PRIMARY KEY DEFAULT true CHECK (id=true),
 is_enabled boolean NOT NULL DEFAULT false,
 disabled_reason text NULL,
 min_amount numeric(14,2) NOT NULL DEFAULT 1 CHECK (min_amount>0),
 max_amount numeric(14,2) NOT NULL DEFAULT 1000000 CHECK (max_amount>=min_amount),
 updated_by uuid NULL REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.withdrawal_policy(id,is_enabled,disabled_reason,min_amount,max_amount)
VALUES(true,false,'Withdrawal setup is not complete. Please check again later.',1,1000000)
ON CONFLICT(id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.withdrawal_method_settings (
 method_code text PRIMARY KEY CHECK(method_code IN ('bkash','nagad','rocket','upay')),
 is_enabled boolean NOT NULL DEFAULT true,
 updated_by uuid NULL REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.withdrawal_method_settings(method_code,is_enabled)
VALUES('bkash',true),('nagad',true),('rocket',true),('upay',true)
ON CONFLICT(method_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.withdrawal_user_blocks (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
 is_blocked boolean NOT NULL DEFAULT true,
 reason text NOT NULL CHECK(char_length(trim(reason))>=3),
 updated_by uuid NOT NULL REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.withdrawal_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_method_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_user_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.withdrawal_policy,public.withdrawal_method_settings,public.withdrawal_user_blocks FROM PUBLIC,anon,authenticated;
GRANT ALL ON TABLE public.withdrawal_policy,public.withdrawal_method_settings,public.withdrawal_user_blocks TO service_role;
GRANT ALL ON TABLE public.withdrawal_requests TO service_role;

CREATE OR REPLACE FUNCTION public.withdrawal_get_config(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p public.withdrawal_policy%ROWTYPE; v_methods jsonb; v_block public.withdrawal_user_blocks%ROWTYPE;
BEGIN
 SELECT * INTO p FROM public.withdrawal_policy WHERE id=true;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('code',m.method_code,'name',CASE m.method_code WHEN 'bkash' THEN 'bKash' WHEN 'nagad' THEN 'Nagad' WHEN 'rocket' THEN 'Rocket' ELSE 'Upay' END,'enabled',m.is_enabled) ORDER BY CASE m.method_code WHEN 'bkash' THEN 1 WHEN 'nagad' THEN 2 WHEN 'rocket' THEN 3 ELSE 4 END),'[]'::jsonb) INTO v_methods FROM public.withdrawal_method_settings m;
 SELECT * INTO v_block FROM public.withdrawal_user_blocks WHERE user_id=p_user_id AND is_blocked;
 RETURN jsonb_build_object('enabled',COALESCE(p.is_enabled,false),'disabled_reason',p.disabled_reason,'min_amount',COALESCE(p.min_amount,1),'max_amount',COALESCE(p.max_amount,1000000),'methods',v_methods,'user_blocked',FOUND,'user_block_reason',v_block.reason);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_create_request(p_user_id uuid,p_method text,p_account text,p_account_name text,p_amount numeric,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_existing public.withdrawal_requests%ROWTYPE; v_id uuid; p public.withdrawal_policy%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_method NOT IN ('bkash','nagad','rocket','upay') THEN RAISE EXCEPTION 'Invalid withdrawal details' USING ERRCODE='22023'; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'Enter a valid withdrawal amount' USING ERRCODE='22023'; END IF;
 IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023'; END IF;
 IF length(trim(coalesce(p_account,'')))<>11 OR trim(p_account) !~ '^01[3-9][0-9]{8}$' THEN RAISE EXCEPTION 'Enter a valid Bangladesh mobile wallet number' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.wallet_accounts WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO v_existing FROM public.withdrawal_requests WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
 IF FOUND THEN
  IF v_existing.payout_method<>p_method OR v_existing.destination_account<>trim(p_account) OR v_existing.amount<>p_amount THEN RAISE EXCEPTION 'Idempotency key reused with different request details' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('withdrawal_id',v_existing.id,'status',v_existing.status,'reused',true);
 END IF;
 SELECT * INTO p FROM public.withdrawal_policy WHERE id=true;
 IF NOT COALESCE(p.is_enabled,false) THEN RAISE EXCEPTION '%',COALESCE(NULLIF(p.disabled_reason,''),'Withdrawal is currently disabled') USING ERRCODE='42501'; END IF;
 IF p_amount<p.min_amount OR p_amount>p.max_amount THEN RAISE EXCEPTION 'Withdrawal amount must be between % and % BDT',p.min_amount,p.max_amount USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_method_settings WHERE method_code=p_method AND is_enabled) THEN RAISE EXCEPTION 'This withdrawal method is currently unavailable' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.withdrawal_user_blocks WHERE user_id=p_user_id AND is_blocked) THEN RAISE EXCEPTION 'Your account is blocked from withdrawals' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) THEN RAISE EXCEPTION 'Withdrawal is locked until your turnover is completed' USING ERRCODE='42501'; END IF;
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending';
 IF p_amount>v_balance-v_reserved THEN RAISE EXCEPTION 'Insufficient available wallet balance' USING ERRCODE='22023'; END IF;
 INSERT INTO public.withdrawal_requests(user_id,payout_method,destination_account,amount,idempotency_key)
 VALUES(p_user_id,p_method,trim(p_account),p_amount,p_idempotency_key) RETURNING id INTO v_id;
 RETURN jsonb_build_object('withdrawal_id',v_id,'status','pending','reserved_amount',p_amount,'reused',false);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_player_history(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_items jsonb; v_blocked boolean; v_turnovers jsonb;
BEGIN
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending';
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT id,payout_method,amount,status,rejection_reason,created_at,reviewed_at,paid_out_at FROM public.withdrawal_requests WHERE user_id=p_user_id ORDER BY created_at DESC LIMIT 50) q;
 SELECT EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) INTO v_blocked;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('status',status,'remaining',remaining_amount)),'[]'::jsonb) INTO v_turnovers FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued');
 RETURN jsonb_build_object('balance',COALESCE(v_balance,0),'reserved_amount',v_reserved,'available_balance',greatest(COALESCE(v_balance,0)-v_reserved,0),'turnover_blocked',v_blocked,'blocking_turnovers',v_turnovers,'requests',v_items);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_admin_list(p_admin_id uuid,p_status text DEFAULT 'pending')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_items jsonb; v_pending bigint; v_approved bigint; v_rejected bigint; v_paid bigint; v_pending_amount numeric(14,2); v_day timestamptz; v_policy jsonb; v_methods jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_status NOT IN ('pending','approved','paid_out','rejected','all') THEN RAISE EXCEPTION 'Invalid status filter' USING ERRCODE='22023'; END IF;
 v_day:=date_trunc('day',now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka';
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT w.id,w.user_id,p.game_id,p.phone,w.payout_method,w.destination_account,w.amount,w.status,w.rejection_reason,w.admin_note,w.created_at,w.reviewed_at,w.paid_out_at,
  COALESCE((SELECT sum(d.amount) FROM public.deposit_requests d WHERE d.user_id=w.user_id AND d.status='approved'),0) AS lifetime_deposit_total,
  COALESCE((SELECT sum(x.amount) FROM public.withdrawal_requests x WHERE x.user_id=w.user_id AND x.status='paid_out'),0) AS lifetime_withdrawal_total
 FROM public.withdrawal_requests w LEFT JOIN public.profiles p ON p.id=w.user_id WHERE p_status='all' OR w.status=p_status ORDER BY w.created_at DESC LIMIT 200) q;
 SELECT count(*) INTO v_pending FROM public.withdrawal_requests WHERE status='pending';
 SELECT count(*) INTO v_approved FROM public.withdrawal_requests WHERE status='approved' AND reviewed_at>=v_day;
 SELECT count(*) INTO v_rejected FROM public.withdrawal_requests WHERE status='rejected' AND reviewed_at>=v_day;
 SELECT count(*) INTO v_paid FROM public.withdrawal_requests WHERE status='paid_out' AND paid_out_at>=v_day;
 SELECT COALESCE(sum(amount),0) INTO v_pending_amount FROM public.withdrawal_requests WHERE status='pending';
 SELECT to_jsonb(p) INTO v_policy FROM public.withdrawal_policy p WHERE id=true;
 SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY method_code),'[]'::jsonb) INTO v_methods FROM public.withdrawal_method_settings m;
 RETURN jsonb_build_object('requests',v_items,'stats',jsonb_build_object('pending',v_pending,'approved_today',v_approved,'rejected_today',v_rejected,'paid_out_today',v_paid,'pending_amount',v_pending_amount),'policy',v_policy,'methods',v_methods);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_admin_save_policy(p_admin_id uuid,p_enabled boolean,p_disabled_reason text,p_min_amount numeric,p_max_amount numeric,p_methods jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_min_amount IS NULL OR p_max_amount IS NULL OR p_min_amount<=0 OR p_max_amount<p_min_amount OR p_max_amount>999999999999 THEN RAISE EXCEPTION 'Invalid minimum or maximum withdrawal amount' USING ERRCODE='22023'; END IF;
 IF NOT p_enabled AND length(trim(coalesce(p_disabled_reason,'')))<3 THEN RAISE EXCEPTION 'A reason is required when Withdrawal is disabled' USING ERRCODE='22023'; END IF;
 IF jsonb_typeof(p_methods)<>'array' OR jsonb_array_length(p_methods)<>4 THEN RAISE EXCEPTION 'All four supported withdrawal methods must be configured' USING ERRCODE='22023'; END IF;
 UPDATE public.withdrawal_policy SET is_enabled=p_enabled,disabled_reason=CASE WHEN p_enabled THEN NULL ELSE trim(p_disabled_reason) END,min_amount=p_min_amount,max_amount=p_max_amount,updated_by=p_admin_id,updated_at=now() WHERE id=true;
 FOR m IN SELECT * FROM jsonb_array_elements(p_methods) LOOP
  IF m->>'code' NOT IN ('bkash','nagad','rocket','upay') OR jsonb_typeof(m->'enabled')<>'boolean' THEN RAISE EXCEPTION 'Invalid withdrawal method settings' USING ERRCODE='22023'; END IF;
  INSERT INTO public.withdrawal_method_settings(method_code,is_enabled,updated_by,updated_at) VALUES(m->>'code',(m->>'enabled')::boolean,p_admin_id,now())
  ON CONFLICT(method_code) DO UPDATE SET is_enabled=EXCLUDED.is_enabled,updated_by=EXCLUDED.updated_by,updated_at=now();
 END LOOP;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,before_state,after_state)
 VALUES(p_admin_id,'withdrawal_policy_updated',NULL,jsonb_build_object('enabled',p_enabled,'disabled_reason',CASE WHEN p_enabled THEN NULL ELSE trim(p_disabled_reason) END,'min_amount',p_min_amount,'max_amount',p_max_amount,'methods',p_methods));
 RETURN jsonb_build_object('saved',true);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_admin_set_user_block(p_admin_id uuid,p_user_id uuid,p_blocked boolean,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_before jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_user_id IS NULL OR p_user_id=p_admin_id THEN RAISE EXCEPTION 'Invalid target user' USING ERRCODE='22023'; END IF;
 IF length(trim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'A reason is required to block or unblock a user' USING ERRCODE='22023'; END IF;
 SELECT to_jsonb(b) INTO v_before FROM public.withdrawal_user_blocks b WHERE user_id=p_user_id;
 IF p_blocked THEN
  INSERT INTO public.withdrawal_user_blocks(user_id,is_blocked,reason,updated_by,updated_at) VALUES(p_user_id,true,trim(p_reason),p_admin_id,now())
  ON CONFLICT(user_id) DO UPDATE SET is_blocked=true,reason=EXCLUDED.reason,updated_by=EXCLUDED.updated_by,updated_at=now();
 ELSE
  DELETE FROM public.withdrawal_user_blocks WHERE user_id=p_user_id;
 END IF;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state,reason)
 VALUES(p_admin_id,CASE WHEN p_blocked THEN 'withdrawal_user_blocked' ELSE 'withdrawal_user_unblocked' END,p_user_id,v_before,CASE WHEN p_blocked THEN jsonb_build_object('is_blocked',true,'reason',trim(p_reason)) ELSE jsonb_build_object('is_blocked',false) END,trim(p_reason));
 RETURN jsonb_build_object('user_id',p_user_id,'blocked',p_blocked);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_admin_mark_paid_out(p_admin_id uuid,p_withdrawal_id uuid,p_admin_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE w public.withdrawal_requests%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=p_withdrawal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found' USING ERRCODE='P0002'; END IF;
 IF w.status='paid_out' THEN RETURN jsonb_build_object('withdrawal_id',w.id,'status','paid_out','already_marked',true); END IF;
 IF w.status<>'approved' THEN RAISE EXCEPTION 'Only an approved withdrawal can be marked Paid Out' USING ERRCODE='22023'; END IF;
 UPDATE public.withdrawal_requests SET status='paid_out',paid_out_by=p_admin_id,paid_out_at=now(),admin_note=COALESCE(NULLIF(trim(coalesce(p_admin_note,'')),''),admin_note) WHERE id=w.id;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state)
 VALUES(p_admin_id,'withdrawal_paid_out',w.id,to_jsonb(w),jsonb_build_object('status','paid_out','external_payout_confirmed_by_admin',true));
 RETURN jsonb_build_object('withdrawal_id',w.id,'status','paid_out','external_payout_confirmed_by_admin',true);
END $$;

CREATE OR REPLACE FUNCTION public.withdrawal_review_request(p_admin_id uuid,p_withdrawal_id uuid,p_decision text,p_reason text DEFAULT NULL,p_admin_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE w public.withdrawal_requests%ROWTYPE; v_balance numeric(14,2); v_other_reserved numeric(14,2);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_decision NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023'; END IF;
 IF p_decision='reject' AND length(trim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'A rejection reason is required' USING ERRCODE='22023'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=p_withdrawal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found' USING ERRCODE='P0002'; END IF;
 IF w.status<>'pending' THEN RETURN jsonb_build_object('withdrawal_id',w.id,'status',w.status,'already_reviewed',true); END IF;
 IF p_decision='reject' THEN
  UPDATE public.withdrawal_requests SET status='rejected',rejection_reason=trim(p_reason),admin_note=NULLIF(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now() WHERE id=w.id;
  INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state,reason) VALUES(p_admin_id,'withdrawal_rejected',w.id,to_jsonb(w),jsonb_build_object('status','rejected'),trim(p_reason));
  RETURN jsonb_build_object('withdrawal_id',w.id,'status','rejected','reserved_amount_released',w.amount);
 END IF;
 IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=w.user_id AND status IN ('active','queued')) THEN RAISE EXCEPTION 'Withdrawal approval blocked by active turnover' USING ERRCODE='42501'; END IF;
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=w.user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
 SELECT COALESCE(sum(amount),0) INTO v_other_reserved FROM public.withdrawal_requests WHERE user_id=w.user_id AND status='pending' AND id<>w.id;
 IF v_balance-w.amount<v_other_reserved THEN RAISE EXCEPTION 'Approval would consume funds reserved for other pending withdrawals' USING ERRCODE='22023'; END IF;
 UPDATE public.wallet_accounts SET balance=balance-w.amount,updated_at=now() WHERE user_id=w.user_id RETURNING balance INTO v_balance;
 INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
 VALUES(w.user_id,'withdrawal_debit',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':debit','Approved withdrawal '||w.payout_method,p_admin_id);
 UPDATE public.withdrawal_requests SET status='approved',admin_note=NULLIF(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now() WHERE id=w.id;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state)
 VALUES(p_admin_id,'withdrawal_approved',w.id,to_jsonb(w),jsonb_build_object('status','approved','debited_amount',w.amount,'balance_after',v_balance));
 RETURN jsonb_build_object('withdrawal_id',w.id,'status','approved','debited_amount',w.amount,'balance_after',v_balance);
END $$;

REVOKE ALL ON FUNCTION public.withdrawal_get_config(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_create_request(uuid,text,text,text,numeric,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_player_history(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_admin_list(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_admin_save_policy(uuid,boolean,text,numeric,numeric,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_admin_set_user_block(uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_admin_mark_paid_out(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_get_config(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_create_request(uuid,text,text,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_player_history(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_list(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_save_policy(uuid,boolean,text,numeric,numeric,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_set_user_block(uuid,uuid,boolean,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_mark_paid_out(uuid,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) TO service_role;
