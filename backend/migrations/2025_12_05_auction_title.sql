-- Campo de titulo para subastas en vivo
ALTER TABLE auctions
  ADD COLUMN IF NOT EXISTS title TEXT;
