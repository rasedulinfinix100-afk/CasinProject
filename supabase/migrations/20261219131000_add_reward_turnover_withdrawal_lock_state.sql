CREATE TABLE IF NOT EXISTS public.withdrawal_reward_turnover_locks (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 is_blocked boolean NOT NULL DEFAULT true,
 blocking_claim_count integer NOT NULL DEFAULT 0 CHECK(blocking_claim_count>=0),
 reason text NOT NULL DEFAULT 'Reward turnover status has not been synchronized.',
 synced_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.withdrawal_reward_turnover_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.withdrawal_reward_turnover_locks FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.withdrawal_reward_turnover_locks TO service_role;

CREATE OR REPLACE FUNCTION public.withdrawal_sync_reward_turnover_lock(p_user_id uuid,p_is_blocked boolean,p_blocking_claim_count integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE r public.withdrawal_reward_turnover_locks%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_is_blocked IS NULL OR p_blocking_claim_count IS NULL OR p_blocking_claim_count<0 THEN RAISE EXCEPTION 'INVALID_REWARD_TURNOVER_LOCK'; END IF;
 INSERT INTO public.withdrawal_reward_turnover_locks(user_id,is_blocked,blocking_claim_count,reason,synced_at,updated_at)
 VALUES(p_user_id,p_is_blocked,p_blocking_claim_count,COALESCE(NULLIF(left(trim(p_reason),500),''),'Reward turnover verification synchronized.'),now(),now())
 ON CONFLICT(user_id) DO UPDATE SET is_blocked=EXCLUDED.is_blocked,blocking_claim_count=EXCLUDED.blocking_claim_count,reason=EXCLUDED.reason,synced_at=now(),updated_at=now()
 RETURNING * INTO r;
 RETURN jsonb_build_object('synced',true,'blocked',r.is_blocked,'claim_count',r.blocking_claim_count,'synced_at',r.synced_at);
END; $$;
REVOKE ALL ON FUNCTION public.withdrawal_sync_reward_turnover_lock(uuid,boolean,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.withdrawal_sync_reward_turnover_lock(uuid,boolean,integer,text) TO service_role;

CREATE OR REPLACE FUNCTION public.withdrawal_get_turnover_lock_status(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE items jsonb:='[]'::jsonb; r public.withdrawal_reward_turnover_locks%ROWTYPE;
BEGIN
 IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) THEN items:=items||jsonb_build_array(jsonb_build_object('type','deposit','reason','Deposit turnover is incomplete.')); END IF;
 IF EXISTS(SELECT 1 FROM public.promo_bonus_turnovers WHERE user_id=p_user_id AND status IN ('active','queued')) THEN items:=items||jsonb_build_array(jsonb_build_object('type','promo','reason','Promo Code turnover is incomplete.')); END IF;
 IF EXISTS(SELECT 1 FROM public.referral_transfer_turnovers WHERE user_id=p_user_id AND status='active' AND remaining_amount>0) THEN items:=items||jsonb_build_array(jsonb_build_object('type','referral','reason','Referral Transfer turnover is incomplete.')); END IF;
 SELECT * INTO r FROM public.withdrawal_reward_turnover_locks WHERE user_id=p_user_id;
 IF NOT FOUND OR r.synced_at<now()-interval '5 minutes' THEN
  items:=items||jsonb_build_array(jsonb_build_object('type','reward_verification','reason','Reward turnover verification is unavailable or out of date.'));
 ELSIF r.is_blocked THEN
  items:=items||jsonb_build_array(jsonb_build_object('type','level_rebate','reason',r.reason,'claim_count',r.blocking_claim_count));
 END IF;
 RETURN jsonb_build_object('blocked',jsonb_array_length(items)>0,'blocking_turnovers',items);
END; $$;
REVOKE ALL ON FUNCTION public.withdrawal_get_turnover_lock_status(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.withdrawal_get_turnover_lock_status(uuid) TO authenticated,service_role;
