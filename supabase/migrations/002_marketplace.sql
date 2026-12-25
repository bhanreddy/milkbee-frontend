BEGIN;

CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES public.categories(id),
  name_te TEXT,
  image_url TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK (parent_id IS DISTINCT FROM id)
);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS legacy_milk BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS category_id TEXT REFERENCES public.categories(id),
  ADD COLUMN IF NOT EXISTS publication_state TEXT NOT NULL DEFAULT 'published'
    CHECK (publication_state IN ('draft', 'coming_soon', 'published', 'archived')),
  ADD COLUMN IF NOT EXISTS launch_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS restock_date DATE,
  ADD COLUMN IF NOT EXISTS source_name TEXT,
  ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS homepage BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.products ALTER COLUMN legacy_milk SET DEFAULT false;
ALTER TABLE public.products ALTER COLUMN publication_state SET DEFAULT 'draft';
DROP POLICY IF EXISTS "Public products view" ON public.products;
REVOKE ALL ON public.products FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS products_market_catalog_idx
  ON public.products (publication_state, category_id, priority DESC, id);
CREATE TABLE IF NOT EXISTS public.product_images (
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 7),
  url TEXT NOT NULL,
  PRIMARY KEY (product_id, position)
);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('g', 'kg', 'ml', 'l', 'piece', 'pack', 'custom')),
  pack_size NUMERIC(10, 3) NOT NULL CHECK (pack_size > 0),
  price NUMERIC(12, 2) NOT NULL CHECK (price > 0),
  mrp NUMERIC(12, 2) CHECK (mrp >= price),
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 100),
  purchase_limit INTEGER CHECK (purchase_limit > 0),
  subscription_eligible BOOLEAN NOT NULL DEFAULT false,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock BETWEEN 0 AND 100000000),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  availability_override TEXT CHECK (availability_override IN ('available', 'limited_stock', 'sold_out')),
  show_stock BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, id)
);
CREATE INDEX IF NOT EXISTS product_variants_product_idx ON public.product_variants (product_id, id);

CREATE TABLE IF NOT EXISTS public.promotional_banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  desktop_image TEXT,
  mobile_image TEXT,
  theme TEXT NOT NULL DEFAULT 'midnight' CHECK (theme IN ('midnight','oat','orchard')),
  destination TEXT NOT NULL DEFAULT 'all' CHECK (destination IN ('all','upcoming','product','category')),
  product_id TEXT REFERENCES public.products(id),
  category_id TEXT REFERENCES public.categories(id),
  cta TEXT NOT NULL,
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  priority INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT false,
  archived BOOLEAN NOT NULL DEFAULT false,
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK (end_at IS NULL OR start_at IS NULL OR start_at < end_at),
  CHECK ((destination = 'product') = (product_id IS NOT NULL)),
  CHECK ((destination = 'category') = (category_id IS NOT NULL))
);
ALTER TABLE public.promotional_banners ADD COLUMN IF NOT EXISTS launch_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS promotional_banners_active_idx
  ON public.promotional_banners (priority DESC, id) WHERE active AND NOT archived;

CREATE TABLE IF NOT EXISTS public.product_notification_subscriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, variant_id) REFERENCES public.product_variants(product_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS product_notification_unique_idx
  ON public.product_notification_subscriptions (user_id, product_id, coalesce(variant_id, ''));
CREATE INDEX IF NOT EXISTS product_notification_interest_idx
  ON public.product_notification_subscriptions (product_id, variant_id) WHERE active;

CREATE TABLE IF NOT EXISTS public.market_inbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('launch','restock')),
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS market_inbox_user_idx ON public.market_inbox (user_id, id DESC);

CREATE TABLE IF NOT EXISTS public.market_order_lines (
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES public.product_variants(id),
  product_name TEXT NOT NULL,
  variant_label TEXT NOT NULL,
  sku TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price NUMERIC(12, 2) NOT NULL CHECK (price > 0),
  tax_rate NUMERIC(5, 2) NOT NULL,
  PRIMARY KEY (order_id, variant_id)
);

CREATE TABLE IF NOT EXISTS public.inventory_adjustments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id TEXT NOT NULL REFERENCES public.product_variants(id),
  order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inventory_adjustments_variant_idx ON public.inventory_adjustments (variant_id, id DESC);

CREATE TABLE IF NOT EXISTS public.market_audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS market_audit_entity_idx ON public.market_audit_log (entity, entity_id, id DESC);

DO $$
DECLARE table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'categories', 'product_images', 'product_variants', 'promotional_banners',
    'product_notification_subscriptions', 'market_inbox', 'market_order_lines',
    'inventory_adjustments', 'market_audit_log'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', table_name);
  END LOOP;
END
$$;

INSERT INTO public.categories (id,name,name_te,priority) VALUES
  ('dairy','Fresh Dairy','పాల ఉత్పత్తులు',70),
  ('honey','Natural Honey','తేనె',60),
  ('flours','Flours & Atta','పిండి',50),
  ('rice','Traditional & Specialty Rice','బియ్యం',40),
  ('millets','Millets & Healthy Grains','చిరుధాన్యాలు',30),
  ('fruits','Fresh Fruits','పండ్లు',20),
  ('vegetables','Fresh Vegetables','కూరగాయలు',10)
ON CONFLICT (id) DO NOTHING;

UPDATE public.products SET category_id = 'dairy' WHERE legacy_milk AND category_id IS NULL;

INSERT INTO public.products
  (id,name,short_name,price,notes,img_url,category_id,publication_state,legacy_milk,details)
SELECT 'pantry-' || id,name,name,price,notes,img_url,
  CASE WHEN id = 'honey' THEN 'honey' ELSE 'dairy' END, 'coming_soon',false,
  jsonb_build_object('description',coalesce(notes,''),'migrationSource','pantry')
FROM public.pantry ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_variants (id,product_id,sku,label,unit,pack_size,price)
SELECT 'pantry-pack-' || id,'pantry-' || id,'PANTRY-' || upper(id),unit,'pack',1,price
FROM public.pantry WHERE price > 0 ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.market_publication(state TEXT, launch_at TIMESTAMPTZ, at_time TIMESTAMPTZ)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN state IN ('draft','archived') THEN state
    WHEN launch_at > at_time OR (state = 'coming_soon' AND launch_at IS NULL) THEN 'coming_soon'
    ELSE 'published'
  END
$$;
CREATE OR REPLACE FUNCTION public.market_variant_availability(
  publication TEXT, enabled BOOLEAN, stock INTEGER, threshold INTEGER, override_status TEXT
) RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN NOT enabled OR publication IN ('draft','archived') THEN 'hidden'
    WHEN publication = 'coming_soon' THEN 'coming_soon'
    WHEN stock <= 0 OR override_status = 'sold_out' THEN 'sold_out'
    WHEN override_status = 'limited_stock' THEN 'limited_stock'
    WHEN override_status = 'available' THEN 'available'
    WHEN stock <= threshold THEN 'limited_stock'
    ELSE 'available'
  END
$$;

CREATE OR REPLACE FUNCTION public.restore_market_order_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  line RECORD;
  updated_stock INTEGER;
BEGIN
  IF NEW.status <> 'cancelled' OR OLD.status = 'cancelled' THEN RETURN NEW; END IF;
  FOR line IN SELECT variant_id, quantity FROM public.market_order_lines WHERE order_id = NEW.id ORDER BY variant_id LOOP
    UPDATE public.product_variants
    SET stock = stock + line.quantity, revision = revision + 1, updated_at = now()
    WHERE id = line.variant_id RETURNING stock INTO updated_stock;
    INSERT INTO public.inventory_adjustments (variant_id, order_id, delta, stock_after, reason)
    VALUES (line.variant_id, NEW.id, line.quantity, updated_stock, 'Order cancelled');
  END LOOP;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.restore_market_order_stock() FROM PUBLIC;
DROP TRIGGER IF EXISTS restore_market_order_stock ON public.orders;
CREATE TRIGGER restore_market_order_stock AFTER UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.restore_market_order_stock();

NOTIFY pgrst, 'reload schema';
COMMIT;
