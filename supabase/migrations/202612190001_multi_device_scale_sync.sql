-- ============================================================================
-- TCN OPERATIONS SUITE - MULTI-DEVICE SYNC, ATOMIC RPCs & SCALED INDEXES
-- Classification: ADDITIVE MIGRATION (Zero destructive drops; idempotent)
-- ============================================================================

BEGIN;

-- 1. Cross-device shared configuration store (Terminal PINs, Receipt config)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access app_settings" ON public.app_settings;
CREATE POLICY "Public full access app_settings"
  ON public.app_settings FOR ALL TO public USING (true) WITH CHECK (true);

INSERT INTO public.app_settings (key, value)
VALUES ('tcn_terminal_pins', '{"admin":"8888","staff":"1234"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Cross-device wallet transaction ledger (audit trail for top-ups & debits)
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id text PRIMARY KEY,
  customer_id text NOT NULL,
  type text NOT NULL CHECK (type IN ('credit', 'debit')),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  description text NOT NULL DEFAULT '',
  timestamp text NOT NULL,
  balance_after numeric(12,2) NOT NULL,
  reference_bill_id text,
  performed_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_customer_created
  ON public.wallet_transactions(customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_created
  ON public.wallet_transactions(created_at DESC);

ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access wallet_transactions" ON public.wallet_transactions;
CREATE POLICY "Public full access wallet_transactions"
  ON public.wallet_transactions FOR ALL TO public USING (true) WITH CHECK (true);

-- 3. Cross-device table cloth ironing / maintenance checklist
CREATE TABLE IF NOT EXISTS public.table_ironing_logs (
  id text PRIMARY KEY,
  table_id text NOT NULL,
  table_name text NOT NULL,
  date text NOT NULL,
  ironed_at text NOT NULL,
  ironed_by text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_table_ironing_logs_date
  ON public.table_ironing_logs(date DESC);

ALTER TABLE public.table_ironing_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access table_ironing_logs" ON public.table_ironing_logs;
CREATE POLICY "Public full access table_ironing_logs"
  ON public.table_ironing_logs FOR ALL TO public USING (true) WITH CHECK (true);

-- 4. High-scale pagination & range query indexes
CREATE INDEX IF NOT EXISTS idx_bills_created_at
  ON public.bills(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
  ON public.orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_date_desc
  ON public.bookings(booking_date DESC, start_time DESC);

CREATE INDEX IF NOT EXISTS idx_game_sessions_start_desc
  ON public.game_sessions(start_time DESC);

-- 5. Atomic row-locked wallet deduction RPC (idempotent + writes wallet_transactions)
DROP FUNCTION IF EXISTS public.rpc_deduct_wallet_safe(text, numeric, text);
DROP FUNCTION IF EXISTS public.rpc_deduct_wallet_safe(text, numeric, text, text, text, text);

CREATE OR REPLACE FUNCTION public.rpc_deduct_wallet_safe(
  p_customer_id text,
  p_amount numeric,
  p_bill_id text DEFAULT NULL,
  p_txn_id text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_performed_by text DEFAULT NULL
)
RETURNS TABLE (
  ok boolean,
  new_balance numeric,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.wallet_transactions;
  v_balance numeric;
  v_txn_id text;
  v_now text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Deduction amount must be positive';
    RETURN;
  END IF;

  -- Idempotency by explicit txn_id or (bill_id + debit)
  IF p_txn_id IS NOT NULL AND p_txn_id <> '' THEN
    SELECT * INTO v_existing FROM public.wallet_transactions WHERE id = p_txn_id;
    IF FOUND THEN
      RETURN QUERY SELECT true, v_existing.balance_after, 'Already deducted';
      RETURN;
    END IF;
  END IF;

  IF p_bill_id IS NOT NULL AND p_bill_id <> '' THEN
    SELECT * INTO v_existing
    FROM public.wallet_transactions
    WHERE reference_bill_id = p_bill_id AND customer_id = p_customer_id AND type = 'debit'
    LIMIT 1;
    IF FOUND THEN
      RETURN QUERY SELECT true, v_existing.balance_after, 'Already deducted for bill';
      RETURN;
    END IF;
  END IF;

  SELECT wallet_balance
    INTO v_balance
    FROM public.customers
   WHERE id = p_customer_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Customer profile not found';
    RETURN;
  END IF;

  IF COALESCE(v_balance, 0) < p_amount THEN
    RETURN QUERY SELECT false, v_balance, 'Insufficient wallet balance';
    RETURN;
  END IF;

  UPDATE public.customers
     SET wallet_balance = COALESCE(wallet_balance, 0) - p_amount
   WHERE id = p_customer_id
   RETURNING wallet_balance INTO v_balance;

  v_txn_id := COALESCE(NULLIF(trim(p_txn_id), ''), 'wtx_' || replace(gen_random_uuid()::text, '-', ''));
  v_now := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  INSERT INTO public.wallet_transactions (
    id, customer_id, type, amount, description, timestamp, balance_after, reference_bill_id, performed_by
  ) VALUES (
    v_txn_id,
    p_customer_id,
    'debit',
    ROUND(p_amount, 2),
    COALESCE(NULLIF(trim(p_description), ''), COALESCE('Payment for Bill #' || NULLIF(trim(p_bill_id), ''), 'Wallet debit')),
    v_now,
    v_balance,
    NULLIF(trim(COALESCE(p_bill_id, '')), ''),
    COALESCE(NULLIF(trim(p_performed_by), ''), 'Operator')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN QUERY SELECT true, v_balance, COALESCE(p_bill_id, 'Wallet debited safely');
END;
$$;

-- 6. Atomic row-locked wallet top-up RPC (never overwrites concurrent top-ups or debits)
CREATE OR REPLACE FUNCTION public.rpc_topup_wallet_safe(
  p_customer_id text,
  p_amount numeric,
  p_txn_id text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_performed_by text DEFAULT NULL
)
RETURNS TABLE (
  ok boolean,
  new_balance numeric,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.wallet_transactions;
  v_balance numeric;
  v_txn_id text;
  v_now text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Top-up amount must be positive';
    RETURN;
  END IF;

  IF p_txn_id IS NOT NULL AND p_txn_id <> '' THEN
    SELECT * INTO v_existing FROM public.wallet_transactions WHERE id = p_txn_id;
    IF FOUND THEN
      RETURN QUERY SELECT true, v_existing.balance_after, 'Already topped up';
      RETURN;
    END IF;
  END IF;

  SELECT wallet_balance
    INTO v_balance
    FROM public.customers
   WHERE id = p_customer_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Customer profile not found';
    RETURN;
  END IF;

  UPDATE public.customers
     SET wallet_balance = COALESCE(wallet_balance, 0) + ROUND(p_amount, 2)
   WHERE id = p_customer_id
   RETURNING wallet_balance INTO v_balance;

  v_txn_id := COALESCE(NULLIF(trim(p_txn_id), ''), 'wtx_' || replace(gen_random_uuid()::text, '-', ''));
  v_now := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  INSERT INTO public.wallet_transactions (
    id, customer_id, type, amount, description, timestamp, balance_after, performed_by
  ) VALUES (
    v_txn_id,
    p_customer_id,
    'credit',
    ROUND(p_amount, 2),
    COALESCE(NULLIF(trim(p_description), ''), 'Prepaid Wallet Recharge'),
    v_now,
    v_balance,
    COALESCE(NULLIF(trim(p_performed_by), ''), 'Operator')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN QUERY SELECT true, v_balance, 'Wallet credited safely';
END;
$$;

-- 7. Atomic row-locked table session starter (prevents 2 terminals starting the same table)
CREATE OR REPLACE FUNCTION public.rpc_start_table_session_safe(
  p_session_id text,
  p_table_id text,
  p_table_name text,
  p_table_type text,
  p_rate_per_hour numeric,
  p_start_time timestamptz,
  p_customer_name text,
  p_customer_phone text DEFAULT NULL,
  p_customer_id text DEFAULT NULL,
  p_players_count integer DEFAULT 2,
  p_notes text DEFAULT NULL
)
RETURNS TABLE (
  ok boolean,
  table_status text,
  session_id text,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_table public.game_tables;
  v_existing public.game_sessions;
BEGIN
  IF p_session_id IS NOT NULL AND p_session_id <> '' THEN
    SELECT * INTO v_existing FROM public.game_sessions WHERE id = p_session_id;
    IF FOUND THEN
      RETURN QUERY SELECT true, 'occupied'::text, v_existing.id, 'Session already started';
      RETURN;
    END IF;
  END IF;

  SELECT * INTO v_table
    FROM public.game_tables
   WHERE id = p_table_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, 'Table not found';
    RETURN;
  END IF;

  IF v_table.status <> 'available' THEN
    RETURN QUERY SELECT
      false,
      v_table.status,
      v_table.current_session_id,
      format('%s is already %s on another terminal.', v_table.name, v_table.status);
    RETURN;
  END IF;

  INSERT INTO public.game_sessions (
    id, table_id, table_name, table_type, rate_per_hour, start_time,
    total_paused_duration_ms, customer_name, customer_phone, customer_id,
    players_count, status, notes
  ) VALUES (
    p_session_id,
    p_table_id,
    COALESCE(NULLIF(trim(p_table_name), ''), v_table.name),
    COALESCE(NULLIF(trim(p_table_type), ''), v_table.type),
    COALESCE(p_rate_per_hour, v_table.rate_per_hour),
    COALESCE(p_start_time, now()),
    0,
    COALESCE(NULLIF(trim(p_customer_name), ''), 'Walk-in Guest'),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    NULLIF(trim(COALESCE(p_customer_id, '')), ''),
    COALESCE(p_players_count, 2),
    'active',
    p_notes
  );

  UPDATE public.game_tables
     SET status = 'occupied',
         current_session_id = p_session_id
   WHERE id = p_table_id;

  RETURN QUERY SELECT true, 'occupied'::text, p_session_id, 'Session started';
END;
$$;

COMMIT;

-- Enable Realtime on new synced tables cleanly
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
  EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_transactions;
  EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.table_ironing_logs;
  EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL;
  END;
END $$;
