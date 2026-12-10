-- Additive Promo Bonus System. Existing wallet/deposit/withdrawal/referral functions are not replaced.
begin;

create table public.promo_bonus_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  bonus_amount numeric(14,2) not null check (bonus_amount > 0 and bonus_amount <= 1000000),
  turnover_multiplier numeric(8,2) not null check (turnover_multiplier >= 0 and turnover_multiplier <= 1000),
  max_claims integer not null check (max_claims > 0 and max_claims <= 1000000),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promo_bonus_code_format check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  constraint promo_bonus_valid_window check (expires_at > starts_at)
);

create table public.promo_bonus_claims (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_bonus_codes(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  promo_code_snapshot text not null,
  bonus_amount numeric(14,2) not null check (bonus_amount > 0),
  turnover_multiplier numeric(8,2) not null check (turnover_multiplier >= 0),
  turnover_required numeric(14,2) not null check (turnover_required >= 0),
  idempotency_key text not null,
  status text not null default 'credited' check (status in ('credited','reversed')),
  created_at timestamptz not null default now(),
  unique (promo_code_id,user_id),
  unique (user_id,idempotency_key)
);

create table public.promo_bonus_turnovers (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.promo_bonus_claims(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  required_amount numeric(14,2) not null check (required_amount >= 0),
  completed_amount numeric(14,2) not null default 0 check (completed_amount >= 0),
  remaining_amount numeric(14,2) not null check (remaining_amount >= 0),
  status text not null check (status in ('queued','active','completed')),
  activated_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (completed_amount <= required_amount),
  check (remaining_amount <= required_amount)
);

create table public.promo_bonus_turnover_events (
  id uuid primary key default gen_random_uuid(),
  turnover_id uuid not null references public.promo_bonus_turnovers(id) on delete restrict,
  event_key text not null unique,
  event_type text not null check (event_type in ('net_loss','completed','activated')),
  stake_amount numeric(14,2) not null default 0 check (stake_amount >= 0),
  returned_amount numeric(14,2) not null default 0 check (returned_amount >= 0),
  contribution_amount numeric(14,2) not null default 0 check (contribution_amount >= 0),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table public.promo_bonus_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete restrict,
  promo_code_id uuid references public.promo_bonus_codes(id) on delete restrict,
  action text not null,
  before_state jsonb,
  after_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index promo_bonus_claims_user_created_idx on public.promo_bonus_claims(user_id,created_at desc);
create index promo_bonus_turnovers_user_status_idx on public.promo_bonus_turnovers(user_id,status,created_at);
create index promo_bonus_codes_active_expiry_idx on public.promo_bonus_codes(is_active,expires_at);

alter table public.promo_bonus_codes enable row level security;
alter table public.promo_bonus_claims enable row level security;
alter table public.promo_bonus_turnovers enable row level security;
alter table public.promo_bonus_turnover_events enable row level security;
alter table public.promo_bonus_admin_audit enable row level security;
revoke all on public.promo_bonus_codes,public.promo_bonus_claims,public.promo_bonus_turnovers,public.promo_bonus_turnover_events,public.promo_bonus_admin_audit from public,anon,authenticated;
grant all on public.promo_bonus_codes,public.promo_bonus_claims,public.promo_bonus_turnovers,public.promo_bonus_turnover_events,public.promo_bonus_admin_audit to service_role;

create or replace function private.promo_bonus_is_main_admin(p_admin_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.deposit_admin_roles d
    where d.user_id=p_admin_id and d.role='main_admin' and d.is_active=true
  ) and exists (
    select 1 from public.withdrawal_admin_roles w
    where w.user_id=p_admin_id and w.role='main_admin' and w.is_active=true
  );
$$;
revoke all on function private.promo_bonus_is_main_admin(uuid) from public,anon,authenticated;
grant execute on function private.promo_bonus_is_main_admin(uuid) to service_role;

create or replace function public.promo_bonus_admin_create(
  p_admin_id uuid,p_code text,p_bonus_amount numeric,p_turnover_multiplier numeric,
  p_max_claims integer,p_starts_at timestamptz,p_expires_at timestamptz
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_code public.promo_bonus_codes%rowtype;
begin
  if not private.promo_bonus_is_main_admin(p_admin_id) then raise exception 'Promo Bonus Main Admin permission required' using errcode='42501'; end if;
  p_code:=upper(trim(coalesce(p_code,'')));
  if p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$' or p_bonus_amount is null or p_bonus_amount<=0 or p_bonus_amount>1000000
    or p_turnover_multiplier is null or p_turnover_multiplier<0 or p_turnover_multiplier>1000
    or p_max_claims is null or p_max_claims<1 or p_max_claims>1000000
    or p_starts_at is null or p_expires_at is null or p_expires_at<=p_starts_at then
    raise exception 'Invalid Promo Code settings' using errcode='22023';
  end if;
  insert into public.promo_bonus_codes(code,bonus_amount,turnover_multiplier,max_claims,starts_at,expires_at,created_by)
  values(p_code,round(p_bonus_amount,2),p_turnover_multiplier,p_max_claims,p_starts_at,p_expires_at,p_admin_id)
  returning * into v_code;
  insert into public.promo_bonus_admin_audit(actor_id,promo_code_id,action,after_state)
  values(p_admin_id,v_code.id,'created',to_jsonb(v_code));
  return jsonb_build_object('promo_code',v_code.code,'id',v_code.id,'created',true);
end;
$$;

create or replace function public.promo_bonus_admin_update(
  p_admin_id uuid,p_code_id uuid,p_bonus_amount numeric,p_turnover_multiplier numeric,
  p_max_claims integer,p_starts_at timestamptz,p_expires_at timestamptz,p_is_active boolean
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_before public.promo_bonus_codes%rowtype; v_after public.promo_bonus_codes%rowtype; v_claims integer;
begin
  if not private.promo_bonus_is_main_admin(p_admin_id) then raise exception 'Promo Bonus Main Admin permission required' using errcode='42501'; end if;
  select * into v_before from public.promo_bonus_codes where id=p_code_id for update;
  if not found then raise exception 'Promo Code not found' using errcode='P0002'; end if;
  select count(*) into v_claims from public.promo_bonus_claims where promo_code_id=p_code_id;
  if p_bonus_amount is null or p_bonus_amount<=0 or p_bonus_amount>1000000
    or p_turnover_multiplier is null or p_turnover_multiplier<0 or p_turnover_multiplier>1000
    or p_max_claims is null or p_max_claims<v_claims or p_max_claims>1000000
    or p_starts_at is null or p_expires_at is null or p_expires_at<=p_starts_at then
    raise exception 'Invalid settings; claim limit cannot be below claims already issued' using errcode='22023';
  end if;
  update public.promo_bonus_codes set bonus_amount=round(p_bonus_amount,2),turnover_multiplier=p_turnover_multiplier,
    max_claims=p_max_claims,starts_at=p_starts_at,expires_at=p_expires_at,is_active=coalesce(p_is_active,false),updated_at=now()
  where id=p_code_id returning * into v_after;
  insert into public.promo_bonus_admin_audit(actor_id,promo_code_id,action,before_state,after_state)
  values(p_admin_id,p_code_id,'updated',to_jsonb(v_before),to_jsonb(v_after));
  return jsonb_build_object('updated',true,'promo_code',v_after.code);
end;
$$;

create or replace function public.promo_bonus_admin_list(p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_result jsonb;
begin
  if not private.promo_bonus_is_main_admin(p_admin_id) then raise exception 'Promo Bonus Main Admin permission required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into v_result
  from (
    select c.id,c.code,c.bonus_amount,c.turnover_multiplier,c.max_claims,c.starts_at,c.expires_at,c.is_active,c.created_at,c.updated_at,
      (select count(*) from public.promo_bonus_claims cl where cl.promo_code_id=c.id) as claimed_count
    from public.promo_bonus_codes c
  ) x;
  return jsonb_build_object('codes',v_result);
end;
$$;

create or replace function public.promo_bonus_admin_claims(p_admin_id uuid,p_code_id uuid default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_result jsonb;
begin
  if not private.promo_bonus_is_main_admin(p_admin_id) then raise exception 'Promo Bonus Main Admin permission required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',cl.id,'promo_code_id',cl.promo_code_id,'promo_code',cl.promo_code_snapshot,
    'user_id',cl.user_id,'game_id',p.game_id,'bonus_amount',cl.bonus_amount,'turnover_multiplier',cl.turnover_multiplier,
    'turnover_required',cl.turnover_required,'created_at',cl.created_at,'turnover_status',t.status,
    'turnover_completed',t.completed_amount,'turnover_remaining',t.remaining_amount) order by cl.created_at desc),'[]'::jsonb)
  into v_result from public.promo_bonus_claims cl
  join public.profiles p on p.id=cl.user_id
  left join public.promo_bonus_turnovers t on t.claim_id=cl.id
  where p_code_id is null or cl.promo_code_id=p_code_id;
  return jsonb_build_object('claims',v_result);
end;
$$;

create or replace function public.promo_bonus_admin_audit(p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_result jsonb;
begin
  if not private.promo_bonus_is_main_admin(p_admin_id) then raise exception 'Promo Bonus Main Admin permission required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into v_result
  from (select id,actor_id,promo_code_id,action,before_state,after_state,created_at from public.promo_bonus_admin_audit order by created_at desc limit 250) a;
  return jsonb_build_object('audit',v_result);
end;
$$;

create or replace function public.promo_bonus_player_status(p_user_id uuid)
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'turnovers',coalesce((select jsonb_agg(jsonb_build_object('code',tcode.code,'required',t.required_amount,
      'completed',t.completed_amount,'remaining',t.remaining_amount,'status',t.status,'created_at',t.created_at)
      order by t.created_at desc) from public.promo_bonus_turnovers t join public.promo_bonus_claims cl on cl.id=t.claim_id
      join public.promo_bonus_codes tcode on tcode.id=cl.promo_code_id where t.user_id=p_user_id),'[]'::jsonb),
    'claims',coalesce((select jsonb_agg(jsonb_build_object('code',cl.promo_code_snapshot,'amount',cl.bonus_amount,
      'turnover_required',cl.turnover_required,'created_at',cl.created_at) order by cl.created_at desc)
      from public.promo_bonus_claims cl where cl.user_id=p_user_id),'[]'::jsonb)
  );
$$;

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
  values(p_user_id,'bonus_credit',c.bonus_amount,v_balance,'promo_bonus',cl.id,'promo-bonus:'||cl.id::text||':credit','Promo Code bonus '||c.code);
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

create or replace function public.promo_bonus_process_turnover_event(
  p_user_id uuid,p_event_key text,p_stake numeric,p_returned numeric,p_settlement_status text default 'settled'
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare t public.promo_bonus_turnovers%rowtype; v_loss numeric(14,2); v_inserted uuid; v_next public.promo_bonus_turnovers%rowtype;
begin
  if p_user_id is null or p_event_key is null or length(p_event_key) not between 8 and 160
    or coalesce(p_stake,0)<0 or coalesce(p_returned,0)<0 then raise exception 'Invalid turnover event' using errcode='22023'; end if;
  if p_settlement_status not in ('settled','finalized') then return jsonb_build_object('processed',false,'reason','non_qualifying_settlement'); end if;
  perform 1 from public.wallet_accounts where user_id=p_user_id for update;
  if not found then return jsonb_build_object('processed',false,'reason','wallet_not_found'); end if;
  select * into t from public.promo_bonus_turnovers where user_id=p_user_id and status='active' order by created_at,id limit 1 for update;
  if not found then return jsonb_build_object('processed',false,'reason','no_active_promo_turnover'); end if;
  v_loss:=greatest(round(coalesce(p_stake,0)-coalesce(p_returned,0),2),0);
  if v_loss=0 then return jsonb_build_object('processed',false,'contribution',0,'reason','no_net_loss'); end if;
  insert into public.promo_bonus_turnover_events(turnover_id,event_key,event_type,stake_amount,returned_amount,contribution_amount,reason)
  values(t.id,'promo:'||p_user_id::text||':'||p_event_key,'net_loss',p_stake,p_returned,v_loss,'Settled game net loss')
  on conflict(event_key) do nothing returning id into v_inserted;
  if v_inserted is null then return jsonb_build_object('processed',false,'duplicate',true); end if;
  update public.promo_bonus_turnovers set completed_amount=least(required_amount,completed_amount+v_loss),
    remaining_amount=greatest(required_amount-least(required_amount,completed_amount+v_loss),0)
  where id=t.id returning * into t;
  if t.remaining_amount=0 then
    update public.promo_bonus_turnovers set status='completed',completed_at=now() where id=t.id;
    insert into public.promo_bonus_turnover_events(turnover_id,event_key,event_type,reason)
    values(t.id,'promo-turnover:'||t.id::text||':completed','completed','Promo Bonus turnover completed') on conflict(event_key) do nothing;
    select * into v_next from public.promo_bonus_turnovers where user_id=p_user_id and status='queued' order by created_at,id limit 1 for update;
    if found then
      update public.promo_bonus_turnovers set status='active',activated_at=now() where id=v_next.id;
      insert into public.promo_bonus_turnover_events(turnover_id,event_key,event_type,reason)
      values(v_next.id,'promo-turnover:'||v_next.id::text||':activated','activated','Activated after previous Promo Bonus turnover completed') on conflict(event_key) do nothing;
    end if;
  end if;
  return jsonb_build_object('processed',true,'contribution',v_loss,'remaining',t.remaining_amount,'status',case when t.remaining_amount=0 then 'completed' else 'active' end);
end;
$$;

create or replace function private.promo_bonus_withdrawal_guard()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if new.status in ('processing','pending','approved') and exists(
    select 1 from public.promo_bonus_turnovers where user_id=new.user_id and status in ('active','queued')
  ) then
    raise exception 'Promo Bonus turnover must be completed before withdrawal' using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger if exists promo_bonus_withdrawal_turnover_guard on public.withdrawal_requests;
create trigger promo_bonus_withdrawal_turnover_guard
before insert or update of status on public.withdrawal_requests
for each row execute function private.promo_bonus_withdrawal_guard();

revoke all on function public.promo_bonus_admin_create(uuid,text,numeric,numeric,integer,timestamptz,timestamptz) from public,anon,authenticated;
revoke all on function public.promo_bonus_admin_update(uuid,uuid,numeric,numeric,integer,timestamptz,timestamptz,boolean) from public,anon,authenticated;
revoke all on function public.promo_bonus_admin_list(uuid) from public,anon,authenticated;
revoke all on function public.promo_bonus_admin_claims(uuid,uuid) from public,anon,authenticated;
revoke all on function public.promo_bonus_admin_audit(uuid) from public,anon,authenticated;
revoke all on function public.promo_bonus_player_status(uuid) from public,anon,authenticated;
revoke all on function public.promo_bonus_claim(uuid,text,text) from public,anon,authenticated;
revoke all on function public.promo_bonus_process_turnover_event(uuid,text,numeric,numeric,text) from public,anon,authenticated;
grant execute on function public.promo_bonus_admin_create(uuid,text,numeric,numeric,integer,timestamptz,timestamptz) to service_role;
grant execute on function public.promo_bonus_admin_update(uuid,uuid,numeric,numeric,integer,timestamptz,timestamptz,boolean) to service_role;
grant execute on function public.promo_bonus_admin_list(uuid) to service_role;
grant execute on function public.promo_bonus_admin_claims(uuid,uuid) to service_role;
grant execute on function public.promo_bonus_admin_audit(uuid) to service_role;
grant execute on function public.promo_bonus_player_status(uuid) to service_role;
grant execute on function public.promo_bonus_claim(uuid,text,text) to service_role;
grant execute on function public.promo_bonus_process_turnover_event(uuid,text,numeric,numeric,text) to service_role;
grant usage on schema private to service_role;
grant execute on function private.promo_bonus_withdrawal_guard() to service_role;

commit;