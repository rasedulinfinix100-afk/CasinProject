alter table public.home_banners
  add column if not exists display_location text not null default 'home';

alter table public.home_banners
  drop constraint if exists home_banners_display_location_check;

alter table public.home_banners
  add constraint home_banners_display_location_check
  check (display_location in ('home', 'promotion'));

create index if not exists home_banners_location_active_order_idx
  on public.home_banners (display_location, is_active, sort_order, created_at desc);
