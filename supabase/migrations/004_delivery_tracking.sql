BEGIN;

CREATE TABLE IF NOT EXISTS public.delivery_tracking (
  driver_id TEXT PRIMARY KEY REFERENCES public.drivers(id) ON DELETE CASCADE,
  session_id UUID NOT NULL UNIQUE,
  started_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_date DATE NOT NULL,
  started_at BIGINT NOT NULL,
  filter_state JSONB
);

ALTER TABLE public.delivery_tracking ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.delivery_tracking FROM anon, authenticated;

COMMIT;
