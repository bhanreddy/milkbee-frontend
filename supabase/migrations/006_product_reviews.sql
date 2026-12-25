BEGIN;

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '' CHECK (char_length(title) <= 80),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 10 AND 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at TIMESTAMPTZ,
  UNIQUE (product_id, user_id)
);
CREATE INDEX IF NOT EXISTS product_reviews_latest
  ON public.product_reviews (product_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS product_reviews_author ON public.product_reviews (user_id);
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_reviews FROM anon, authenticated;

COMMIT;
