-- Adds minimal compatibility for the current backend controllers
-- - Ensures users has a `nombre` column
-- - Creates `products` table used by product endpoints
-- - Seeds a few sample products

BEGIN;

-- Ensure required extensions exist (safe if already present)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Users.nombre for display
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS nombre TEXT;

-- Products table expected by backend/controllers/productController.js
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  category TEXT,
  thumbnail_url TEXT,
  image_url TEXT,
  delivery_time_hours INTEGER,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  status TEXT NOT NULL DEFAULT 'published',
  seller_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_name   ON products((lower(name)));
CREATE INDEX IF NOT EXISTS idx_products_cat    ON products((lower(category)));
CREATE INDEX IF NOT EXISTS idx_products_price  ON products(price);

-- Seed sample products (id auto-generated)
INSERT INTO products (name, description, price, category, thumbnail_url, image_url, delivery_time_hours, stock, status)
VALUES
('Cuenta Smurf LoL', 'Nivel 30, campeones básicos', 8000, 'Gaming', NULL, NULL, 0, 5, 'published'),
('Steam Gift Card $10', 'Código digital instantáneo', 9500, 'Gift Cards', NULL, NULL, 0, 20, 'published'),
('Servicio Boost Bronze->Silver', 'Entrega en 24 horas', 12000, 'Servicios', NULL, NULL, 24, 3, 'published')
ON CONFLICT DO NOTHING;

COMMIT;

