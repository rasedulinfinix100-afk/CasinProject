-- Keep the Main Admin represented only by the two existing scoped Main Admin assignments.
DELETE FROM public.user_management_admin_roles r
WHERE EXISTS (SELECT 1 FROM public.deposit_admin_roles d
  JOIN public.withdrawal_admin_roles w ON w.user_id=d.user_id
  WHERE d.user_id=r.user_id AND d.role='main_admin' AND d.is_active
    AND w.role='main_admin' AND w.is_active);

CREATE OR REPLACE FUNCTION public.admin_user_roles_list(p_admin_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_roles jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'role_manage') THEN
    RAISE EXCEPTION 'Role management requires Main Admin' USING ERRCODE='42501';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'user_id',r.user_id,'game_id',p.game_id,'full_name',p.full_name,'phone',p.phone,
    'role',r.role,'is_active',r.is_active,'granted_at',r.granted_at,'granted_by',r.granted_by
  ) ORDER BY r.granted_at DESC),'[]'::jsonb) INTO v_roles
  FROM public.user_management_admin_roles r JOIN public.profiles p ON p.id=r.user_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.deposit_admin_roles d
    JOIN public.withdrawal_admin_roles w ON w.user_id=d.user_id
    WHERE d.user_id=r.user_id AND d.role='main_admin' AND d.is_active
      AND w.role='main_admin' AND w.is_active
  );
  RETURN jsonb_build_object('roles',v_roles);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_user_roles_list(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_roles_list(uuid) TO service_role;