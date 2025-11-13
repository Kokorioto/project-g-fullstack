-- Marca de lectura por orden/usuario
DO $$
BEGIN
  CREATE TABLE IF NOT EXISTS order_reads (
    order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(order_id, user_id)
  );
EXCEPTION WHEN duplicate_table THEN NULL;
END $$;

