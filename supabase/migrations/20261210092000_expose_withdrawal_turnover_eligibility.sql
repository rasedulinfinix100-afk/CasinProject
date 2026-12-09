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
