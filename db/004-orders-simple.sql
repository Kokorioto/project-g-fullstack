-- Órdenes simplificadas para flujo de checkout
BEGIN;

CREATE TABLE IF NOT EXISTS orders_simple (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_clp NUMERIC(12,2) NOT NULL CHECK (unit_price_clp >= 0),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_simple_buyer ON orders_simple(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_simple_product ON orders_simple(product_id);

COMMIT;

