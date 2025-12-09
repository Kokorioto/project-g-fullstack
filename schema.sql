-- Project G - Esquema base consolidado (PostgreSQL 15+)
SET search_path TO public;

-- Extensiones necesarias
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS citext;     -- emails case-insensitive

-- ===== ENUMS =====
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='user_role') THEN
    CREATE TYPE user_role AS ENUM ('user','admin','moderator');
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname='user_role') THEN
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'user';
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'admin';
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'moderator';
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='order_status') THEN
    CREATE TYPE order_status AS ENUM (
      'CREATED','PAYMENT_PENDING','PAID_HELD','DELIVERY_IN_PROGRESS','DELIVERED_BY_SELLER',
      'CONFIRMED_BY_BUYER','RELEASED','DISPUTED','REFUNDED','CANCELLED','FAILED'
    );
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname='order_status') THEN
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CREATED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAYMENT_PENDING';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAID_HELD';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERY_IN_PROGRESS';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERED_BY_SELLER';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CONFIRMED_BY_BUYER';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'RELEASED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DISPUTED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'REFUNDED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CANCELLED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'FAILED';
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('INIT','AUTHORIZED','COMMITTED','FAILED','REVERSED');
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname='payment_status') THEN
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'INIT';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'AUTHORIZED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'COMMITTED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'FAILED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'REVERSED';
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='dispute_status') THEN
    CREATE TYPE dispute_status AS ENUM ('OPEN','BUYER_WIN','SELLER_WIN','CANCELLED');
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname='dispute_status') THEN
    ALTER TYPE dispute_status ADD VALUE IF NOT EXISTS 'OPEN';
    ALTER TYPE dispute_status ADD VALUE IF NOT EXISTS 'BUYER_WIN';
    ALTER TYPE dispute_status ADD VALUE IF NOT EXISTS 'SELLER_WIN';
    ALTER TYPE dispute_status ADD VALUE IF NOT EXISTS 'CANCELLED';
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname='buy_order_status') THEN
    CREATE TYPE buy_order_status AS ENUM ('OPEN','MATCHED','CANCELLED');
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname='buy_order_status') THEN
    ALTER TYPE buy_order_status ADD VALUE IF NOT EXISTS 'OPEN';
    ALTER TYPE buy_order_status ADD VALUE IF NOT EXISTS 'MATCHED';
    ALTER TYPE buy_order_status ADD VALUE IF NOT EXISTS 'CANCELLED';
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ===== TABLAS PRINCIPALES =====
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT,
  email CITEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  username VARCHAR(32) UNIQUE NOT NULL,
  role user_role NOT NULL DEFAULT 'user',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone TEXT,
  address_line TEXT,
  city TEXT,
  country TEXT,
  bank_account_holder TEXT,
  bank_account_number TEXT,
  bank_name TEXT,
  bank_rut TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'not_submitted',
  status TEXT NOT NULL DEFAULT 'active',
  is_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='nombre'
  ) THEN
    ALTER TABLE users ADD COLUMN nombre TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='phone'
  ) THEN
    ALTER TABLE users ADD COLUMN phone TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='address_line'
  ) THEN
    ALTER TABLE users ADD COLUMN address_line TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='city'
  ) THEN
    ALTER TABLE users ADD COLUMN city TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='country'
  ) THEN
    ALTER TABLE users ADD COLUMN country TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='bank_account_holder'
  ) THEN
    ALTER TABLE users ADD COLUMN bank_account_holder TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='bank_account_number'
  ) THEN
    ALTER TABLE users ADD COLUMN bank_account_number TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='bank_name'
  ) THEN
    ALTER TABLE users ADD COLUMN bank_name TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='bank_rut'
  ) THEN
    ALTER TABLE users ADD COLUMN bank_rut TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='kyc_status'
  ) THEN
    ALTER TABLE users ADD COLUMN kyc_status TEXT NOT NULL DEFAULT 'not_submitted';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='users' AND column_name='last_seen_at'
  ) THEN
    ALTER TABLE users ADD COLUMN last_seen_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON users(last_seen_at);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token TEXT NOT NULL,
  user_agent TEXT,
  ip INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id UUID REFERENCES games(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price_clp NUMERIC(12,2) NOT NULL CHECK (price_clp >= 0),
  category TEXT,
  thumbnail_url TEXT,
  image_url TEXT,
  delivery_time_hours INTEGER,
  stock INTEGER NOT NULL DEFAULT 1 CHECK (stock >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_listings_active ON listings(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_listings_game   ON listings(game_id);
CREATE INDEX IF NOT EXISTS idx_listings_price  ON listings(price_clp);

-- Compatibilidad para bases donde listings existía sin columnas nuevas
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM pg_class WHERE oid = 'public.listings'::regclass;
  EXCEPTION WHEN undefined_table THEN
    RETURN;
  END;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.listings'::regclass
      AND attname = 'category'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.listings ADD COLUMN category TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.listings'::regclass
      AND attname = 'thumbnail_url'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.listings ADD COLUMN thumbnail_url TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.listings'::regclass
      AND attname = 'image_url'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.listings ADD COLUMN image_url TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.listings'::regclass
      AND attname = 'delivery_time_hours'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.listings ADD COLUMN delivery_time_hours INTEGER;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.listings'::regclass
      AND attname = 'status'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.listings ADD COLUMN status TEXT DEFAULT 'published';
  END IF;

  EXECUTE 'UPDATE public.listings SET status = ''published'' WHERE status IS NULL';
  EXECUTE 'ALTER TABLE public.listings ALTER COLUMN status SET DEFAULT ''published''';
  BEGIN
    EXECUTE 'ALTER TABLE public.listings ALTER COLUMN status SET NOT NULL';
  EXCEPTION WHEN undefined_column THEN
    NULL;
  END;
END $$;

-- Compatibilidad para nuevas columnas en orders y order_messages
DO $$
BEGIN
  -- orders.delivery_started_at
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='delivery_started_at'
  ) THEN
    ALTER TABLE orders ADD COLUMN delivery_started_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='delivery_estimate_hours'
  ) THEN
    ALTER TABLE orders ADD COLUMN delivery_estimate_hours INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='auto_confirm_at'
  ) THEN
    ALTER TABLE orders ADD COLUMN auto_confirm_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='confirmation_without_evidence'
  ) THEN
    ALTER TABLE orders ADD COLUMN confirmation_without_evidence BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='has_evidence'
  ) THEN
    ALTER TABLE orders ADD COLUMN has_evidence BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='price_base'
  ) THEN
    ALTER TABLE orders ADD COLUMN price_base INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='commission_fee'
  ) THEN
    ALTER TABLE orders ADD COLUMN commission_fee INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='commission_vat'
  ) THEN
    ALTER TABLE orders ADD COLUMN commission_vat INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='buyer_total'
  ) THEN
    ALTER TABLE orders ADD COLUMN buyer_total INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='seller_amount'
  ) THEN
    ALTER TABLE orders ADD COLUMN seller_amount INTEGER;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='released_at'
  ) THEN
    ALTER TABLE orders ADD COLUMN released_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='released_by'
  ) THEN
    ALTER TABLE orders ADD COLUMN released_by UUID REFERENCES users(id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='order_messages' AND column_name='is_system'
  ) THEN
    ALTER TABLE order_messages ADD COLUMN is_system BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
END $$;

-- Compatibilidad para estructura de disputes moderna
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'disputes'
  ) THEN
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS buyer_id UUID REFERENCES users(id);
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES users(id);
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS status dispute_status NOT NULL DEFAULT 'OPEN';
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS reason TEXT;
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS resolution TEXT;
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS moderator_id UUID REFERENCES users(id);
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS moderator_joined_at TIMESTAMPTZ;
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
    BEGIN
      ALTER TABLE disputes ADD COLUMN IF NOT EXISTS opened_by UUID REFERENCES users(id);
    EXCEPTION WHEN duplicate_column THEN NULL;
    END;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price_clp NUMERIC(12,2) NOT NULL CHECK (unit_price_clp >= 0),
    price_base INTEGER,
    commission_fee INTEGER,
    commission_vat INTEGER,
    buyer_total INTEGER,
    seller_amount INTEGER,
    fee_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (fee_pct BETWEEN 0 AND 100),
    fee_clp NUMERIC(12,2) GENERATED ALWAYS AS (
      round( (unit_price_clp * quantity) * (fee_pct/100.0), 2)
  ) STORED,
  total_clp NUMERIC(12,2) GENERATED ALWAYS AS (
    round( (unit_price_clp * quantity) * (1 + (fee_pct/100.0)), 2)
  ) STORED,
  status order_status NOT NULL DEFAULT 'CREATED',
  delivery_payload JSONB,
  delivery_started_at TIMESTAMPTZ,
  delivery_estimate_hours INTEGER,
  auto_confirm_at TIMESTAMPTZ,
  confirmation_without_evidence BOOLEAN NOT NULL DEFAULT FALSE,
  has_evidence BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_buyer_seller_different CHECK (buyer_id <> seller_id)
);
CREATE INDEX IF NOT EXISTS idx_orders_buyer  ON orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'WEBPAY_PLUS',
  provider_tx_id TEXT,
  status payment_status NOT NULL DEFAULT 'INIT',
  amount_clp NUMERIC(12,2) NOT NULL CHECK (amount_clp >= 0),
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Compatibilidad: asegurar columna status en bases antiguas
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'status'
  ) THEN
    ALTER TABLE payments ADD COLUMN status payment_status NOT NULL DEFAULT 'INIT';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload JSONB,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  user_id UUID,
  response_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(key, endpoint)
);

CREATE TABLE IF NOT EXISTS payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_clp NUMERIC(12,2) NOT NULL CHECK (amount_clp > 0),
  status TEXT NOT NULL DEFAULT 'pending',
  bank_account_holder TEXT,
  bank_rut TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  notes TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS listing_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chat por orden
CREATE TABLE IF NOT EXISTS order_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT,
  image_url TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_messages_order ON order_messages(order_id);

CREATE TABLE IF NOT EXISTS order_reads (
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(order_id, user_id)
);

CREATE TABLE IF NOT EXISTS order_delivery_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_delivery_files_order ON order_delivery_files(order_id);

CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status dispute_status NOT NULL DEFAULT 'OPEN',
  reason TEXT NOT NULL,
  resolution TEXT,
  opened_by UUID REFERENCES users(id),
  moderator_id UUID REFERENCES users(id),
  moderator_joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dispute_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_dispute_events_dispute ON dispute_events(dispute_id);

CREATE TABLE IF NOT EXISTS buy_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  item_name TEXT NOT NULL,
  description TEXT,
  target_price NUMERIC(12,2) CHECK(target_price >= 0),
  status buy_order_status NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_buy_orders_status ON buy_orders(status);
CREATE INDEX IF NOT EXISTS idx_buy_orders_game ON buy_orders((lower(game)));

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id UUID,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== TRIGGERS updated_at =====
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated    ON users;
CREATE TRIGGER trg_users_updated    BEFORE UPDATE ON users    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_listings_updated ON listings;
CREATE TRIGGER trg_listings_updated BEFORE UPDATE ON listings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_orders_updated   ON orders;
CREATE TRIGGER trg_orders_updated   BEFORE UPDATE ON orders   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_payments_updated ON payments;
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_disputes_updated ON disputes;
CREATE TRIGGER trg_disputes_updated BEFORE UPDATE ON disputes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_buy_orders_updated ON buy_orders;
CREATE TRIGGER trg_buy_orders_updated BEFORE UPDATE ON buy_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ===== FUNCIÓN DE NEGOCIO =====
DROP FUNCTION IF EXISTS order_mark_paid(UUID, NUMERIC);
CREATE OR REPLACE FUNCTION order_mark_paid(p_order_id UUID, p_amount NUMERIC)
RETURNS VOID AS $$
DECLARE
  o orders%ROWTYPE;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order % not found', p_order_id; END IF;
  IF o.status <> 'CREATED' THEN RETURN; END IF;
  IF p_amount <> o.total_clp THEN
    RAISE EXCEPTION 'payment amount % does not match order total %', p_amount, o.total_clp;
  END IF;

  UPDATE orders SET status = 'PAID_HELD' WHERE id = p_order_id;

  INSERT INTO audit_log(actor_id, action, entity, entity_id, payload)
  VALUES (o.buyer_id, 'ORDER_PAID', 'orders', p_order_id, jsonb_build_object('total_clp', o.total_clp));
END;
$$ LANGUAGE plpgsql;

-- ===== SEED BÁSICO =====
INSERT INTO users (email, password_hash, username, role, is_verified)
VALUES
('admin@example.com', 'dev-only-hash', 'admin', 'admin', true),
('seller@example.com', 'dev-only-hash', 'seller01', 'user', true),
('buyer@example.com',  'dev-only-hash', 'buyer01',  'user', true)
ON CONFLICT DO NOTHING;

INSERT INTO games (name, slug) VALUES
('League of Legends','league-of-legends'),
('ARK: Survival Ascended','ark-survival-ascended')
ON CONFLICT DO NOTHING;

WITH s AS (SELECT id FROM users WHERE username='seller01'),
     g AS (SELECT id FROM games WHERE slug='league-of-legends')
INSERT INTO listings (seller_id, game_id, title, description, price_clp, stock)
SELECT s.id, g.id, 'Cuenta Smurf', 'Nivel 30, campeones basicos', 8000, 5 FROM s, g
ON CONFLICT DO NOTHING;
