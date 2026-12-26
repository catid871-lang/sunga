-- ============================================================================
-- SUNGA — CORRECTIF LOCAL (DRAFT) : DROITS D'INSERTION / LECTURE SUR provider_media
-- Cause racine identifiée :
--   1. Dans 20261213_security_and_rls_hardening.sql (l. 1114), le GRANT INSERT
--      ne couvrait que (provider_id, media_type, media_url, title, caption) au
--      lieu des colonnes réelles (provider_id, media_type, object_path, caption,
--      sort_order, is_visible, moderation_status). Toute insertion échouait
--      donc avec SQLSTATE 42501 ("permission denied for table provider_media").
--   2. Le retour `.insert(...).select(...)` déclenche également la policy SELECT :
--      le propriétaire doit toujours pouvoir lire ses propres lignes `pending`.
-- Sécurité strictement préservée :
--   - auth.uid() = provider_id obligatoire
--   - profiles.account_type = 'provider' obligatoire
--   - moderation_status forcé à 'pending' à l'insertion (jamais auto-approuvé)
--   - object_path obligatoirement sous '{auth.uid()}/...'
--   - Aucune écriture pour anon ou pour un compte client.
-- IMPORTANT : Brouillon local uniquement. À vérifier/exécuter dans Supabase
-- après audit des colonnes réelles de public.provider_media.
-- ============================================================================

-- 1. Grants par colonne strictement limités aux opérations légitimes du prestataire
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'provider_media'
      AND column_name = 'object_path'
  ) THEN
    REVOKE ALL ON public.provider_media FROM PUBLIC, anon, authenticated;
    GRANT ALL ON public.provider_media TO service_role;
    GRANT SELECT ON public.provider_media TO anon, authenticated;
    GRANT INSERT (
      provider_id,
      media_type,
      object_path,
      caption,
      sort_order,
      is_visible,
      moderation_status
    ) ON public.provider_media TO authenticated;
    GRANT UPDATE (caption, sort_order, is_visible) ON public.provider_media TO authenticated;
    GRANT DELETE ON public.provider_media TO authenticated;
  END IF;
END;
$$;

-- 2. Politiques RLS owner-scoped strictes (sans assouplir la modération)
ALTER TABLE public.provider_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view approved provider media" ON public.provider_media;
CREATE POLICY "Anyone can view approved provider media"
  ON public.provider_media
  FOR SELECT
  TO anon, authenticated
  USING (
    moderation_status = 'approved'
    AND is_visible = true
  );

DROP POLICY IF EXISTS "Providers can view their own media" ON public.provider_media;
CREATE POLICY "Providers can view their own media"
  ON public.provider_media
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = provider_id
    OR public.is_moderator()
  );

DROP POLICY IF EXISTS "Providers can insert their own media" ON public.provider_media;
CREATE POLICY "Providers can insert their own media"
  ON public.provider_media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = provider_id
    AND moderation_status = 'pending'
    AND object_path LIKE auth.uid()::text || '/%'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.account_type = 'provider'
    )
    AND EXISTS (
      SELECT 1
      FROM public.provider_profiles pp
      WHERE pp.user_id = auth.uid()
        AND COALESCE(pp.account_status, 'active') <> 'suspended'
    )
  );

DROP POLICY IF EXISTS "Providers can update their own media" ON public.provider_media;
CREATE POLICY "Providers can update their own media"
  ON public.provider_media
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = provider_id)
  WITH CHECK (
    auth.uid() = provider_id
    AND object_path LIKE auth.uid()::text || '/%'
    AND moderation_status <> 'approved'
  );

DROP POLICY IF EXISTS "Providers can delete their own media" ON public.provider_media;
CREATE POLICY "Providers can delete their own media"
  ON public.provider_media
  FOR DELETE
  TO authenticated
  USING (auth.uid() = provider_id);
