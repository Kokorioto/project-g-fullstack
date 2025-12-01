-- Vincula ordenes y listings con subastas para reutilizar el flujo de compra/venta
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS auction_id UUID REFERENCES auctions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_auction ON orders(auction_id);

ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS auction_id UUID REFERENCES auctions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_listings_auction ON listings(auction_id);
