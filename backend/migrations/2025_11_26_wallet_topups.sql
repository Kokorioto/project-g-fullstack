-- Recargas de wallet via Webpay (topups)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS wallet_topups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_clp NUMERIC(14,2) NOT NULL CHECK (amount_clp > 0),
  status TEXT NOT NULL DEFAULT 'INIT',
  provider TEXT NOT NULL DEFAULT 'WEBPAY_PLUS',
  payment_token TEXT UNIQUE,
  note TEXT,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallet_topups_user ON wallet_topups(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_topups_status ON wallet_topups(status);

-- Trigger updated_at si existe función compartida
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_updated_at') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_wallet_topups_updated') THEN
      CREATE TRIGGER trg_wallet_topups_updated
      BEFORE UPDATE ON wallet_topups
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    END IF;
  END IF;
END $$;
