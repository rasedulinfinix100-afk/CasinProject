CREATE OR REPLACE FUNCTION public.prevent_admin_user_audit_mutation()
RETURNS trigger LANGUAGE plpgsql
SET search_path=public,pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Admin User Audit is append-only';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_admin_user_audit_mutation() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_admin_user_audit_mutation() TO service_role;

DROP TRIGGER IF EXISTS admin_user_audit_immutable ON public.admin_user_audit;
CREATE TRIGGER admin_user_audit_immutable
BEFORE UPDATE OR DELETE ON public.admin_user_audit
FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_user_audit_mutation();

REVOKE ALL ON public.user_management_admin_roles,public.admin_user_audit FROM service_role;
