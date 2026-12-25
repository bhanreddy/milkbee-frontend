BEGIN;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_delivery_slot_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_delivery_slot_check
  CHECK (delivery_slot ~ '^[a-z0-9][a-z0-9_-]{0,99}$');

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_check;
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_id_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_plan_id_check
  CHECK (plan ~ '^[a-z0-9][a-z0-9_-]{0,99}$');

CREATE OR REPLACE FUNCTION public.daily_milk_create_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  metadata JSONB := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  referring_user UUID;
  available_slots JSONB;
  delivery_slot_id TEXT;
BEGIN
  IF NEW.email IS NULL THEN RETURN NEW; END IF;
  SELECT settings #> '{storefront,slots}' INTO available_slots FROM public.farmstead WHERE id = 'main';
  available_slots := coalesce(available_slots, '[{"id":"dawn","active":true},{"id":"morning","active":true}]'::jsonb);
  SELECT slot->>'id' INTO delivery_slot_id
  FROM jsonb_array_elements(available_slots) WITH ORDINALITY AS options(slot, position)
  WHERE slot->>'active' = 'true'
  ORDER BY (slot->>'id' = metadata->>'delivery_slot') DESC NULLS LAST, position
  LIMIT 1;
  INSERT INTO public.profiles (
    id, email, full_name, phone, address, landmark, city, pincode, delivery_slot, bottle_pref, referral_code
  ) VALUES (
    NEW.id, NEW.email, coalesce(nullif(trim(metadata->>'full_name'), ''), 'Daily Milk Member'),
    coalesce(metadata->>'phone', ''), coalesce(metadata->>'address', ''), coalesce(metadata->>'landmark', ''),
    coalesce(nullif(metadata->>'city', ''), 'Hyderabad'), coalesce(metadata->>'pincode', ''),
    coalesce(delivery_slot_id, 'dawn'),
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

CREATE OR REPLACE FUNCTION public.daily_milk_credit_referral()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  referral public.referrals%ROWTYPE;
  policy JSONB;
  reward_amount INTEGER;
  reward_days INTEGER;
  paid_date DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF NOT coalesce(NEW.cod_collected, false) OR coalesce(OLD.cod_collected, false)
     OR NEW.total <= 0 OR NEW.quantity < 0.5 OR NEW.status = 'cancelled' THEN RETURN NEW; END IF;

  SELECT settings #> '{storefront,referral}' INTO policy FROM public.farmstead WHERE id = 'main';
  reward_amount := coalesce((policy->>'amount')::integer, 5);
  reward_days := coalesce((policy->>'days')::integer, 10);
  IF reward_amount <= 0 THEN RETURN NEW; END IF;

  SELECT * INTO referral FROM public.referrals WHERE referred_id = NEW.user_id FOR UPDATE;
  IF NOT FOUND OR paid_date = ANY(referral.reward_dates)
    OR paid_date >= coalesce(referral.first_qualified_date, paid_date) + reward_days THEN RETURN NEW; END IF;

  UPDATE public.referrals SET first_qualified_date = coalesce(first_qualified_date, paid_date),
    reward_dates = array_append(reward_dates, paid_date) WHERE referred_id = referral.referred_id;
  INSERT INTO public.coin_ledger (id, user_id, amount, entry_date, reason)
  VALUES ('REF-' || referral.referred_id || '-' || paid_date, referral.referrer_id, reward_amount, paid_date, 'Referral delivery reward')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.daily_milk_credit_referral() FROM PUBLIC;

COMMIT;
