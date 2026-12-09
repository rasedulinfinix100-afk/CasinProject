-- Keep Deposit method configuration and logo metadata in one audited SECURITY DEFINER write.
-- No direct service_role UPDATE privilege is granted to deposit_payment_methods.
CREATE OR REPLACE FUNCTION public.deposit_admin_save_method(
  p_admin_id uuid,
  p_method jsonb,
  p_method_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  v_before jsonb;
  v_after public.deposit_payment_methods%ROWTYPE;
  v_code text;
  v_name text;
  v_instructions text;
  v_receiver_number text;
  v_fields jsonb;
  v_min numeric;
  v_max numeric;
  v_bonus_enabled boolean;
  v_bonus_percent numeric;
  v_bonus_cap numeric;
  v_active boolean;
  v_order integer;
  v_logo_url text;
  v_logo_path text;
BEGIN
  IF NOT public.deposit_is_main_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Deposit admin permission required' USING ERRCODE='42501';
  END IF;

  v_code := lower(trim(p_method->>'code'));
  v_name := trim(p_method->>'name');
  v_instructions := coalesce(p_method->>'instructions','');
  v_receiver_number := regexp_replace(coalesce(p_method->>'receiver_number',''), '[^0-9]', '', 'g');
  IF left(v_receiver_number,3)='880' AND length(v_receiver_number)=13 THEN
    v_receiver_number := '0'||right(v_receiver_number,10);
  END IF;
  v_fields := coalesce(p_method->'required_fields','["payment_reference","sender_account"]'::jsonb);
  v_min := (p_method->>'min_amount')::numeric;
  v_max := (p_method->>'max_amount')::numeric;
  v_bonus_enabled := coalesce((p_method->>'bonus_enabled')::boolean,false);
  v_bonus_percent := coalesce((p_method->>'bonus_percent')::numeric,0);
  v_bonus_cap := coalesce((p_method->>'bonus_max_amount')::numeric,0);
  v_active := coalesce((p_method->>'is_active')::boolean,false);
  v_order := coalesce((p_method->>'sort_order')::integer,0);
  v_logo_url := nullif(trim(coalesce(p_method->>'logo_url','')),'');
  v_logo_path := nullif(trim(coalesce(p_method->>'logo_path','')),'');

  IF v_code !~ '^[a-z0-9][a-z0-9_-]{1,39}$'
    OR char_length(v_name) NOT BETWEEN 2 AND 60
    OR v_min IS NULL OR v_max IS NULL OR v_min<=0 OR v_max<v_min
    OR v_bonus_percent NOT BETWEEN 0 AND 500 OR v_bonus_cap<0
    OR char_length(v_instructions)>2000
    OR (v_active AND char_length(trim(v_instructions))<5)
    OR (v_active AND v_receiver_number !~ '^01[3-9][0-9]{8}$')
    OR jsonb_typeof(v_fields)<>'array'
    OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_fields) AS fields(field)
              WHERE field NOT IN ('payment_reference','sender_account'))
    OR (v_logo_url IS NOT NULL AND (v_logo_url !~* '^https?://' OR length(v_logo_url)>2048))
    OR (v_logo_path IS NOT NULL AND (v_logo_path NOT LIKE '/images/%' OR v_logo_path LIKE '%..%' OR length(v_logo_path)>512))
    OR (v_logo_url IS NOT NULL AND v_logo_path IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Invalid payment method configuration; check limits, bonus, instructions, receiver number and logo source'
      USING ERRCODE='22023';
  END IF;

  IF p_method_id IS NULL THEN
    INSERT INTO public.deposit_payment_methods(
      code,name,instructions,receiver_number,required_fields,min_amount,max_amount,
      bonus_enabled,bonus_percent,bonus_max_amount,is_active,sort_order,logo_url,logo_path
    ) VALUES (
      v_code,v_name,v_instructions,v_receiver_number,v_fields,v_min,v_max,
      v_bonus_enabled,v_bonus_percent,v_bonus_cap,v_active,v_order,v_logo_url,v_logo_path
    ) RETURNING * INTO v_after;
  ELSE
    SELECT to_jsonb(m) INTO v_before
    FROM public.deposit_payment_methods m
    WHERE id=p_method_id AND archived_at IS NULL
    FOR UPDATE;
    IF v_before IS NULL THEN
      RAISE EXCEPTION 'Payment method not found or archived' USING ERRCODE='P0002';
    END IF;

    UPDATE public.deposit_payment_methods
    SET code=v_code,name=v_name,instructions=v_instructions,receiver_number=v_receiver_number,
        required_fields=v_fields,min_amount=v_min,max_amount=v_max,
        bonus_enabled=v_bonus_enabled,bonus_percent=v_bonus_percent,
        bonus_max_amount=v_bonus_cap,is_active=v_active,sort_order=v_order,
        logo_url=v_logo_url,logo_path=v_logo_path,updated_at=now()
    WHERE id=p_method_id RETURNING * INTO v_after;
  END IF;

  INSERT INTO public.deposit_admin_audit(actor_id,action,target_type,target_id,before_state,after_state)
  VALUES(
    p_admin_id,
    CASE WHEN p_method_id IS NULL THEN 'deposit_method_created' ELSE 'deposit_method_updated' END,
    'payment_method',v_after.id,v_before,to_jsonb(v_after)
  );

  RETURN to_jsonb(v_after);
END
$$;

REVOKE ALL ON FUNCTION public.deposit_admin_save_method(uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_admin_save_method(uuid,jsonb,uuid) TO service_role;
