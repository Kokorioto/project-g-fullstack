-- Patch: armonizar enums con la máquina de estados del código

-- order_status: agregar valores requeridos por el servicio
DO $$ BEGIN
  PERFORM 1 FROM pg_type WHERE typname = 'order_status';
  IF FOUND THEN
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CREATED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAYMENT_PENDING';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAID_HELD';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERED_BY_SELLER';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CONFIRMED_BY_BUYER';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'RELEASED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DISPUTED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'REFUNDED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CANCELLED';
    ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'FAILED';
  ELSE
    CREATE TYPE order_status AS ENUM (
      'CREATED','PAYMENT_PENDING','PAID_HELD','DELIVERED_BY_SELLER',
      'CONFIRMED_BY_BUYER','RELEASED','DISPUTED','REFUNDED','CANCELLED','FAILED'
    );
  END IF;
END $$;

-- payment_status: agregar valores requeridos por el servicio
DO $$ BEGIN
  PERFORM 1 FROM pg_type WHERE typname = 'payment_status';
  IF FOUND THEN
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'INIT';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'AUTHORIZED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'COMMITTED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'FAILED';
    ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'REVERSED';
  ELSE
    CREATE TYPE payment_status AS ENUM ('INIT','AUTHORIZED','COMMITTED','FAILED','REVERSED');
  END IF;
END $$;

-- Defaults coherentes con el flujo
ALTER TABLE IF EXISTS orders   ALTER COLUMN status SET DEFAULT 'CREATED';
ALTER TABLE IF EXISTS payments ALTER COLUMN status SET DEFAULT 'INIT';

