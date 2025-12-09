-- Presencia de usuarios: timestamp de última actividad.
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

-- ≈ìndice simple para consultas masivas de presencia.
CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON users(last_seen_at);

