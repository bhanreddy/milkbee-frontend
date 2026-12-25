DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'public.subscriptions'::regclass
      AND conname = 'subscriptions_plan_id_check'
  ) THEN
    ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_check;
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_plan_check
      CHECK (plan IN ('daily', 'weekly', 'monthly', 'weekdays', 'weekends', 'season'));
  END IF;
END;
$$;
