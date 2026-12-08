-- Trusted settlement event processor for the Central Deposit Turnover ledger.
-- Callable only by service_role; Gaming Project must integrate through the authorized bridge.
CREATE OR REPLACE FUNCTION public.deposit_process_turnover_event(
  p_user_id uuid,
  p_event_key text,
  p_event_type text,
  p_stake numeric DEFAULT 0,
  p_returned numeric DEFAULT 0,
  p_settlement_status text DEFAULT 'settled',
  p_observed_balance numeric DEFAULT NULL,
  p_source_reference uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE t public.deposit_turnovers%ROWTYPE;
DECLARE cfg public.deposit_control_settings%ROWTYPE;
DECLARE v_contribution numeric(14,2);
DECLARE v_inserted uuid;
DECLARE v_next public.deposit_turnovers%ROWTYPE;
BEGIN
  IF p_event_key IS NULL OR length(p_event_key) NOT BETWEEN 8 AND 160 THEN
    RAISE EXCEPTION 'Valid event key required' USING ERRCODE='22023';
  END IF;
  IF p_event_type NOT IN ('settled_bet','wallet_balance_check') THEN
    RAISE EXCEPTION 'Unsupported turnover event type' USING ERRCODE='22023';
  END IF;
  IF p_event_type='settled_bet' THEN
    IF p_settlement_status NOT IN ('settled','finalized') THEN
      RETURN jsonb_build_object('processed',false,'reason','non_qualifying_settlement');
    END IF;
    IF coalesce(p_stake,0)<0 OR coalesce(p_returned,0)<0 THEN
      RAISE EXCEPTION 'Invalid settlement values' USING ERRCODE='22023';
    END IF;
    v_contribution:=greatest(round(coalesce(p_stake,0)-coalesce(p_returned,0),2),0);
    IF v_contribution=0 THEN
      RETURN jsonb_build_object('processed',false,'contribution',0,'reason','no_net_loss');
    END IF;
    SELECT * INTO t FROM public.deposit_turnovers
      WHERE user_id=p_user_id AND status='active'
      ORDER BY created_at, id LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('processed',false,'contribution',0,'reason','no_active_turnover'); END IF;
    INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,amount,reason,source_reference)
      VALUES(t.id,p_event_key,'net_loss',v_contribution,'Settled net loss contribution',p_source_reference)
      ON CONFLICT(event_key) DO NOTHING RETURNING id INTO v_inserted;
    IF v_inserted IS NULL THEN RETURN jsonb_build_object('processed',false,'duplicate',true); END IF;
    UPDATE public.deposit_turnovers
      SET completed_amount=least(required_amount,completed_amount+v_contribution),
          remaining_amount=greatest(required_amount-least(required_amount,completed_amount+v_contribution),0)
      WHERE id=t.id RETURNING * INTO t;
    IF t.remaining_amount=0 THEN
      UPDATE public.deposit_turnovers SET status='completed',completed_at=now() WHERE id=t.id;
      INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,reason)
        VALUES(t.id,'turnover:'||t.id::text||':completed','completed','Required turnover completed')
        ON CONFLICT(event_key) DO NOTHING;
      SELECT * INTO v_next FROM public.deposit_turnovers
        WHERE user_id=p_user_id AND status='queued'
        ORDER BY created_at,id LIMIT 1 FOR UPDATE;
      IF FOUND THEN
        UPDATE public.deposit_turnovers SET status='active',activated_at=now() WHERE id=v_next.id;
        INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,reason)
          VALUES(v_next.id,'turnover:'||v_next.id::text||':activated','activated','Activated after previous turnover completed')
          ON CONFLICT(event_key) DO NOTHING;
      END IF;
    END IF;
    RETURN jsonb_build_object('processed',true,'contribution',v_contribution,'turnover_id',t.id,'remaining',t.remaining_amount,'status',CASE WHEN t.remaining_amount=0 THEN 'completed' ELSE 'active' END);
  END IF;

  IF p_observed_balance IS NULL OR p_observed_balance<0 THEN
    RAISE EXCEPTION 'Observed wallet balance required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  IF p_observed_balance>=cfg.loss_balance_threshold THEN
    RETURN jsonb_build_object('processed',false,'cleared',false,'reason','balance_not_below_threshold','threshold',cfg.loss_balance_threshold);
  END IF;
  SELECT * INTO t FROM public.deposit_turnovers
    WHERE user_id=p_user_id AND status='active'
    ORDER BY created_at,id LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('processed',false,'cleared',false,'reason','no_active_turnover'); END IF;
  INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,observed_balance,threshold,reason,source_reference)
    VALUES(t.id,p_event_key,'threshold_clear',p_observed_balance,cfg.loss_balance_threshold,
      'Authoritative wallet balance fell below configured threshold',p_source_reference)
    ON CONFLICT(event_key) DO NOTHING RETURNING id INTO v_inserted;
  IF v_inserted IS NULL THEN RETURN jsonb_build_object('processed',false,'duplicate',true); END IF;
  UPDATE public.deposit_turnovers SET remaining_amount=0,status='cleared',cleared_at=now() WHERE id=t.id;
  SELECT * INTO v_next FROM public.deposit_turnovers
    WHERE user_id=p_user_id AND status='queued'
    ORDER BY created_at,id LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    UPDATE public.deposit_turnovers SET status='active',activated_at=now() WHERE id=v_next.id;
    INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,reason)
      VALUES(v_next.id,'turnover:'||v_next.id::text||':activated','activated','Activated after previous turnover was cleared')
      ON CONFLICT(event_key) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('processed',true,'cleared',true,'turnover_id',t.id,'observed_balance',p_observed_balance,'threshold',cfg.loss_balance_threshold);
END $$;
REVOKE ALL ON FUNCTION public.deposit_process_turnover_event(uuid,text,text,numeric,numeric,text,numeric,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_process_turnover_event(uuid,text,text,numeric,numeric,text,numeric,uuid) TO service_role;

-- Withdrawal check: active and queued turnover both block withdrawal.
CREATE OR REPLACE FUNCTION public.deposit_withdrawal_lock_status(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'blocked', EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')),
    'blocking_turnovers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'remaining',remaining_amount))
      FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION public.deposit_withdrawal_lock_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_withdrawal_lock_status(uuid) TO service_role;
