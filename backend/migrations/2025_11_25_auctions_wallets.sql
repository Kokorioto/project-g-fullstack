-- Subastas, wallet interno y planes premium (no disruptivo)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Estado de subasta
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'auction_status') THEN
    CREATE TYPE auction_status AS ENUM ('SCHEDULED','LIVE','CLOSED');
  END IF;
END $$;

-- Tabla principal de subastas
CREATE TABLE IF NOT EXISTS auctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host_name TEXT,
  start_amount NUMERIC(12,2) NOT NULL CHECK (start_amount >= 0),
  increment NUMERIC(12,2) NOT NULL CHECK (increment > 0),
  current_bid NUMERIC(12,2) NOT NULL CHECK (current_bid >= 0),
  status auction_status NOT NULL DEFAULT 'LIVE',
  stream_mode TEXT,
  ends_at TIMESTAMPTZ,
  viewer_count INTEGER NOT NULL DEFAULT 0 CHECK (viewer_count >= 0),
  winner_bid_id UUID,
  winner_amount NUMERIC(12,2),
  winner_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_auctions_status ON auctions(status);
CREATE INDEX IF NOT EXISTS idx_auctions_host ON auctions(host_id);
CREATE INDEX IF NOT EXISTS idx_auctions_ends ON auctions(ends_at);

-- Pujas de cada subasta
CREATE TABLE IF NOT EXISTS auction_bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
  bidder_id UUID REFERENCES users(id) ON DELETE SET NULL,
  bidder_name TEXT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_auction_bids_auction ON auction_bids(auction_id);
CREATE INDEX IF NOT EXISTS idx_auction_bids_amount ON auction_bids(auction_id, amount DESC);

-- Saldo y planes en tabla users (defaults seguros)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS wallet_balance_clp NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS premium_plan TEXT NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS premium_since TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS premium_until TIMESTAMPTZ;

-- Historial de movimientos de wallet
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount_clp NUMERIC(14,2) NOT NULL CHECK (amount_clp <> 0),
  reference TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_created ON wallet_transactions(created_at);

-- Trigger de updated_at si existe la función compartida
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_updated_at') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_auctions_updated') THEN
      CREATE TRIGGER trg_auctions_updated
      BEFORE UPDATE ON auctions
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    END IF;
  END IF;
END $$;
