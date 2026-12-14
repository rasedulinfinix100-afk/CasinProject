create table if not exists public.home_crash_games (
  id uuid primary key default gen_random_uuid(),
  game_key text not null unique check (game_key ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  game_name text not null check (char_length(btrim(game_name)) between 2 and 100),
  image_path text not null check (char_length(image_path) between 5 and 2048),
  game_route text not null check (char_length(game_route) between 2 and 512),
  badge text not null default 'none' check (badge in ('none','new','hot','popular')),
  is_enabled boolean not null default true,
  is_visible boolean not null default true,
  sort_order integer not null default 0 check (sort_order between 0 and 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.home_crash_games enable row level security;
revoke all on table public.home_crash_games from anon, authenticated;
grant all on table public.home_crash_games to service_role;
create index if not exists home_crash_games_public_order_idx
  on public.home_crash_games (is_visible, sort_order, created_at desc);
insert into public.home_crash_games
  (game_key, game_name, image_path, game_route, badge, is_enabled, is_visible, sort_order)
values ('aviator', 'Aviator', '/images/aviator-header-logo.png', '/PlayGames/Aviator/', 'popular', true, true, 10)
on conflict (game_key) do nothing;
