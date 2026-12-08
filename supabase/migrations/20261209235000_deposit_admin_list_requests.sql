CREATE OR REPLACE FUNCTION public.deposit_admin_list_requests(p_admin_id uuid, p_status text DEFAULT 'pending')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_requests jsonb;
  v_pending bigint;
  v_approved bigint;
  v_rejected bigint;
  v_pending_amount numeric(14,2);
  v_today_start timestamptz;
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
    SELECT d.id,d.user_id,d.method_name_snapshot,d.amount,d.payment_reference,
           d.sender_account,d.status,d.rejection_reason,d.created_at,d.reviewed_at,
           d.bonus_amount_snapshot,p.game_id
    FROM public.deposit_requests d
    LEFT JOIN public.profiles p ON p.id=d.user_id
    WHERE (p_status='all' OR d.status=p_status)
    ORDER BY d.created_at DESC
    LIMIT 100
  ) q;
  SELECT count(*) INTO v_pending FROM public.deposit_requests WHERE status='pending';
  SELECT count(*) INTO v_approved FROM public.deposit_requests WHERE status='approved' AND reviewed_at>=v_today_start;
  SELECT count(*) INTO v_rejected FROM public.deposit_requests WHERE status='rejected' AND reviewed_at>=v_today_start;
  SELECT COALESCE(sum(amount),0) INTO v_pending_amount FROM public.deposit_requests WHERE status='pending';
  RETURN jsonb_build_object('requests',v_requests,'stats',jsonb_build_object(
    'pending',v_pending,'approved_today',v_approved,'rejected_today',v_rejected,'pending_amount',v_pending_amount));
END
$function$;
REVOKE ALL ON FUNCTION public.deposit_admin_list_requests(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_admin_list_requests(uuid,text) TO service_role;