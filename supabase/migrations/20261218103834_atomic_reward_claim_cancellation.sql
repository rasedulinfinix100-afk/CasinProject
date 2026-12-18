create or replace function public.reward_cancel_claim(p_claim_id uuid,p_actor uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_before public.reward_claims%rowtype; v_after public.reward_claims%rowtype;
begin
 if p_claim_id is null or p_actor is null or p_reason is null or length(trim(p_reason))<5 or length(trim(p_reason))>500 then raise exception 'INVALID_CLAIM_CANCEL'; end if;
 select * into v_before from public.reward_claims where id=p_claim_id for update;
 if not found or v_before.status<>'requested_wallet_pending' then raise exception 'CLAIM_NOT_CANCELLABLE'; end if;
 update public.reward_claims set status='cancelled',updated_at=now() where id=p_claim_id returning * into v_after;
 if v_before.reward_type='rebate' then update public.reward_bet_events set rebate_claim_id=null where rebate_claim_id=p_claim_id; end if;
 insert into public.reward_admin_audit(actor_user_id,target_user_id,action,before_state,after_state,reason)
 values(p_actor,v_before.player_user_id,'claim_cancel',to_jsonb(v_before),to_jsonb(v_after),trim(p_reason));
 return to_jsonb(v_after);
end $$;
revoke all on function public.reward_cancel_claim(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reward_cancel_claim(uuid,uuid,text) to service_role;
