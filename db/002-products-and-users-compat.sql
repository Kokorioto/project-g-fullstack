-- Compatibilidad básica: atributos de usuario y católogo `listings`
BEGIN;

-- Extensiones necesarias para UUID y CITEXT (idempotentes)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- Nombre mostrado en usuarios (backend lo usa si existe)
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS nombre TEXT;

-- Catálogo principal basado en `listings`
CREATE TABLE IF NOT EXISTS listings (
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

CREATE INDEX IF NOT EXISTS idx_listings_active ON listings(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_listings_game ON listings(game_id);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings(price_clp);

-- Seed de ejemplo solo si aún no hay listings
WITH seller_source AS (
  SELECT id
  FROM users
  ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at
  LIMIT 1
)
INSERT INTO listings (
  seller_id,
  title,
  description,
  price_clp,
  category,
  thumbnail_url,
  image_url,
  delivery_time_hours,
  stock,
  is_active,
  status
)
SELECT
  s.id,
  data.title,
  data.description,
  data.price_clp,
  data.category,
  data.thumbnail_url,
  data.image_url,
  data.delivery_time_hours,
  data.stock,
  TRUE,
  'published'
FROM seller_source s
CROSS JOIN (
  VALUES
    ('Cuenta Smurf LoL', 'Nivel 30, campeones básicos', 8000, 'Cuentas', 'https://source.unsplash.com/featured/400x300?league-of-legends', NULL, 0, 5),
    ('Steam Gift Card $10', 'Código digital instantáneo', 9500, 'Gift Cards', 'https://source.unsplash.com/featured/400x300?steam', NULL, 0, 20),
    ('Servicio Boost Bronze->Silver', 'Entrega en 24 horas', 12000, 'Servicios', 'https://source.unsplash.com/featured/400x300?boosting', NULL, 24, 3)
) AS data(title, description, price_clp, category, thumbnail_url, image_url, delivery_time_hours, stock)
WHERE s.id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM listings)
ON CONFLICT DO NOTHING;

COMMIT;
