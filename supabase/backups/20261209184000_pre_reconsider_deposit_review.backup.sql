-- Pre-change exact live definition of public.deposit_review_request.
-- Captured read-only from Central Supabase fvoufgrczbtjryguyekk on 2026-12-09.
-- Restore reference only; this file is not a full database backup.

CREATE OR REPLACE FUNCTION public.deposit_review_request(p_admin_id uuid, p_deposit_id uuid, p_decision text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d public.deposit_requests%ROWTYPE; cfg public.deposit_control_settings%ROWTYPE; v_balance numeric(14,2); v_bonus numeric(14,2); v_required numeric(14,2); v_turnover_id uuid;
BEGIN
  IF NOT public.deposit_is_main_admin(p_admin_id) THEN RAISE EXCEPTION 'Deposit admin permission required' USING ERRCODE='42501'; END IF;
  IF p_decision NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023'; END IF;
  IF p_decision='reject' AND length(trim(coalesce(p_reason,'')))<3 THEN RAISE EXCEPTION 'Rejection reason is required' USING ERRCODE='22023'; END IF;
  SELECT * INTO d FROM public.deposit_requests WHERE id=p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found' USING ERRCODE='P0002'; END IF;
  IF d.status<>'pending' THEN RETURN jsonb_build_object('deposit_id',d.id,'status',d.status,'already_reviewed',true); END IF;
  IF p_decision='reject' THEN
    UPDATE public.deposit_requests SET status='rejected',rejection_reason=trim(p_reason),reviewed_by=p_admin_id,reviewed_at=now() WHERE id=d.id;
    INSERT INTO public.deposit_admin_audit(actor_id,action,target_type,target_id,before_state,after_state,reason) VALUES(p_admin_id,'deposit_rejected','deposit',d.id,to_jsonb(d),jsonb_build_object('status','rejected'),trim(p_reason));
    RETURN jsonb_build_object('deposit_id',d.id,'status','rejected');
  END IF;
  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  v_bonus:=d.bonus_amount_snapshot; v_required:=round((d.amount+v_bonus)*d.turnover_multiplier_snapshot,2);
  INSERT INTO public.wallet_accounts(user_id,balance) VALUES(d.user_id,0) ON CONFLICT(user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=d.user_id FOR UPDATE;
  UPDATE public.wallet_accounts SET balance=balance+d.amount,updated_at=now() WHERE user_id=d.user_id RETURNING balance INTO v_balance;
  INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    VALUES(d.user_id,'deposit_credit',d.amount,v_balance,'deposit',d.id,'deposit:'||d.id::text||':principal','Approved deposit '||d.method_name_snapshot,p_admin_id);
  IF v_bonus>0 THEN
    UPDATE public.wallet_accounts SET balance=balance+v_bonus,updated_at=now() WHERE user_id=d.user_id RETURNING balance INTO v_balance;
    INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
      VALUES(d.user_id,'bonus_credit',v_bonus,v_balance,'deposit',d.id,'deposit:'||d.id::text||':bonus','Deposit bonus',p_admin_id);
  END IF;
  INSERT INTO public.deposit_turnovers(deposit_id,user_id,deposit_amount,bonus_amount,multiplier,required_amount,completed_amount,remaining_amount,status,config_snapshot)
  VALUES(d.id,d.user_id,d.amount,v_bonus,d.turnover_multiplier_snapshot,v_required,0,v_required,
    CASE WHEN EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=d.user_id AND status='active') THEN 'queued' WHEN v_required=0 THEN 'completed' ELSE 'active' END,
    jsonb_build_object('bonus_percent',d.bonus_percent_snapshot,'turnover_multiplier',d.turnover_multiplier_snapshot,'loss_balance_threshold',cfg.loss_balance_threshold,'method_code',d.method_code_snapshot))
  RETURNING id INTO v_turnover_id;
  IF v_required=0 THEN UPDATE public.deposit_turnovers SET completed_at=now() WHERE id=v_turnover_id;
  ELSE
    UPDATE public.deposit_turnovers SET activated_at=now() WHERE id=v_turnover_id AND status='active';
    IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE id=v_turnover_id AND status='active') THEN
      INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,reason) VALUES(v_turnover_id,'turnover:'||v_turnover_id::text||':activated','activated','Activated after deposit approval');
    END IF;
  END IF;
  UPDATE public.deposit_requests SET status='approved',reviewed_by=p_admin_id,reviewed_at=now() WHERE id=d.id;
  INSERT INTO public.deposit_admin_audit(actor_id,action,target_type,target_id,before_state,after_state) VALUES(p_admin_id,'deposit_approved','deposit',d.id,to_jsonb(d),jsonb_build_object('status','approved','bonus',v_bonus,'turnover_id',v_turnover_id));
  RETURN jsonb_build_object('deposit_id',d.id,'status','approved','credited_amount',d.amount+v_bonus,'bonus_amount',v_bonus,'turnover_id',v_turnover_id,'turnover_required',v_required);
END $function$;