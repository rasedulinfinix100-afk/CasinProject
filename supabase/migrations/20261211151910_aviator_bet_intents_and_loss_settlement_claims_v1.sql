-- Secure server-side Aviator bet intents and crash-settlement claims.
create table if not exists public.aviator_bet_intents (
  id uuid primary key default gen_random_uuid(),
  client_request_id text not null,
  player_user_id uuid not null,
  round_id uuid not null references public.aviator_rounds(id) on delete restrict,
  slot_no smallint not null check (slot_no in (1,2)),
  stake_bdt numeric(14,2) not null check (stake_bdt > 0),
  bridge_session_id uuid not null references public.bridge_sessions(id) on delete restrict,
  bridge_session_token_ciphertext text not null,
  bridge_session_token_iv text not null,
  debit_bridge_operation_id uuid references public.bridge_operations(id) on delete restrict,
  status text not null default 'pending_debit' check (status in ('pending_debit','debited','recorded','refund_pending','refunded','failed')),
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(player_user_id,client_request_id)
);
create index if not exists aviator_bet_intents_pending_idx
  on public.aviator_bet_intents(status,updated_at) where status not in ('recorded','refunded','failed');

alter table public.aviator_bets
  add column if not exists settlement_claimed_at timestamptz;

alter table public.aviator_bet_intents enable row level security;
revoke all on public.aviator_bet_intents from public, anon, authenticated;
grant select,insert,update on public.aviator_bet_intents to service_role;

create or replace function public.aviator_claim_round_losses(p_round_id uuid)
returns setof public.aviator_bets
language sql
security definer
set search_path=public
as $$
  update public.aviator_bets b
     set settlement_claimed_at=now()
   where b.round_id=p_round_id
     and b.status='active'
     and b.settlement_claimed_at is null
     and exists (select 1 from public.aviator_rounds r where r.id=p_round_id and r.phase='crashed')
  returning b.*;
$$;
revoke all on function public.aviator_claim_round_losses(uuid) from public,anon,authenticated;
grant execute on function public.aviator_claim_round_losses(uuid) to service_role;

create or replace function public.aviator_release_round_loss_claim(p_bet_id uuid)
returns boolean
language plpgsql
security definer
set search_path=public
as $$
begin
  update public.aviator_bets
     set settlement_claimed_at=null
   where id=p_bet_id and status='active';
  return found;
end;
$$;
revoke all on function public.aviator_release_round_loss_claim(uuid) from public,anon,authenticated;
grant execute on function public.aviator_release_round_loss_claim(uuid) to service_role;
