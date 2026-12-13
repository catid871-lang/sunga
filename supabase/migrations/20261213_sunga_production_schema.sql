-- ============================================================================
-- SUNGA & SUNGA ONE — SCHÉMA COMPLET PRODUCTION SUPABASE (PostgreSQL 17)
-- ============================================================================
-- Vérification préalable : Ce script SQL doit être exécuté dans l'éditeur SQL de votre projet Supabase.
-- L'application bascule automatiquement sur les tables distantes dès la configuration de VITE_SUPABASE_ANON_KEY.

-- 1. Table profiles (Clients & Prestataires)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('client', 'provider')),
  preferred_language text NOT NULL DEFAULT 'fr',
  first_name text NOT NULL,
  last_name text NOT NULL,
  commune text NOT NULL,
  neighborhood text,
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view any profile" ON public.profiles;
CREATE POLICY "Users can view any profile" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);


-- 2. Table provider_profiles (Profils professionnels prestataires)
CREATE TABLE IF NOT EXISTS public.provider_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  main_profession text NOT NULL,
  bio text,
  years_experience integer CHECK (years_experience >= 0),
  min_price numeric,
  max_price numeric,
  currency text NOT NULL DEFAULT 'CDF',
  commune text NOT NULL,
  neighborhood text,
  is_visible boolean NOT NULL DEFAULT true,
  account_status text NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending', 'approved', 'suspended')),
  verification_badge_status text NOT NULL DEFAULT 'unverified' CHECK (verification_badge_status IN ('unverified', 'pending', 'verified')),
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.provider_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view visible provider profiles" ON public.provider_profiles;
CREATE POLICY "Anyone can view visible provider profiles" ON public.provider_profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Providers can insert their own provider profile" ON public.provider_profiles;
CREATE POLICY "Providers can insert their own provider profile" ON public.provider_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Providers can update their own provider profile" ON public.provider_profiles;
CREATE POLICY "Providers can update their own provider profile" ON public.provider_profiles FOR UPDATE USING (auth.uid() = user_id);


-- 3. Table categories (Catalogue des métiers)
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view categories" ON public.categories;
CREATE POLICY "Anyone can view categories" ON public.categories FOR SELECT USING (true);


-- 4. Table provider_services
CREATE TABLE IF NOT EXISTS public.provider_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  price_label text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.provider_services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view provider services" ON public.provider_services;
CREATE POLICY "Anyone can view provider services" ON public.provider_services FOR SELECT USING (true);

DROP POLICY IF EXISTS "Providers manage their own services" ON public.provider_services;
CREATE POLICY "Providers manage their own services" ON public.provider_services FOR ALL USING (auth.uid() = provider_id);


-- 5. Table service_areas
CREATE TABLE IF NOT EXISTS public.service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  commune text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.service_areas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view service areas" ON public.service_areas;
CREATE POLICY "Anyone can view service areas" ON public.service_areas FOR SELECT USING (true);

DROP POLICY IF EXISTS "Providers manage their service areas" ON public.service_areas;
CREATE POLICY "Providers manage their service areas" ON public.service_areas FOR ALL USING (auth.uid() = provider_id);


-- 6. SUNGA ONE Tables (s1_orders, s1_entitlements, s1_absence_settings)
CREATE TABLE IF NOT EXISTS public.s1_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  offer_code text NOT NULL,
  amount_usd numeric NOT NULL,
  amount_fc numeric NOT NULL,
  payment_method text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.s1_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view their own orders" ON public.s1_orders;
CREATE POLICY "Users view their own orders" ON public.s1_orders FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users create their own orders" ON public.s1_orders;
CREATE POLICY "Users create their own orders" ON public.s1_orders FOR INSERT WITH CHECK (auth.uid() = user_id);


CREATE TABLE IF NOT EXISTS public.s1_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  feature_key text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.s1_entitlements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone view active entitlements" ON public.s1_entitlements;
CREATE POLICY "Anyone view active entitlements" ON public.s1_entitlements FOR SELECT USING (true);


CREATE TABLE IF NOT EXISTS public.s1_absence_settings (
  user_id uuid PRIMARY KEY REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT false,
  message text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.s1_absence_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone view absence settings" ON public.s1_absence_settings;
CREATE POLICY "Anyone view absence settings" ON public.s1_absence_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Providers update absence settings" ON public.s1_absence_settings;
CREATE POLICY "Providers update absence settings" ON public.s1_absence_settings FOR ALL USING (auth.uid() = user_id);


-- 7. Storage Buckets & Policies
INSERT INTO storage.buckets (id, name, public) 
VALUES ('sunga-avatars', 'sunga-avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('s1-verification-docs', 's1-verification-docs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Avatar public access" ON storage.objects;
CREATE POLICY "Avatar public access" ON storage.objects FOR SELECT USING (bucket_id = 'sunga-avatars');

DROP POLICY IF EXISTS "User avatar upload" ON storage.objects;
CREATE POLICY "User avatar upload" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'sunga-avatars' AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "User avatar update" ON storage.objects;
CREATE POLICY "User avatar update" ON storage.objects FOR UPDATE USING (
  bucket_id = 'sunga-avatars' AND auth.uid()::text = (storage.foldername(name))[1]
);

-- ============================================================================
-- FIN DU SCRIPT SQL DE PRODUCTION SUNGA
-- ============================================================================
