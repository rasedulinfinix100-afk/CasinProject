alter table public.aviator_exposure_config
  add column if not exists session_duration_minutes integer not null default 10
  check (session_duration_minutes between 1 and 1440);

comment on column public.aviator_exposure_config.session_duration_minutes is
  'Main Admin configured lifetime in minutes for newly issued secure multiplier exposure sessions. Existing active sessions keep their original expires_at.';
