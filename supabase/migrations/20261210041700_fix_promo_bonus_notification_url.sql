-- Keep Promo Bonus claim notifications compatible with the existing HTTPS-only action_url constraint.
begin;
create or replace function public.promo_bonus_claim(p_user_id uuid,p_code text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare c public.promo_bonus_codes%rowtype; cl public.promo_bonus_claims%rowtype;
  v_balance numeric(14,2); v_required numeric(14,2); v_status text;
begin
  if p_user_id is null or p_idempotency_key is null or length(p_idempotency_key) not between 12 and 100 then
    raise exception 'Invalid claim request' using errcode='22023';
  end if;
  p_code:=upper(trim(coalesce(p_code,'')));
  select * into c from public.promo_bonus_codes where code=p_code for update;
  if not found then raise exception 'Promo Code is invalid' using errcode='P0002'; end if;
  select * into cl from public.promo_bonus_claims where user_id=p_user_id and promo_code_id=c.id;
  if found then return jsonb_build_object('claimed',true,'already_claimed',true,'amount',cl.bonus_amount,'promo_code',cl.promo_code_snapshot); end if;
  if exists(select 1 from public.promo_bonus_claims where user_id=p_user_id and idempotency_key=p_idempotency_key) then
    raise exception 'Idempotency key was already used for another claim' using errcode='23505';
  end if;
  if not c.is_active then raise exception 'Promo Code is disabled' using errcode='42501'; end if;
  if now()<c.starts_at then raise exception 'Promo Code is not active yet' using errcode='22023'; end if;
  if now()>=c.expires_at then raise exception 'Promo Code has expired' using errcode='22023'; end if;
  if (select count(*) from public.promo_bonus_claims where promo_code_id=c.id)>=c.max_claims then
    raise exception 'Promo Code claim limit has been reached' using errcode='22023';
  end if;
  v_required:=round(c.bonus_amount*c.turnover_multiplier,2);
  insert into public.wallet_accounts(user_id,balance) values(p_user_id,0) on conflict(user_id) do nothing;
  select balance into v_balance from public.wallet_accounts where user_id=p_user_id for update;
  insert into public.promo_bonus_claims(promo_code_id,user_id,promo_code_snapshot,bonus_amount,turnover_multiplier,turnover_required,idempotency_key)
  values(c.id,p_user_id,c.code,c.bonus_amount,c.turnover_multiplier,v_required,p_idempotency_key) returning * into cl;
  update public.wallet_accounts set balance=balance+c.bonus_amount,updated_at=now() where user_id=p_user_id returning balance into v_balance;
  insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description)
  values(p_user_id,'bonus_credit',c.bonus_amount,v_balance,'promo_bonus',cl.id,'promo-bonus:'||cl.id::text||':credit',null,'automatic','promo_bonus_claim:'||cl.id::text);
  if v_required=0 then v_status:='completed';
  elsif exists(select 1 from public.promo_bonus_turnovers where user_id=p_user_id and status='active') then v_status:='queued';
  else v_status:='active'; end if;
  insert into public.promo_bonus_turnovers(claim_id,user_id,required_amount,completed_amount,remaining_amount,status,activated_at,completed_at)
  values(cl.id,p_user_id,v_required,0,v_required,v_status,
    case when v_status='active' then now() else null end,
    case when v_status='completed' then now() else null end);
  if v_status='active' then
    insert into public.promo_bonus_turnover_events(turnover_id,event_key,event_type,reason)
    select id,'promo-turnover:'||id::text||':activated','activated','Activated after Promo Bonus claim'
    from public.promo_bonus_turnovers where claim_id=cl.id;
  elsif v_status='completed' then
    insert into public.promo_bonus_turnover_events(turnover_id,event_key,event_type,reason)
    select id,'promo-turnover:'||id::text||':completed','completed','No turnover required for this Promo Bonus'
    from public.promo_bonus_turnovers where claim_id=cl.id;
  end if;
  insert into public.notifications(recipient_user_id,notification_type,title,message,action_url,source_type,source_event_key)
  values(p_user_id,'promotion','Promo Bonus Claimed','You received ৳'||to_char(c.bonus_amount,'FM999999990.00')||
    ' from promo code '||c.code||'.','/User/Bonus/','automatic','promo_bonus_claim:'||cl.id::text);
  return jsonb_build_object('claimed',true,'already_claimed',false,'claim_id',cl.id,'promo_code',c.code,
    'bonus_amount',c.bonus_amount,'turnover_required',v_required,'turnover_status',v_status,'wallet_balance_after',v_balance);
end;
$$;
revoke all on function public.promo_bonus_claim(uuid,text,text) from public,anon,authenticated;
grant execute on function public.promo_bonus_claim(uuid,text,text) to service_role;
commit;