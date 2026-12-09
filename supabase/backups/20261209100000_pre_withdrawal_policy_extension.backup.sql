-- PRE-EXTENSION SOURCE BACKUP for Central Supabase Withdrawal objects.
-- This is a source-level reconstruction backup, not a full database dump.
-- Captured before the additive Withdrawal policy/lifecycle extension.
-- Existing live definitions were cross-checked against information_schema and pg_constraint.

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

-- Trusted server-only RPC definitions follow.

CREATE OR REPLACE FUNCTION public.withdrawal_create_request(p_user_id uuid,p_method text,p_account text,p_account_name text,p_amount numeric,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_existing public.withdrawal_requests%ROWTYPE; v_id uuid;
BEGIN
 IF p_user_id IS NULL OR p_method NOT IN ('bkash','nagad','rocket','bank') THEN RAISE EXCEPTION 'Invalid withdrawal details' USING ERRCODE='22023'; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'Enter a valid withdrawal amount' USING ERRCODE='22023'; END IF;
 IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023'; END IF;
 IF length(trim(coalesce(p_account,''))) NOT BETWEEN 8 AND 34 THEN RAISE EXCEPTION 'Invalid payout account' USING ERRCODE='22023'; END IF;
 IF p_method='bank' AND length(trim(coalesce(p_account_name,''))) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Bank account holder name is required' USING ERRCODE='22023'; END IF;
 IF p_method<>'bank' AND trim(p_account) !~ '^01[3-9][0-9]{8} in the database migration history for this deployment.
-- Functions: withdrawal_create_request, withdrawal_player_history, withdrawal_admin_list, withdrawal_review_request.
-- Each function is SECURITY DEFINER, has a fixed search_path, and is executable by service_role only.
 THEN RAISE EXCEPTION 'Enter a valid Bangladesh mobile wallet number' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.wallet_accounts WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO v_existing FROM public.withdrawal_requests WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
 IF FOUND THEN
  IF v_existing.payout_method<>p_method OR v_existing.destination_account<>trim(p_account) OR v_existing.amount<>p_amount THEN RAISE EXCEPTION 'Idempotency key reused with different request details' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('withdrawal_id',v_existing.id,'status',v_existing.status,'reused',true);
 END IF;
 IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) THEN RAISE EXCEPTION 'Withdrawal is locked until your turnover is completed' USING ERRCODE='42501'; END IF;
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending';
 IF p_amount>v_balance-v_reserved THEN RAISE EXCEPTION 'Insufficient available wallet balance' USING ERRCODE='22023'; END IF;
 INSERT INTO public.withdrawal_requests(user_id,payout_method,destination_account,account_holder_name,amount,idempotency_key)
 VALUES(p_user_id,p_method,trim(p_account),NULLIF(trim(coalesce(p_account_name,'')),''),p_amount,p_idempotency_key) RETURNING id INTO v_id;
 RETURN jsonb_build_object('withdrawal_id',v_id,'status','pending','reserved_amount',p_amount,'reused',false);
END $;

CREATE OR REPLACE FUNCTION public.withdrawal_player_history(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_items jsonb; v_blocked boolean; v_turnovers jsonb;
BEGIN
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending';
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT id,payout_method,amount,status,rejection_reason,created_at,reviewed_at FROM public.withdrawal_requests WHERE user_id=p_user_id ORDER BY created_at DESC LIMIT 50) q;
 SELECT EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) INTO v_blocked;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('status',status,'remaining',remaining_amount)),'[]'::jsonb) INTO v_turnovers
 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued');
 RETURN jsonb_build_object('balance',COALESCE(v_balance,0),'reserved_amount',v_reserved,'available_balance',greatest(COALESCE(v_balance,0)-v_reserved,0),'turnover_blocked',v_blocked,'blocking_turnovers',v_turnovers,'requests',v_items);
END $;

CREATE OR REPLACE FUNCTION public.withdrawal_admin_list(p_admin_id uuid,p_status text DEFAULT 'pending')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $
DECLARE v_items jsonb; v_pending bigint; v_approved bigint; v_rejected bigint; v_pending_amount numeric(14,2); v_day timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_status NOT IN ('pending','approved','rejected','all') THEN RAISE EXCEPTION 'Invalid status filter' USING ERRCODE='22023'; END IF;
 v_day:=date_trunc('day',now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka';
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT w.id,w.user_id,p.game_id,p.phone,w.payout_method,w.destination_account,w.account_holder_name,w.amount,w.status,w.rejection_reason,w.admin_note,w.created_at,w.reviewed_at
 FROM public.withdrawal_requests w LEFT JOIN public.profiles p ON p.id=w.user_id WHERE p_status='all' OR w.status=p_status ORDER BY w.created_at DESC LIMIT 200) q;
 SELECT count(*) INTO v_pending FROM public.withdrawal_requests WHERE status='pending';
 SELECT count(*) INTO v_approved FROM public.withdrawal_requests WHERE status='approved' AND reviewed_at>=v_day;
 SELECT count(*) INTO v_rejected FROM public.withdrawal_requests WHERE status='rejected' AND reviewed_at>=v_day;
 SELECT COALESCE(sum(amount),0) INTO v_pending_amount FROM public.withdrawal_requests WHERE status='pending';
 RETURN jsonb_build_object('requests',v_items,'stats',jsonb_build_object('pending',v_pending,'approved_today',v_approved,'rejected_today',v_rejected,'pending_amount',v_pending_amount));
END $;

CREATE OR REPLACE FUNCTION public.withdrawal_review_request(p_admin_id uuid,p_withdrawal_id uuid,p_decision text,p_reason text DEFAULT NULL,p_admin_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $
DECLARE w public.withdrawal_requests%ROWTYPE; v_balance numeric(14,2);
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
 IF NOT FOUND OR v_balance<w.amount THEN RAISE EXCEPTION 'Insufficient wallet balance at approval time' USING ERRCODE='22023'; END IF;
 UPDATE public.wallet_accounts SET balance=balance-w.amount,updated_at=now() WHERE user_id=w.user_id RETURNING balance INTO v_balance;
 INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
 VALUES(w.user_id,'withdrawal_debit',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':debit','Approved withdrawal '||w.payout_method,p_admin_id);
 UPDATE public.withdrawal_requests SET status='approved',admin_note=NULLIF(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now() WHERE id=w.id;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state)
 VALUES(p_admin_id,'withdrawal_approved',w.id,to_jsonb(w),jsonb_build_object('status','approved','debited_amount',w.amount,'balance_after',v_balance));
 RETURN jsonb_build_object('withdrawal_id',w.id,'status','approved','debited_amount',w.amount,'balance_after',v_balance);
END $;

REVOKE ALL ON FUNCTION public.withdrawal_create_request(uuid,text,text,text,numeric,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_player_history(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_admin_list(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_create_request(uuid,text,text,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_player_history(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_list(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) TO service_role;
 in the database migration history for this deployment.
-- Functions: withdrawal_create_request, withdrawal_player_history, withdrawal_admin_list, withdrawal_review_request.
-- Each function is SECURITY DEFINER, has a fixed search_path, and is executable by service_role only.


-- Follow-up deployed definition: turnover history
-- Add the authoritative turnover eligibility details to the player withdrawal history response.
CREATE OR REPLACE FUNCTION public.withdrawal_player_history(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_items jsonb; v_blocked boolean; v_turnovers jsonb;
BEGIN
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT COALESCE(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending';
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT id,payout_method,amount,status,rejection_reason,created_at,reviewed_at FROM public.withdrawal_requests WHERE user_id=p_user_id ORDER BY created_at DESC LIMIT 50) q;
 SELECT EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) INTO v_blocked;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('status',status,'remaining',remaining_amount)),'[]'::jsonb) INTO v_turnovers
 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued');
 RETURN jsonb_build_object('balance',COALESCE(v_balance,0),'reserved_amount',v_reserved,'available_balance',greatest(COALESCE(v_balance,0)-v_reserved,0),'turnover_blocked',v_blocked,'blocking_turnovers',v_turnovers,'requests',v_items);
END $$;
REVOKE ALL ON FUNCTION public.withdrawal_player_history(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_player_history(uuid) TO service_role;


-- Follow-up deployed definition: pending reservation protection
-- Preserve other pending withdrawal reservations when approving a request.
CREATE OR REPLACE FUNCTION public.withdrawal_review_request(
 p_admin_id uuid,p_withdrawal_id uuid,p_decision text,p_reason text DEFAULT NULL,p_admin_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
REVOKE ALL ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_review_request(uuid,uuid,text,text,text) TO service_role;
