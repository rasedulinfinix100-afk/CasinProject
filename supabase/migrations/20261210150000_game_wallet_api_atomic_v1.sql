-- Additive, isolated game-wallet adapter. Existing wallet/auth/deposit/withdrawal functions are untouched.
create table public.game_wallet_clients (
  game_id uuid primary key,
  api_key_hash text not null unique check (api_key_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'disabled' check (status in ('active','disabled','suspended')),
  allowed_scopes text[] not null default array['bet:debit','settlement:credit','refund'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.game_wallet_operations (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.game_wallet_clients(game_id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  operation_type text not null check (operation_type in ('bet_debit','settlement_credit','refund')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  external_event_id text not null check (char_length(external_event_id) between 1 and 160),
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  amount numeric(14,2) not null check (amount >= 0 and amount = round(amount,2)),
  related_bet_ledger_id uuid null references public.wallet_ledger(id) on delete restrict,
  ledger_id uuid null references public.wallet_ledger(id) on delete restrict,
  status text not null default 'succeeded' check (status in ('succeeded')),
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result)='object'),
  created_at timestamptz not null default now(),
  unique(game_id,idempotency_key),
  unique(game_id,external_event_id)
);
create index game_wallet_operations_user_created_idx on public.game_wallet_operations(user_id,created_at desc);
alter table public.game_wallet_clients enable row level security;
alter table public.game_wallet_operations enable row level security;
revoke all on public.game_wallet_clients, public.game_wallet_operations from public, anon, authenticated;
grant select, insert, update on public.game_wallet_clients to service_role;
grant select, insert, update on public.game_wallet_operations to service_role;

create or replace function public.game_wallet_apply_operation(
  p_game_id uuid,
  p_user_id uuid,
  p_operation_type text,
  p_amount numeric,
  p_idempotency_key text,
  p_external_event_id text,
  p_request_hash text,
  p_related_bet_ledger_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_client public.game_wallet_clients%rowtype;
  v_op public.game_wallet_operations%rowtype;
  v_bet public.wallet_ledger%rowtype;
  v_balance numeric(14,2);
  v_after numeric(14,2);
  v_reserved numeric(14,2);
  v_ledger_id uuid;
  v_turnover jsonb := '{}'::jsonb;
  v_promo jsonb := '{}'::jsonb;
  v_required_scope text;
  v_ledger_key text;
  v_result jsonb;
begin
  if p_game_id is null or p_user_id is null or p_operation_type is null
     or p_operation_type not in ('bet_debit','settlement_credit','refund')
     or p_amount is null or p_amount < 0 or p_amount <> round(p_amount,2)
     or (p_operation_type='bet_debit' and p_amount<=0)
     or p_idempotency_key is null or length(p_idempotency_key) not between 8 and 128
     or p_external_event_id is null or length(p_external_event_id) not between 1 and 160
     or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid game wallet operation' using errcode='22023';
  end if;
  if p_operation_type in ('settlement_credit','refund') and p_related_bet_ledger_id is null then
    raise exception 'Related successful bet is required' using errcode='22023';
  end if;

  v_required_scope := case p_operation_type
    when 'bet_debit' then 'bet:debit'
    when 'settlement_credit' then 'settlement:credit'
    else 'refund' end;
  select * into v_client from public.game_wallet_clients
   where game_id=p_game_id and status='active' for share;
  if not found or not (v_required_scope = any(v_client.allowed_scopes)) then
    raise exception 'Game wallet client is not authorized' using errcode='42501';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then
    raise exception 'Player account not found' using errcode='P0002';
  end if;

  select * into v_op from public.game_wallet_operations
   where game_id=p_game_id and (idempotency_key=p_idempotency_key or external_event_id=p_external_event_id)
   for update;
  if found then
    if v_op.idempotency_key<>p_idempotency_key or v_op.external_event_id<>p_external_event_id
       or v_op.request_hash<>p_request_hash then
      raise exception 'Game wallet idempotency or event conflict' using errcode='23505';
    end if;
    return v_op.result || jsonb_build_object('replayed',true,'operation_id',v_op.id,'ledger_id',v_op.ledger_id);
  end if;

  insert into public.wallet_accounts(user_id,balance) values(p_user_id,0)
  on conflict(user_id) do nothing;
  select balance into v_balance from public.wallet_accounts where user_id=p_user_id for update;

  insert into public.game_wallet_operations(
    game_id,user_id,operation_type,idempotency_key,external_event_id,request_hash,amount,related_bet_ledger_id
  ) values (
    p_game_id,p_user_id,p_operation_type,p_idempotency_key,p_external_event_id,p_request_hash,p_amount,p_related_bet_ledger_id
  ) returning * into v_op;

  v_ledger_key := 'game-wallet:'||p_game_id::text||':'||p_idempotency_key;
  if p_operation_type='bet_debit' then
    select coalesce(sum(amount),0) into v_reserved from public.withdrawal_requests
     where user_id=p_user_id and status='pending';
    if v_balance-coalesce(v_reserved,0)<p_amount then
      raise exception 'Insufficient available wallet balance' using errcode='22023';
    end if;
    v_after:=v_balance-p_amount;
    update public.wallet_accounts set balance=v_after,updated_at=now() where user_id=p_user_id;
    insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description)
    values(p_user_id,'game_debit',p_amount,v_after,'game_bet',v_op.id,v_ledger_key,'Game bet debit')
    returning id into v_ledger_id;
  else
    select l.* into v_bet
      from public.wallet_ledger l
      join public.game_wallet_operations o on o.ledger_id=l.id
     where l.id=p_related_bet_ledger_id and l.user_id=p_user_id
       and l.entry_type='game_debit' and l.reference_type='game_bet'
       and o.game_id=p_game_id and o.user_id=p_user_id and o.operation_type='bet_debit';
    if not found then
      raise exception 'Related bet debit not found for this player and game' using errcode='42501';
    end if;
    if exists(select 1 from public.wallet_ledger
      where user_id=p_user_id and entry_type='game_credit'
        and reference_id=v_bet.id and reference_type in ('game_settlement','game_refund')) then
      raise exception 'Bet already settled or refunded' using errcode='23505';
    end if;
    if p_operation_type='refund' and p_amount<>v_bet.amount then
      raise exception 'Refund must equal the original bet amount' using errcode='22023';
    end if;
    if p_amount>0 then
      v_after:=v_balance+p_amount;
      update public.wallet_accounts set balance=v_after,updated_at=now() where user_id=p_user_id;
      insert into public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description)
      values(p_user_id,'game_credit',p_amount,v_after,
        case when p_operation_type='refund' then 'game_refund' else 'game_settlement' end,
        v_bet.id,v_ledger_key,
        case when p_operation_type='refund' then 'Game bet refund' else 'Game settlement credit' end)
      returning id into v_ledger_id;
    else
      v_after:=v_balance;
    end if;
    if p_operation_type='settlement_credit' then
      v_turnover:=public.deposit_process_turnover_event(
        p_user_id,'game-wallet:'||p_game_id::text||':'||md5(p_external_event_id)||':deposit-turnover',
        'settled_bet',v_bet.amount,p_amount,'settled',null,v_bet.id
      );
      v_promo:=public.promo_bonus_process_turnover_event(
        p_user_id,'game-wallet:'||p_game_id::text||':'||md5(p_external_event_id)||':promo-turnover',
        v_bet.amount,p_amount,'settled'
      );
    end if;
  end if;

  v_result:=jsonb_build_object(
    'success',true,'operation_id',v_op.id,'operation_type',p_operation_type,
    'ledger_id',v_ledger_id,'balance_before',v_balance,'balance_after',v_after,
    'amount',p_amount,'currency','BDT','turnover',v_turnover,'promo_turnover',v_promo
  );
  update public.game_wallet_operations set ledger_id=v_ledger_id,result=v_result where id=v_op.id;
  return v_result || jsonb_build_object('replayed',false);
end;
$$;
revoke all on function public.game_wallet_apply_operation(uuid,uuid,text,numeric,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.game_wallet_apply_operation(uuid,uuid,text,numeric,text,text,text,uuid) to service_role;
comment on table public.game_wallet_clients is 'Allowlist of Project 2 registered game credentials accepted by the isolated Project 1 game-wallet API; only SHA-256 hashes are stored.';
comment on table public.game_wallet_operations is 'Idempotent audit journal for trusted game wallet debit, settlement credit and refund operations.';
comment on function public.game_wallet_apply_operation(uuid,uuid,text,numeric,text,text,text,uuid) is 'Atomic server-only game wallet operation; serializes on wallet_accounts, appends immutable ledger entries and updates turnover on settlement.';
