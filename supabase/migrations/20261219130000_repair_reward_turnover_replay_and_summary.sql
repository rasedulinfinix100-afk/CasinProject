-- Rebuild reward turnover allocation for already-ingested settlement events.
CREATE OR REPLACE FUNCTION public.reward_process_settlement_batch(p_events jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event jsonb;
  v_game text; v_bet uuid; v_user uuid; v_stake numeric(18,2); v_returned numeric(18,2);
  v_status text; v_settled timestamptz; v_enabled boolean; v_percent numeric(12,6);
  v_rebate numeric(18,2); v_inserted uuid; v_claim public.reward_claims%ROWTYPE;
  v_turnover_event uuid; v_count integer:=0; v_duplicates integer:=0; v_turnover_count integer:=0;
BEGIN
  IF jsonb_typeof(p_events)<>'array' OR jsonb_array_length(p_events)>1000 THEN
    RAISE EXCEPTION 'INVALID_EVENT_BATCH';
  END IF;
  FOR v_event IN
    SELECT value FROM jsonb_array_elements(p_events)
    ORDER BY value->>'player_user_id',value->>'settled_at',value->>'game_key',value->>'source_bet_id'
  LOOP
    v_game:=v_event->>'game_key'; v_bet:=(v_event->>'source_bet_id')::uuid;
    v_user:=(v_event->>'player_user_id')::uuid; v_stake:=(v_event->>'bet_amount_bdt')::numeric;
    v_returned:=coalesce((v_event->>'returned_amount_bdt')::numeric,0);
    v_status:=v_event->>'source_status'; v_settled:=(v_event->>'settled_at')::timestamptz;
    IF v_game IS NULL OR v_bet IS NULL OR v_user IS NULL OR v_stake<=0 OR v_returned<0 OR v_settled IS NULL OR v_status IS NULL THEN
      RAISE EXCEPTION 'INVALID_SETTLEMENT_EVENT';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(v_user::text));
    IF NOT EXISTS(SELECT 1 FROM public.reward_game_registry WHERE game_key=v_game AND status='active') THEN
      RAISE EXCEPTION 'GAME_NOT_REGISTERED_OR_DISABLED';
    END IF;
    SELECT rebate_enabled,rebate_percent INTO v_enabled,v_percent
      FROM public.reward_rebate_rates WHERE effective_from<=v_settled
      ORDER BY effective_from DESC,id DESC LIMIT 1;
    v_rebate:=CASE WHEN coalesce(v_enabled,false) THEN round(v_stake*coalesce(v_percent,0)/100,2) ELSE 0 END;
    INSERT INTO public.reward_bet_events
      (game_key,source_bet_id,player_user_id,bet_amount_bdt,returned_amount_bdt,rebate_percent_snapshot,rebate_amount_bdt,source_status,settled_at)
    VALUES(v_game,v_bet,v_user,v_stake,v_returned,coalesce(v_percent,0),v_rebate,v_status,v_settled)
    ON CONFLICT(game_key,source_bet_id) DO NOTHING RETURNING id INTO v_inserted;
    IF v_inserted IS NULL THEN
      v_duplicates:=v_duplicates+1;
    ELSE
      v_count:=v_count+1;
    END IF;

    -- Revisit duplicates too: a bet may have been ingested before its reward claim existed.
    -- Only bets settled at/after the claim creation time are eligible for that claim.
    SELECT * INTO v_claim
      FROM public.reward_claims
      WHERE player_user_id=v_user
        AND status='credited_turnover_active'
        AND created_at<=v_settled
      ORDER BY created_at,id
      LIMIT 1
      FOR UPDATE SKIP LOCKED;
    IF FOUND THEN
      INSERT INTO public.reward_turnover_events(claim_id,player_user_id,game_key,source_bet_id,wager_amount_bdt)
      VALUES(v_claim.id,v_user,v_game,v_bet,v_stake)
      ON CONFLICT(game_key,source_bet_id) DO NOTHING
      RETURNING id INTO v_turnover_event;
      IF v_turnover_event IS NOT NULL THEN
        UPDATE public.reward_claims
          SET turnover_progress_bdt=least(turnover_required_bdt,turnover_progress_bdt+v_stake),
              status=CASE WHEN turnover_progress_bdt+v_stake>=turnover_required_bdt THEN 'turnover_complete' ELSE status END,
              updated_at=now()
          WHERE id=v_claim.id;
        v_turnover_count:=v_turnover_count+1;
      END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('processed',v_count,'duplicates',v_duplicates,'turnover_allocations',v_turnover_count);
END;
$function$


CREATE OR REPLACE FUNCTION public.reward_player_summary(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_wager numeric(18,2);
  v_rebate numeric(18,2);
  v_current integer;
  v_levels jsonb;
  v_claims jsonb;
  v_settings jsonb;
  v_turnovers jsonb;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'USER_REQUIRED'; END IF;
  SELECT coalesce(sum(bet_amount_bdt),0) INTO v_wager
    FROM public.reward_bet_events WHERE player_user_id=p_user_id;
  SELECT coalesce(sum(rebate_amount_bdt),0) INTO v_rebate
    FROM public.reward_bet_events WHERE player_user_id=p_user_id AND rebate_amount_bdt>0 AND rebate_claim_id IS NULL;
  SELECT coalesce(max(level_number),0) INTO v_current FROM public.reward_levels
    WHERE enabled=true AND cumulative_wager_required_bdt<=v_wager;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'level_number',l.level_number,'level_name',l.level_name,
    'cumulative_wager_required_bdt',l.cumulative_wager_required_bdt,
    'bonus_amount_bdt',l.bonus_amount_bdt,'turnover_multiplier',l.turnover_multiplier,
    'enabled',l.enabled,'reached',(v_wager>=l.cumulative_wager_required_bdt),
    'claimed',(c.id is not null),'claim_status',c.status
  ) ORDER BY l.level_number),'[]'::jsonb) INTO v_levels
  FROM public.reward_levels l
  LEFT JOIN LATERAL (
    SELECT id,status FROM public.reward_claims
    WHERE player_user_id=p_user_id AND reward_type='level_bonus'
      AND level_number=l.level_number AND status<>'cancelled'
    ORDER BY created_at DESC LIMIT 1
  ) c ON true
  WHERE l.enabled=true;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_claims
  FROM (
    SELECT id,reward_type,level_number,amount_bdt,turnover_multiplier_snapshot,
      turnover_required_bdt,turnover_progress_bdt,status,created_at
    FROM public.reward_claims WHERE player_user_id=p_user_id
    ORDER BY created_at DESC LIMIT 100
  ) x;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'claim_id',id,'reward_type',reward_type,'level_number',level_number,'amount_bdt',amount_bdt,
    'required_amount_bdt',turnover_required_bdt,'completed_amount_bdt',least(turnover_progress_bdt,turnover_required_bdt),
    'remaining_amount_bdt',greatest(turnover_required_bdt-turnover_progress_bdt,0),
    'status',status,'created_at',created_at
  ) ORDER BY created_at DESC),'[]'::jsonb)
  INTO v_turnovers
  FROM public.reward_claims
  WHERE player_user_id=p_user_id AND status<>'cancelled';
  SELECT to_jsonb(s) INTO v_settings FROM public.reward_settings s WHERE id=1;
  RETURN jsonb_build_object(
    'total_wager_bdt',v_wager,'current_level',v_current,'levels',v_levels,
    'available_rebate_bdt',v_rebate,'rebate_settings',v_settings,'claims',v_claims,
    'reward_turnovers',v_turnovers,
    'wallet_credit_enabled',true,
    'wallet_message','Reward wallet credit is processed securely with claim-level idempotency.'
  );
END;
$function$

