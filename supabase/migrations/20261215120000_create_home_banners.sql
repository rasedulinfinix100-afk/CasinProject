-- Home banner management for Supabase Project 2 (CasinProject-Gaming).
-- No changes to Project 1 or existing Project 2 functions.
create table if not exists public.home_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  image_source text not null check (image_source in ('url','local')),
  image_path text not null,
  alt_text text not null default '',
  click_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_banners_image_path_valid check (
    (image_source = 'url' and image_path ~ '^https://')
    or
    (image_source = 'local' and image_path ~ '^/images/[A-Za-z0-9._/-]+$' and image_path !~ '(^|/)\.\.(/|$)')
  ),
  constraint home_banners_schedule_valid check (starts_at is null or ends_at is null or starts_at < ends_at)
);
alter table public.home_banners enable row level security;
revoke all on table public.home_banners from anon, authenticated;
grant all on table public.home_banners to service_role;
