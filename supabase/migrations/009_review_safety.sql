BEGIN;
-- Keep public block identifiers independent of sign-in IDs.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reviewer_id UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS profiles_reviewer_id ON public.profiles(reviewer_id);
CREATE TABLE IF NOT EXISTS public.review_reports (
  review_id UUID NOT NULL REFERENCES public.product_reviews(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('Spam', 'Abuse', 'Private information', 'Other harmful content')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, reporter_id)
);
ALTER TABLE public.review_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.review_reports FROM anon, authenticated;
COMMIT;
