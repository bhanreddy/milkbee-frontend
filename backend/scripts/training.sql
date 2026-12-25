-- Optional isolated staff training workspace. Run once in a transaction as
-- the backend's database owner. Never copy users, deliveries or payment data.
CREATE ROLE milkbee_training NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT milkbee_training TO CURRENT_USER;
CREATE SCHEMA milkbee_training;
REVOKE ALL ON SCHEMA milkbee_training FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA milkbee_training TO milkbee_training;
SET LOCAL search_path = pg_catalog;
DO $$
DECLARE
  t text;
  definition text;
  fk record;
  tables text[] := ARRAY['categories','checkout_requests','coin_ledger','delivery_tracking',
    'drivers','farmstead','inventory_adjustments','lab_reports','market_audit_log','market_inbox',
    'market_order_lines','orders','pantry','product_images','product_notification_subscriptions',
    'product_reviews','product_variants','products','profiles','promotional_banners','referrals',
    'review_reports','subscriptions','support_requests','zones'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('CREATE TABLE milkbee_training.%I (LIKE public.%I INCLUDING ALL)',t,t);
  END LOOP;
  FOR fk IN SELECT c.conrelid::regclass::text AS src, pg_get_constraintdef(c.oid) AS def
    FROM pg_constraint c JOIN pg_class p ON p.oid=c.conrelid JOIN pg_class f ON f.oid=c.confrelid
    WHERE c.connamespace='public'::regnamespace AND c.contype='f'
      AND p.relname=ANY(tables) AND f.relnamespace='public'::regnamespace AND f.relname=ANY(tables)
  LOOP
    EXECUTE replace('ALTER TABLE '||fk.src||' ADD '||fk.def,'public.','milkbee_training.');
  END LOOP;
  FOR definition IN SELECT pg_get_functiondef(oid) FROM pg_proc
    WHERE pronamespace='public'::regnamespace AND proname IN
    ('market_publication','market_variant_availability','restore_market_order_stock','daily_milk_credit_referral')
  LOOP
    EXECUTE replace(replace(definition,'public.','milkbee_training.'),'SECURITY DEFINER','SECURITY INVOKER');
  END LOOP;
  FOR definition IN SELECT pg_get_triggerdef(oid) FROM pg_trigger
    WHERE tgrelid='public.orders'::regclass AND NOT tgisinternal
      AND tgname IN ('restore_market_order_stock','daily_milk_credit_referral')
  LOOP
    EXECUTE replace(definition,'public.','milkbee_training.');
  END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA milkbee_training FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA milkbee_training FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA milkbee_training TO milkbee_training;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA milkbee_training TO milkbee_training;
INSERT INTO milkbee_training.categories SELECT * FROM public.categories WHERE active AND name NOT LIKE 'Test %';
INSERT INTO milkbee_training.products SELECT * FROM public.products
  WHERE public.market_publication(publication_state,launch_at,now()) IN ('published','coming_soon') AND name NOT LIKE 'Test %';
INSERT INTO milkbee_training.product_variants SELECT * FROM public.product_variants
  WHERE product_id IN (SELECT id FROM milkbee_training.products) AND active;
INSERT INTO milkbee_training.product_images SELECT * FROM public.product_images
  WHERE product_id IN (SELECT id FROM milkbee_training.products);
INSERT INTO milkbee_training.pantry SELECT * FROM public.pantry WHERE name NOT LIKE 'Test %';
INSERT INTO milkbee_training.drivers (id,name,van) VALUES ('training-van','Demo courier','Practice van');
INSERT INTO milkbee_training.zones (id,name,code,center,pincodes,assigned_driver_id)
  SELECT id,name,code,center,pincodes,'training-van' FROM public.zones WHERE '509301'=ANY(pincodes);
INSERT INTO milkbee_training.farmstead (id,settings) VALUES
  ('main','{"hubName":"Practice hub","hubCoordinates":{"lat":16.76,"lng":78.14}}');
INSERT INTO milkbee_training.support_requests(kind,email,message)
  VALUES ('support','sample@example.org','Sample request. How do I pause my next milk delivery?');
