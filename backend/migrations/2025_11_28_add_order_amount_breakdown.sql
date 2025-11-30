-- Agrega desglose financiero oficial para órdenes
ALTER TABLE IF EXISTS orders
  ADD COLUMN IF NOT EXISTS price_base INTEGER,
  ADD COLUMN IF NOT EXISTS commission_fee INTEGER,
  ADD COLUMN IF NOT EXISTS commission_vat INTEGER,
  ADD COLUMN IF NOT EXISTS buyer_total INTEGER,
  ADD COLUMN IF NOT EXISTS seller_amount INTEGER;

-- Popular valores existentes a partir del precio y cantidad actuales
UPDATE orders
SET
  price_base = COALESCE(price_base, round(unit_price_clp * quantity)::int),
  commission_fee = COALESCE(commission_fee, round(COALESCE(price_base, round(unit_price_clp * quantity)::int) * 0.05)::int),
  commission_vat = COALESCE(commission_vat, round(COALESCE(commission_fee, round(COALESCE(price_base, round(unit_price_clp * quantity)::int) * 0.05)::int) * 0.19)::int),
  buyer_total = COALESCE(
    buyer_total,
    COALESCE(price_base, round(unit_price_clp * quantity)::int)
      + COALESCE(commission_fee, round(COALESCE(price_base, round(unit_price_clp * quantity)::int) * 0.05)::int)
      + COALESCE(commission_vat, round(COALESCE(commission_fee, round(COALESCE(price_base, round(unit_price_clp * quantity)::int) * 0.05)::int) * 0.19)::int)
  ),
  seller_amount = COALESCE(seller_amount, COALESCE(price_base, round(unit_price_clp * quantity)::int))
WHERE price_base IS NULL
   OR commission_fee IS NULL
   OR commission_vat IS NULL
   OR buyer_total IS NULL
   OR seller_amount IS NULL;
