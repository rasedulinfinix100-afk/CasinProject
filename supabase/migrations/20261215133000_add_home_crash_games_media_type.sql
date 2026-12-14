alter table public.home_crash_games add column if not exists media_type text not null default 'image' check (media_type in ('image','video'));
