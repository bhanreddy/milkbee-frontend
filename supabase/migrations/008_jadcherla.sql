-- Retain historical zone IDs and driver assignments. Only switch coverage once,
-- so subsequent migration runs preserve admin additions and deletions.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.zones WHERE id = 'zone-jadcherla') THEN
    UPDATE public.zones SET pincodes = '{}';
    INSERT INTO public.zones (id, name, code, center, pincodes, assigned_driver_id)
    VALUES ('zone-jadcherla','Jadcherla','JD','{"lat":16.77,"lng":78.14}',ARRAY['509301'],
      (SELECT id FROM public.drivers WHERE id='DRV-02' AND active));
  END IF;
END $$;
