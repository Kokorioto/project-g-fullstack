-- Schema for preguntas/respuestas en publicaciones (pre-venta)
-- Ejecuta este script en la misma base de datos de Project G (PostgreSQL)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS listing_questions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  listing_id   UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question     TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  answer       TEXT,
  answered_at  TIMESTAMPTZ,
  answered_by  UUID REFERENCES users(id),
  status       TEXT DEFAULT 'OPEN'
);

-- En caso de que la tabla ya existiera pero sin columnas nuevas
ALTER TABLE listing_questions
  ADD COLUMN IF NOT EXISTS answer TEXT,
  ADD COLUMN IF NOT EXISTS answered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS answered_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'OPEN';

-- Índices recomendados
CREATE INDEX IF NOT EXISTS idx_listing_questions_listing ON listing_questions(listing_id);
CREATE INDEX IF NOT EXISTS idx_listing_questions_buyer   ON listing_questions(buyer_id);
CREATE INDEX IF NOT EXISTS idx_listing_questions_created ON listing_questions(created_at DESC);
