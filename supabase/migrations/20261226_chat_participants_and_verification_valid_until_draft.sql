-- ============================================================================
-- SUNGA — BROUILLON DE MIGRATION LOCALE (NON EXÉCUTÉ SUR SUPABASE DISTANT)
-- ============================================================================
-- Objet :
--   1. Garantir la colonne `avatar_path` sur `public.profiles` (pour les photos
--      de profil des clients ET prestataires) avec `GRANT UPDATE (avatar_path)`.
--   2. Garantir la colonne `verification_valid_until` sur `public.provider_profiles`
--      et créer le prédicat partagé `app_private.is_provider_badge_valid(...)`.
--   3. Créer la RPC sécurisée `public.get_conversation_participants(uuid[])`
--      permettant à un membre authentifié d'une conversation d'obtenir l'identité
--      publique minimale de son interlocuteur (client ou prestataire : photo,
--      nom public ou prénom/nom, type de compte, commune, badge vérifié actif),
--      sans jamais exposer `email`, `phone_e164` ni aucun document privé, et en
--      vérifiant strictement l'appartenance à chaque `conversation_id`.
--   4. Mettre à jour `public.resolve_public_profile(text)` pour appliquer la
--      validité temporelle `verification_valid_until` et retourner `avatar_path`
--      des comptes clients lorsqu'il est renseigné.
--
-- IMPORTANT :
--   Ce fichier est un brouillon local idempotent préparé pour audit avant déploiement.
--   Ne pas supposer qu'il est déjà appliqué sur le projet distant `esmgbldyqkyqusyvdpdt`.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Colonnes de photo client & validité du badge bleu
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text;

GRANT UPDATE (avatar_path) ON public.profiles TO authenticated;

ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS verification_valid_until timestamptz;

CREATE SCHEMA IF NOT EXISTS app_private;

CREATE OR REPLACE FUNCTION app_private.is_provider_badge_valid(
  p_status text,
  p_valid_until timestamptz
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT lower(coalesce(pg_catalog.btrim(p_status), '')) = 'verified'
    AND (p_valid_until IS NULL OR p_valid_until > pg_catalog.now());
$$;

REVOKE ALL ON FUNCTION app_private.is_provider_badge_valid(text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.is_provider_badge_valid(text, timestamptz)
  TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. RPC sécurisée d'identité des interlocuteurs de messagerie
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_conversation_participants(
  p_conversation_ids uuid[]
)
RETURNS TABLE (
  conversation_id uuid,
  user_id uuid,
  account_type text,
  first_name text,
  last_name text,
  display_name text,
  avatar_path text,
  commune text,
  neighborhood text,
  is_verified boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
  END IF;

  IF p_conversation_ids IS NULL OR pg_catalog.cardinality(p_conversation_ids) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    cm.conversation_id,
    p.id AS user_id,
    p.account_type,
    p.first_name,
    p.last_name,
    CASE
      WHEN p.account_type = 'provider' THEN
        COALESCE(
          NULLIF(pg_catalog.btrim(pp.display_name), ''),
          NULLIF(pg_catalog.btrim(pg_catalog.concat_ws(' ', p.first_name, p.last_name)), ''),
          'Prestataire SUNGA'
        )
      ELSE
        COALESCE(
          NULLIF(pg_catalog.btrim(pg_catalog.concat_ws(' ', p.first_name, p.last_name)), ''),
          'Client SUNGA'
        )
    END AS display_name,
    CASE
      WHEN p.account_type = 'provider' THEN
        COALESCE(
          NULLIF(pg_catalog.btrim(pp.avatar_path), ''),
          NULLIF(pg_catalog.btrim(p.avatar_path), '')
        )
      ELSE
        NULLIF(pg_catalog.btrim(p.avatar_path), '')
    END AS avatar_path,
    CASE
      WHEN p.account_type = 'provider' THEN
        COALESCE(NULLIF(pg_catalog.btrim(pp.commune), ''), p.commune)
      ELSE
        p.commune
    END AS commune,
    CASE
      WHEN p.account_type = 'provider' THEN
        COALESCE(NULLIF(pg_catalog.btrim(pp.neighborhood), ''), p.neighborhood)
      ELSE
        p.neighborhood
    END AS neighborhood,
    CASE
      WHEN p.account_type = 'provider' THEN
        app_private.is_provider_badge_valid(pp.verification_badge_status, pp.verification_valid_until)
      ELSE
        false
    END AS is_verified
  FROM public.conversation_members cm
  JOIN public.profiles p
    ON p.id = cm.user_id
  LEFT JOIN public.provider_profiles pp
    ON pp.user_id = p.id
  WHERE cm.conversation_id = ANY(p_conversation_ids)
    AND cm.user_id <> v_uid
    AND EXISTS (
      SELECT 1
      FROM public.conversation_members self_cm
      WHERE self_cm.conversation_id = cm.conversation_id
        AND self_cm.user_id = v_uid
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_conversation_participants(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_participants(uuid[]) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Mise à jour cohérente du badge vérifié et de l'avatar dans resolve_public_profile
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_public_profile(
  p_public_code text
)
RETURNS TABLE (
  public_code text,
  account_type text,
  first_name text,
  last_name text,
  display_name text,
  commune text,
  neighborhood text,
  bio text,
  avatar_path text,
  years_experience integer,
  min_price numeric,
  max_price numeric,
  currency text,
  is_verified boolean,
  is_available boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT
    p.public_code,
    p.account_type,
    p.first_name,
    p.last_name,
    COALESCE(
      NULLIF(pg_catalog.btrim(pp.display_name), ''),
      pg_catalog.btrim(pg_catalog.concat_ws(' ', p.first_name, p.last_name))
    ) AS display_name,
    COALESCE(NULLIF(pg_catalog.btrim(pp.commune), ''), p.commune) AS commune,
    CASE
      WHEN p.account_type = 'provider' THEN COALESCE(NULLIF(pg_catalog.btrim(pp.neighborhood), ''), p.neighborhood)
      ELSE NULL
    END AS neighborhood,
    CASE WHEN p.account_type = 'provider' THEN pp.bio ELSE NULL END AS bio,
    CASE
      WHEN p.account_type = 'provider' THEN
        COALESCE(NULLIF(pg_catalog.btrim(pp.avatar_path), ''), NULLIF(pg_catalog.btrim(p.avatar_path), ''))
      ELSE
        NULLIF(pg_catalog.btrim(p.avatar_path), '')
    END AS avatar_path,
    CASE WHEN p.account_type = 'provider' THEN pp.years_experience ELSE NULL END AS years_experience,
    CASE WHEN p.account_type = 'provider' THEN pp.min_price ELSE NULL END AS min_price,
    CASE WHEN p.account_type = 'provider' THEN pp.max_price ELSE NULL END AS max_price,
    CASE WHEN p.account_type = 'provider' THEN COALESCE(pp.currency, 'CDF') ELSE NULL END AS currency,
    CASE
      WHEN p.account_type = 'provider' THEN
        app_private.is_provider_badge_valid(pp.verification_badge_status, pp.verification_valid_until)
      ELSE
        false
    END AS is_verified,
    CASE
      WHEN p.account_type = 'provider' THEN
        pp.is_visible = true AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
      ELSE
        true
    END AS is_available
  FROM public.profiles p
  LEFT JOIN public.provider_profiles pp ON pp.user_id = p.id
  WHERE p.public_code IS NOT NULL
    AND pg_catalog.char_length(pg_catalog.btrim(coalesce(p_public_code, ''))) >= 8
    AND lower(p.public_code) = lower(pg_catalog.btrim(coalesce(p_public_code, '')))
    AND (
      p.account_type = 'client'
      OR (
        p.account_type = 'provider'
        AND pp.user_id IS NOT NULL
        AND pp.is_visible = true
        AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
      )
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_public_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_public_profile(text) TO anon, authenticated;

COMMIT;
