-- Agrega columna de enlace products.listing_id (UUID) y FK a listings
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'listing_id'
  ) THEN
    ALTER TABLE products ADD COLUMN listing_id uuid;
    ALTER TABLE products
      ADD CONSTRAINT products_listing_id_fkey
      FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS idx_products_listing_id ON products(listing_id);
  END IF;
END $$;

