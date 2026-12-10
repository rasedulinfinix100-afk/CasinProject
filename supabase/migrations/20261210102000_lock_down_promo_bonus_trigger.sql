-- Keep the Promo Bonus withdrawal trigger function callable only by trusted server-side roles.
begin;
revoke all on function private.promo_bonus_withdrawal_guard() from public,anon,authenticated;
grant execute on function private.promo_bonus_withdrawal_guard() to service_role;
commit;