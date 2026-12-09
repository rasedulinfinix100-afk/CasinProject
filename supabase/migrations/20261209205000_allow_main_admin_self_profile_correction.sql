-- Main Admin may correct their own personal profile too; self-wallet adjustments remain prohibited.
CREATE OR REPLACE FUNCTION public.admin_user_update_profile(
  p_admin_id uuid,p_target_user_id uuid,p_fields jsonb,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE v_before jsonb;v_after jsonb;
BEGIN
  IF NOT public.admin_user_has_permission(p_admin_id,'profile_edit') THEN
    RAISE EXCEPTION 'Profile edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Invalid target user' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
    OR p_fields IS NULL OR jsonb_typeof(p_fields)<>'object'
    OR p_fields='{}'::jsonb
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_fields) k
      WHERE k NOT IN ('full_name','email','full_address','birth_date')) THEN
    RAISE EXCEPTION 'Invalid profile fields or reason' USING ERRCODE='22023';
  END IF;
  SELECT to_jsonb(p) INTO v_before FROM public.profiles p WHERE p.id=p_target_user_id FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'User not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.profiles SET
    full_name=CASE WHEN p_fields?'full_name' THEN nullif(trim(p_fields->>'full_name'),'') ELSE full_name END,
    email=CASE WHEN p_fields?'email' THEN nullif(trim(p_fields->>'email'),'') ELSE email END,
    full_address=CASE WHEN p_fields?'full_address' THEN nullif(trim(p_fields->>'full_address'),'') ELSE full_address END,
    birth_date=CASE WHEN p_fields?'birth_date' THEN nullif(p_fields->>'birth_date','')::date ELSE birth_date END,
    updated_at=now()
  WHERE id=p_target_user_id;
  SELECT to_jsonb(p) INTO v_after FROM public.profiles p WHERE p.id=p_target_user_id;
  INSERT INTO public.admin_user_audit(actor_id,target_user_id,action,before_state,after_state,reason)
    VALUES(p_admin_id,p_target_user_id,'profile_updated',v_before,v_after,trim(p_reason));
  RETURN jsonb_build_object('updated',true,'profile',v_after);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_user_update_profile(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_update_profile(uuid,uuid,jsonb,text) TO service_role;