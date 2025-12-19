-- Evidencia de entrega: asegurar tabla y columnas requeridas
-- Ejecutar con el mismo runner que usa el proyecto para migrations SQL

-- Tabla de archivos de evidencia
CREATE TABLE IF NOT EXISTS order_delivery_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_delivery_files_order ON order_delivery_files(order_id);

-- Campos en orders para payload de entrega y flag de evidencia
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_payload JSONB,
  ADD COLUMN IF NOT EXISTS has_evidence BOOLEAN NOT NULL DEFAULT FALSE;
