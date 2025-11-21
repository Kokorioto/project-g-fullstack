-- Almacena la previsualización de la transmisión de subastas
ALTER TABLE auctions
  ADD COLUMN IF NOT EXISTS preview_image TEXT;
