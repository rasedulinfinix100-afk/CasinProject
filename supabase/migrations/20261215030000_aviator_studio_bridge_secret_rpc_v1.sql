create or replace function public.aviator_studio_runtime_secrets()
returns jsonb
language sql
security definer
set search_path = public, vault
as $function$
  select jsonb_build_object(
    'game_api_key',
    (select decrypted_secret from vault.decrypted_secrets
      where name = 'aviator_studio_game_api_key_v1' limit 1)
  );
$function$;

revoke all on function public.aviator_studio_runtime_secrets() from public, anon, authenticated;
grant execute on function public.aviator_studio_runtime_secrets() to service_role;
