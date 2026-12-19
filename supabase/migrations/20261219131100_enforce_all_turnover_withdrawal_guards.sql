-- Withdrawal lifecycle now enforces all active turnover obligations.
-- Deposit, Promo, Referral, and the mirrored Project 2 Level/Rebate lock are checked together.
CREATE OR REPLACE FUNCTION public.withdrawal_create_request(p_user_id uuid,p_method text,p_account text,p_account_name text,p_amount numeric,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_existing public.withdrawal_requests%ROWTYPE; v_id uuid; v_new_balance numeric(14,2); p public.withdrawal_policy%ROWTYPE; v_lock jsonb;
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
  RETURN jsonb_build_object('withdrawal_id',v_existing.id,'transaction_id',v_existing.transaction_code,'status',v_existing.status,'rejection_reason',v_existing.rejection_reason,
   'reserved_amount',case when v_existing.status='pending' and not v_existing.funds_debited then v_existing.amount else 0 end,'process_after',v_existing.process_after,'funds_debited',v_existing.funds_debited,'reused',true);
 END IF;
 SELECT * INTO p FROM public.withdrawal_policy WHERE id=true;
 IF NOT coalesce(p.is_enabled,false) THEN RAISE EXCEPTION '%',coalesce(nullif(p.disabled_reason,''),'Withdrawal is currently disabled') USING ERRCODE='42501'; END IF;
 IF p_amount<p.min_amount OR p_amount>p.max_amount THEN RAISE EXCEPTION 'Withdrawal amount must be between % and % BDT',p.min_amount,p.max_amount USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_method_settings WHERE method_code=p_method AND is_enabled) THEN RAISE EXCEPTION 'This withdrawal method is currently unavailable' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.withdrawal_user_blocks WHERE user_id=p_user_id AND is_blocked) THEN RAISE EXCEPTION 'Your account is blocked from withdrawals' USING ERRCODE='42501'; END IF;
 v_lock:=public.withdrawal_get_turnover_lock_status(p_user_id);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_lock->'blocking_turnovers') x WHERE x->>'type'='reward_verification') THEN RAISE EXCEPTION 'Reward turnover verification is unavailable. Please retry shortly.' USING ERRCODE='55000'; END IF;
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT coalesce(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending' AND NOT funds_debited;
 IF p_amount>v_balance-v_reserved THEN RAISE EXCEPTION 'Insufficient available wallet balance' USING ERRCODE='22023'; END IF;
 UPDATE public.wallet_accounts SET balance=balance-p_amount,updated_at=now() WHERE user_id=p_user_id RETURNING balance INTO v_new_balance;
 INSERT INTO public.withdrawal_requests(user_id,payout_method,destination_account,account_holder_name,amount,idempotency_key,status,funds_debited,process_after)
 VALUES(p_user_id,p_method,trim(p_account),nullif(trim(coalesce(p_account_name,'')),''),p_amount,p_idempotency_key,'processing',true,now()+interval '3 minutes') RETURNING id INTO v_id;
 INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
 VALUES(p_user_id,'withdrawal_hold',p_amount,v_new_balance,'withdrawal',v_id,'withdrawal:'||v_id::text||':hold','Withdrawal verification hold ('||p_method||')',p_user_id);
 RETURN jsonb_build_object('withdrawal_id',v_id,'transaction_id',(SELECT transaction_code FROM public.withdrawal_requests WHERE id=v_id),'status','processing','rejection_reason',null,
  'reserved_amount',0,'process_after',now()+interval '3 minutes','funds_debited',true,'balance_after',v_new_balance,'reused',false);
END; $$;

CREATE OR REPLACE FUNCTION public.withdrawal_process_due_requests()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE w public.withdrawal_requests%ROWTYPE; v_balance numeric(14,2); v_reason text; v_processed integer:=0; v_lock jsonb;
BEGIN
 FOR w IN SELECT * FROM public.withdrawal_requests WHERE status='processing' AND process_after IS NOT NULL AND process_after<=now() ORDER BY process_after,created_at FOR UPDATE SKIP LOCKED LIMIT 100 LOOP
  BEGIN
   PERFORM 1 FROM public.wallet_accounts WHERE user_id=w.user_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found for withdrawal %',w.id; END IF;
   v_lock:=public.withdrawal_get_turnover_lock_status(w.user_id);
   IF (v_lock->>'blocked')::boolean THEN
    v_reason:='Withdrawal automatically rejected because turnover is incomplete or could not be verified: '||COALESCE((SELECT string_agg(x->>'type',', ') FROM jsonb_array_elements(v_lock->'blocking_turnovers') x),'turnover');
    UPDATE public.wallet_accounts SET balance=balance+w.amount,updated_at=now() WHERE user_id=w.user_id RETURNING balance INTO v_balance;
    INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    VALUES(w.user_id,'withdrawal_refund',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':refund','Automatic refund for rejected withdrawal',w.user_id)
    ON CONFLICT(idempotency_key) DO NOTHING;
    UPDATE public.withdrawal_requests SET status='rejected',rejection_reason=v_reason,reviewed_at=now(),process_after=null,funds_debited=false WHERE id=w.id AND status='processing' AND funds_debited=true;
   ELSE UPDATE public.withdrawal_requests SET status='pending',process_after=null WHERE id=w.id AND status='processing'; END IF;
   v_processed:=v_processed+1;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
 END LOOP;
 RETURN v_processed;
END; $$;

CREATE OR REPLACE FUNCTION public.withdrawal_review_request(p_admin_id uuid,p_withdrawal_id uuid,p_decision text,p_reason text DEFAULT NULL,p_admin_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE w public.withdrawal_requests%ROWTYPE; v_balance numeric(14,2); v_other_reserved numeric(14,2); v_lock jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.withdrawal_admin_roles WHERE user_id=p_admin_id AND is_active AND role IN ('main_admin','withdrawal_admin')) THEN RAISE EXCEPTION 'Withdrawal Admin permission required' USING ERRCODE='42501'; END IF;
 IF p_decision NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023'; END IF;
 IF p_decision='reject' AND length(trim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'A rejection reason is required' USING ERRCODE='22023'; END IF;
 SELECT * INTO w FROM public.withdrawal_requests WHERE id=p_withdrawal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal request not found' USING ERRCODE='P0002'; END IF;
 IF w.status<>'pending' THEN RETURN jsonb_build_object('withdrawal_id',w.id,'status',w.status,'already_reviewed',true); END IF;
 IF p_decision='reject' THEN
  IF w.funds_debited THEN
   SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=w.user_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
   UPDATE public.wallet_accounts SET balance=balance+w.amount,updated_at=now() WHERE user_id=w.user_id RETURNING balance INTO v_balance;
   INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
   VALUES(w.user_id,'withdrawal_refund',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':refund','Admin refund for rejected withdrawal',p_admin_id) ON CONFLICT(idempotency_key) DO NOTHING;
  END IF;
  UPDATE public.withdrawal_requests SET status='rejected',rejection_reason=trim(p_reason),admin_note=nullif(trim(coalesce(p_admin_note,'')),''),
   reviewed_by=p_admin_id,reviewed_at=now(),funds_debited=false,process_after=null WHERE id=w.id;
  INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state,reason)
  VALUES(p_admin_id,'withdrawal_rejected',w.id,to_jsonb(w),jsonb_build_object('status','rejected','refunded_amount',case when w.funds_debited then w.amount else 0 end),trim(p_reason));
  RETURN jsonb_build_object('withdrawal_id',w.id,'status','rejected','refunded_amount',case when w.funds_debited then w.amount else 0 end,'balance_after',v_balance);
 END IF;
 v_lock:=public.withdrawal_get_turnover_lock_status(w.user_id);
 IF (v_lock->>'blocked')::boolean THEN RAISE EXCEPTION 'Withdrawal approval blocked: turnover incomplete or verification unavailable.' USING ERRCODE='42501'; END IF;
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=w.user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet account not found' USING ERRCODE='P0002'; END IF;
 IF NOT w.funds_debited THEN
  SELECT coalesce(sum(amount),0) INTO v_other_reserved FROM public.withdrawal_requests WHERE user_id=w.user_id AND status='pending' AND NOT funds_debited AND id<>w.id;
  IF v_balance-w.amount<v_other_reserved THEN RAISE EXCEPTION 'Approval would consume funds reserved for other pending withdrawals' USING ERRCODE='22023'; END IF;
  UPDATE public.wallet_accounts SET balance=balance-w.amount,updated_at=now() WHERE user_id=w.user_id RETURNING balance INTO v_balance;
  INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
  VALUES(w.user_id,'withdrawal_debit',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':debit','Approved withdrawal '||w.payout_method,p_admin_id);
 END IF;
 UPDATE public.withdrawal_requests SET status='approved',funds_debited=true,process_after=null,admin_note=nullif(trim(coalesce(p_admin_note,'')),''),
  reviewed_by=p_admin_id,reviewed_at=now() WHERE id=w.id;
 INSERT INTO public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state)
 VALUES(p_admin_id,'withdrawal_approved',w.id,to_jsonb(w),jsonb_build_object('status','approved','debited_amount',w.amount,'balance_after',v_balance));
 RETURN jsonb_build_object('withdrawal_id',w.id,'status','approved','debited_amount',case when w.funds_debited then 0 else w.amount end,'funds_already_held',w.funds_debited,'balance_after',v_balance);
END; $$;

CREATE OR REPLACE FUNCTION public.withdrawal_player_history(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_items jsonb; v_lock jsonb;
BEGIN
 SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=p_user_id;
 SELECT coalesce(sum(amount),0) INTO v_reserved FROM public.withdrawal_requests WHERE user_id=p_user_id AND status='pending' AND NOT funds_debited;
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]'::jsonb) INTO v_items
 FROM (SELECT id,transaction_code,payout_method,amount,status,rejection_reason,created_at,reviewed_at,paid_out_at,process_after FROM public.withdrawal_requests WHERE user_id=p_user_id ORDER BY created_at DESC LIMIT 50) q;
 v_lock:=public.withdrawal_get_turnover_lock_status(p_user_id);
 RETURN jsonb_build_object('balance',coalesce(v_balance,0),'reserved_amount',v_reserved,'available_balance',greatest(coalesce(v_balance,0)-v_reserved,0),
  'turnover_blocked',(v_lock->>'blocked')::boolean,'blocking_turnovers',v_lock->'blocking_turnovers','requests',v_items);
END; $$;
