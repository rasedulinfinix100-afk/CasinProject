alter table public.aviator_exposure_config
  add column if not exists credentials_ready boolean not null default false;

comment on column public.aviator_exposure_config.credentials_ready is
  'True only after Main Admin sets a fresh Password, PIN 1 and PIN 2 for the next single 10-minute exposure session. Consumed atomically at successful second-stage verification.';
