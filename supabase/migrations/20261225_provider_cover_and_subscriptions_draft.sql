-- ============================================================================
-- SUNGA — BROUILLON DE MIGRATION LOCALE (NON EXÉCUTÉ SUR SUPABASE DISTANT)
-- ============================================================================
-- Objet :
--   1. Ajouter `cover_image_path` sur `public.provider_profiles` avec droit UPDATE ciblé.
--   2. Créer la table réelle `public.provider_subscriptions` (abonnements aux prestataires)
--      avec contrainte d'unicité, interdiction d'auto-abonnement, politiques RLS strictes
--      et fonction RPC sécurisée `get_provider_subscription_summary`.
--
-- IMPORTANT :
--   Ce fichier est un brouillon local idempotent préparé pour audit avant déploiement.
--   Ne pas supposer qu'il est déjà appliqué sur le projet distant `esmgbldyqkyqusyvdpdt`.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Bannière de couverture prestataire (`provider_profiles.cover_image_path`)
-- ----------------------------------------------------------------------------
ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS cover_image_path text;

-- Le durcissement 20261224 restreint `UPDATE` à une liste explicite de colonnes.
-- Autoriser explicitement `cover_image_path` pour le propriétaire authentifié.
GRANT UPDATE (cover_image_path) ON public.provider_profiles TO authenticated;

-- Vérification documentaire : le bucket privé `sunga-provider-media` autorise déjà
-- les chemins préfixés par `{auth.uid()}/...` (ex. `{auth.uid()}/cover/cover-....jpg`).
-- Lecture des bannières publiques de prestataires actifs via URL signée uniquement :
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "Provider cover public signed read" ON storage.objects;
    CREATE POLICY "Provider cover public signed read"
      ON storage.objects
      FOR SELECT
      TO anon, authenticated
      USING (
        bucket_id = 'sunga-provider-media'
        AND (storage.foldername(name))[2] = 'cover'
        AND EXISTS (
          SELECT 1
          FROM public.provider_profiles pp
          WHERE pp.user_id::text = (storage.foldername(name))[1]
            AND pp.cover_image_path = name
            AND pp.is_visible = true
            AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Table des abonnements réels (`public.provider_subscriptions`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.provider_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_subscriptions_unique_pair UNIQUE (subscriber_id, provider_id),
  CONSTRAINT provider_subscriptions_no_self_follow CHECK (subscriber_id <> provider_id)
);

CREATE INDEX IF NOT EXISTS idx_provider_subscriptions_provider
  ON public.provider_subscriptions (provider_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_provider_subscriptions_subscriber
  ON public.provider_subscriptions (subscriber_id);

ALTER TABLE public.provider_subscriptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.provider_subscriptions FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.provider_subscriptions TO authenticated;

-- Lecture limitée à l'abonné lui-même ou au prestataire suivi (jamais la liste brute en public)
DROP POLICY IF EXISTS "provider_subscriptions_select_own" ON public.provider_subscriptions;
CREATE POLICY "provider_subscriptions_select_own"
  ON public.provider_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = subscriber_id
    OR auth.uid() = provider_id
  );

-- Abonnement autorisé uniquement pour soi-même, vers un autre compte prestataire visible/actif
DROP POLICY IF EXISTS "provider_subscriptions_insert_own" ON public.provider_subscriptions;
CREATE POLICY "provider_subscriptions_insert_own"
  ON public.provider_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = subscriber_id
    AND subscriber_id <> provider_id
    AND EXISTS (
      SELECT 1
      FROM public.provider_profiles pp
      WHERE pp.user_id = provider_id
        AND pp.is_visible = true
        AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
    )
  );

-- Désabonnement autorisé uniquement par l'abonné lui-même
DROP POLICY IF EXISTS "provider_subscriptions_delete_own" ON public.provider_subscriptions;
CREATE POLICY "provider_subscriptions_delete_own"
  ON public.provider_subscriptions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = subscriber_id);

-- ----------------------------------------------------------------------------
-- 3. RPC publique agrégée pour compteur réel d'abonnés sans exposer les IDs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_provider_subscription_summary(
  p_provider_id uuid
)
RETURNS TABLE (
  follower_count bigint,
  is_following boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    (
      SELECT count(*)::bigint
      FROM public.provider_subscriptions ps
      WHERE ps.provider_id = p_provider_id
    ) AS follower_count,
    CASE
      WHEN auth.uid() IS NULL THEN false
      ELSE EXISTS (
        SELECT 1
        FROM public.provider_subscriptions ps
        WHERE ps.provider_id = p_provider_id
          AND ps.subscriber_id = auth.uid()
      )
    END AS is_following;
$$;

REVOKE ALL ON FUNCTION public.get_provider_subscription_summary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_provider_subscription_summary(uuid) TO anon, authenticated;

COMMIT;
