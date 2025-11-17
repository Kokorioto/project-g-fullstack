-- Ajustes para integrar Webpay Plus en modo sandbox

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'ABORTED';
  END IF;
END $$;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS provider_tx_id TEXT,
  ADD COLUMN IF NOT EXISTS buy_order TEXT,
  ADD COLUMN IF NOT EXISTS session_id TEXT,
  ADD COLUMN IF NOT EXISTS response_code INT,
  ADD COLUMN IF NOT EXISTS authorization_code TEXT,
  ADD COLUMN IF NOT EXISTS payment_type_code TEXT,
  ADD COLUMN IF NOT EXISTS installments_number INT,
  ADD COLUMN IF NOT EXISTS amount_clp NUMERIC(12,0),
  ADD COLUMN IF NOT EXISTS raw JSONB;

CREATE INDEX IF NOT EXISTS idx_payments_provider_tx_id ON payments(provider_tx_id);
CREATE INDEX IF NOT EXISTS idx_payments_buy_order ON payments(buy_order);
