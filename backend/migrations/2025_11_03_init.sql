-- Extensiones útiles
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Auditoría de acciones
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id BIGINT,
  payload JSONB,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);

-- Estados de orden (escrow)
DO $$
BEGIN
  CREATE TYPE order_status AS ENUM (
    'CREATED','PAYMENT_PENDING','PAID_HELD',
    'DELIVERED_BY_SELLER','CONFIRMED_BY_BUYER',
    'RELEASED','DISPUTED','REFUNDED','CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Órdenes (modelo definitivo)
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  buyer_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_clp NUMERIC(12,0) NOT NULL CHECK (amount_clp > 0),
  fee_pct    NUMERIC(5,2)  NOT NULL DEFAULT 5.00,
  fee_clp    NUMERIC(12,0) GENERATED ALWAYS AS (ROUND(amount_clp*(fee_pct/100.0))) STORED,
  status     order_status   NOT NULL DEFAULT 'CREATED',
  delivery_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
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
  id BIGSERIAL PRIMARY KEY,
  order_id  BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  provider  TEXT   NOT NULL DEFAULT 'WEBPAY_PLUS',
  token     TEXT,         -- token transaccional (o simulado)
  status    payment_status NOT NULL DEFAULT 'INIT',
  raw       JSONB,         -- respuesta cruda de sandbox/simulado
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotencia (prevención de dobles POST)
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  user_id BIGINT,
  response_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(key, endpoint)
);

-- Notificaciones mínimas
CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload JSONB,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reputación (opcional P2)
CREATE TABLE IF NOT EXISTS ratings (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  rater_id BIGINT NOT NULL REFERENCES users(id),
  ratee_id BIGINT NOT NULL REFERENCES users(id),
  score INT NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(order_id, rater_id)
);

