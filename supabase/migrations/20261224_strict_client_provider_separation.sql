-- ============================================================================
-- SUNGA — PHASE 3 : SÉPARATION STRICTE DES COMPTES CLIENT ET PROVIDER
-- Projet Supabase cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17)
--
-- IMPORTANT :
--   Cette migration synchronise le dépôt local avec les modifications de sécurité
--   DÉJÀ APPLIQUÉES sur la base Supabase distante. Ne pas réexécuter sur Supabase
--   distant si ces objets y sont déjà en production.
--
-- Objets synchronisés (100 % idempotents, sans duplication) :
--   1. Contrainte `profiles_account_type_check` : `account_type IN ('client', 'provider')`.
--   2. Trigger `profiles_account_type_immutable` (`BEFORE UPDATE` sur `public.profiles`)
--      bloquant toute modification de `account_type` par un utilisateur authentifié.
--   3. Fonction `app_private.is_client_account(uuid)` (`SECURITY DEFINER`).
--   4. Réutilisation directe de `app_private.is_provider_account(uuid)` définie dans
--      `20261223_public_profiles_provider_hardening.sql` (aucune duplication).
--   5. `public.provider_profiles` : `provider_profiles_owner_insert` et
--      `provider_profiles_owner_update` réservées aux comptes `provider`
--      (tout en conservant intactes `provider_profiles_public_read`,
--      `provider_profiles_authenticated_read` et `public.public_profiles`).
--   6. `public.provider_services` : politiques `SELECT`, `INSERT`, `UPDATE`, `DELETE`
--      séparées pour les propriétaires `provider` + lecture publique filtrée
--      (`provider_services_public_read`) pour les prestataires actifs/approuvés et visibles.
--   7. `public.service_areas` : politiques `SELECT`, `INSERT`, `UPDATE`, `DELETE`
--      séparées pour les propriétaires `provider` + lecture publique filtrée
--      (`service_areas_public_read`) pour les prestataires actifs/approuvés et visibles.
--   8. `public.missions` : politique `missions_client_insert` exigeant un compte
--      `client` (`app_private.is_client_account(auth.uid())`) et un prestataire
--      actif/approuvé, visible et éligible (`app_private.is_provider_account(provider_id)`).
-- ============================================================================

-- 0. Prérequis : schéma interne non exposé par PostgREST
CREATE SCHEMA IF NOT EXISTS app_private;
GRANT USAGE ON SCHEMA app_private TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 1. Contrainte `profiles_account_type_check` (`client` et `provider` uniquement)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_con record;
  v_has_exact_check boolean := false;
BEGIN
  FOR v_con IN
    SELECT
      c.conname,
      pg_catalog.pg_get_constraintdef(c.oid) AS condef
    FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_class t ON t.oid = c.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'profiles'
      AND c.contype = 'c'
      AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%account_type%'
  LOOP
    IF v_con.conname = 'profiles_account_type_check'
       AND v_con.condef ~* 'client'
       AND v_con.condef ~* 'provider'
       AND v_con.condef !~* 'admin' THEN
      v_has_exact_check := true;
    ELSE
      EXECUTE pg_catalog.format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I;', v_con.conname);
    END IF;
  END LOOP;

  IF NOT v_has_exact_check THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_type_check
      CHECK (account_type IN ('client', 'provider'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Trigger `profiles_account_type_immutable`
--    Empêche tout utilisateur authentifié de modifier `profiles.account_type`.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.prevent_profile_account_type_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN
    IF (
      current_user = 'authenticated'
      OR COALESCE(auth.jwt() ->> 'role', '') = 'authenticated'
      OR (auth.uid() IS NOT NULL AND COALESCE(auth.jwt() ->> 'role', '') <> 'service_role')
    ) THEN
      RAISE EXCEPTION 'Modification de profiles.account_type interdite pour un utilisateur authentifié.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app_private.prevent_profile_account_type_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.prevent_profile_account_type_change() TO service_role;

DROP TRIGGER IF EXISTS profiles_account_type_immutable ON public.profiles;
CREATE TRIGGER profiles_account_type_immutable
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION app_private.prevent_profile_account_type_change();

-- ----------------------------------------------------------------------------
-- 3. Fonction `app_private.is_client_account(uuid)`
--    (Note : `app_private.is_provider_account(uuid)` existe déjà via
--     `20261223_public_profiles_provider_hardening.sql` et est réutilisée ici.)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.is_client_account(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN p_user_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = p_user_id
        AND p.account_type = 'client'
    )
  END;
$$;

REVOKE ALL ON FUNCTION app_private.is_client_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.is_client_account(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4 & 5. `public.provider_profiles` : écriture réservée aux comptes `provider`
--        (`provider_profiles_public_read` et `provider_profiles_authenticated_read`
--         conservées intactes sans aucune modification).
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.provider_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Providers can insert their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own profile fields" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_owner_insert" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_owner_update" ON public.provider_profiles;

CREATE POLICY "provider_profiles_owner_insert"
ON public.provider_profiles
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "provider_profiles_owner_update"
ON public.provider_profiles
FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
  AND app_private.is_provider_account(auth.uid())
)
WITH CHECK (
  auth.uid() = user_id
  AND app_private.is_provider_account(auth.uid())
);

-- ----------------------------------------------------------------------------
-- 6. `public.provider_services` : politiques séparées réservées aux `provider`
--    + lecture publique filtrée pour la Recherche et l'Accueil.
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.provider_services ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.provider_services FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.provider_services TO service_role;
GRANT SELECT ON public.provider_services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.provider_services TO authenticated;

DROP POLICY IF EXISTS "Anyone can view provider services" ON public.provider_services;
DROP POLICY IF EXISTS "Providers manage their own services" ON public.provider_services;
DROP POLICY IF EXISTS "provider_services_public_read" ON public.provider_services;
DROP POLICY IF EXISTS "provider_services_owner_select" ON public.provider_services;
DROP POLICY IF EXISTS "provider_services_owner_insert" ON public.provider_services;
DROP POLICY IF EXISTS "provider_services_owner_update" ON public.provider_services;
DROP POLICY IF EXISTS "provider_services_owner_delete" ON public.provider_services;

CREATE POLICY "provider_services_public_read"
ON public.provider_services
FOR SELECT
TO anon, authenticated
USING (
  app_private.is_provider_account(provider_id)
  AND EXISTS (
    SELECT 1
    FROM public.provider_profiles pp
    WHERE pp.user_id = provider_id
      AND pp.account_status IN ('active', 'approved')
      AND pp.is_visible = true
  )
);

CREATE POLICY "provider_services_owner_select"
ON public.provider_services
FOR SELECT
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "provider_services_owner_insert"
ON public.provider_services
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "provider_services_owner_update"
ON public.provider_services
FOR UPDATE
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
)
WITH CHECK (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "provider_services_owner_delete"
ON public.provider_services
FOR DELETE
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

-- ----------------------------------------------------------------------------
-- 7. `public.service_areas` : mêmes restrictions `provider` + lecture publique
--    filtrée pour la Recherche et l'Accueil.
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.service_areas ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.service_areas FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.service_areas TO service_role;
GRANT SELECT ON public.service_areas TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.service_areas TO authenticated;

DROP POLICY IF EXISTS "Anyone can view service areas" ON public.service_areas;
DROP POLICY IF EXISTS "Providers manage their service areas" ON public.service_areas;
DROP POLICY IF EXISTS "service_areas_public_read" ON public.service_areas;
DROP POLICY IF EXISTS "service_areas_owner_select" ON public.service_areas;
DROP POLICY IF EXISTS "service_areas_owner_insert" ON public.service_areas;
DROP POLICY IF EXISTS "service_areas_owner_update" ON public.service_areas;
DROP POLICY IF EXISTS "service_areas_owner_delete" ON public.service_areas;

CREATE POLICY "service_areas_public_read"
ON public.service_areas
FOR SELECT
TO anon, authenticated
USING (
  app_private.is_provider_account(provider_id)
  AND EXISTS (
    SELECT 1
    FROM public.provider_profiles pp
    WHERE pp.user_id = provider_id
      AND pp.account_status IN ('active', 'approved')
      AND pp.is_visible = true
  )
);

CREATE POLICY "service_areas_owner_select"
ON public.service_areas
FOR SELECT
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "service_areas_owner_insert"
ON public.service_areas
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "service_areas_owner_update"
ON public.service_areas
FOR UPDATE
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
)
WITH CHECK (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

CREATE POLICY "service_areas_owner_delete"
ON public.service_areas
FOR DELETE
TO authenticated
USING (
  auth.uid() = provider_id
  AND app_private.is_provider_account(auth.uid())
);

-- ----------------------------------------------------------------------------
-- 8. `public.missions` : politique `missions_client_insert`
--    Exige un compte `client` et un prestataire actif, visible et éligible.
--    (Les politiques SELECT/UPDATE, le Chat et les QR codes restent inchangés.)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.missions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can request missions" ON public.missions;
DROP POLICY IF EXISTS "missions_client_insert" ON public.missions;

CREATE POLICY "missions_client_insert"
ON public.missions
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = client_id
  AND auth.uid() <> provider_id
  AND app_private.is_client_account(auth.uid())
  AND app_private.is_provider_account(provider_id)
  AND EXISTS (
    SELECT 1
    FROM public.provider_profiles pp
    WHERE pp.user_id = provider_id
      AND pp.account_status IN ('active', 'approved')
      AND pp.is_visible = true
  )
);
