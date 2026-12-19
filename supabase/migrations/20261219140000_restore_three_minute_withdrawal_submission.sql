-- Restore original 3-minute withdrawal submission behavior.
-- Incomplete turnover is checked after the existing processing hold by withdrawal_process_due_requests.
CREATE OR REPLACE FUNCTION public.withdrawal_create_request(p_user_id uuid,p_method text,p_account text,p_account_name text,p_amount numeric,p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_balance numeric(14,2); v_reserved numeric(14,2); v_existing public.withdrawal_requests%ROWTYPE; v_id uuid; v_new_balance numeric(14,2); p public.withdrawal_policy%ROWTYPE;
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
