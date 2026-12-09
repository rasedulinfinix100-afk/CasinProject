create or replace function public.emit_withdrawal_block_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_blocked boolean; v_uid uuid; t text; h text; m text; k text;
begin
 if tg_op='DELETE' then v_blocked:=false; v_uid:=old.user_id;
 elsif tg_op='INSERT' then v_blocked:=new.is_blocked; v_uid:=new.user_id;
 elsif new.is_blocked is distinct from old.is_blocked then v_blocked:=new.is_blocked; v_uid:=new.user_id;
 else return new;
 end if;
 if v_blocked then t:='withdrawal_blocked'; h:='Withdrawal Restricted'; m:='Your withdrawal access has been restricted. Contact support if you need assistance.';
 else t:='withdrawal_unblocked'; h:='Withdrawal Access Restored'; m:='Your withdrawal access has been restored.'; end if;
 k:='withdrawal-block:'||v_uid::text||':'||txid_current()::text;
 insert into public.notifications(recipient_user_id,notification_type,title,message,source_type,source_event_key)
 values(v_uid,t,h,m,'automatic',k) on conflict do nothing;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
drop trigger if exists notification_withdrawal_user_blocks_changed on public.withdrawal_user_blocks;
create trigger notification_withdrawal_user_blocks_changed after insert or update of is_blocked or delete on public.withdrawal_user_blocks for each row execute function public.emit_withdrawal_block_notification();
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications for select to authenticated using ((select auth.uid())=recipient_user_id);
