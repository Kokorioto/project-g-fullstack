-- Inicialización de primitivas compartidas (UUID + listings)

-- Extensiones útiles
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Auditoría de acciones
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id UUID,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);

-- Estados de orden (escrow)
DO $$
BEGIN
  CREATE TYPE order_status AS ENUM (
    'CREATED','PAYMENT_PENDING','PAID_HELD',
    'DELIVERED_BY_SELLER','CONFIRMED_BY_BUYER',
    'RELEASED','DISPUTED','REFUNDED','CANCELLED','FAILED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Órdenes (modelo definitivo basado en listings)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_clp NUMERIC(12,2) NOT NULL CHECK (unit_price_clp >= 0),
  fee_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (fee_pct BETWEEN 0 AND 100),
  fee_clp NUMERIC(12,2) GENERATED ALWAYS AS (
    round((unit_price_clp * quantity) * (fee_pct/100.0), 2)
  ) STORED,
  total_clp NUMERIC(12,2) GENERATED ALWAYS AS (
    round((unit_price_clp * quantity) * (1 + (fee_pct/100.0)), 2)
  ) STORED,
  status order_status NOT NULL DEFAULT 'CREATED',
  delivery_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_buyer_seller_different CHECK (buyer_id <> seller_id)
);
CREATE INDEX IF NOT EXISTS idx_orders_buyer  ON orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- Estados de pago
DO $$
BEGIN
  CREATE TYPE payment_status AS ENUM ('INIT','AUTHORIZED','COMMITTED','FAILED','REVERSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Pagos (sin SDK, sin credenciales; solo estructura)
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'WEBPAY_PLUS',
  provider_tx_id TEXT,
  status payment_status NOT NULL DEFAULT 'INIT',
  amount_clp NUMERIC(12,2) NOT NULL CHECK (amount_clp >= 0),
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotencia (prevención de dobles POST)
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  user_id UUID,
  response_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(key, endpoint)
);

-- Notificaciones mínimas
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload JSONB,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reputación (opcional P2)
CREATE TABLE IF NOT EXISTS ratings (
  id BIGSERIAL PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  rater_id UUID NOT NULL REFERENCES users(id),
  ratee_id UUID NOT NULL REFERENCES users(id),
  score INT NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(order_id, rater_id)
);
