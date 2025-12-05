-- Chat global por subasta, reutiliza estructura del chat de ordenes
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='auction_messages') THEN
    CREATE TABLE public.auction_messages (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      auction_id uuid NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
      sender_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
      sender_name text,
      message text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_auction_messages_auction ON public.auction_messages(auction_id);
    CREATE INDEX IF NOT EXISTS idx_auction_messages_created ON public.auction_messages(created_at);
  END IF;
END $$;
