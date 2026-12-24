-- ============================================================================
-- SUNGA — PHASE 2.4.1 / 2.4.2 / 2.4.3+ : ALIGNEMENT FINAL DES MIGRATIONS RECHERCHE
-- Projet Supabase cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17.12)
--
-- IMPORTANT :
--   Ce fichier synchronise la migration locale avec l'état distant confirmé
--   sur `esmgbldyqkyqusyvdpdt` :
--   1. Création de `app_private.is_provider_account(uuid)` (SECURITY DEFINER).
--   2. Séparation des politiques RLS sur `public.provider_profiles` :
--      - `provider_profiles_public_read` (`TO anon`, SANS `public.is_admin()`)
--      - `provider_profiles_authenticated_read` (`TO authenticated`, conservant
--        l'accès propriétaire `auth.uid() = user_id` et staff `public.is_admin()`).
--      - Les politiques existantes owner INSERT/UPDATE (`Providers can insert their
--        own provider profile`, `Providers can update their own profile fields`)
--        sont strictement conservées.
--   3. Vue `public.public_profiles` configurée avec
--      `WITH (security_barrier = true, security_invoker = true)`, conservant
--      exactement les 7 colonnes attendues et excluant tout compte client.
--   4. Précision d'audit PostgreSQL 17 (`security_invoker = true`) :
--      `public.profiles` étant verrouillée (aucun SELECT pour `anon`, et RLS
--      `auth.uid() = id` pour `authenticated`), la vue `public.public_profiles`
--      délègue la lecture filtrée des 7 colonnes publiques à la fonction
--      `app_private.list_public_provider_profiles()` (`SECURITY DEFINER`) afin
--      que `security_invoker = true` fonctionne pour `anon` et `authenticated`
--      sans jamais ouvrir la table `public.profiles` ni exposer `email`.
--   5. Script 100 % idempotent (ne pas réexécuter aveuglément sur Supabase distant).
-- ============================================================================

-- 1. Schéma interne non exposé par PostgREST + fonctions SECURITY DEFINER durcies
CREATE SCHEMA IF NOT EXISTS app_private;
GRANT USAGE ON SCHEMA app_private TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION app_private.is_provider_account(p_user_id uuid)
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
        AND p.account_type = 'provider'
    )
  END;
$$;

REVOKE ALL ON FUNCTION app_private.is_provider_account(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.is_provider_account(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION app_private.list_public_provider_profiles()
RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  commune text,
  neighborhood text,
  avatar_path text,
  account_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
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
  WHERE p.account_type = 'provider'
    AND pp.account_status IN ('active', 'approved')
    AND pp.is_visible = true;
$$;

REVOKE ALL ON FUNCTION app_private.list_public_provider_profiles() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.list_public_provider_profiles() TO anon, authenticated, service_role;

-- 2. Vue publique `public.public_profiles`
--    Conserve exactement les 7 colonnes, le filtre prestataire et active
--    `security_barrier = true` + `security_invoker = true`.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true, security_invoker = true)
AS
SELECT
  id,
  first_name,
  last_name,
  commune,
  neighborhood,
  avatar_path,
  account_type
FROM app_private.list_public_provider_profiles();

COMMENT ON VIEW public.public_profiles IS
  'Vue publique sécurisée (security_barrier=true, security_invoker=true) exposant uniquement les 7 colonnes publiques des comptes prestataires actifs/approuvés et visibles (account_type = provider).';

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated, service_role;

-- 3. Politiques RLS séparées sur `public.provider_profiles`
--    - `provider_profiles_public_read` (anon) : JAMAIS d'appel à `public.is_admin()`.
--    - `provider_profiles_authenticated_read` (authenticated) : conserve propriétaire + staff/admin.
--    - Les politiques existantes owner INSERT/UPDATE sont conservées sans suppression.
ALTER TABLE IF EXISTS public.provider_profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.provider_profiles TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Public can view active and visible provider profiles" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_public_read" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_authenticated_read" ON public.provider_profiles;

CREATE POLICY "provider_profiles_public_read"
ON public.provider_profiles
FOR SELECT
TO anon
USING (
  account_status IN ('active', 'approved')
  AND is_visible = true
  AND app_private.is_provider_account(user_id)
);

CREATE POLICY "provider_profiles_authenticated_read"
ON public.provider_profiles
FOR SELECT
TO authenticated
USING (
  (
    account_status IN ('active', 'approved')
    AND is_visible = true
    AND app_private.is_provider_account(user_id)
  )
  OR (auth.uid() = user_id)
  OR public.is_admin()
);
