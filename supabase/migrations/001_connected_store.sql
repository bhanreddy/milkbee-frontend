-- Connect the Express store to the existing Supabase tables.
-- This migration preserves customer data and can be applied more than once.
BEGIN;

DROP POLICY IF EXISTS "Service role full profiles" ON public.profiles;
DROP POLICY IF EXISTS "Service role full products" ON public.products;
DROP POLICY IF EXISTS "Service role full pantry" ON public.pantry;
DROP POLICY IF EXISTS "Service role full coins" ON public.coin_ledger;
DROP POLICY IF EXISTS "Service role full subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Service role full orders" ON public.orders;
DROP POLICY IF EXISTS "Service role full lab" ON public.lab_reports;
DROP POLICY IF EXISTS "Authenticated Upload Estate Assets" ON storage.objects;

REVOKE ALL ON public.profiles, public.coin_ledger, public.subscriptions, public.orders FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.products, public.pantry, public.lab_reports FROM anon, authenticated;

ALTER TABLE public.profiles
  ALTER COLUMN phone SET DEFAULT '',
  ALTER COLUMN address SET DEFAULT '',
  ALTER COLUMN landmark SET DEFAULT '',
  ALTER COLUMN pincode SET DEFAULT '',
  ALTER COLUMN referral_code DROP DEFAULT,
  ADD COLUMN IF NOT EXISTS driver_id TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('confirmed', 'pending', 'delivered', 'cancelled', 'unavailable', 'failed', 'skipped'));
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS discount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_details JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.coin_ledger ADD COLUMN IF NOT EXISTS entry_date DATE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'lab_reports' AND column_name = 'is_sample'
  ) THEN
    ALTER TABLE public.lab_reports ADD COLUMN is_sample BOOLEAN NOT NULL DEFAULT false;
    UPDATE public.lab_reports SET is_sample = true WHERE batch_id = '#HYD-842';
  END IF;
END;
$$;

UPDATE public.profiles SET referral_code = 'DM-' || upper(replace(id::text, '-', ''))
WHERE referral_code IS NULL OR referral_code = 'DAWN50'
   OR referral_code IN (SELECT referral_code FROM public.profiles GROUP BY 1 HAVING count(*) > 1);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_referral_code_idx ON public.profiles (referral_code);
CREATE INDEX IF NOT EXISTS orders_customer_date_idx ON public.orders (user_id, date);
CREATE INDEX IF NOT EXISTS orders_date_idx ON public.orders (date);
CREATE INDEX IF NOT EXISTS subscriptions_customer_start_idx ON public.subscriptions (user_id, start_date);
CREATE INDEX IF NOT EXISTS subscriptions_start_idx ON public.subscriptions (start_date);
CREATE INDEX IF NOT EXISTS coin_ledger_customer_idx ON public.coin_ledger (user_id, created_at);

CREATE TABLE IF NOT EXISTS public.farmstead (
  id TEXT PRIMARY KEY,
  settings JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS public.drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  van TEXT NOT NULL,
  temp_c NUMERIC,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS public.zones (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  center JSONB NOT NULL,
  pincodes TEXT[] NOT NULL DEFAULT '{}',
  assigned_driver_id TEXT REFERENCES public.drivers(id)
);
CREATE TABLE IF NOT EXISTS public.referrals (
  referred_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
  first_qualified_date DATE,
  reward_dates DATE[] NOT NULL DEFAULT '{}',
  CHECK (referred_id <> referrer_id)
);
CREATE INDEX IF NOT EXISTS referrals_referrer_idx ON public.referrals (referrer_id);
CREATE TABLE IF NOT EXISTS public.checkout_requests (
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  route TEXT,
  request_key TEXT,
  payload_hash TEXT NOT NULL,
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, route, request_key)
);

ALTER TABLE public.farmstead ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.farmstead, public.drivers, public.zones, public.referrals, public.checkout_requests FROM anon, authenticated;

INSERT INTO public.farmstead (id, settings) VALUES
('main', '{"hubName":"Hyderabad Cold Hub","hubCoordinates":{"lat":17.4475,"lng":78.3880}}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.drivers (id, name, van) VALUES
('DRV-01', 'West Hyderabad route', 'Van 04'),
('DRV-02', 'Outer Hyderabad route', 'Van 02')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.zones (id, name, code, center, pincodes, assigned_driver_id) VALUES
('zone-jubilee', 'Jubilee Hills', 'JH', '{"lat":17.4325,"lng":78.4071}', ARRAY['500033','500034','500089'], 'DRV-01'),
('zone-madhapur', 'Madhapur', 'MD', '{"lat":17.4483,"lng":78.3915}', ARRAY['500081','500072'], 'DRV-01'),
('zone-gachibowli', 'Gachibowli', 'GB', '{"lat":17.4350,"lng":78.3450}', ARRAY['500032'], 'DRV-02'),
('zone-kondapur', 'Kondapur', 'KP', '{"lat":17.4680,"lng":78.3600}', ARRAY['500084'], 'DRV-02')
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.daily_milk_create_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  metadata JSONB := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  referring_user UUID;
BEGIN
  IF NEW.email IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.profiles (
    id, email, full_name, phone, address, landmark, city, pincode, delivery_slot, bottle_pref, referral_code
  ) VALUES (
    NEW.id, NEW.email, coalesce(nullif(trim(metadata->>'full_name'), ''), 'Daily Milk Member'),
    coalesce(metadata->>'phone', ''), coalesce(metadata->>'address', ''), coalesce(metadata->>'landmark', ''),
    coalesce(nullif(metadata->>'city', ''), 'Hyderabad'), coalesce(metadata->>'pincode', ''),
    CASE WHEN metadata->>'delivery_slot' = 'morning' THEN 'morning' ELSE 'dawn' END,
    CASE WHEN metadata->>'bottle_pref' = 'pouch' THEN 'pouch' ELSE 'glass' END,
    'DM-' || upper(replace(NEW.id::text, '-', ''))
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.coin_ledger (id, user_id, user_email, amount, reason)
  SELECT 'WELCOME-' || NEW.id, NEW.id, NEW.email, 50, 'Welcome bonus'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.coin_ledger WHERE user_id = NEW.id AND reason ILIKE 'Welcome bonus%'
  ) ON CONFLICT (id) DO NOTHING;

  SELECT id INTO referring_user FROM public.profiles WHERE referral_code = upper(trim(metadata->>'referral_code'));
  IF referring_user IS NOT NULL AND referring_user <> NEW.id THEN
    INSERT INTO public.referrals (referred_id, referrer_id) VALUES (NEW.id, referring_user)
    ON CONFLICT (referred_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.daily_milk_create_profile() FROM PUBLIC;
DROP TRIGGER IF EXISTS daily_milk_create_profile ON auth.users;
CREATE TRIGGER daily_milk_create_profile AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.daily_milk_create_profile();

INSERT INTO public.profiles (id, email, full_name, referral_code)
SELECT id, email, coalesce(nullif(raw_user_meta_data->>'full_name', ''), 'Daily Milk Member'),
  'DM-' || upper(replace(id::text, '-', ''))
FROM auth.users WHERE email IS NOT NULL ON CONFLICT (id) DO NOTHING;
INSERT INTO public.coin_ledger (id, user_id, user_email, amount, reason)
SELECT 'WELCOME-' || p.id, p.id, p.email, 50, 'Welcome bonus' FROM public.profiles p
WHERE NOT EXISTS (
  SELECT 1 FROM public.coin_ledger WHERE user_id = p.id AND reason ILIKE 'Welcome bonus%'
) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.daily_milk_credit_referral()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  referral public.referrals%ROWTYPE;
  paid_date DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF NOT coalesce(NEW.cod_collected, false) OR coalesce(OLD.cod_collected, false)
     OR NEW.total <= 0 OR NEW.quantity < 0.5 OR NEW.status = 'cancelled' THEN RETURN NEW; END IF;

  SELECT * INTO referral FROM public.referrals WHERE referred_id = NEW.user_id FOR UPDATE;
  IF NOT FOUND OR paid_date = ANY(referral.reward_dates)
    OR paid_date >= coalesce(referral.first_qualified_date, paid_date) + 10 THEN RETURN NEW; END IF;

  UPDATE public.referrals SET first_qualified_date = coalesce(first_qualified_date, paid_date),
    reward_dates = array_append(reward_dates, paid_date) WHERE referred_id = referral.referred_id;
  INSERT INTO public.coin_ledger (id, user_id, amount, entry_date, reason)
  VALUES ('REF-' || referral.referred_id || '-' || paid_date, referral.referrer_id, 5, paid_date, 'Referral delivery reward')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.daily_milk_credit_referral() FROM PUBLIC;
DROP TRIGGER IF EXISTS daily_milk_credit_referral ON public.orders;
CREATE TRIGGER daily_milk_credit_referral AFTER UPDATE OF cod_collected ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.daily_milk_credit_referral();

NOTIFY pgrst, 'reload schema';
COMMIT;
