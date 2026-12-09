-- 3-minute withdrawal verification hold.
-- Existing historical requests keep funds_debited=false and retain their original approval behavior.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

alter table public.withdrawal_requests
  add column if not exists funds_debited boolean not null default false,
  add column if not exists process_after timestamptz;
alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_status_check;
alter table public.withdrawal_requests add constraint withdrawal_requests_status_check
  check (status = any (array['processing','pending','approved','paid_out','rejected']::text[]));
alter table public.wallet_ledger drop constraint if exists wallet_ledger_entry_type_check;
alter table public.wallet_ledger add constraint wallet_ledger_entry_type_check
  check (entry_type = any (array['deposit_credit','bonus_credit','game_debit','game_credit','withdrawal_debit','withdrawal_hold','withdrawal_refund','admin_credit','admin_debit','referral_transfer_credit']::text[]));
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type = any (array['deposit_pending','deposit_approved','deposit_rejected','withdrawal_processing','withdrawal_pending','withdrawal_approved','withdrawal_rejected','withdrawal_paid_out','withdrawal_auto_rejected','withdrawal_blocked','withdrawal_unblocked','profile_updated','promotion','announcement','system']::text[]));

create or replace function public.withdrawal_create_request(p_user_id uuid,p_method text,p_account text,p_account_name text,p_amount numeric,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare v_balance numeric(14,2); v_reserved numeric(14,2); v_existing public.withdrawal_requests%rowtype; v_id uuid; v_new_balance numeric(14,2); p public.withdrawal_policy%rowtype;
begin
 if p_user_id is null or p_method not in ('bkash','nagad','rocket','upay') then raise exception 'Invalid withdrawal details' using errcode='22023'; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) then raise exception 'Enter a valid withdrawal amount' using errcode='22023'; end if;
 if p_idempotency_key is null or length(p_idempotency_key) not between 12 and 100 then raise exception 'A valid idempotency key is required' using errcode='22023'; end if;
 if length(trim(coalesce(p_account,'')))<>11 or trim(p_account) !~ '^01[3-9][0-9]{8}$' then raise exception 'Enter a valid Bangladesh mobile wallet number' using errcode='22023'; end if;
 perform 1 from public.wallet_accounts where user_id=p_user_id for update;
 if not found then raise exception 'Wallet account not found' using errcode='P0002'; end if;
 select * into v_existing from public.withdrawal_requests where user_id=p_user_id and idempotency_key=p_idempotency_key;
 if found then
  if v_existing.payout_method<>p_method or v_existing.destination_account<>trim(p_account) or v_existing.amount<>p_amount then raise exception 'Idempotency key reused with different request details' using errcode='23505'; end if;
  return jsonb_build_object('withdrawal_id',v_existing.id,'transaction_id',v_existing.transaction_code,'status',v_existing.status,'rejection_reason',v_existing.rejection_reason,'reserved_amount',case when v_existing.status='pending' and not v_existing.funds_debited then v_existing.amount else 0 end,'process_after',v_existing.process_after,'funds_debited',v_existing.funds_debited,'reused',true);
 end if;
 select * into p from public.withdrawal_policy where id=true;
 if not coalesce(p.is_enabled,false) then raise exception '%',coalesce(nullif(p.disabled_reason,''),'Withdrawal is currently disabled') using errcode='42501'; end if;
 if p_amount<p.min_amount or p_amount>p.max_amount then raise exception 'Withdrawal amount must be between % and % BDT',p.min_amount,p.max_amount using errcode='22023'; end if;
 if not exists(select 1 from public.withdrawal_method_settings where method_code=p_method and is_enabled) then raise exception 'This withdrawal method is currently unavailable' using errcode='42501'; end if;
 if exists(select 1 from public.withdrawal_user_blocks where user_id=p_user_id and is_blocked) then raise exception 'Your account is blocked from withdrawals' using errcode='42501'; end if;
 select balance into v_balance from public.wallet_accounts where user_id=p_user_id;
 select coalesce(sum(amount),0) into v_reserved from public.withdrawal_requests where user_id=p_user_id and status='pending' and not funds_debited;
 if p_amount>v_balance-v_reserved then raise exception 'Insufficient available wallet balance' using errcode='22023'; end if;
 update public.wallet_accounts set balance=balance-p_amount,updated_at=now() where user_id=p_user_id returning balance into v_new_balance;
 insert into public.withdrawal_requests(user_id,payout_method,destination_account,account_holder_name,amount,idempotency_key,status,funds_debited,process_after)
 values(p_user_id,p_method,trim(p_account),nullif(trim(coalesce(p_account_name,'')),''),p_amount,p_idempotency_key,'processing',true,now()+interval '3 minutes') returning id into v_id;
 insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
 values(p_user_id,'withdrawal_hold',p_amount,v_new_balance,'withdrawal',v_id,'withdrawal:'||v_id::text||':hold','Withdrawal verification hold ('||p_method||')',p_user_id);
 return jsonb_build_object('withdrawal_id',v_id,'transaction_id',(select transaction_code from public.withdrawal_requests where id=v_id),'status','processing','rejection_reason',null,'reserved_amount',0,'process_after',now()+interval '3 minutes','funds_debited',true,'balance_after',v_new_balance,'reused',false);
end $function$;

create or replace function public.withdrawal_process_due_requests()
returns integer language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare w public.withdrawal_requests%rowtype; v_balance numeric(14,2); v_reason text; v_processed integer:=0; v_deposit_blocked boolean; v_referral_blocked boolean;
begin
 for w in select * from public.withdrawal_requests where status='processing' and process_after is not null and process_after<=now() order by process_after,created_at for update skip locked limit 100 loop
  begin
   perform 1 from public.wallet_accounts where user_id=w.user_id for update;
   if not found then raise exception 'Wallet account not found for withdrawal %',w.id; end if;
   select exists(select 1 from public.deposit_turnovers where user_id=w.user_id and status in ('active','queued')) into v_deposit_blocked;
   select exists(select 1 from public.referral_transfer_turnovers where user_id=w.user_id and status='active' and remaining_amount>0) into v_referral_blocked;
   if v_deposit_blocked or v_referral_blocked then
    v_reason:=case when v_deposit_blocked then 'Your deposit turnover is not complete. Complete all active and queued deposit turnover requirements before requesting another withdrawal.' else 'Your referral transfer turnover is not complete. Complete the referral turnover requirement before requesting another withdrawal.' end;
    update public.wallet_accounts set balance=balance+w.amount,updated_at=now() where user_id=w.user_id returning balance into v_balance;
    insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    values(w.user_id,'withdrawal_refund',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':refund','Automatic refund for rejected withdrawal',w.user_id)
    on conflict(idempotency_key) do nothing;
    update public.withdrawal_requests set status='rejected',rejection_reason=v_reason,reviewed_at=now(),process_after=null,funds_debited=false where id=w.id and status='processing' and funds_debited=true;
   else
    update public.withdrawal_requests set status='pending',process_after=null where id=w.id and status='processing';
   end if;
   v_processed:=v_processed+1;
  exception when others then null;
  end;
 end loop;
 return v_processed;
end $function$;

create or replace function public.withdrawal_player_history(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare v_balance numeric(14,2); v_reserved numeric(14,2); v_items jsonb; v_blocked boolean; v_turnovers jsonb;
begin
 select balance into v_balance from public.wallet_accounts where user_id=p_user_id;
 select coalesce(sum(amount),0) into v_reserved from public.withdrawal_requests where user_id=p_user_id and status='pending' and not funds_debited;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into v_items from (
  select id,transaction_code,payout_method,amount,status,rejection_reason,created_at,reviewed_at,paid_out_at,process_after from public.withdrawal_requests where user_id=p_user_id order by created_at desc limit 50
 ) q;
 select exists(select 1 from public.deposit_turnovers where user_id=p_user_id and status in ('active','queued')) into v_blocked;
 select coalesce(jsonb_agg(jsonb_build_object('status',status,'remaining',remaining_amount)),'[]'::jsonb) into v_turnovers from public.deposit_turnovers where user_id=p_user_id and status in ('active','queued');
 return jsonb_build_object('balance',coalesce(v_balance,0),'reserved_amount',v_reserved,'available_balance',greatest(coalesce(v_balance,0)-v_reserved,0),'turnover_blocked',v_blocked,'blocking_turnovers',v_turnovers,'requests',v_items);
end $function$;

create or replace function public.withdrawal_review_request(p_admin_id uuid,p_withdrawal_id uuid,p_decision text,p_reason text default null,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare w public.withdrawal_requests%rowtype; v_balance numeric(14,2); v_other_reserved numeric(14,2);
begin
 if not exists(select 1 from public.withdrawal_admin_roles where user_id=p_admin_id and is_active and role in ('main_admin','withdrawal_admin')) then raise exception 'Withdrawal Admin permission required' using errcode='42501'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Invalid decision' using errcode='22023'; end if;
 if p_decision='reject' and length(trim(coalesce(p_reason,'')))<3 then raise exception 'A rejection reason is required' using errcode='22023'; end if;
 select * into w from public.withdrawal_requests where id=p_withdrawal_id for update;
 if not found then raise exception 'Withdrawal request not found' using errcode='P0002'; end if;
 if w.status<>'pending' then return jsonb_build_object('withdrawal_id',w.id,'status',w.status,'already_reviewed',true); end if;
 if p_decision='reject' then
  if w.funds_debited then
   select balance into v_balance from public.wallet_accounts where user_id=w.user_id for update;
   if not found then raise exception 'Wallet account not found' using errcode='P0002'; end if;
   update public.wallet_accounts set balance=balance+w.amount,updated_at=now() where user_id=w.user_id returning balance into v_balance;
   insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
   values(w.user_id,'withdrawal_refund',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':refund','Admin refund for rejected withdrawal',p_admin_id)
   on conflict(idempotency_key) do nothing;
  end if;
  update public.withdrawal_requests set status='rejected',rejection_reason=trim(p_reason),admin_note=nullif(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now(),funds_debited=false,process_after=null where id=w.id;
  insert into public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state,reason) values(p_admin_id,'withdrawal_rejected',w.id,to_jsonb(w),jsonb_build_object('status','rejected','refunded_amount',case when w.funds_debited then w.amount else 0 end),trim(p_reason));
  return jsonb_build_object('withdrawal_id',w.id,'status','rejected','refunded_amount',case when w.funds_debited then w.amount else 0 end,'balance_after',v_balance);
 end if;
 if exists(select 1 from public.deposit_turnovers where user_id=w.user_id and status in ('active','queued')) then raise exception 'Withdrawal approval blocked by active turnover' using errcode='42501'; end if;
 if exists(select 1 from public.referral_transfer_turnovers where user_id=w.user_id and status='active' and remaining_amount>0) then raise exception 'Withdrawal approval blocked by referral turnover' using errcode='42501'; end if;
 select balance into v_balance from public.wallet_accounts where user_id=w.user_id for update;
 if not found then raise exception 'Wallet account not found' using errcode='P0002'; end if;
 if not w.funds_debited then
  select coalesce(sum(amount),0) into v_other_reserved from public.withdrawal_requests where user_id=w.user_id and status='pending' and not funds_debited and id<>w.id;
  if v_balance-w.amount<v_other_reserved then raise exception 'Approval would consume funds reserved for other pending withdrawals' using errcode='22023'; end if;
  update public.wallet_accounts set balance=balance-w.amount,updated_at=now() where user_id=w.user_id returning balance into v_balance;
  insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
  values(w.user_id,'withdrawal_debit',w.amount,v_balance,'withdrawal',w.id,'withdrawal:'||w.id::text||':debit','Approved withdrawal '||w.payout_method,p_admin_id);
 end if;
 update public.withdrawal_requests set status='approved',funds_debited=true,process_after=null,admin_note=nullif(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now() where id=w.id;
 insert into public.withdrawal_admin_audit(actor_id,action,target_id,before_state,after_state) values(p_admin_id,'withdrawal_approved',w.id,to_jsonb(w),jsonb_build_object('status','approved','debited_amount',w.amount,'balance_after',v_balance));
 return jsonb_build_object('withdrawal_id',w.id,'status','approved','debited_amount',case when w.funds_debited then 0 else w.amount end,'funds_already_held',w.funds_debited,'balance_after',v_balance);
end $function$;

create or replace function public.emit_withdrawal_notification()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare t text; h text; m text; k text; u text;
begin
 if tg_op='INSERT' then
  if new.status='processing' then
   t:='withdrawal_processing'; h:='Withdrawal Under Verification';
   m:='Your withdrawal amount has been temporarily deducted while your request completes its 3-minute security verification. The final status will update automatically.';
  elsif new.status='pending' then
   t:='withdrawal_pending'; h:='Withdrawal Pending'; m:='Your withdrawal request has been submitted and is awaiting Admin review.';
  elsif new.status='rejected' and new.rejection_reason is not null then
   t:='withdrawal_auto_rejected'; h:='Withdrawal Request Rejected'; m:=new.rejection_reason;
   u:='https://rasedulinfinix100-afk.github.io/CasinProject/User/Wallets/Turnover/';
  else return new;
  end if;
 else
  if new.status is not distinct from old.status then return new; end if;
  if new.status='pending' then
   t:='withdrawal_pending'; h:='Withdrawal Pending'; m:='Your 3-minute verification is complete. Your withdrawal request is now awaiting Admin review.';
  elsif new.status='rejected' and new.reviewed_by is null then
   t:='withdrawal_auto_rejected'; h:='Withdrawal Request Rejected'; m:=coalesce(new.rejection_reason,'Your withdrawal request was rejected after verification.');
   u:='https://rasedulinfinix100-afk.github.io/CasinProject/User/Wallets/Turnover/';
  elsif new.status='approved' then t:='withdrawal_approved'; h:='Withdrawal Approved'; m:='Your withdrawal request has been approved.';
  elsif new.status='rejected' then t:='withdrawal_rejected'; h:='Withdrawal Rejected'; m:='Your withdrawal request was rejected. The held amount has been returned to your wallet.';
  elsif new.status='paid_out' then t:='withdrawal_paid_out'; h:='Withdrawal Paid Out'; m:='Your withdrawal has been marked as paid out.';
  else return new;
  end if;
 end if;
 k:='withdrawal:'||new.id::text||':'||new.status;
 insert into public.notifications(recipient_user_id,notification_type,title,message,action_url,source_type,source_event_key)
 values(new.user_id,t,h,m,u,'automatic',k) on conflict do nothing;
 return new;
end $function$;

revoke all on function public.withdrawal_process_due_requests() from public,anon,authenticated;
grant execute on function public.withdrawal_process_due_requests() to postgres,service_role;

select cron.schedule('withdrawal-three-minute-processing','5 seconds','select public.withdrawal_process_due_requests();');
