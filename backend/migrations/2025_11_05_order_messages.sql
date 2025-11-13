-- Chat por orden: mensajes con texto e imagen opcional
DO $$
DECLARE
  order_id_type text;
  user_id_type  text;
  tbl_exists    boolean := FALSE;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name='order_messages'
  ) INTO tbl_exists;
  IF tbl_exists THEN
    RETURN;
  END IF;

  -- Detectar tipos de PK actuales
  BEGIN
    SELECT atttypid::regtype::text INTO order_id_type
    FROM pg_attribute
    WHERE attrelid = 'public.orders'::regclass AND attname='id' AND NOT attisdropped;
  EXCEPTION WHEN OTHERS THEN
    order_id_type := 'uuid';
  END;

  BEGIN
    SELECT atttypid::regtype::text INTO user_id_type
    FROM pg_attribute
    WHERE attrelid = 'public.users'::regclass AND attname='id' AND NOT attisdropped;
  EXCEPTION WHEN OTHERS THEN
    user_id_type := 'uuid';
  END;

  IF order_id_type IS NULL THEN order_id_type := 'uuid'; END IF;
  IF user_id_type  IS NULL THEN user_id_type  := 'uuid'; END IF;

  EXECUTE format($$CREATE TABLE public.order_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id %s NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    sender_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    body TEXT,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )$$, order_id_type, user_id_type);

  CREATE INDEX IF NOT EXISTS idx_order_messages_order ON public.order_messages(order_id);
  CREATE INDEX IF NOT EXISTS idx_order_messages_created ON public.order_messages(created_at);
END $$;

