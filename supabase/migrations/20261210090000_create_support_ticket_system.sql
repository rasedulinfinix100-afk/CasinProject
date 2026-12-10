-- Isolated Support Ticket system. Existing wallet, deposit, withdrawal and account functions are untouched.
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_id text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null,
  user_email text,
  user_phone text,
  category text not null check (category in ('account','deposit','withdrawal','game','bonus','technical','other')),
  subject text not null check (char_length(subject) between 4 and 140),
  status text not null default 'submitted' check (status in ('submitted','under_review','waiting_for_user','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_admin uuid references auth.users(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  closed_at timestamptz
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete restrict,
  sender_role text not null check (sender_role in ('user','admin')),
  message text not null check (char_length(trim(message)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create table if not exists public.support_ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  actor_role text not null check (actor_role in ('user','admin')),
  event_type text not null,
  old_value text,
  new_value text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists support_tickets_user_updated_idx on public.support_tickets(user_id, updated_at desc);
create index if not exists support_tickets_status_updated_idx on public.support_tickets(status, updated_at desc);
create index if not exists support_tickets_game_id_idx on public.support_tickets(game_id);
create index if not exists support_messages_ticket_created_idx on public.support_messages(ticket_id, created_at asc);
create index if not exists support_events_ticket_created_idx on public.support_ticket_events(ticket_id, created_at desc);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_ticket_events enable row level security;
revoke all on public.support_tickets, public.support_messages, public.support_ticket_events from anon, authenticated;
grant all on public.support_tickets, public.support_messages, public.support_ticket_events to service_role;
