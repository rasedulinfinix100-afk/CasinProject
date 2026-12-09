-- Applied to Central Supabase project fvoufgrczbtjryguyekk on 2026-12-09.
-- Per-recipient notifications, automatic wallet/profile events and optional promotion URL.
begin;
create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_user_id uuid not null references public.profiles(id) on delete cascade,
 notification_type text not null check (notification_type in (
 'deposit_pending','deposit_approved','deposit_rejected',
 'withdrawal_pending','withdrawal_approved','withdrawal_rejected','withdrawal_paid_out',
 'withdrawal_blocked','withdrawal_unblocked','profile_updated',
 'promotion','announcement','system')),
 title text not null check (char_length(btrim(title)) between 1 and 120),
 message text not null check (char_length(btrim(message)) between 1 and 2000),
 action_url text null check (action_url is null or
  (char_length(action_url)<=2048 and action_url ~* '^https://[^[:space:]]+$')),
 source_type text not null check (source_type in ('automatic','manual')),
 source_event_key text null,
 is_read boolean not null default false,
 read_at timestamptz null,
 created_by uuid null references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((is_read=false and read_at is null) or (is_read=true and read_at is not null))
);
create unique index notifications_recipient_event_uidx
 on public.notifications(recipient_user_id,source_event_key) where source_event_key is not null;
create index notifications_recipient_created_idx on public.notifications(recipient_user_id,created_at desc);
create index notifications_recipient_unread_idx on public.notifications(recipient_user_id,created_at desc) where is_read=false;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon,authenticated;
grant select,insert,update,delete on public.notifications to service_role;

create or replace function public.emit_deposit_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare t text; h text; m text; k text;
begin
 if tg_op='INSERT' then
  if new.status<>'pending' then return new; end if;
  t:='deposit_pending'; h:='Deposit Pending'; m:='Your deposit request has been submitted and is awaiting review.';
 else
  if new.status is not distinct from old.status then return new; end if;
  if new.status='approved' then t:='deposit_approved'; h:='Deposit Approved'; m:='Your deposit has been approved.';
  elsif new.status='rejected' then t:='deposit_rejected'; h:='Deposit Rejected'; m:='Your deposit request was rejected. Please review your transaction details.';
  else return new; end if;
 end if;
 k:='deposit:'||new.id::text||':'||new.status;
 insert into public.notifications(recipient_user_id,notification_type,title,message,source_type,source_event_key)
 values(new.user_id,t,h,m,'automatic',k) on conflict do nothing;
 return new;
end $$;

create or replace function public.emit_withdrawal_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare t text; h text; m text; k text;
begin
 if tg_op='INSERT' then
  if new.status<>'pending' then return new; end if;
  t:='withdrawal_pending'; h:='Withdrawal Pending'; m:='Your withdrawal request has been submitted and is awaiting review.';
 else
  if new.status is not distinct from old.status then return new; end if;
  if new.status='approved' then t:='withdrawal_approved'; h:='Withdrawal Approved'; m:='Your withdrawal request has been approved.';
  elsif new.status='rejected' then t:='withdrawal_rejected'; h:='Withdrawal Rejected'; m:='Your withdrawal request was rejected. Please review your withdrawal history.';
  elsif new.status='paid_out' then t:='withdrawal_paid_out'; h:='Withdrawal Paid Out'; m:='Your withdrawal has been marked as paid out.';
  else return new; end if;
 end if;
 k:='withdrawal:'||new.id::text||':'||new.status;
 insert into public.notifications(recipient_user_id,notification_type,title,message,source_type,source_event_key)
 values(new.user_id,t,h,m,'automatic',k) on conflict do nothing;
 return new;
end $$;

create or replace function public.emit_withdrawal_block_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare t text; h text; m text; k text;
begin
 if tg_op='INSERT' then
  if not new.is_blocked then return new; end if;
 elsif new.is_blocked is not distinct from old.is_blocked then return new;
 end if;
 if new.is_blocked then
  t:='withdrawal_blocked'; h:='Withdrawal Restricted'; m:='Your withdrawal access has been restricted. Contact support if you need assistance.';
 else
  t:='withdrawal_unblocked'; h:='Withdrawal Access Restored'; m:='Your withdrawal access has been restored.';
 end if;
 k:='withdrawal-block:'||new.user_id::text||':'||txid_current()::text;
 insert into public.notifications(recipient_user_id,notification_type,title,message,source_type,source_event_key)
 values(new.user_id,t,h,m,'automatic',k) on conflict do nothing;
 return new;
end $$;

create or replace function public.emit_profile_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare changed text[]:=array[]::text[]; msg text; k text;
begin
 if new.phone is distinct from old.phone then changed:=array_append(changed,'mobile number'); end if;
 if new.email is distinct from old.email then changed:=array_append(changed,'email'); end if;
 if new.full_name is distinct from old.full_name then changed:=array_append(changed,'name'); end if;
 if new.birth_date is distinct from old.birth_date then changed:=array_append(changed,'date of birth'); end if;
 if new.full_address is distinct from old.full_address then changed:=array_append(changed,'address'); end if;
 if cardinality(changed)=0 then return new; end if;
 msg:='Your account information was updated: '||array_to_string(changed,', ')||'.';
 k:='profile:'||new.id::text||':'||txid_current()::text;
 insert into public.notifications(recipient_user_id,notification_type,title,message,source_type,source_event_key)
 values(new.id,'profile_updated','Profile Information Updated',msg,'automatic',k) on conflict do nothing;
 return new;
end $$;

create trigger notification_deposit_requests_changed after insert or update of status on public.deposit_requests
for each row execute function public.emit_deposit_notification();
create trigger notification_withdrawal_requests_changed after insert or update of status on public.withdrawal_requests
for each row execute function public.emit_withdrawal_notification();
create trigger notification_withdrawal_user_blocks_changed after insert or update of is_blocked on public.withdrawal_user_blocks
for each row execute function public.emit_withdrawal_block_notification();
create trigger notification_profiles_updated after update of phone,email,full_name,birth_date,full_address on public.profiles
for each row execute function public.emit_profile_notification();

revoke all on function public.emit_deposit_notification() from public,anon,authenticated;
revoke all on function public.emit_withdrawal_notification() from public,anon,authenticated;
revoke all on function public.emit_withdrawal_block_notification() from public,anon,authenticated;
revoke all on function public.emit_profile_notification() from public,anon,authenticated;
commit;
