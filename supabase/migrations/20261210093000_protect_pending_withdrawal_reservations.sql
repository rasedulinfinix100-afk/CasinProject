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
