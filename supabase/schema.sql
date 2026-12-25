-- ====================================================================
-- DAILY MILK ESTATE FARMSTEAD — SUPABASE POSTGRESQL SCHEMA & SEED
-- ====================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Profiles Table (Linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Estate Member',
  phone TEXT DEFAULT '9849012345',
  address TEXT DEFAULT 'Villa 18, Whispering Palms, Road No. 36',
  landmark TEXT DEFAULT 'Near KBR Park',
  city TEXT DEFAULT 'Hyderabad',
  pincode TEXT DEFAULT '500033',
  delivery_slot TEXT DEFAULT 'dawn' CHECK (delivery_slot IN ('dawn', 'morning')),
  bottle_pref TEXT DEFAULT 'glass' CHECK (bottle_pref IN ('glass', 'pouch')),
  silent_drop BOOLEAN DEFAULT true,
  role TEXT DEFAULT 'customer' CHECK (role IN ('customer', 'admin', 'courier')),
  referral_code TEXT DEFAULT 'DAWN50',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Products Table (Milk Varieties)
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  tagline TEXT,
  badge TEXT,
  price NUMERIC NOT NULL,
  fat TEXT,
  snf TEXT,
  notes TEXT,
  img_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Pantry Table (Artisanal Provisions)
CREATE TABLE IF NOT EXISTS public.pantry (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  price NUMERIC NOT NULL,
  badge TEXT,
  notes TEXT,
  img_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Coin Ledger Table (Founding Member Gold Coins)
CREATE TABLE IF NOT EXISTS public.coin_ledger (
  id TEXT PRIMARY KEY DEFAULT ('COIN-' || substr(md5(random()::text), 1, 8)),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  amount NUMERIC NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Subscriptions Table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY DEFAULT ('SUB-' || substr(md5(random()::text), 1, 8)),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  owner TEXT DEFAULT 'customer',
  product_id TEXT REFERENCES public.products(id),
  plan TEXT DEFAULT 'monthly' CHECK (plan IN ('daily', 'weekly', 'monthly')),
  days INTEGER NOT NULL DEFAULT 30,
  quantity NUMERIC NOT NULL DEFAULT 1.0,
  frequency TEXT DEFAULT 'daily',
  start_date DATE NOT NULL,
  total NUMERIC NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled', 'completed')),
  name TEXT,
  phone TEXT,
  address TEXT,
  delivery_states JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Orders Table (One-time COD drops)
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY DEFAULT ('COD-' || substr(md5(random()::text), 1, 8)),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  owner TEXT DEFAULT 'customer',
  product_id TEXT REFERENCES public.products(id),
  product_name TEXT,
  quantity NUMERIC NOT NULL DEFAULT 1.0,
  date DATE NOT NULL,
  subtotal NUMERIC NOT NULL,
  discount NUMERIC DEFAULT 0,
  total NUMERIC NOT NULL,
  payment_mode TEXT DEFAULT 'Cash on Arrival (COD)',
  status TEXT DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'delivered', 'cancelled')),
  cod_collected BOOLEAN DEFAULT false,
  name TEXT,
  phone TEXT,
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Lab Reports Table (NABL Certificate of Analysis)
CREATE TABLE IF NOT EXISTS public.lab_reports (
  batch_id TEXT PRIMARY KEY,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  milking_time TEXT DEFAULT '04:15 AM',
  farm_location TEXT DEFAULT 'Sangareddy Estate Farmstead, Telangana',
  chiller_temp TEXT DEFAULT '3.8°C',
  nabl_accreditation TEXT DEFAULT 'NABL-TC-8910',
  fssai_license TEXT DEFAULT '#13621014000412',
  technologist TEXT DEFAULT 'Dr. K. Ramanathan, Ph.D.',
  status TEXT DEFAULT 'VERIFIED PURE',
  parameters JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pantry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_reports ENABLE ROW LEVEL SECURITY;

-- Public can view catalog and lab reports.
DROP POLICY IF EXISTS "Public products view" ON public.products;
DROP POLICY IF EXISTS "Public pantry view" ON public.pantry;
DROP POLICY IF EXISTS "Public lab report view" ON public.lab_reports;
CREATE POLICY "Public products view" ON public.products FOR SELECT USING (true);
CREATE POLICY "Public pantry view" ON public.pantry FOR SELECT USING (true);
CREATE POLICY "Public lab report view" ON public.lab_reports FOR SELECT USING (true);

-- Server roles access private tables through PostgreSQL.

-- ====================================================================
-- SEED DATA INSERTION
-- ====================================================================

-- Milk Products
INSERT INTO public.products (id, name, short_name, tagline, badge, price, fat, snf, notes, img_url)
VALUES
('a2-cow', 'A2 Gir Cow Farm Milk', 'A2 Gir Cow', 'Single-Origin · Vedic Desi Cow · Raw & Cold', 'Signature', 95, '4.6%', '8.9%', 'Naturally sweet, rich golden creamline, easy on digestion. Pasture-grazed on Telangana estate.', 'https://images.unsplash.com/photo-1528750997573-59b89d56f4f7?auto=format&fit=crop&w=800&q=82'),
('buffalo', 'Creamy Buffalo Farm Milk', 'Murrah Buffalo', '7.5% Natural Butterfat · Velvety Thick Malai', 'Rich & Creamy', 90, '7.5%', '9.4%', 'Exceptionally rich and creamy. Yields dense malai; ideal for South Indian filter coffee & artisanal curd.', 'https://images.unsplash.com/photo-1576186726580-a816e8b12896?auto=format&fit=crop&w=800&q=82'),
('classic-cow', 'Classic Farmstead Cow Milk', 'Classic Cow', 'Pasture-Fed · Light & Fresh · Daily Family Wellness', 'Everyday Pure', 85, '3.8%', '8.5%', 'Light, crisp and wholesome for morning tea, cereals, and children. Freshly chilled to 4°C.', 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=82')
ON CONFLICT (id) DO NOTHING;

-- Pantry
INSERT INTO public.pantry (id, name, unit, price, badge, notes, img_url)
VALUES
('ghee', 'Vedic Bilona A2 Desi Cow Ghee', '500 ml glass jar', 750, 'Slow Churned', 'Cultured curd A2 milk, slow cooked in earthen handi.', 'https://images.unsplash.com/photo-1541658016709-82535e94bc69?auto=format&fit=crop&w=600&q=80'),
('paneer', 'Farm-Fresh Malai Paneer', '200 g vacuum pack', 140, 'Same-Day Made', 'Crafted daily from morning whole milk. Pillowy soft, zero starch.', 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80'),
('curd', 'Artisanal Set Curd in Clay Handi', '400 g earthen pot', 85, 'Probiotic Rich', 'Traditional natural culture, naturally thick set.', 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80'),
('honey', 'Raw Forest Wildflower Honey', '300 g glass jar', 320, 'Unprocessed', 'Ethically harvested from Eastern Ghats wildflowers.', 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=600&q=80')
ON CONFLICT (id) DO NOTHING;

-- Lab Report Batch
INSERT INTO public.lab_reports (batch_id, date, milking_time, farm_location, chiller_temp, nabl_accreditation, fssai_license, technologist, status, parameters)
VALUES
('#HYD-842', CURRENT_DATE, '04:15 AM', 'Sangareddy Estate Farmstead, Telangana', '3.8°C', 'NABL-TC-8910', '#13621014000412', 'Dr. K. Ramanathan, Ph.D.', 'VERIFIED PURE',
'[
  {"test": "Fat (A2 Gir Cow Milk)", "value": "4.65%", "benchmark": "Min 4.0%", "result": "Passed"},
  {"test": "Solids Not Fat (SNF)", "value": "8.92%", "benchmark": "Min 8.5%", "result": "Passed"},
  {"test": "Added Water Dilution", "value": "0.00%", "benchmark": "0.00%", "result": "Negative (Pure)"},
  {"test": "Starch Adulteration", "value": "Negative", "benchmark": "Zero detected", "result": "Passed"},
  {"test": "Detergent & Urea Screen", "value": "Negative", "benchmark": "Zero detected", "result": "Passed"},
  {"test": "Formalin & Preservatives", "value": "Negative", "benchmark": "Zero detected", "result": "Passed"},
  {"test": "MBRT (Methylene Blue Test)", "value": "> 5.5 Hours", "benchmark": "Grade A (> 5.0 hrs)", "result": "Superior"},
  {"test": "Somatic Cell Count", "value": "< 150,000 / ml", "benchmark": "< 400,000 / ml", "result": "Excellent"}
]'::jsonb)
ON CONFLICT (batch_id) DO NOTHING;

-- Storage Bucket Setup for Estate Assets (via Supabase Storage API or SQL)
INSERT INTO storage.buckets (id, name, public)
VALUES ('estate-assets', 'estate-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access Estate Assets" ON storage.objects;
CREATE POLICY "Public Access Estate Assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'estate-assets');
