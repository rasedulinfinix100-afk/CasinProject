-- Add per-user Withdrawal restriction state to the authorized Admin request list.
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
  COALESCE((SELECT sum(x.amount) FROM public.withdrawal_requests x WHERE x.user_id=w.user_id AND x.status='paid_out'),0) AS lifetime_withdrawal_total,
  EXISTS(SELECT 1 FROM public.withdrawal_user_blocks ub WHERE ub.user_id=w.user_id AND ub.is_blocked) AS user_withdrawal_blocked,
  (SELECT ub.reason FROM public.withdrawal_user_blocks ub WHERE ub.user_id=w.user_id AND ub.is_blocked) AS user_withdrawal_block_reason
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
REVOKE ALL ON FUNCTION public.withdrawal_admin_list(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_admin_list(uuid,text) TO service_role;
