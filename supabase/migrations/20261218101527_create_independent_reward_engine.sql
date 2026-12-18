
-- Consolidated Project 2 Universal Wager & Reward schema baseline.
-- The same-day follow-up migration IDs are retained below as no-op history entries.

create table if not exists public.reward_settings (
 id smallint primary key default 1 check(id=1), rebate_enabled boolean not null default false,
 rebate_percent numeric(12,6) not null default 0 check(rebate_percent between 0 and 100),
 rebate_turnover_multiplier numeric(12,4) not null default 0 check(rebate_turnover_multiplier between 0 and 10000),
 updated_by uuid, updated_at timestamptz not null default now()
);
insert into public.reward_settings(id,rebate_enabled,rebate_percent,rebate_turnover_multiplier) values(1,false,0,0) on conflict(id) do nothing;

create table if not exists public.reward_rebate_rates (
 id bigint generated always as identity primary key, effective_from timestamptz not null,
 rebate_enabled boolean not null, rebate_percent numeric(12,6) not null check(rebate_percent between 0 and 100),
 created_by uuid, created_at timestamptz not null default now()
);
create index if not exists reward_rebate_rates_effective_idx on public.reward_rebate_rates(effective_from desc,id desc);
insert into public.reward_rebate_rates(effective_from,rebate_enabled,rebate_percent)
select 'epoch'::timestamptz,false,0 where not exists(select 1 from public.reward_rebate_rates);

create table if not exists public.reward_levels (
 level_number integer primary key check(level_number>0), level_name text not null,
 cumulative_wager_required_bdt numeric(18,2) not null check(cumulative_wager_required_bdt>0),
 bonus_amount_bdt numeric(18,2) not null check(bonus_amount_bdt>=0),
 turnover_multiplier numeric(12,4) not null default 0 check(turnover_multiplier between 0 and 10000),
 enabled boolean not null default true, updated_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists reward_levels_wager_threshold_uq on public.reward_levels(cumulative_wager_required_bdt) where enabled=true;

create table if not exists public.reward_game_registry (
 game_key text primary key check(game_key ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
 display_name text not null, contract_version text not null default '1.0.0',
 status text not null default 'active' check(status in ('active','disabled')),
 source_type text not null default 'database' check(source_type in ('database','push')),
 api_key_hash text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.reward_game_registry(game_key,display_name,contract_version,status,source_type)
values('aviator','Aviator','1.0.0','active','database'),('aviator_studio','Aviator Studio','1.0.0','active','database'),
('limbo','Limbo','1.0.0','active','database'),('jackpot_a','Jackpot A','1.0.0','disabled','database')
on conflict(game_key) do nothing;

create table if not exists public.reward_claims (
 id uuid primary key default gen_random_uuid(), player_user_id uuid not null,
 reward_type text not null check(reward_type in ('level_bonus','rebate')), level_number integer,
 amount_bdt numeric(18,2) not null check(amount_bdt>0),
 turnover_multiplier_snapshot numeric(12,4) not null check(turnover_multiplier_snapshot>=0),
 turnover_required_bdt numeric(18,2) not null check(turnover_required_bdt>=0),
 turnover_progress_bdt numeric(18,2) not null default 0 check(turnover_progress_bdt>=0),
 status text not null default 'requested_wallet_pending' check(status in ('requested_wallet_pending','credited_turnover_active','turnover_complete','cancelled')),
 idempotency_key text not null unique, wallet_operation_reference text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((reward_type='level_bonus' and level_number is not null) or (reward_type='rebate' and level_number is null))
);
create unique index if not exists reward_claims_level_once_uq on public.reward_claims(player_user_id,level_number)
 where reward_type='level_bonus' and status<>'cancelled';
create index if not exists reward_claims_player_created_idx on public.reward_claims(player_user_id,created_at desc);
create index if not exists reward_claims_active_turnover_idx on public.reward_claims(player_user_id,created_at) where status='credited_turnover_active';

create table if not exists public.reward_bet_events (
 id uuid primary key default gen_random_uuid(), game_key text not null references public.reward_game_registry(game_key),
 source_bet_id uuid not null, player_user_id uuid not null,
 bet_amount_bdt numeric(18,2) not null check(bet_amount_bdt>0),
 returned_amount_bdt numeric(18,2) not null default 0 check(returned_amount_bdt>=0),
 rebate_percent_snapshot numeric(12,6) not null default 0, rebate_amount_bdt numeric(18,2) not null default 0 check(rebate_amount_bdt>=0),
 rebate_claim_id uuid references public.reward_claims(id), source_status text not null, settled_at timestamptz not null,
 created_at timestamptz not null default now(), unique(game_key,source_bet_id)
);
create index if not exists reward_bet_events_player_time_idx on public.reward_bet_events(player_user_id,settled_at desc);
create index if not exists reward_bet_events_unclaimed_rebate_idx on public.reward_bet_events(player_user_id,created_at)
 where rebate_amount_bdt>0 and rebate_claim_id is null;
create index if not exists reward_bet_events_rebate_claim_idx on public.reward_bet_events(rebate_claim_id) where rebate_claim_id is not null;

create table if not exists public.reward_turnover_events (
 id uuid primary key default gen_random_uuid(), claim_id uuid not null references public.reward_claims(id),
 player_user_id uuid not null, game_key text not null references public.reward_game_registry(game_key),
 source_bet_id uuid not null, wager_amount_bdt numeric(18,2) not null check(wager_amount_bdt>0),
 created_at timestamptz not null default now(), unique(game_key,source_bet_id)
);


create index if not exists reward_turnover_events_claim_idx on public.reward_turnover_events(claim_id,created_at);

create table if not exists public.reward_admin_audit (
 id bigint generated always as identity primary key, actor_user_id uuid not null, target_user_id uuid,
 action text not null check(action in ('rebate_settings','level_save','level_disable','reconcile','claim_cancel','game_registry_save')),
 before_state jsonb, after_state jsonb, reason text not null, created_at timestamptz not null default now()
);
create index if not exists reward_admin_audit_created_idx on public.reward_admin_audit(created_at desc);

alter table public.reward_settings enable row level security;
alter table public.reward_rebate_rates enable row level security;
alter table public.reward_levels enable row level security;
alter table public.reward_game_registry enable row level security;
alter table public.reward_claims enable row level security;
alter table public.reward_bet_events enable row level security;
alter table public.reward_turnover_events enable row level security;
alter table public.reward_admin_audit enable row level security;
revoke all on public.reward_settings,public.reward_rebate_rates,public.reward_levels,public.reward_game_registry,public.reward_claims,public.reward_bet_events,public.reward_turnover_events,public.reward_admin_audit from anon,authenticated;
grant all on public.reward_settings,public.reward_rebate_rates,public.reward_levels,public.reward_game_registry,public.reward_claims,public.reward_bet_events,public.reward_turnover_events,public.reward_admin_audit to service_role;

create or replace function public.reward_process_settlement_batch(p_events jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare e jsonb; g text; b uuid; u uuid; stake numeric(18,2); ret numeric(18,2); st text; settled timestamptz;
 pct numeric(12,6); enabled_rate boolean; rebate numeric(18,2); inserted uuid; claim_row public.reward_claims%rowtype;
 turn_event uuid; n integer:=0; dup integer:=0; alloc integer:=0;
begin
 if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>1000 then raise exception 'INVALID_EVENT_BATCH'; end if;
 for e in select value from jsonb_array_elements(p_events) order by value->>'player_user_id',value->>'settled_at',value->>'game_key',value->>'source_bet_id'
 loop
  g:=e->>'game_key'; b:=(e->>'source_bet_id')::uuid; u:=(e->>'player_user_id')::uuid;
  stake:=(e->>'bet_amount_bdt')::numeric; ret:=coalesce((e->>'returned_amount_bdt')::numeric,0); st:=e->>'source_status'; settled:=(e->>'settled_at')::timestamptz;
  if g is null or b is null or u is null or stake<=0 or ret<0 or settled is null or st is null then raise exception 'INVALID_SETTLEMENT_EVENT'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  if not exists(select 1 from public.reward_game_registry where game_key=g and status='active') then raise exception 'GAME_NOT_REGISTERED_OR_DISABLED'; end if;
  select rebate_enabled,rebate_percent into enabled_rate,pct from public.reward_rebate_rates where effective_from<=settled order by effective_from desc,id desc limit 1;
  rebate:=case when coalesce(enabled_rate,false) then round(stake*coalesce(pct,0)/100,2) else 0 end;
  insert into public.reward_bet_events(game_key,source_bet_id,player_user_id,bet_amount_bdt,returned_amount_bdt,rebate_percent_snapshot,rebate_amount_bdt,source_status,settled_at)
  values(g,b,u,stake,ret,coalesce(pct,0),rebate,st,settled) on conflict(game_key,source_bet_id) do nothing returning id into inserted;
  if inserted is null then dup:=dup+1; continue; end if;
  n:=n+1;
  select * into claim_row from public.reward_claims where player_user_id=u and status='credited_turnover_active' order by created_at asc limit 1 for update skip locked;
  if found then
   insert into public.reward_turnover_events(claim_id,player_user_id,game_key,source_bet_id,wager_amount_bdt)
   values(claim_row.id,u,g,b,stake) on conflict(game_key,source_bet_id) do nothing returning id into turn_event;
   if turn_event is not null then
    update public.reward_claims set turnover_progress_bdt=turnover_progress_bdt+stake,
     status=case when turnover_progress_bdt+stake>=turnover_required_bdt then 'turnover_complete' else status end,updated_at=now()
     where id=claim_row.id;
    alloc:=alloc+1;
   end if;
  end if;
 end loop;
 return jsonb_build_object('processed',n,'duplicates',dup,'turnover_allocations',alloc);
end $$;

create or replace function public.reward_claim_level(p_user_id uuid,p_level_number integer,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare lvl public.reward_levels%rowtype; wager numeric(18,2); claim_row public.reward_claims%rowtype;
begin
 if p_user_id is null or p_level_number is null or p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'INVALID_CLAIM_INPUT'; end if;
 perform pg_advisory_xact_lock(hashtext(p_user_id::text));
 select * into claim_row from public.reward_claims where idempotency_key=p_idempotency_key and player_user_id=p_user_id;
 if found then return to_jsonb(claim_row); end if;
 select * into lvl from public.reward_levels where level_number=p_level_number and enabled=true;
 if not found or lvl.bonus_amount_bdt<=0 then raise exception 'LEVEL_NOT_AVAILABLE'; end if;
 select coalesce(sum(bet_amount_bdt),0) into wager from public.reward_bet_events where player_user_id=p_user_id;
 if wager<lvl.cumulative_wager_required_bdt then raise exception 'LEVEL_WAGER_NOT_REACHED'; end if;
 insert into public.reward_claims(player_user_id,reward_type,level_number,amount_bdt,turnover_multiplier_snapshot,turnover_required_bdt,status,idempotency_key)
 values(p_user_id,'level_bonus',p_level_number,lvl.bonus_amount_bdt,lvl.turnover_multiplier,round(lvl.bonus_amount_bdt*lvl.turnover_multiplier,2),'requested_wallet_pending',p_idempotency_key)
 on conflict do nothing returning * into claim_row;
 if claim_row.id is null then select * into claim_row from public.reward_claims where player_user_id=p_user_id and reward_type='level_bonus' and level_number=p_level_number and status<>'cancelled'; end if;
 if claim_row.id is null then raise exception 'LEVEL_CLAIM_CONFLICT'; end if;
 return to_jsonb(claim_row);
end $$;

create or replace function public.reward_claim_rebate(p_user_id uuid,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare amount numeric(18,2); mult numeric(12,4); claim_row public.reward_claims%rowtype;
begin
 if p_user_id is null or p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'INVALID_CLAIM_INPUT'; end if;
 perform pg_advisory_xact_lock(hashtext(p_user_id::text));
 select * into claim_row from public.reward_claims where idempotency_key=p_idempotency_key and player_user_id=p_user_id;
 if found then return to_jsonb(claim_row); end if;
 select coalesce(sum(rebate_amount_bdt),0) into amount from public.reward_bet_events where player_user_id=p_user_id and rebate_amount_bdt>0 and rebate_claim_id is null;
 if amount<=0 then raise exception 'NO_REBATE_AVAILABLE'; end if;
 select rebate_turnover_multiplier into mult from public.reward_settings where id=1;
 insert into public.reward_claims(player_user_id,reward_type,amount_bdt,turnover_multiplier_snapshot,turnover_required_bdt,status,idempotency_key)
 values(p_user_id,'rebate',amount,coalesce(mult,0),round(amount*coalesce(mult,0),2),'requested_wallet_pending',p_idempotency_key) returning * into claim_row;
 update public.reward_bet_events set rebate_claim_id=claim_row.id where player_user_id=p_user_id and rebate_amount_bdt>0 and rebate_claim_id is null;
 return to_jsonb(claim_row);
end $$;


create or replace function public.reward_cancel_claim(p_claim_id uuid,p_actor uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $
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
end $;
revoke all on function public.reward_cancel_claim(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reward_cancel_claim(uuid,uuid,text) to service_role;

create or replace function public.reward_update_settings(p_rebate_enabled boolean,p_rebate_percent numeric,p_turnover_multiplier numeric,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare old_row public.reward_settings%rowtype; new_row public.reward_settings%rowtype;
begin
 if p_rebate_percent<0 or p_rebate_percent>100 or p_turnover_multiplier<0 or p_turnover_multiplier>10000 then raise exception 'INVALID_REBATE_SETTINGS'; end if;
 select * into old_row from public.reward_settings where id=1 for update;
 update public.reward_settings set rebate_enabled=p_rebate_enabled,rebate_percent=p_rebate_percent,rebate_turnover_multiplier=p_turnover_multiplier,updated_by=p_actor,updated_at=now() where id=1 returning * into new_row;
 insert into public.reward_rebate_rates(effective_from,rebate_enabled,rebate_percent,created_by) values(now(),p_rebate_enabled,p_rebate_percent,p_actor);
 insert into public.reward_admin_audit(actor_user_id,target_user_id,action,before_state,after_state,reason)
 values(p_actor,p_actor,'rebate_settings',to_jsonb(old_row),to_jsonb(new_row),'Rebate percentage and turnover settings updated');
 return to_jsonb(new_row);
end $$;

create or replace function public.reward_player_summary(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare wager numeric(18,2); rebate numeric(18,2); lvl integer; levels_json jsonb; claims_json jsonb; settings_json jsonb;
begin
 if p_user_id is null then raise exception 'USER_REQUIRED'; end if;
 select coalesce(sum(bet_amount_bdt),0) into wager from public.reward_bet_events where player_user_id=p_user_id;
 select coalesce(sum(rebate_amount_bdt),0) into rebate from public.reward_bet_events where player_user_id=p_user_id and rebate_amount_bdt>0 and rebate_claim_id is null;
 select coalesce(max(level_number),0) into lvl from public.reward_levels where enabled=true and cumulative_wager_required_bdt<=wager;
 select coalesce(jsonb_agg(jsonb_build_object('level_number',l.level_number,'level_name',l.level_name,'cumulative_wager_required_bdt',l.cumulative_wager_required_bdt,'bonus_amount_bdt',l.bonus_amount_bdt,'turnover_multiplier',l.turnover_multiplier,'enabled',l.enabled,'reached',(wager>=l.cumulative_wager_required_bdt),'claimed',coalesce(c.status<>'cancelled',false)) order by l.level_number),'[]'::jsonb)
 into levels_json from public.reward_levels l left join public.reward_claims c on c.player_user_id=p_user_id and c.reward_type='level_bonus' and c.level_number=l.level_number and c.status<>'cancelled' where l.enabled=true;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into claims_json from (select id,reward_type,level_number,amount_bdt,turnover_multiplier_snapshot,turnover_required_bdt,turnover_progress_bdt,status,created_at from public.reward_claims where player_user_id=p_user_id order by created_at desc limit 100) x;
 select to_jsonb(s) into settings_json from public.reward_settings s where id=1;
 return jsonb_build_object('total_wager_bdt',wager,'current_level',lvl,'levels',levels_json,'available_rebate_bdt',rebate,'rebate_settings',settings_json,'claims',claims_json,'wallet_credit_enabled',false,'wallet_message','Reward claims are recorded securely, but wallet credit is not enabled while Project 1 remains unchanged.');
end $$;

create or replace function public.reward_admin_summary()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare settings_json jsonb; levels_json jsonb; games_json jsonb; claims_json jsonb; audit_json jsonb; cnt bigint; wager numeric(20,2); rebate numeric(20,2); statuses jsonb;
begin
 select count(*),coalesce(sum(bet_amount_bdt),0),coalesce(sum(rebate_amount_bdt),0) into cnt,wager,rebate from public.reward_bet_events;
 select to_jsonb(s) into settings_json from public.reward_settings s where id=1;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.level_number),'[]'::jsonb) into levels_json from (select * from public.reward_levels order by level_number) x;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.game_key),'[]'::jsonb) into games_json from (select game_key,display_name,contract_version,status,source_type,created_at,updated_at from public.reward_game_registry) x;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into claims_json from (select id,player_user_id,reward_type,level_number,amount_bdt,turnover_multiplier_snapshot,turnover_required_bdt,turnover_progress_bdt,status,created_at from public.reward_claims order by created_at desc limit 100) x;
 select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) into statuses from (select status,count(*) n from public.reward_claims group by status) s;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into audit_json from (select id,actor_user_id,target_user_id,action,before_state,after_state,reason,created_at from public.reward_admin_audit order by created_at desc limit 50) x;
 return jsonb_build_object('settings',settings_json,'levels',levels_json,'games',games_json,'claims',claims_json,'audit',audit_json,'summary',jsonb_build_object('processed_bets',cnt,'total_wager_bdt',wager,'total_rebate_accrued_bdt',rebate,'claims_by_status',statuses));
end $$;

revoke all on function public.reward_process_settlement_batch(jsonb) from public,anon,authenticated;
revoke all on function public.reward_claim_level(uuid,integer,text) from public,anon,authenticated;
revoke all on function public.reward_claim_rebate(uuid,text) from public,anon,authenticated;
revoke all on function public.reward_update_settings(boolean,numeric,numeric,uuid) from public,anon,authenticated;
revoke all on function public.reward_player_summary(uuid) from public,anon,authenticated;
revoke all on function public.reward_admin_summary() from public,anon,authenticated;
grant execute on function public.reward_process_settlement_batch(jsonb) to service_role;
grant execute on function public.reward_claim_level(uuid,integer,text) to service_role;
grant execute on function public.reward_claim_rebate(uuid,text) to service_role;
grant execute on function public.reward_update_settings(boolean,numeric,numeric,uuid) to service_role;
grant execute on function public.reward_player_summary(uuid) to service_role;
grant execute on function public.reward_admin_summary() to service_role;
