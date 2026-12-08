-- Deposit, Central Wallet ledger and per-deposit turnover core.
-- Scope: Deposit + wallet objects only. Existing Auth functions/profile policies remain untouched.
-- All money values are BDT with two decimal places.

CREATE TABLE public.deposit_control_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  turnover_multiplier_with_bonus numeric(10,2) NOT NULL DEFAULT 1 CHECK (turnover_multiplier_with_bonus >= 0),
  turnover_multiplier_without_bonus numeric(10,2) NOT NULL DEFAULT 1 CHECK (turnover_multiplier_without_bonus >= 0),
  loss_balance_threshold numeric(14,2) NOT NULL DEFAULT 30 CHECK (loss_balance_threshold >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL REFERENCES public.profiles(id)
);

INSERT INTO public.deposit_control_settings (id) VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.deposit_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 60),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 2000),
  required_fields jsonb NOT NULL DEFAULT '["payment_reference","sender_account"]'::jsonb
    CHECK (jsonb_typeof(required_fields) = 'array'),
  min_amount numeric(14,2) NOT NULL DEFAULT 100 CHECK (min_amount > 0),
  max_amount numeric(14,2) NOT NULL DEFAULT 50000 CHECK (max_amount >= min_amount),
  bonus_enabled boolean NOT NULL DEFAULT false,
  bonus_percent numeric(7,2) NOT NULL DEFAULT 0 CHECK (bonus_percent BETWEEN 0 AND 500),
  bonus_max_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (bonus_max_amount >= 0),
  is_active boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  archived_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  balance numeric(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  entry_type text NOT NULL CHECK (entry_type IN ('deposit_credit','bonus_credit','game_debit','game_credit','withdrawal_debit','admin_credit','admin_debit')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  balance_after numeric(14,2) NOT NULL CHECK (balance_after >= 0),
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL REFERENCES public.profiles(id)
);
CREATE INDEX wallet_ledger_user_created_idx ON public.wallet_ledger(user_id, created_at DESC);
CREATE UNIQUE INDEX wallet_ledger_reference_type_id_idx ON public.wallet_ledger(reference_type, reference_id, entry_type);

CREATE TABLE public.deposit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method_id uuid NOT NULL REFERENCES public.deposit_payment_methods(id) ON DELETE RESTRICT,
  method_code_snapshot text NOT NULL,
  method_name_snapshot text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_reference text NOT NULL CHECK (char_length(trim(payment_reference)) BETWEEN 3 AND 120),
  sender_account text NOT NULL CHECK (char_length(trim(sender_account)) BETWEEN 5 AND 40),
  idempotency_key text NOT NULL,
  bonus_percent_snapshot numeric(7,2) NOT NULL DEFAULT 0,
  bonus_amount_snapshot numeric(14,2) NOT NULL DEFAULT 0,
  turnover_multiplier_snapshot numeric(10,2) NOT NULL DEFAULT 1,
  min_amount_snapshot numeric(14,2) NOT NULL,
  max_amount_snapshot numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  rejection_reason text NULL,
  admin_note text NULL,
  reviewed_by uuid NULL REFERENCES public.profiles(id),
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, idempotency_key),
  UNIQUE(method_id, payment_reference)
);
CREATE INDEX deposit_requests_status_created_idx ON public.deposit_requests(status, created_at DESC);
CREATE INDEX deposit_requests_user_created_idx ON public.deposit_requests(user_id, created_at DESC);

CREATE TABLE public.deposit_turnovers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deposit_id uuid NOT NULL UNIQUE REFERENCES public.deposit_requests(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  deposit_amount numeric(14,2) NOT NULL CHECK (deposit_amount > 0),
  bonus_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (bonus_amount >= 0),
  multiplier numeric(10,2) NOT NULL CHECK (multiplier >= 0),
  required_amount numeric(14,2) NOT NULL CHECK (required_amount >= 0),
  completed_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (completed_amount >= 0),
  remaining_amount numeric(14,2) NOT NULL CHECK (remaining_amount >= 0),
  status text NOT NULL CHECK (status IN ('queued','active','completed','cleared')),
  config_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  activated_at timestamptz NULL,
  completed_at timestamptz NULL,
  cleared_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deposit_turnovers_user_status_idx ON public.deposit_turnovers(user_id, status, created_at);

CREATE TABLE public.deposit_turnover_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turnover_id uuid NOT NULL REFERENCES public.deposit_turnovers(id) ON DELETE RESTRICT,
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL CHECK (event_type IN ('net_loss','threshold_clear','activated','completed')),
  amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  observed_balance numeric(14,2) NULL,
  threshold numeric(14,2) NULL,
  reason text NOT NULL DEFAULT '',
  source_reference uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.deposit_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid NULL,
  before_state jsonb NULL,
  after_state jsonb NULL,
  reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Financial and admin tables are server-only; all client access goes through JWT-checked Edge Functions.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'deposit_control_settings','deposit_payment_methods','wallet_accounts',
    'wallet_ledger','deposit_requests','deposit_turnovers',
    'deposit_turnover_events','deposit_admin_audit'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.deposit_is_main_admin(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deposit_admin_roles
    WHERE user_id = p_user_id AND role = 'main_admin' AND is_active = true
  );
$$;
REVOKE ALL ON FUNCTION public.deposit_is_main_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_is_main_admin(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.deposit_create_request(
  p_user_id uuid, p_method_code text, p_amount numeric,
  p_payment_reference text, p_sender_account text, p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE m public.deposit_payment_methods%ROWTYPE;
DECLARE cfg public.deposit_control_settings%ROWTYPE;
DECLARE v_bonus numeric(14,2);
DECLARE v_multiplier numeric(10,2);
DECLARE v_id uuid;
DECLARE v_existing public.deposit_requests%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount,2) THEN
    RAISE EXCEPTION 'Invalid deposit amount' USING ERRCODE='22023';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) NOT BETWEEN 12 AND 100 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing FROM public.deposit_requests
    WHERE user_id=p_user_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.amount <> p_amount OR v_existing.payment_reference <> trim(p_payment_reference) THEN
      RAISE EXCEPTION 'Idempotency key reused with different request' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('deposit_id',v_existing.id,'status',v_existing.status,'reused',true);
  END IF;
  SELECT * INTO m FROM public.deposit_payment_methods
    WHERE code=p_method_code AND is_active=true AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment method unavailable' USING ERRCODE='22023'; END IF;
  IF p_amount < m.min_amount OR p_amount > m.max_amount THEN
    RAISE EXCEPTION 'Amount outside method limits' USING ERRCODE='22023';
  END IF;
  IF length(trim(coalesce(p_payment_reference,''))) NOT BETWEEN 3 AND 120
     OR length(trim(coalesce(p_sender_account,''))) NOT BETWEEN 5 AND 40 THEN
    RAISE EXCEPTION 'Payment reference and sender account are required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  v_bonus := CASE WHEN m.bonus_enabled
    THEN least(round(p_amount*m.bonus_percent/100,2),m.bonus_max_amount)
    ELSE 0 END;
  v_multiplier := CASE WHEN v_bonus > 0
    THEN cfg.turnover_multiplier_with_bonus ELSE cfg.turnover_multiplier_without_bonus END;
  INSERT INTO public.deposit_requests(
    user_id,method_id,method_code_snapshot,method_name_snapshot,amount,
    payment_reference,sender_account,idempotency_key,bonus_percent_snapshot,
    bonus_amount_snapshot,turnover_multiplier_snapshot,min_amount_snapshot,max_amount_snapshot
  ) VALUES (
    p_user_id,m.id,m.code,m.name,p_amount,trim(p_payment_reference),trim(p_sender_account),
    p_idempotency_key,CASE WHEN v_bonus>0 THEN m.bonus_percent ELSE 0 END,
    v_bonus,v_multiplier,m.min_amount,m.max_amount
  ) RETURNING id INTO v_id;
  RETURN jsonb_build_object('deposit_id',v_id,'status','pending','bonus_preview',v_bonus,'reused',false);
END $$;
REVOKE ALL ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_create_request(uuid,text,numeric,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.deposit_review_request(
  p_admin_id uuid, p_deposit_id uuid, p_decision text, p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE d public.deposit_requests%ROWTYPE;
DECLARE cfg public.deposit_control_settings%ROWTYPE;
DECLARE v_balance numeric(14,2);
DECLARE v_bonus numeric(14,2);
DECLARE v_required numeric(14,2);
DECLARE v_turnover_id uuid;
DECLARE v_status text;
BEGIN
  IF NOT public.deposit_is_main_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Deposit admin permission required' USING ERRCODE='42501';
  END IF;
  IF p_decision NOT IN ('approve','reject') THEN RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023'; END IF;
  IF p_decision='reject' AND length(trim(coalesce(p_reason,''))) < 3 THEN
    RAISE EXCEPTION 'Rejection reason is required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO d FROM public.deposit_requests WHERE id=p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Deposit request not found' USING ERRCODE='P0002'; END IF;
  IF d.status <> 'pending' THEN
    RETURN jsonb_build_object('deposit_id',d.id,'status',d.status,'already_reviewed',true);
  END IF;
  IF p_decision='reject' THEN
    UPDATE public.deposit_requests SET status='rejected', rejection_reason=trim(p_reason),
      reviewed_by=p_admin_id, reviewed_at=now() WHERE id=d.id;
    INSERT INTO public.deposit_admin_audit(actor_id,action,target_type,target_id,before_state,after_state,reason)
      VALUES(p_admin_id,'deposit_rejected','deposit',d.id,to_jsonb(d),
        jsonb_build_object('status','rejected'),trim(p_reason));
    RETURN jsonb_build_object('deposit_id',d.id,'status','rejected');
  END IF;

  SELECT * INTO cfg FROM public.deposit_control_settings WHERE id=true;
  v_bonus := d.bonus_amount_snapshot;
  v_required := round((d.amount+v_bonus)*d.turnover_multiplier_snapshot,2);

  INSERT INTO public.wallet_accounts(user_id,balance) VALUES(d.user_id,0)
    ON CONFLICT(user_id) DO NOTHING;
  SELECT balance INTO v_balance FROM public.wallet_accounts WHERE user_id=d.user_id FOR UPDATE;
  UPDATE public.wallet_accounts SET balance=balance+d.amount+v_bonus, updated_at=now()
    WHERE user_id=d.user_id RETURNING balance INTO v_balance;

  INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
    VALUES(d.user_id,'deposit_credit',d.amount,v_balance,'deposit',d.id,
      'deposit:'||d.id::text||':principal','Approved deposit '||d.method_name_snapshot,p_admin_id);
  IF v_bonus > 0 THEN
    INSERT INTO public.wallet_ledger(user_id,entry_type,amount,balance_after,reference_type,reference_id,idempotency_key,description,created_by)
      VALUES(d.user_id,'bonus_credit',v_bonus,v_balance,'deposit',d.id,
        'deposit:'||d.id::text||':bonus','Deposit bonus',p_admin_id);
  END IF;

  INSERT INTO public.deposit_turnovers(
    deposit_id,user_id,deposit_amount,bonus_amount,multiplier,required_amount,
    completed_amount,remaining_amount,status,config_snapshot
  ) VALUES(
    d.id,d.user_id,d.amount,v_bonus,d.turnover_multiplier_snapshot,v_required,
    0,v_required,
    CASE WHEN EXISTS(SELECT 1 FROM public.deposit_turnovers
      WHERE user_id=d.user_id AND status='active') THEN 'queued'
      WHEN v_required=0 THEN 'completed' ELSE 'active' END,
    jsonb_build_object('bonus_percent',d.bonus_percent_snapshot,
      'turnover_multiplier',d.turnover_multiplier_snapshot,
      'loss_balance_threshold',cfg.loss_balance_threshold,
      'method_code',d.method_code_snapshot)
  ) RETURNING id INTO v_turnover_id;

  IF v_required=0 THEN
    UPDATE public.deposit_turnovers SET completed_at=now() WHERE id=v_turnover_id;
  ELSE
    UPDATE public.deposit_turnovers SET activated_at=now()
      WHERE id=v_turnover_id AND status='active';
    IF EXISTS(SELECT 1 FROM public.deposit_turnovers WHERE id=v_turnover_id AND status='active') THEN
      INSERT INTO public.deposit_turnover_events(turnover_id,event_key,event_type,reason)
        VALUES(v_turnover_id,'turnover:'||v_turnover_id::text||':activated','activated','Activated after deposit approval');
    END IF;
  END IF;

  UPDATE public.deposit_requests SET status='approved', reviewed_by=p_admin_id, reviewed_at=now()
    WHERE id=d.id;
  INSERT INTO public.deposit_admin_audit(actor_id,action,target_type,target_id,before_state,after_state)
    VALUES(p_admin_id,'deposit_approved','deposit',d.id,to_jsonb(d),
      jsonb_build_object('status','approved','bonus',v_bonus,'turnover_id',v_turnover_id));
  RETURN jsonb_build_object('deposit_id',d.id,'status','approved',
    'credited_amount',d.amount+v_bonus,'bonus_amount',v_bonus,
    'turnover_id',v_turnover_id,'turnover_required',v_required);
END $$;
REVOKE ALL ON FUNCTION public.deposit_review_request(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_review_request(uuid,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.deposit_get_withdrawal_lock(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'blocked', EXISTS(SELECT 1 FROM public.deposit_turnovers
      WHERE user_id=p_user_id AND status IN ('active','queued')),
    'active_or_queued_count', (SELECT count(*) FROM public.deposit_turnovers
      WHERE user_id=p_user_id AND status IN ('active','queued'))
  );
$$;
REVOKE ALL ON FUNCTION public.deposit_get_withdrawal_lock(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deposit_get_withdrawal_lock(uuid) TO service_role;

-- Ledger rows are append-only, including for service-role callers.
CREATE OR REPLACE FUNCTION public.deposit_prevent_ledger_mutation()
RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN RAISE EXCEPTION 'Wallet ledger is immutable'; END $$;
CREATE TRIGGER wallet_ledger_immutable
BEFORE UPDATE OR DELETE ON public.wallet_ledger
FOR EACH ROW EXECUTE FUNCTION public.deposit_prevent_ledger_mutation();

COMMENT ON TABLE public.wallet_ledger IS 'Append-only authoritative BDT wallet ledger. Balance snapshots are written only inside trusted financial transactions.';
COMMENT ON TABLE public.deposit_turnovers IS 'One immutable-rule snapshot per approved deposit; new records queue behind an active turnover.';
