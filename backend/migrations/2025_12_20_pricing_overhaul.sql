-- Desglose completo comprador/vendedor + cargo pasarela
ALTER TABLE IF EXISTS orders
  ADD COLUMN IF NOT EXISTS buyer_fee INTEGER,
  ADD COLUMN IF NOT EXISTS buyer_fee_vat INTEGER,
  ADD COLUMN IF NOT EXISTS seller_fee INTEGER,
  ADD COLUMN IF NOT EXISTS seller_fee_vat INTEGER,
  ADD COLUMN IF NOT EXISTS payment_gateway_fee INTEGER,
  ADD COLUMN IF NOT EXISTS seller_net_amount INTEGER;

WITH amounts AS (
  SELECT
    id,
    COALESCE(price_base, round(unit_price_clp * quantity)::int)        AS price_base_safe,
    COALESCE(quantity, 1)                                              AS qty
  FROM orders
)
UPDATE orders o
SET
  price_base = a.price_base_safe,
  buyer_fee = round(a.price_base_safe * 0.05)::int,
  buyer_fee_vat = round(round(a.price_base_safe * 0.05)::int * 0.19)::int,
  seller_fee = round(a.price_base_safe * 0.05)::int,
  seller_fee_vat = round(round(a.price_base_safe * 0.05)::int * 0.19)::int,
  payment_gateway_fee = round( (a.price_base_safe + round(a.price_base_safe * 0.05)::int + round(round(a.price_base_safe * 0.05)::int * 0.19)::int) * 0.03 )::int,
  buyer_total = COALESCE(
    buyer_total,
    a.price_base_safe
      + round(a.price_base_safe * 0.05)::int
      + round(round(a.price_base_safe * 0.05)::int * 0.19)::int
      + round( (a.price_base_safe + round(a.price_base_safe * 0.05)::int + round(round(a.price_base_safe * 0.05)::int * 0.19)::int) * 0.03 )::int
  ),
  seller_net_amount = COALESCE(seller_net_amount, a.price_base_safe - round(a.price_base_safe * 0.05)::int - round(round(a.price_base_safe * 0.05)::int * 0.19)::int),
  -- compatibilidad legado
  commission_fee = round(a.price_base_safe * 0.05)::int,
  commission_vat = round(round(a.price_base_safe * 0.05)::int * 0.19)::int,
  seller_amount = COALESCE(seller_net_amount, a.price_base_safe - round(a.price_base_safe * 0.05)::int - round(round(a.price_base_safe * 0.05)::int * 0.19)::int)
FROM amounts a
WHERE o.id = a.id;
