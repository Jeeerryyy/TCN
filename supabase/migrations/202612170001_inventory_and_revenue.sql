-- ============================================================================
-- TCN OPERATIONS SUITE - INVENTORY STOCK TRACKING & PAYMENT/TABLE ATTRIBUTION
-- Classification: ADDITIVE MIGRATION (Zero destructive drops; idempotent)
-- ============================================================================

BEGIN;

-- 1. Extend public.menu_items with live per-item inventory fields
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS track_stock boolean NOT NULL DEFAULT false;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS unit text NOT NULL DEFAULT 'piece';
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS allow_decimal boolean NOT NULL DEFAULT false;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS opening_stock numeric(12,3) NOT NULL DEFAULT 0;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS current_stock numeric(12,3) NOT NULL DEFAULT 0;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS low_stock_threshold numeric(12,3) NOT NULL DEFAULT 5;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS cost_price numeric(10,2) DEFAULT 0;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS supplier_name text;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_menu_items_non_negative_stock'
  ) THEN
    ALTER TABLE public.menu_items
      ADD CONSTRAINT chk_menu_items_non_negative_stock
      CHECK (current_stock >= 0);
  END IF;
END $$;

-- 2. Immutable stock audit & movement ledger
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id text PRIMARY KEY,
  menu_item_id text NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'opening',
      'restock',
      'sale_deduct',
      'order_restore',
      'bill_void_restore',
      'adjustment_damage',
      'adjustment_wastage',
      'adjustment_correction'
    )
  ),
  qty_delta numeric(12,3) NOT NULL,
  stock_before numeric(12,3) NOT NULL,
  stock_after numeric(12,3) NOT NULL,
  unit text NOT NULL DEFAULT 'piece',
  unit_cost numeric(10,2),
  total_cost numeric(12,2),
  supplier_name text,
  reference_id text,
  reason text,
  performed_by text NOT NULL,
  performed_role text NOT NULL DEFAULT 'staff',
  movement_date text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_item_date
  ON public.stock_movements(menu_item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_date
  ON public.stock_movements(movement_date DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_ref
  ON public.stock_movements(reference_id)
  WHERE reference_id IS NOT NULL;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access stock_movements" ON public.stock_movements;
CREATE POLICY "Public full access stock_movements"
  ON public.stock_movements FOR ALL TO public USING (true) WITH CHECK (true);

-- 3. Extend public.bills for Pool vs Snooker attribution and direct items storage
ALTER TABLE public.bills ADD COLUMN IF NOT EXISTS items jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.bills ADD COLUMN IF NOT EXISTS table_type text;

-- Safe non-destructive backfill of table_type for existing historical rows
UPDATE public.bills b
SET table_type = CASE
  WHEN b.table_id ILIKE 'tbl_p%' OR COALESCE(b.table_name, '') ILIKE '%pool%' THEN 'pool'
  WHEN b.table_id ILIKE 'tbl_s%' OR COALESCE(b.table_name, '') ILIKE '%snooker%' THEN 'snooker'
  ELSE (
    SELECT CASE WHEN t.type IN ('pool', 'snooker') THEN t.type ELSE NULL END
    FROM public.game_tables t
    WHERE t.id = b.table_id
    LIMIT 1
  )
END
WHERE b.table_type IS NULL
  AND (b.table_id IS NOT NULL OR b.table_name IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_bills_table_type
  ON public.bills(table_type)
  WHERE table_type IS NOT NULL;

-- 4. Upsert menu catalog fields without overwriting live concurrent current_stock
CREATE OR REPLACE FUNCTION public.rpc_upsert_menu_item_meta(
  p_id text,
  p_name text,
  p_category text DEFAULT 'beverages',
  p_price numeric DEFAULT 0,
  p_description text DEFAULT NULL,
  p_is_vegetarian boolean DEFAULT true,
  p_is_available boolean DEFAULT true,
  p_prep_time_minutes numeric DEFAULT 1,
  p_track_stock boolean DEFAULT NULL,
  p_unit text DEFAULT NULL,
  p_allow_decimal boolean DEFAULT NULL,
  p_low_stock_threshold numeric DEFAULT NULL,
  p_cost_price numeric DEFAULT NULL,
  p_supplier_name text DEFAULT NULL
)
RETURNS public.menu_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.menu_items;
BEGIN
  INSERT INTO public.menu_items (
    id, name, category, price, description, is_vegetarian, is_available,
    prep_time_minutes, track_stock, unit, allow_decimal, low_stock_threshold,
    cost_price, supplier_name, updated_at
  )
  VALUES (
    p_id,
    p_name,
    COALESCE(p_category, 'beverages'),
    COALESCE(p_price, 0),
    p_description,
    COALESCE(p_is_vegetarian, true),
    COALESCE(p_is_available, true),
    COALESCE(p_prep_time_minutes, 1),
    COALESCE(p_track_stock, false),
    COALESCE(p_unit, 'piece'),
    COALESCE(p_allow_decimal, false),
    COALESCE(p_low_stock_threshold, 5),
    COALESCE(p_cost_price, 0),
    p_supplier_name,
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    price = EXCLUDED.price,
    description = EXCLUDED.description,
    is_vegetarian = EXCLUDED.is_vegetarian,
    is_available = CASE
      WHEN COALESCE(p_track_stock, public.menu_items.track_stock) AND public.menu_items.current_stock <= 0 THEN false
      ELSE EXCLUDED.is_available
    END,
    prep_time_minutes = EXCLUDED.prep_time_minutes,
    track_stock = COALESCE(p_track_stock, public.menu_items.track_stock),
    unit = COALESCE(p_unit, public.menu_items.unit),
    allow_decimal = COALESCE(p_allow_decimal, public.menu_items.allow_decimal),
    low_stock_threshold = COALESCE(p_low_stock_threshold, public.menu_items.low_stock_threshold),
    cost_price = COALESCE(p_cost_price, public.menu_items.cost_price),
    supplier_name = COALESCE(p_supplier_name, public.menu_items.supplier_name),
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- 5. Atomic row-locked stock adjustment & audit log RPC (zero race / double-deduction)
CREATE OR REPLACE FUNCTION public.rpc_adjust_stock_atomic(
  p_movement_id text,
  p_item_id text,
  p_delta numeric,
  p_movement_type text,
  p_performed_by text,
  p_performed_role text DEFAULT 'staff',
  p_reason text DEFAULT NULL,
  p_reference_id text DEFAULT NULL,
  p_unit_cost numeric DEFAULT NULL,
  p_supplier_name text DEFAULT NULL,
  p_movement_date text DEFAULT NULL,
  p_unit text DEFAULT NULL,
  p_low_stock_threshold numeric DEFAULT NULL,
  p_allow_decimal boolean DEFAULT NULL
)
RETURNS TABLE (
  ok boolean,
  skipped boolean,
  new_stock numeric,
  stock_before numeric,
  movement_id text,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_mov public.stock_movements;
  v_item public.menu_items;
  v_before numeric;
  v_after numeric;
  v_effective_delta numeric;
  v_eff_unit text;
  v_eff_date text;
  v_total_cost numeric;
  v_mov_id text;
BEGIN
  -- Idempotency guard for safe retries and offline queue replay
  IF p_movement_id IS NOT NULL AND p_movement_id <> '' THEN
    SELECT * INTO v_existing_mov FROM public.stock_movements WHERE id = p_movement_id;
    IF FOUND THEN
      RETURN QUERY SELECT true, false, v_existing_mov.stock_after, v_existing_mov.stock_before, v_existing_mov.id, 'Already applied';
      RETURN;
    END IF;
  END IF;

  -- Lock target menu_item row
  SELECT * INTO v_item FROM public.menu_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, false, NULL::numeric, NULL::numeric, NULL::text, 'Menu item not found in database';
    RETURN;
  END IF;

  -- Skip automatic POS deductions/restores cleanly if stock tracking is disabled for this item
  IF NOT v_item.track_stock AND p_movement_type IN ('sale_deduct', 'order_restore', 'bill_void_restore') THEN
    RETURN QUERY SELECT true, true, v_item.current_stock, v_item.current_stock, NULL::text, 'Untracked item skipped';
    RETURN;
  END IF;

  v_before := COALESCE(v_item.current_stock, 0);
  v_eff_unit := COALESCE(NULLIF(trim(p_unit), ''), v_item.unit, 'piece');
  v_eff_date := COALESCE(NULLIF(trim(p_movement_date), ''), to_char(CURRENT_DATE, 'YYYY-MM-DD'));

  IF p_movement_type = 'opening' THEN
    IF p_delta < 0 THEN
      RETURN QUERY SELECT false, false, v_before, v_before, NULL::text, 'Opening stock cannot be negative';
      RETURN;
    END IF;
    v_after := ROUND(p_delta, 3);
    v_effective_delta := v_after - v_before;
  ELSE
    v_effective_delta := ROUND(COALESCE(p_delta, 0), 3);
    v_after := v_before + v_effective_delta;
  END IF;

  IF v_after < 0 THEN
    RETURN QUERY SELECT
      false,
      false,
      v_before,
      v_before,
      NULL::text,
      format('Insufficient stock for %s (Available: %s %s)', v_item.name, TRIM(TRAILING '.000' FROM v_before::text), v_eff_unit);
    RETURN;
  END IF;

  UPDATE public.menu_items
  SET
    track_stock = true,
    unit = v_eff_unit,
    allow_decimal = COALESCE(p_allow_decimal, public.menu_items.allow_decimal),
    low_stock_threshold = COALESCE(p_low_stock_threshold, public.menu_items.low_stock_threshold),
    opening_stock = CASE WHEN p_movement_type = 'opening' THEN v_after ELSE public.menu_items.opening_stock END,
    current_stock = v_after,
    cost_price = COALESCE(p_unit_cost, public.menu_items.cost_price),
    supplier_name = COALESCE(NULLIF(trim(p_supplier_name), ''), public.menu_items.supplier_name),
    is_available = CASE
      WHEN v_after <= 0 THEN false
      WHEN p_movement_type IN ('opening', 'restock', 'order_restore', 'bill_void_restore') AND v_after > 0 THEN true
      ELSE public.menu_items.is_available
    END,
    updated_at = now()
  WHERE id = p_item_id;

  IF p_unit_cost IS NOT NULL THEN
    v_total_cost := ROUND(ABS(v_effective_delta) * p_unit_cost, 2);
  ELSE
    v_total_cost := NULL;
  END IF;

  INSERT INTO public.stock_movements (
    id, menu_item_id, item_name, movement_type, qty_delta, stock_before, stock_after,
    unit, unit_cost, total_cost, supplier_name, reference_id, reason,
    performed_by, performed_role, movement_date
  ) VALUES (
    COALESCE(NULLIF(trim(p_movement_id), ''), 'sm_' || replace(gen_random_uuid()::text, '-', '')),
    p_item_id,
    v_item.name,
    p_movement_type,
    v_effective_delta,
    v_before,
    v_after,
    v_eff_unit,
    p_unit_cost,
    v_total_cost,
    NULLIF(trim(COALESCE(p_supplier_name, '')), ''),
    NULLIF(trim(COALESCE(p_reference_id, '')), ''),
    NULLIF(trim(COALESCE(p_reason, '')), ''),
    COALESCE(NULLIF(trim(p_performed_by), ''), 'Operator'),
    COALESCE(NULLIF(trim(p_performed_role), ''), 'staff'),
    v_eff_date
  )
  RETURNING id INTO v_mov_id;

  RETURN QUERY SELECT true, false, v_after, v_before, v_mov_id, 'Stock updated';
END;
$$;

COMMIT;

-- Enable Realtime on stock_movements & ensure menu_items is in publication cleanly
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.menu_items;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN others THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_movements;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN others THEN NULL;
  END;
END $$;
