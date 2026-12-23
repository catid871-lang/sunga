-- ============================================================================
-- SUNGA — MIGRATION 1.9 : DURCISSEMENT SÉCURITÉ POSTGRESQL, PURGE GLOBALE RLS & PERMISSIONS
-- Date : 2026-12-15
-- Statut : VALIDATION FINALE SUR BASE ISOLÉE (AUCUNE EXÉCUTION DISTANTE SANS AUTORISATION)
-- Note : Ce script est strictement idempotent, sans troncature, et ne détruit aucune donnée existante.
-- ============================================================================


-- ============================================================================
-- 0. INVENTAIRE ET PURGE COMPLÈTE DES ANCIENNES POLITIQUES PERMISSIVES
-- (Inclut les tables applicatives ET storage.objects avec liste blanche explicite)
-- ============================================================================

-- Table public.profiles
DROP POLICY IF EXISTS "Users can view any profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Public can view active provider profiles" ON public.profiles;
DROP POLICY IF EXISTS "Mission participants can view counterparty profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow anon read" ON public.profiles;
DROP POLICY IF EXISTS "Allow public read" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;

-- Table public.provider_profiles
DROP POLICY IF EXISTS "Anyone can view visible provider profiles" ON public.provider_profiles;
DROP POLICY IF EXISTS "Public can view active and visible provider profiles" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers view their own profile always" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can insert their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own profile fields" ON public.provider_profiles;
DROP POLICY IF EXISTS "Allow anon select" ON public.provider_profiles;

-- Table public.provider_media
DROP POLICY IF EXISTS "Anyone can view approved provider media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can insert their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can update their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can delete their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can manage their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers manage their own media" ON public.provider_media;

-- Table public.reviews
DROP POLICY IF EXISTS "Anyone can view published reviews" ON public.reviews;
DROP POLICY IF EXISTS "Clients can insert review for distinct provider" ON public.reviews;
DROP POLICY IF EXISTS "Clients can update their own reviews" ON public.reviews;
DROP POLICY IF EXISTS "Reviews are viewable by everyone" ON public.reviews;

-- Table public.promotions
DROP POLICY IF EXISTS "Anyone can view active and valid promotions" ON public.promotions;
DROP POLICY IF EXISTS "Providers view their own promotions" ON public.promotions;

-- Table public.missions
DROP POLICY IF EXISTS "Participants can view their missions" ON public.missions;
DROP POLICY IF EXISTS "Clients can request missions" ON public.missions;
DROP POLICY IF EXISTS "Participants can update missions" ON public.missions;

-- Storage.objects (bucket sunga-provider-media)
DROP POLICY IF EXISTS "Provider media upload" ON storage.objects;
DROP POLICY IF EXISTS "Provider media update" ON storage.objects;
DROP POLICY IF EXISTS "Provider media delete" ON storage.objects;
DROP POLICY IF EXISTS "Provider media owner read" ON storage.objects;
DROP POLICY IF EXISTS "Public provider media read" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view provider media" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;

-- Bloc de purge dynamique avec liste blanche explicite (tables public.* et storage.objects)
DO $$
DECLARE
  pol record;
BEGIN
  -- 0.1 Purge dynamique sur public.profiles
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'profiles'
      AND p.policyname NOT IN (
        'Users can read own profile',
        'Admins can view all profiles',
        'Users can insert their own profile',
        'Users can update their own profile'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.profiles;', pol.policyname);
  END LOOP;

  -- 0.2 Purge dynamique sur public.provider_profiles
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'provider_profiles'
      AND p.policyname NOT IN (
        'Public can view active and visible provider profiles',
        'Providers can insert their own provider profile',
        'Providers can update their own profile fields'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.provider_profiles;', pol.policyname);
  END LOOP;

  -- 0.3 Purge dynamique sur public.missions
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'missions'
      AND p.policyname NOT IN (
        'Participants can view their missions',
        'Clients can request missions',
        'Participants can update missions'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.missions;', pol.policyname);
  END LOOP;

  -- 0.4 Purge dynamique sur public.reviews
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'reviews'
      AND p.policyname NOT IN (
        'Anyone can view published reviews',
        'Clients can insert review for distinct provider',
        'Clients can update their own reviews'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.reviews;', pol.policyname);
  END LOOP;

  -- 0.5 Purge dynamique sur public.provider_media
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'provider_media'
      AND p.policyname NOT IN (
        'Anyone can view approved provider media',
        'Providers can insert their own media',
        'Providers can update their own media',
        'Providers can delete their own media'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.provider_media;', pol.policyname);
  END LOOP;

  -- 0.6 Purge dynamique sur public.promotions
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'promotions'
      AND p.policyname NOT IN (
        'Anyone can view active and valid promotions',
        'Providers view their own promotions'
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.promotions;', pol.policyname);
  END LOOP;

  -- 0.7 Purge dynamique sur public.admin_users (aucune politique client tolérée)
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'admin_users'
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON public.admin_users;', pol.policyname);
  END LOOP;

  -- 0.8 Purge dynamique sur storage.objects :
  -- Supprime toute politique ciblant sunga-provider-media ou trop permissive (sans filtre bucket)
  -- tout en préservant les politiques légitimes des autres buckets (sunga-avatars, s1-verification-docs).
  FOR pol IN
    SELECT p.policyname
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname = 'storage'
      AND p.tablename = 'objects'
      AND p.policyname NOT IN (
        'Provider media upload',
        'Provider media update',
        'Provider media delete',
        'Provider media owner read',
        'Avatar public access',
        'User avatar upload',
        'User avatar update'
      )
      AND (
        coalesce(p.qual, '') ILIKE '%sunga-provider-media%'
        OR coalesce(p.with_check, '') ILIKE '%sunga-provider-media%'
        OR pg_catalog.btrim(coalesce(p.qual, '')) = 'true'
        OR pg_catalog.btrim(coalesce(p.with_check, '')) = 'true'
        OR (
          coalesce(p.qual, '') NOT ILIKE '%sunga-avatars%'
          AND coalesce(p.with_check, '') NOT ILIKE '%sunga-avatars%'
          AND coalesce(p.qual, '') NOT ILIKE '%s1-verification-docs%'
          AND coalesce(p.with_check, '') NOT ILIKE '%s1-verification-docs%'
        )
      )
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS %I ON storage.objects;', pol.policyname);
  END LOOP;
END $$;


-- ============================================================================
-- 1. AUTORITÉ ADMINISTRATIVE INDÉPENDANTE & HIÉRARCHIE DES RÔLES
-- ============================================================================

-- Table dédiée aux administrateurs avec contrôle strict des rôles
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('superadmin', 'admin', 'moderator')),
  granted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  granted_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Interdiction formelle d'accès direct pour les utilisateurs du client web/mobile
REVOKE ALL ON public.admin_users FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_users TO service_role;

-- Mécanisme sécurisé pour initialiser le premier superadministrateur
-- (Accessible EXCLUSIVEMENT par service_role / console backend, révoqué pour PUBLIC, anon, authenticated)
CREATE OR REPLACE FUNCTION public.bootstrap_initial_superadmin(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  -- 1. Interdiction absolue aux appels client
  IF (auth.jwt() ->> 'role' IS DISTINCT FROM 'service_role') THEN
    RAISE EXCEPTION 'Accès refusé : seul le service_role peut initialiser le superadministrateur.';
  END IF;

  -- 2. Si des administrateurs existent déjà, vérification stricte
  IF EXISTS (SELECT 1 FROM public.admin_users) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid() AND au.role = 'superadmin'
    ) AND (auth.jwt() ->> 'role' IS DISTINCT FROM 'service_role') THEN
      RAISE EXCEPTION 'Opération interdite : des administrateurs existent déjà et vous n êtes pas superadministrateur.';
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'L utilisateur spécifié n existe pas dans auth.users.';
  END IF;

  INSERT INTO public.admin_users (user_id, role, granted_at)
  VALUES (p_user_id, 'superadmin', pg_catalog.now())
  ON CONFLICT (user_id) DO UPDATE SET role = 'superadmin';

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_initial_superadmin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_initial_superadmin(uuid) TO service_role;

-- Fonctions de vérification hiérarchique des rôles (SECURITY DEFINER avec search_path strict)
-- Hiérarchie stricte : superadmin => admin => moderator
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
  SELECT COALESCE(
    (auth.jwt() ->> 'role' = 'service_role') OR
    (auth.jwt() -> 'app_metadata' ->> 'role' = 'superadmin') OR
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid() AND au.role = 'superadmin'
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
  SELECT COALESCE(
    public.is_superadmin() OR
    ((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean IS TRUE) OR
    (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'superadmin')) OR
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid() AND au.role IN ('admin', 'superadmin')
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
  SELECT COALESCE(
    public.is_admin() OR
    (auth.jwt() -> 'app_metadata' ->> 'role' = 'moderator') OR
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = auth.uid() AND au.role IN ('admin', 'superadmin', 'moderator')
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_superadmin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated, service_role;


-- ============================================================================
-- 2. CONFIDENTIALITÉ STRICTE DE public.profiles & VUES SÉCURISÉES
-- ============================================================================
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

-- RÈGLE CRITIQUE :
-- Aucune politique publique sur public.profiles.
-- Lecture complète réservée UNIQUEMENT au propriétaire et aux administrateurs.
CREATE POLICY "Users can read own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.is_admin());

-- Écriture sur profiles
CREATE POLICY "Users can insert their own profile"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Protection BEFORE INSERT OR UPDATE : Empêche toute élévation de rôle à l'inscription ou en modification
CREATE OR REPLACE FUNCTION public.check_profile_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Seul un administrateur peut créer un compte admin ou superadmin
    IF NOT public.is_admin() THEN
      IF NEW.account_type NOT IN ('client', 'provider') THEN
        RAISE EXCEPTION 'Type de compte non autorisé à l inscription (seuls client et provider sont autorisés).';
      END IF;
    END IF;
    NEW.created_at := pg_catalog.now();
    NEW.updated_at := pg_catalog.now();

  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW.account_type IS DISTINCT FROM OLD.account_type) THEN
      IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Interdiction formelle de modifier account_type sans privilège administrateur.';
      END IF;
    END IF;
    IF (NEW.id <> OLD.id) THEN
      RAISE EXCEPTION 'Interdiction formelle de modifier l identifiant du profil.';
    END IF;
    IF (NEW.email IS DISTINCT FROM OLD.email) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'La modification d adresse e-mail doit s effectuer via la procédure d authentification sécurisée.';
    END IF;
    NEW.updated_at := pg_catalog.now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_profile_admin_protection ON public.profiles;
DROP TRIGGER IF EXISTS trg_check_profile_mutation ON public.profiles;
CREATE TRIGGER trg_check_profile_mutation
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.check_profile_mutation();

REVOKE ALL ON FUNCTION public.check_profile_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_profile_mutation() TO service_role;

-- VUE 1 : public.public_profiles pour la consultation publique des prestataires
-- Expose uniquement les colonnes non sensibles des prestataires actifs et visibles.
-- Exclut expressément : email, téléphone, paramètres de session, dates d'inscription.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT
  p.id,
  p.first_name,
  p.last_name,
  p.commune,
  p.neighborhood,
  p.avatar_path,
  p.account_type
FROM public.profiles p
JOIN public.provider_profiles pp ON pp.user_id = p.id
WHERE pp.account_status IN ('active', 'approved')
  AND pp.is_visible = true;

-- Permissions PostgreSQL par rôle et par colonne sur public.profiles (purge complète des privilèges hérités)
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.profiles TO service_role;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, email, account_type, first_name, last_name, commune, neighborhood, preferred_language, avatar_path, updated_at) ON public.profiles TO authenticated;
GRANT UPDATE (account_type, first_name, last_name, commune, neighborhood, preferred_language, avatar_path, updated_at) ON public.profiles TO authenticated;

-- Compatibilité dynamique si la colonne optionnelle "city" existe sur public.profiles
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'profiles' AND c.column_name = 'city'
  ) THEN
    EXECUTE 'GRANT INSERT (city) ON public.profiles TO authenticated;';
    EXECUTE 'GRANT UPDATE (city) ON public.profiles TO authenticated;';
  END IF;
END $$;

-- Permissions sur la vue publique : accessible en lecture seule à anon et authenticated
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated, service_role;


-- ============================================================================
-- 3. DURCISSEMENT DE public.provider_profiles
-- ============================================================================
ALTER TABLE IF EXISTS public.provider_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view active and visible provider profiles"
ON public.provider_profiles
FOR SELECT
TO anon, authenticated
USING (
  ((account_status IN ('active', 'approved')) AND is_visible = true)
  OR (auth.uid() = user_id)
  OR public.is_admin()
);

CREATE POLICY "Providers can insert their own provider profile"
ON public.provider_profiles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Providers can update their own profile fields"
ON public.provider_profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.check_provider_profile_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin() THEN
      NEW.verification_badge_status := 'unverified';
      NEW.account_status := 'pending';
    END IF;
    NEW.created_at := pg_catalog.now();
  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW.verification_badge_status IS DISTINCT FROM OLD.verification_badge_status OR NEW.account_status IS DISTINCT FROM OLD.account_status) THEN
      IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Interdiction formelle de modifier verification_badge_status ou account_status sans privilège administrateur.';
      END IF;
    END IF;
    IF (NEW.user_id <> OLD.user_id) THEN
      RAISE EXCEPTION 'Interdiction formelle de modifier l identifiant du profil prestataire.';
    END IF;
  END IF;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_provider_profile_update ON public.provider_profiles;
DROP TRIGGER IF EXISTS trg_check_provider_profile_mutation ON public.provider_profiles;
CREATE TRIGGER trg_check_provider_profile_mutation
BEFORE INSERT OR UPDATE ON public.provider_profiles
FOR EACH ROW
EXECUTE FUNCTION public.check_provider_profile_mutation();

REVOKE ALL ON FUNCTION public.check_provider_profile_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_provider_profile_mutation() TO service_role;

-- Purge complète des privilèges hérités puis octroi par colonne
REVOKE ALL ON public.provider_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.provider_profiles TO service_role;
GRANT SELECT ON public.provider_profiles TO anon, authenticated;
-- INSERT autorisé avec account_status/verification_badge_status (écrasés par trigger en 'pending'/'unverified')
GRANT INSERT (user_id, display_name, bio, years_experience, min_price, max_price, currency, commune, neighborhood, is_visible, avatar_path, account_status, verification_badge_status) ON public.provider_profiles TO authenticated;
-- UPDATE strictement interdit sur account_status et verification_badge_status
GRANT UPDATE (display_name, bio, years_experience, min_price, max_price, currency, commune, neighborhood, is_visible, avatar_path, updated_at) ON public.provider_profiles TO authenticated;

-- Compatibilité dynamique des colonnes optionnelles (main_profession, city)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'provider_profiles' AND c.column_name = 'main_profession'
  ) THEN
    EXECUTE 'GRANT INSERT (main_profession) ON public.provider_profiles TO authenticated;';
    EXECUTE 'GRANT UPDATE (main_profession) ON public.provider_profiles TO authenticated;';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'provider_profiles' AND c.column_name = 'city'
  ) THEN
    EXECUTE 'GRANT INSERT (city) ON public.provider_profiles TO authenticated;';
    EXECUTE 'GRANT UPDATE (city) ON public.provider_profiles TO authenticated;';
  END IF;
END $$;


-- ============================================================================
-- 4. CYCLE DE VIE SÉCURISÉ DES MISSIONS & RPC CONTRÔLÉES (public.missions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'in_progress', 'completed', 'cancelled')),
  title text NOT NULL DEFAULT '',
  description text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT client_diff_provider CHECK (client_id <> provider_id)
);

-- Vue sécurisée public.mission_participant_profiles pour les participants aux missions
-- Permet au client et au prestataire d'une mission de consulter l'identité publique
-- de leur contrepartie sans jamais exposer les e-mails ni les données privées.
CREATE OR REPLACE VIEW public.mission_participant_profiles
WITH (security_barrier = true)
AS
SELECT
  m.id AS mission_id,
  m.status AS mission_status,
  p.id AS user_id,
  p.first_name,
  p.last_name,
  p.commune,
  p.neighborhood,
  p.avatar_path,
  p.account_type,
  CASE
    WHEN p.id = m.client_id THEN 'client'
    WHEN p.id = m.provider_id THEN 'provider'
    ELSE 'other'
  END AS role_in_mission
FROM public.missions m
JOIN public.profiles p ON (p.id = m.client_id OR p.id = m.provider_id)
WHERE (
  auth.uid() = m.client_id
  OR auth.uid() = m.provider_id
  OR public.is_admin()
);

REVOKE ALL ON public.mission_participant_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.mission_participant_profiles TO authenticated, service_role;

ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view their missions"
ON public.missions
FOR SELECT
TO authenticated
USING (auth.uid() = client_id OR auth.uid() = provider_id OR public.is_admin());

CREATE POLICY "Clients can request missions"
ON public.missions
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = client_id
  AND auth.uid() <> provider_id
);

CREATE POLICY "Participants can update missions"
ON public.missions
FOR UPDATE
TO authenticated
USING (auth.uid() = client_id OR auth.uid() = provider_id OR public.is_admin())
WITH CHECK (auth.uid() = client_id OR auth.uid() = provider_id OR public.is_admin());

-- Trigger d'intégrité et machine à états stricte pour les missions
CREATE OR REPLACE FUNCTION public.check_mission_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin() THEN
      NEW.status := 'requested';
      NEW.completed_at := NULL;
    END IF;
    NEW.created_at := pg_catalog.now();
    NEW.updated_at := pg_catalog.now();

  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW.client_id <> OLD.client_id OR NEW.provider_id <> OLD.provider_id) THEN
      RAISE EXCEPTION 'Interdiction formelle de modifier le client ou le prestataire d une mission.';
    END IF;

    IF (NEW.status IS DISTINCT FROM OLD.status) AND NOT public.is_admin() THEN
      IF OLD.status = 'completed' OR OLD.status = 'cancelled' THEN
        RAISE EXCEPTION 'Une mission terminée ou annulée ne peut plus changer de statut.';
      END IF;

      IF NEW.status = 'accepted' THEN
        IF OLD.status <> 'requested' OR auth.uid() <> OLD.provider_id THEN
          RAISE EXCEPTION 'Seul le prestataire assigné peut accepter une mission en attente.';
        END IF;

      ELSIF NEW.status = 'in_progress' THEN
        IF OLD.status <> 'accepted' OR auth.uid() <> OLD.provider_id THEN
          RAISE EXCEPTION 'Seul le prestataire assigné peut démarrer la mission.';
        END IF;

      ELSIF NEW.status = 'completed' THEN
        IF OLD.status <> 'in_progress' OR auth.uid() <> OLD.provider_id THEN
          RAISE EXCEPTION 'Seul le prestataire assigné peut déclarer la mission terminée.';
        END IF;
        NEW.completed_at := pg_catalog.now();

      ELSIF NEW.status = 'cancelled' THEN
        IF (OLD.status NOT IN ('requested', 'accepted')) OR (auth.uid() <> OLD.client_id AND auth.uid() <> OLD.provider_id) THEN
          RAISE EXCEPTION 'Annulation non autorisée pour cette mission.';
        END IF;
      ELSE
        RAISE EXCEPTION 'Transition de statut non autorisée de % vers %.', OLD.status, NEW.status;
      END IF;
    END IF;

    IF (NEW.completed_at IS DISTINCT FROM OLD.completed_at) AND NOT public.is_admin() THEN
      IF OLD.status = 'completed' OR NEW.status <> 'completed' OR NEW.completed_at IS NULL OR NEW.completed_at > pg_catalog.now() THEN
        RAISE EXCEPTION 'Interdiction de falsifier la date de fin de mission.';
      END IF;
    END IF;

    NEW.updated_at := pg_catalog.now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_mission_mutation ON public.missions;
CREATE TRIGGER trg_check_mission_mutation
BEFORE INSERT OR UPDATE ON public.missions
FOR EACH ROW
EXECUTE FUNCTION public.check_mission_mutation();

REVOKE ALL ON FUNCTION public.check_mission_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_mission_mutation() TO service_role;

-- Droits de colonnes minimaux sur les missions (purge des privilèges hérités)
REVOKE ALL ON public.missions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.missions TO service_role;
GRANT SELECT ON public.missions TO authenticated;
GRANT INSERT (client_id, provider_id, title, description) ON public.missions TO authenticated;
GRANT UPDATE (title, description, updated_at) ON public.missions TO authenticated;

-- Fonctions RPC sécurisées pour les transitions d'état avec verrouillage FOR UPDATE anti-concurrence
CREATE OR REPLACE FUNCTION public.accept_mission(p_mission_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_mission public.missions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_mission
  FROM public.missions m
  WHERE m.id = p_mission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable.';
  END IF;

  IF v_mission.provider_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Seul le prestataire assigné peut accepter cette mission.';
  END IF;

  IF v_mission.status <> 'requested' THEN
    RAISE EXCEPTION 'La mission ne peut être acceptée que si elle est au statut requested (statut actuel : %).', v_mission.status;
  END IF;

  UPDATE public.missions
  SET status = 'accepted', updated_at = pg_catalog.now()
  WHERE id = p_mission_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_mission(p_mission_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_mission public.missions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_mission
  FROM public.missions m
  WHERE m.id = p_mission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable.';
  END IF;

  IF v_mission.provider_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Seul le prestataire assigné peut démarrer la mission.';
  END IF;

  IF v_mission.status <> 'accepted' THEN
    RAISE EXCEPTION 'La mission doit être au statut accepted pour être démarrée (statut actuel : %).', v_mission.status;
  END IF;

  UPDATE public.missions
  SET status = 'in_progress', updated_at = pg_catalog.now()
  WHERE id = p_mission_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_mission(p_mission_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_mission public.missions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_mission
  FROM public.missions m
  WHERE m.id = p_mission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable.';
  END IF;

  IF v_mission.provider_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Seul le prestataire assigné ou un administrateur peut déclarer la mission terminée.';
  END IF;

  IF v_mission.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Statut non valide pour clôture : la mission doit être en cours (statut actuel : %).', v_mission.status;
  END IF;

  UPDATE public.missions
  SET status = 'completed', completed_at = pg_catalog.now(), updated_at = pg_catalog.now()
  WHERE id = p_mission_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_mission(p_mission_id uuid, p_reason text DEFAULT '')
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_mission public.missions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_mission
  FROM public.missions m
  WHERE m.id = p_mission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable.';
  END IF;

  IF (v_mission.client_id <> auth.uid() AND v_mission.provider_id <> auth.uid() AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'Seuls les participants ou un administrateur peuvent annuler la mission.';
  END IF;

  IF v_mission.status NOT IN ('requested', 'accepted') THEN
    RAISE EXCEPTION 'Impossible d annuler une mission qui est déjà en cours ou terminée (statut actuel : %).', v_mission.status;
  END IF;

  UPDATE public.missions
  SET status = 'cancelled', updated_at = pg_catalog.now()
  WHERE id = p_mission_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_mission(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_mission(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_mission(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_mission(uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_mission(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.start_mission(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_mission(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_mission(uuid, text) TO authenticated, service_role;


-- ============================================================================
-- 5. DURCISSEMENT DES AVIS CLIENTS (public.reviews)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mission_id uuid REFERENCES public.missions(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text NOT NULL,
  is_verified_service boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('published', 'pending', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT no_self_review CHECK (client_id <> provider_id)
);

-- Alignement non destructif si la table existait déjà
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'reviews' AND c.column_name = 'mission_id'
  ) THEN
    ALTER TABLE public.reviews ADD COLUMN mission_id uuid REFERENCES public.missions(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'no_self_review'
  ) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT no_self_review CHECK (client_id <> provider_id);
  END IF;
END $$;

ALTER TABLE public.reviews ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.reviews ALTER COLUMN is_verified_service SET DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_mission ON public.reviews (mission_id) WHERE mission_id IS NOT NULL;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view published reviews"
ON public.reviews
FOR SELECT
TO anon, authenticated
USING (
  status = 'published'
  OR (auth.uid() = client_id)
  OR (auth.uid() = provider_id)
  OR public.is_moderator()
);

CREATE POLICY "Clients can insert review for distinct provider"
ON public.reviews
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = client_id
  AND auth.uid() <> provider_id
);

CREATE POLICY "Clients can update their own reviews"
ON public.reviews
FOR UPDATE
TO authenticated
USING (auth.uid() = client_id)
WITH CHECK (auth.uid() = client_id);

CREATE OR REPLACE FUNCTION public.check_review_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.mission_id IS NULL THEN
      RAISE EXCEPTION 'Un avis doit obligatoirement être associé à une mission terminée (mission_id requis).';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.missions m
      WHERE m.id = NEW.mission_id
        AND m.client_id = NEW.client_id
        AND m.provider_id = NEW.provider_id
        AND m.status = 'completed'
    ) THEN
      RAISE EXCEPTION 'Impossible de publier un avis : la mission spécifiée n est pas terminée ou ne correspond pas au client et prestataire.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.mission_id = NEW.mission_id
    ) THEN
      RAISE EXCEPTION 'Un avis a déjà été soumis pour cette mission.';
    END IF;

    IF NOT public.is_moderator() THEN
      NEW.status := 'pending';
      NEW.is_verified_service := false;
    END IF;
    NEW.created_at := pg_catalog.now();

  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW.client_id <> OLD.client_id OR NEW.provider_id <> OLD.provider_id OR NEW.mission_id IS DISTINCT FROM OLD.mission_id) THEN
      RAISE EXCEPTION 'Interdiction de modifier l auteur, le prestataire ou la mission d un avis existant.';
    END IF;

    IF (NEW.status IS DISTINCT FROM OLD.status OR NEW.is_verified_service IS DISTINCT FROM OLD.is_verified_service) THEN
      IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'La publication et la vérification des avis sont réservées aux modérateurs et administrateurs.';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_review_mutation ON public.reviews;
CREATE TRIGGER trg_check_review_mutation
BEFORE INSERT OR UPDATE ON public.reviews
FOR EACH ROW
EXECUTE FUNCTION public.check_review_mutation();

REVOKE ALL ON FUNCTION public.check_review_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_review_mutation() TO service_role;

REVOKE ALL ON public.reviews FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.reviews TO service_role;
GRANT SELECT ON public.reviews TO anon, authenticated;
GRANT INSERT (provider_id, client_id, mission_id, rating, comment) ON public.reviews TO authenticated;
GRANT UPDATE (rating, comment, updated_at) ON public.reviews TO authenticated;


-- ============================================================================
-- 6. DURCISSEMENT DES MÉDIAS DU PORTFOLIO (public.provider_media)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.provider_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('photo', 'video', 'document')),
  media_url text NOT NULL,
  title text NOT NULL DEFAULT '',
  caption text,
  is_approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

-- Alignement non destructif si la table existait déjà avec DEFAULT true
ALTER TABLE public.provider_media ALTER COLUMN is_approved SET DEFAULT false;

ALTER TABLE public.provider_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view approved provider media"
ON public.provider_media
FOR SELECT
TO anon, authenticated
USING (
  is_approved = true
  OR (auth.uid() = provider_id)
  OR public.is_moderator()
);

CREATE POLICY "Providers can insert their own media"
ON public.provider_media
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = provider_id
  AND media_url LIKE auth.uid()::text || '/%'
);

CREATE POLICY "Providers can update their own media"
ON public.provider_media
FOR UPDATE
TO authenticated
USING (auth.uid() = provider_id)
WITH CHECK (
  auth.uid() = provider_id
  AND media_url LIKE auth.uid()::text || '/%'
);

CREATE POLICY "Providers can delete their own media"
ON public.provider_media
FOR DELETE
TO authenticated
USING (auth.uid() = provider_id);

CREATE OR REPLACE FUNCTION public.check_provider_media_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_moderator() THEN
      IF (NEW.provider_id <> auth.uid()) THEN
        RAISE EXCEPTION 'Interdiction de créer un média pour un autre compte prestataire.';
      END IF;
      IF NOT (NEW.media_url LIKE auth.uid()::text || '/%') THEN
        RAISE EXCEPTION 'Le média doit obligatoirement résider dans le dossier Storage personnel ({auth.uid()}/*).';
      END IF;
      NEW.is_approved := false;
    END IF;
    NEW.created_at := pg_catalog.now();
  ELSIF TG_OP = 'UPDATE' THEN
    IF (NEW.is_approved IS DISTINCT FROM OLD.is_approved) THEN
      IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'Interdiction formelle pour un prestataire d approuver ses propres médias (réservé aux modérateurs).';
      END IF;
    END IF;
    IF (NEW.provider_id <> OLD.provider_id) THEN
      RAISE EXCEPTION 'Interdiction de transférer un média à un autre prestataire.';
    END IF;
    IF NOT public.is_moderator() THEN
      IF NOT (NEW.media_url LIKE auth.uid()::text || '/%') THEN
        RAISE EXCEPTION 'Le média doit obligatoirement résider dans le dossier Storage personnel ({auth.uid()}/*).';
      END IF;
      -- Toute modification d'URL ou de fichier nécessite une nouvelle approbation modérateur
      IF (NEW.media_url IS DISTINCT FROM OLD.media_url) THEN
        NEW.is_approved := false;
      END IF;
    END IF;
  END IF;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_provider_media_mutation ON public.provider_media;
CREATE TRIGGER trg_check_provider_media_mutation
BEFORE INSERT OR UPDATE ON public.provider_media
FOR EACH ROW
EXECUTE FUNCTION public.check_provider_media_mutation();

REVOKE ALL ON FUNCTION public.check_provider_media_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_provider_media_mutation() TO service_role;

REVOKE ALL ON public.provider_media FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.provider_media TO service_role;
GRANT SELECT ON public.provider_media TO anon, authenticated;
GRANT INSERT (provider_id, media_type, media_url, title, caption) ON public.provider_media TO authenticated;
GRANT UPDATE (media_type, media_url, title, caption, updated_at) ON public.provider_media TO authenticated;
GRANT DELETE ON public.provider_media TO authenticated;


-- ============================================================================
-- 7. DURCISSEMENT DES PROMOTIONS ET ACTIVATION SERVEUR
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.s1_orders(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'paused')),
  start_date timestamptz NOT NULL DEFAULT pg_catalog.now(),
  end_date timestamptz NOT NULL,
  media_type text NOT NULL DEFAULT 'photo' CHECK (media_type IN ('photo', 'video')),
  media_url text NOT NULL,
  poster_url text,
  title text NOT NULL DEFAULT '',
  caption text,
  duration_label text,
  card_aspect text DEFAULT '3/4' CHECK (card_aspect IN ('3/4', '4/5', '9/14')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_promotions_unique_order ON public.promotions (order_id) WHERE order_id IS NOT NULL;

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active and valid promotions"
ON public.promotions
FOR SELECT
TO anon, authenticated
USING (
  status = 'active'
  AND start_date <= pg_catalog.now()
  AND end_date >= pg_catalog.now()
);

CREATE POLICY "Providers view their own promotions"
ON public.promotions
FOR SELECT
TO authenticated
USING (auth.uid() = provider_id OR public.is_admin());

REVOKE ALL ON public.promotions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.promotions TO service_role;
GRANT SELECT ON public.promotions TO anon, authenticated;

-- Procédure d'activation sécurisée après confirmation de commande
CREATE OR REPLACE FUNCTION public.activate_s1_promotion(
  p_order_id uuid,
  p_duration_days integer DEFAULT 7
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_order public.s1_orders%ROWTYPE;
  v_promo_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès refusé : l activation d une promotion est strictement réservée au serveur d ordonnancement des paiements.';
  END IF;

  IF p_duration_days IS NULL OR p_duration_days <= 0 OR p_duration_days > 365 THEN
    RAISE EXCEPTION 'Durée de promotion invalide (doit être comprise entre 1 et 365 jours).';
  END IF;

  SELECT * INTO v_order
  FROM public.s1_orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable (ID : %).', p_order_id;
  END IF;

  IF v_order.status NOT IN ('paid', 'payment_confirmed') THEN
    RAISE EXCEPTION 'Paiement non confirmé (statut actuel : %).', v_order.status;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.provider_profiles pp WHERE pp.user_id = v_order.user_id
  ) THEN
    RAISE EXCEPTION 'Le titulaire de la commande n a pas de profil prestataire valide.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.promotions pr WHERE pr.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Une promotion a déjà été activée pour cette commande.';
  END IF;

  INSERT INTO public.promotions (
    provider_id,
    order_id,
    status,
    start_date,
    end_date,
    media_url,
    title
  )
  VALUES (
    v_order.user_id,
    v_order.id,
    'active',
    pg_catalog.now(),
    pg_catalog.now() + (p_duration_days || ' days')::interval,
    '/assets/sunga/prov-2-photo.svg',
    'Mise en avant SUNGA ONE'
  )
  RETURNING id INTO v_promo_id;

  RETURN v_promo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_s1_promotion(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_s1_promotion(uuid, integer) TO service_role;


-- ============================================================================
-- 8. SÉCURISATION DU BUCKET STORAGE "sunga-provider-media" (STRICTEMENT PRIVÉ)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('sunga-provider-media', 'sunga-provider-media', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE POLICY "Provider media upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'sunga-provider-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Provider media update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'sunga-provider-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
)
WITH CHECK (
  bucket_id = 'sunga-provider-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Provider media delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'sunga-provider-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Provider media owner read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sunga-provider-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);


-- ============================================================================
-- 9. NETTOYAGE DES PRIVILÈGES HÉRITÉS SUR LES AUTRES TABLES EXISTANTES
-- (Évite les droits excessifs hérités par défaut sur Supabase : TRUNCATE, DELETE, etc.)
-- ============================================================================
DO $$
BEGIN
  IF pg_catalog.to_regclass('public.categories') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.categories FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.categories TO service_role;';
    EXECUTE 'GRANT SELECT ON public.categories TO anon, authenticated;';
  END IF;

  IF pg_catalog.to_regclass('public.provider_services') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.provider_services FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.provider_services TO service_role;';
    EXECUTE 'GRANT SELECT ON public.provider_services TO anon;';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.provider_services TO authenticated;';
  END IF;

  IF pg_catalog.to_regclass('public.service_areas') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.service_areas FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.service_areas TO service_role;';
    EXECUTE 'GRANT SELECT ON public.service_areas TO anon;';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_areas TO authenticated;';
  END IF;

  IF pg_catalog.to_regclass('public.s1_orders') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.s1_orders FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.s1_orders TO service_role;';
    EXECUTE 'GRANT SELECT ON public.s1_orders TO authenticated;';
  END IF;

  IF pg_catalog.to_regclass('public.s1_entitlements') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.s1_entitlements FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.s1_entitlements TO service_role;';
    EXECUTE 'GRANT SELECT ON public.s1_entitlements TO anon, authenticated;';
  END IF;

  IF pg_catalog.to_regclass('public.s1_absence_settings') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.s1_absence_settings FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT ALL ON public.s1_absence_settings TO service_role;';
    EXECUTE 'GRANT SELECT ON public.s1_absence_settings TO anon;';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.s1_absence_settings TO authenticated;';
  END IF;
END $$;

-- ============================================================================
-- FIN DU SCRIPT SQL DE SÉCURITÉ 1.9 SANS TRONCATURE
-- ============================================================================
