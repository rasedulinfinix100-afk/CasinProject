-- Aviator private runtime credentials and secure player-session handling.
-- Secrets are stored only in Supabase Vault; game credentials remain hashed in both registries.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name='aviator_game_api_key_v1') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'aviator_game_api_key_v1','Server-only Aviator key shared by Project 2 Bridge and Project 1 wallet adapter.');
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name='aviator_session_encryption_key_v1') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'aviator_session_encryption_key_v1','AES-256-GCM key for encrypting Bridge session tokens stored with Aviator bets.');
  end if;
end $$;

create or replace function public.aviator_runtime_secrets()
returns jsonb
language sql
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'game_api_key',(select decrypted_secret from vault.decrypted_secrets where name='aviator_game_api_key_v1' limit 1),
    'session_encryption_key',(select decrypted_secret from vault.decrypted_secrets where name='aviator_session_encryption_key_v1' limit 1)
  );
$$;
revoke all on function public.aviator_runtime_secrets() from public, anon, authenticated;
grant execute on function public.aviator_runtime_secrets() to service_role;

do $$
declare v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name='aviator_game_api_key_v1' limit 1;
  if v_key is null or length(v_key) <> 64 then raise exception 'Aviator Vault key initialization failed'; end if;
  update public.bridge_games
     set api_key_hash=encode(extensions.digest(v_key,'sha256'),'hex'),
         allowed_scopes=array['session:create','session:close','bet:debit','settlement:credit','refund','operation:read'],
         updated_at=now()
   where game_key='aviator';
  if not found then raise exception 'Aviator bridge registration missing'; end if;
end $$;

comment on function public.aviator_runtime_secrets() is 'Returns Aviator runtime credentials only to service_role Edge Functions; secrets are held in Supabase Vault.';
