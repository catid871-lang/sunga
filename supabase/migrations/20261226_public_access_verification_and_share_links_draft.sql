-- ============================================================================
-- SUNGA — BROUILLON DE MIGRATION LOCALE (CORRIGÉ APRÈS AUDIT DU VRAI SUPABASE)
-- ============================================================================
-- Projet Supabase cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17)
-- Date : 2026-12-26
--
-- IMPORTANT :
--   Ce fichier est un brouillon local idempotent préparé pour audit humain.
--   IL N'A PAS ÉTÉ EXÉCUTÉ sur Supabase distant.
--   Vérifier les résultats des requêtes de contrôle en fin de commentaire
--   (colonnes exactes de `verification_requests`, triggers existants sur
--   `provider_profiles`/`provider_media`, et politiques `pg_policies` actives)
--   avant toute exécution distante.
--
-- CORRECTIONS APPLIQUÉES APRÈS AUDIT DU SCHÉMA DISTANT :
--   1. Profils (`public.provider_profiles`) : corrige la VRAIE fonction
--      `app_private.protect_provider_moderation_fields()` attachée au trigger
--      `protect_provider_moderation_fields` (ne touche plus à
--      `public.check_provider_profile_mutation()`).
--      - Nouveau prestataire : `account_status = 'active'`, `is_visible = true`,
--        `verification_badge_status = 'unverified'`.
--      - Blocage strict de l'auto-modification de `account_status` et de
--        `verification_badge_status`.
--      - Les comptes `suspended` ou `disabled` restent bloqués ; une décision
--        administrateur reste obligatoire pour lever une suspension.
--   2. Publications (`public.provider_media`) : corrige la VRAIE fonction
--      `app_private.protect_provider_media_moderation()` attachée au trigger
--      `protect_provider_media_moderation` qui forçait `'pending'`.
--      - Un prestataire actif (non suspendu, non désactivé) peut publier
--        immédiatement sans badge bleu (`moderation_status = 'approved'`,
--        `is_visible = true`).
--      - Un prestataire ne peut jamais réhabiliter un média `'rejected'` ou
--        `'hidden'`.
--      - L'administration conserve tout pouvoir de masquer/rejeter/supprimer.
--   3. Vérification (badge bleu volontaire) : AUCUNE table dupliquée créée.
--      `public.admin_review_provider_verification` s'adapte dynamiquement à
--      la table existante (`public.verification_requests` en priorité, sinon
--      `public.s1_verification_requests`) et ne suspend JAMAIS le compte en cas
--      de refus. Le bucket `s1-verification-docs` reste strictement privé.
--   4. Liens publics `/u/CODE_PUBLIC` : code aléatoire 128 bits
--      (`encode(extensions.gen_random_bytes(16), 'hex')`, 32 caractères hex).
--      `provider_id` est SUPPRIMÉ de `public.resolve_public_profile(text)`.
--      Aucun UUID interne, téléphone, e-mail, document d'identité ni coordonnée
--      privée n'est exposé. Accessible sans connexion (`anon`, `authenticated`).
--   5. QR existant intact : `public.get_my_qr_code()` et
--      `public.resolve_user_qr_code(uuid)` ne sont NI modifiés NI supprimés.
--      `/u/CODE_PUBLIC` et le QR existant pointent vers la même ligne de
--      `public.profiles`.
--   6. Politiques RLS auditées explicitement sur `public.provider_profiles`,
--      `public.provider_media` et les objets `sunga-provider-media` /
--      `s1-verification-docs` dans `storage.objects`, SANS purge dynamique
--      aveugle (préserve `sunga-chat-files`, `sunga-avatars`,
--      `sunga-editorial-media` et tous les autres buckets).
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS app_private;

-- ============================================================================
-- 1. PROFILS PRESTATAIRES — VRAI TRIGGER `protect_provider_moderation_fields`
-- ============================================================================
-- NOTE D'AUDIT :
--   Si l'ancien trigger `trg_check_provider_profile_mutation`
--   (`public.check_provider_profile_mutation()`) existe encore sur le distant,
--   il forçait `NEW.account_status := 'pending'` à l'INSERT dans
--   `20261213_security_and_rls_hardening.sql`. Vérifier avec :
--     SELECT tgname, pg_get_triggerdef(oid)
--     FROM pg_trigger
--     WHERE tgrelid = 'public.provider_profiles'::regclass AND NOT tgisinternal;
--   Ce script corrige la fonction réelle `app_private.protect_provider_moderation_fields()`
--   sans supprimer ni altérer `public.check_provider_profile_mutation()`.

CREATE OR REPLACE FUNCTION app_private.protect_provider_moderation_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_jwt_role text := lower(coalesce(auth.jwt() ->> 'role', ''));
  v_is_privileged boolean := (
    public.is_admin()
    OR v_jwt_role = 'service_role'
    OR (
      session_user IN ('postgres', 'supabase_admin')
      AND auth.uid() IS NULL
      AND v_jwt_role NOT IN ('anon', 'authenticated')
    )
  );
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_privileged THEN
      NEW.account_status := 'active';
      NEW.is_visible := true;
      NEW.verification_badge_status := 'unverified';
    ELSE
      NEW.account_status := COALESCE(NULLIF(btrim(NEW.account_status), ''), 'active');
      NEW.is_visible := COALESCE(NEW.is_visible, true);
      NEW.verification_badge_status := COALESCE(NULLIF(btrim(NEW.verification_badge_status), ''), 'unverified');
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Interdiction formelle de modifier l''identifiant du profil prestataire.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_privileged THEN
      -- Les comptes suspendus ou désactivés restent strictement bloqués jusqu'à
      -- décision administrative explicite.
      IF lower(coalesce(OLD.account_status, '')) IN ('suspended', 'disabled') THEN
        RAISE EXCEPTION 'Compte prestataire suspendu ou désactivé : une décision administrateur est requise.'
          USING ERRCODE = '42501';
      END IF;

      -- Interdiction d'auto-modifier le statut du compte (y compris lever une suspension).
      IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
        RAISE EXCEPTION 'Interdiction formelle de modifier account_status sans privilège administrateur.'
          USING ERRCODE = '42501';
      END IF;

      -- Interdiction de s'attribuer ou modifier le badge bleu.
      IF NEW.verification_badge_status IS DISTINCT FROM OLD.verification_badge_status THEN
        RAISE EXCEPTION 'Interdiction formelle de modifier verification_badge_status sans privilège administrateur.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app_private.protect_provider_moderation_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.protect_provider_moderation_fields() TO service_role;

DROP TRIGGER IF EXISTS protect_provider_moderation_fields ON public.provider_profiles;
CREATE TRIGGER protect_provider_moderation_fields
  BEFORE INSERT OR UPDATE ON public.provider_profiles
  FOR EACH ROW
  EXECUTE FUNCTION app_private.protect_provider_moderation_fields();

-- Valeurs par défaut cohérentes pour les nouveaux comptes prestataires.
ALTER TABLE public.provider_profiles
  ALTER COLUMN account_status SET DEFAULT 'active',
  ALTER COLUMN is_visible SET DEFAULT true,
  ALTER COLUMN verification_badge_status SET DEFAULT 'unverified';

-- Contrainte CHECK compatible avec 'active', 'approved', 'pending', 'suspended', 'disabled'.
-- DOIT être mise à jour AVANT le UPDATE 'pending' -> 'active' (sinon SQLSTATE 23514).
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_class t ON t.oid = c.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'provider_profiles'
      AND c.contype = 'c'
      AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%account_status%'
  LOOP
    EXECUTE pg_catalog.format('ALTER TABLE public.provider_profiles DROP CONSTRAINT IF EXISTS %I;', v_con.conname);
  END LOOP;

  ALTER TABLE public.provider_profiles
    ADD CONSTRAINT provider_profiles_account_status_check
    CHECK (account_status IN ('active', 'approved', 'pending', 'suspended', 'disabled'));
END $$;

-- Activer uniquement les comptes bloqués par l'ancien statut 'pending'.
-- Ne touche JAMAIS aux comptes 'suspended', 'disabled' ni à `verification_badge_status`.
UPDATE public.provider_profiles
SET account_status = 'active',
    is_visible = true,
    updated_at = pg_catalog.now()
WHERE lower(coalesce(account_status, '')) = 'pending';

-- Politiques RLS explicites sur `public.provider_profiles`
-- (aucune ancienne politique permissive ne subsiste pour se combiner en OR).
ALTER TABLE public.provider_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view visible provider profiles" ON public.provider_profiles;
DROP POLICY IF EXISTS "Public can view active and visible provider profiles" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers view their own profile always" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can insert their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own provider profile" ON public.provider_profiles;
DROP POLICY IF EXISTS "Providers can update their own profile fields" ON public.provider_profiles;
DROP POLICY IF EXISTS "Allow anon select" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_public_read" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_authenticated_read" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_owner_insert" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_owner_update" ON public.provider_profiles;
DROP POLICY IF EXISTS "provider_profiles_admin_update" ON public.provider_profiles;

-- Lecture publique (`anon`) SANS appel à `public.is_admin()`.
CREATE POLICY "provider_profiles_public_read"
  ON public.provider_profiles
  FOR SELECT
  TO anon
  USING (
    lower(coalesce(account_status, '')) IN ('active', 'approved')
    AND is_visible = true
    AND app_private.is_provider_account(user_id)
  );

-- Lecture authentifiée : profils actifs & visibles, propriétaire ou admin.
CREATE POLICY "provider_profiles_authenticated_read"
  ON public.provider_profiles
  FOR SELECT
  TO authenticated
  USING (
    (
      lower(coalesce(account_status, '')) IN ('active', 'approved')
      AND is_visible = true
      AND app_private.is_provider_account(user_id)
    )
    OR auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY "provider_profiles_owner_insert"
  ON public.provider_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND app_private.is_provider_account(auth.uid())
  );

-- Un compte suspendu ou désactivé ne peut pas modifier son profil.
CREATE POLICY "provider_profiles_owner_update"
  ON public.provider_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND app_private.is_provider_account(auth.uid())
    AND lower(coalesce(account_status, '')) NOT IN ('suspended', 'disabled')
  )
  WITH CHECK (
    auth.uid() = user_id
    AND app_private.is_provider_account(auth.uid())
    AND lower(coalesce(account_status, '')) NOT IN ('suspended', 'disabled')
  );

-- L'administration garde le pouvoir de suspendre, réactiver ou gérer le badge bleu.
CREATE POLICY "provider_profiles_admin_update"
  ON public.provider_profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 2. PUBLICATIONS — VRAI TRIGGER `protect_provider_media_moderation`
-- ============================================================================
-- Corrige la fonction réellement attachée au trigger distant qui forçait
-- `moderation_status := 'pending'`.
-- NOTE D'AUDIT :
--   Vérifier également les autres triggers éventuels sur `public.provider_media` :
--     SELECT tgname, pg_get_triggerdef(oid)
--     FROM pg_trigger
--     WHERE tgrelid = 'public.provider_media'::regclass AND NOT tgisinternal;

CREATE OR REPLACE FUNCTION app_private.protect_provider_media_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_jwt_role text := lower(coalesce(auth.jwt() ->> 'role', ''));
  v_is_privileged boolean := (
    public.is_admin()
    OR v_jwt_role = 'service_role'
    OR (
      session_user IN ('postgres', 'supabase_admin')
      AND auth.uid() IS NULL
      AND v_jwt_role NOT IN ('anon', 'authenticated')
    )
  );
  v_account_status text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_privileged THEN
      IF auth.uid() IS NULL OR NEW.provider_id IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Interdiction de publier un média pour un autre compte prestataire.'
          USING ERRCODE = '42501';
      END IF;

      IF NOT app_private.is_provider_account(auth.uid()) THEN
        RAISE EXCEPTION 'Seul un compte prestataire peut publier un média.'
          USING ERRCODE = '42501';
      END IF;

      SELECT lower(coalesce(pp.account_status, ''))
      INTO v_account_status
      FROM public.provider_profiles pp
      WHERE pp.user_id = auth.uid();

      IF v_account_status IS NULL OR v_account_status IN ('suspended', 'disabled') THEN
        RAISE EXCEPTION 'Publication refusée : profil prestataire inexistant, suspendu ou désactivé.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.object_path IS NULL OR NEW.object_path NOT LIKE auth.uid()::text || '/%' THEN
        RAISE EXCEPTION 'Le média doit résider dans le dossier personnel ({auth.uid()}/*).'
          USING ERRCODE = '42501';
      END IF;

      -- Publication immédiatement visible pour un prestataire actif, sans badge bleu.
      NEW.moderation_status := 'approved';
      NEW.is_visible := COALESCE(NEW.is_visible, true);
    ELSE
      NEW.moderation_status := COALESCE(NULLIF(lower(btrim(NEW.moderation_status)), ''), 'approved');
      NEW.is_visible := COALESCE(NEW.is_visible, true);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.provider_id IS DISTINCT FROM OLD.provider_id THEN
      RAISE EXCEPTION 'Interdiction de transférer un média vers un autre prestataire.'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_privileged THEN
      IF auth.uid() IS NULL OR OLD.provider_id IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Interdiction de modifier le média d''un autre prestataire.'
          USING ERRCODE = '42501';
      END IF;

      SELECT lower(coalesce(pp.account_status, ''))
      INTO v_account_status
      FROM public.provider_profiles pp
      WHERE pp.user_id = auth.uid();

      IF v_account_status IS NULL OR v_account_status IN ('suspended', 'disabled') THEN
        RAISE EXCEPTION 'Modification refusée : compte prestataire suspendu ou désactivé.'
          USING ERRCODE = '42501';
      END IF;

      -- Un prestataire ne peut jamais réhabiliter un média rejeté ou masqué par la modération.
      IF lower(coalesce(OLD.moderation_status, '')) IN ('rejected', 'hidden') THEN
        RAISE EXCEPTION 'Ce média a été rejeté ou masqué par la modération et ne peut pas être réhabilité.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
        RAISE EXCEPTION 'Interdiction de modifier moderation_status sans privilège administrateur.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.object_path IS DISTINCT FROM OLD.object_path THEN
        RAISE EXCEPTION 'Interdiction de remplacer object_path sans privilège administrateur.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app_private.protect_provider_media_moderation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.protect_provider_media_moderation() TO service_role;

DROP TRIGGER IF EXISTS protect_provider_media_moderation ON public.provider_media;
CREATE TRIGGER protect_provider_media_moderation
  BEFORE INSERT OR UPDATE ON public.provider_media
  FOR EACH ROW
  EXECUTE FUNCTION app_private.protect_provider_media_moderation();

-- Grants par colonne et valeurs par défaut cohérentes si `object_path` existe.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'provider_media'
      AND column_name = 'object_path'
  ) THEN
    ALTER TABLE public.provider_media
      ALTER COLUMN moderation_status SET DEFAULT 'approved',
      ALTER COLUMN is_visible SET DEFAULT true;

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
    -- Les colonnes `moderation_status` et `object_path` restent réservées à service_role/admin.
    GRANT UPDATE (caption, sort_order, is_visible) ON public.provider_media TO authenticated;
    GRANT DELETE ON public.provider_media TO authenticated;
  END IF;
END $$;

-- Politiques RLS explicites sur `public.provider_media` (suppression de toutes les anciennes connues).
ALTER TABLE public.provider_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view approved provider media" ON public.provider_media;
DROP POLICY IF EXISTS "Public can view approved provider media" ON public.provider_media;
DROP POLICY IF EXISTS "Authenticated can view approved provider media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can view their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can insert their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can update their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can delete their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers can manage their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Providers manage their own media" ON public.provider_media;
DROP POLICY IF EXISTS "Admins can manage provider media" ON public.provider_media;
DROP POLICY IF EXISTS "provider_media_public_read" ON public.provider_media;
DROP POLICY IF EXISTS "provider_media_owner_select" ON public.provider_media;
DROP POLICY IF EXISTS "provider_media_owner_insert" ON public.provider_media;
DROP POLICY IF EXISTS "provider_media_owner_update" ON public.provider_media;
DROP POLICY IF EXISTS "provider_media_owner_delete" ON public.provider_media;

-- Lecture publique (`anon` et `authenticated`) strictement limitée aux médias
-- publiés, visibles, d'un prestataire actif/approuvé et visible.
CREATE POLICY "Anyone can view approved provider media"
  ON public.provider_media
  FOR SELECT
  TO anon, authenticated
  USING (
    is_visible = true
    AND lower(coalesce(moderation_status, '')) IN ('approved', 'published')
    AND EXISTS (
      SELECT 1
      FROM public.provider_profiles pp
      WHERE pp.user_id = provider_id
        AND pp.is_visible = true
        AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
    )
  );

-- Lecture propriétaire ou admin (sans appel à `is_admin()` pour `anon`).
CREATE POLICY "Providers can view their own media"
  ON public.provider_media
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = provider_id
    OR public.is_admin()
  );

-- Insertion autorisée pour tout prestataire actif (non suspendu, non désactivé),
-- sans exiger de badge bleu. Le trigger force `moderation_status := 'approved'`.
CREATE POLICY "Providers can insert their own media"
  ON public.provider_media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = provider_id
    AND lower(coalesce(moderation_status, 'approved')) IN ('approved', 'pending')
    AND object_path LIKE auth.uid()::text || '/%'
    AND app_private.is_provider_account(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.provider_profiles pp
      WHERE pp.user_id = auth.uid()
        AND lower(coalesce(pp.account_status, '')) NOT IN ('suspended', 'disabled')
    )
  );

-- Mise à jour propriétaire (interdit sur médias rejetés/masqués ou compte suspendu).
CREATE POLICY "Providers can update their own media"
  ON public.provider_media
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = provider_id
    AND app_private.is_provider_account(auth.uid())
    AND lower(coalesce(moderation_status, '')) NOT IN ('rejected', 'hidden')
    AND EXISTS (
      SELECT 1
      FROM public.provider_profiles pp
      WHERE pp.user_id = auth.uid()
        AND lower(coalesce(pp.account_status, '')) NOT IN ('suspended', 'disabled')
    )
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND object_path LIKE auth.uid()::text || '/%'
    AND lower(coalesce(moderation_status, '')) NOT IN ('rejected', 'hidden')
  );

-- Suppression par le propriétaire ou par un administrateur.
CREATE POLICY "Providers can delete their own media"
  ON public.provider_media
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = provider_id
    OR public.is_admin()
  );

-- L'administration garde tout pouvoir de gestion (modérer, masquer, supprimer).
CREATE POLICY "Admins can manage provider media"
  ON public.provider_media
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. BADGE BLEU VÉRIFIÉ — TABLE EXISTANTE & DOCUMENTS STRICTEMENT PRIVÉS
-- ============================================================================
-- AUCUNE nouvelle table de vérification n'est créée afin d'éviter un doublon.
-- À VÉRIFIER SUR SUPABASE DISTANT avant exécution :
--   SELECT table_name, column_name, data_type
--   FROM information_schema.columns
--   WHERE table_schema = 'public'
--     AND table_name IN ('verification_requests', 's1_verification_requests')
--   ORDER BY table_name, ordinal_position;
--
-- Le bucket `s1-verification-docs` reste strictement PRIVÉ (`public = false`).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  's1-verification-docs',
  's1-verification-docs',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "s1_verif_docs_owner_insert" ON storage.objects;
    CREATE POLICY "s1_verif_docs_owner_insert"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 's1-verification-docs'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND app_private.is_provider_account(auth.uid())
      );

    DROP POLICY IF EXISTS "s1_verif_docs_owner_or_admin_select" ON storage.objects;
    CREATE POLICY "s1_verif_docs_owner_or_admin_select"
      ON storage.objects
      FOR SELECT
      TO authenticated
      USING (
        bucket_id = 's1-verification-docs'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
        )
      );

    DROP POLICY IF EXISTS "s1_verif_docs_owner_delete" ON storage.objects;
    CREATE POLICY "s1_verif_docs_owner_delete"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 's1-verification-docs'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
        )
      );
  END IF;
END $$;

-- RPC administrateur pour approuver ou refuser une demande de badge bleu.
-- S'adapte à la table réelle (`public.verification_requests` en priorité,
-- sinon `public.s1_verification_requests`) et détecte les noms de colonnes
-- réels (`provider_id` vs `user_id`, `admin_comment` vs `review_note` vs
-- `rejection_reason`, `reviewed_at` vs `updated_at`) sans créer de doublon.
-- RÈGLE MÉTIER STRICTE : un refus maintient/retire le badge à `'unverified'`
-- et NE MODIFIE JAMAIS `account_status` ni `is_visible`.
CREATE OR REPLACE FUNCTION public.admin_review_provider_verification(
  p_request_id uuid,
  p_decision text,
  p_admin_comment text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_clean_comment text := nullif(btrim(coalesce(p_admin_comment, '')), '');
  v_table_name text;
  v_owner_col text;
  v_comment_col text;
  v_reviewed_col text;
  v_set_clauses text[];
  v_sql text;
  v_provider_id uuid;
  v_new_badge text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis.' USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant de demande manquant.' USING ERRCODE = '22023';
  END IF;

  IF v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Décision invalide (attendu : approved ou rejected).' USING ERRCODE = '22023';
  END IF;

  -- Priorité à la vraie table distante `public.verification_requests`.
  IF pg_catalog.to_regclass('public.verification_requests') IS NOT NULL THEN
    v_table_name := 'verification_requests';
  ELSIF pg_catalog.to_regclass('public.s1_verification_requests') IS NOT NULL THEN
    v_table_name := 's1_verification_requests';
  ELSE
    RAISE EXCEPTION 'Aucune table de vérification trouvée (attendu : public.verification_requests ou public.s1_verification_requests).'
      USING ERRCODE = '42P01';
  END IF;

  -- Vérification explicite des colonnes requises (`id`, `status`, propriétaire).
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = v_table_name AND column_name = 'id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = v_table_name AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'La table public.% doit contenir les colonnes id et status.', v_table_name
      USING ERRCODE = '42703';
  END IF;

  SELECT c.column_name
  INTO v_owner_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = v_table_name
    AND c.column_name IN ('provider_id', 'user_id')
  ORDER BY CASE c.column_name WHEN 'provider_id' THEN 1 ELSE 2 END
  LIMIT 1;

  IF v_owner_col IS NULL THEN
    RAISE EXCEPTION 'Colonne propriétaire introuvable dans public.% (attendu : provider_id ou user_id).', v_table_name
      USING ERRCODE = '42703';
  END IF;

  SELECT c.column_name
  INTO v_comment_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = v_table_name
    AND c.column_name IN ('admin_comment', 'review_note', 'rejection_reason')
  ORDER BY CASE c.column_name
    WHEN 'admin_comment' THEN 1
    WHEN 'review_note' THEN 2
    ELSE 3
  END
  LIMIT 1;

  SELECT c.column_name
  INTO v_reviewed_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = v_table_name
    AND c.column_name IN ('reviewed_at', 'updated_at')
  ORDER BY CASE c.column_name WHEN 'reviewed_at' THEN 1 ELSE 2 END
  LIMIT 1;

  v_set_clauses := ARRAY['status = $1'];
  IF v_comment_col IS NOT NULL THEN
    v_set_clauses := v_set_clauses || pg_catalog.format('%I = $2', v_comment_col);
  END IF;
  IF v_reviewed_col IS NOT NULL THEN
    v_set_clauses := v_set_clauses || pg_catalog.format('%I = pg_catalog.now()', v_reviewed_col);
  END IF;

  v_sql := pg_catalog.format(
    'UPDATE public.%I SET %s WHERE id = $3 RETURNING %I',
    v_table_name,
    pg_catalog.array_to_string(v_set_clauses, ', '),
    v_owner_col
  );

  EXECUTE v_sql
    INTO v_provider_id
    USING v_decision, v_clean_comment, p_request_id;

  IF v_provider_id IS NULL THEN
    RAISE EXCEPTION 'Demande de vérification introuvable.' USING ERRCODE = 'P0002';
  END IF;

  v_new_badge := CASE WHEN v_decision = 'approved' THEN 'verified' ELSE 'unverified' END;

  -- Ne touche volontairement PAS à `account_status` ni à `is_visible`.
  UPDATE public.provider_profiles
  SET verification_badge_status = v_new_badge,
      updated_at = pg_catalog.now()
  WHERE user_id = v_provider_id;

  RETURN pg_catalog.jsonb_build_object(
    'request_id', p_request_id,
    'provider_id', v_provider_id,
    'table_used', v_table_name,
    'decision', v_decision,
    'verification_badge_status', v_new_badge
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_provider_verification(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_provider_verification(uuid, text, text) TO authenticated;

-- ============================================================================
-- 4. STORAGE `sunga-provider-media` (PRIVÉ, POLITIQUES CIBLÉES UNIQUEMENT)
-- ============================================================================
-- IMPORTANT : aucune purge dynamique sur `storage.objects`.
-- Les politiques des buckets `sunga-chat-files`, `sunga-avatars`,
-- `sunga-editorial-media` et autres buckets ne sont JAMAIS touchées.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    UPDATE storage.buckets
    SET public = false
    WHERE id = 'sunga-provider-media';

    DROP POLICY IF EXISTS "Public provider media read" ON storage.objects;
    DROP POLICY IF EXISTS "Anyone can view provider media" ON storage.objects;
    DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
    DROP POLICY IF EXISTS "Provider published media public signed read" ON storage.objects;
    DROP POLICY IF EXISTS "Provider published media anon signed read" ON storage.objects;
    DROP POLICY IF EXISTS "Provider published media auth read" ON storage.objects;
    DROP POLICY IF EXISTS "Provider media owner read" ON storage.objects;
    DROP POLICY IF EXISTS "Provider media upload" ON storage.objects;
    DROP POLICY IF EXISTS "Provider media update" ON storage.objects;
    DROP POLICY IF EXISTS "Provider media delete" ON storage.objects;

    -- Lecture `anon` strictement limitée aux objets réellement publiés et visibles
    -- d'un prestataire actif/approuvé (SANS appel à `public.is_admin()`).
    CREATE POLICY "Provider published media anon signed read"
      ON storage.objects
      FOR SELECT
      TO anon
      USING (
        bucket_id = 'sunga-provider-media'
        AND EXISTS (
          SELECT 1
          FROM public.provider_media pm
          JOIN public.provider_profiles pp ON pp.user_id = pm.provider_id
          WHERE pm.object_path = name
            AND pm.is_visible = true
            AND lower(coalesce(pm.moderation_status, '')) IN ('approved', 'published')
            AND pp.is_visible = true
            AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
        )
      );

    -- Lecture `authenticated` : propriétaire, admin, ou média réellement publié.
    CREATE POLICY "Provider published media auth read"
      ON storage.objects
      FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'sunga-provider-media'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
          OR EXISTS (
            SELECT 1
            FROM public.provider_media pm
            JOIN public.provider_profiles pp ON pp.user_id = pm.provider_id
            WHERE pm.object_path = name
              AND pm.is_visible = true
              AND lower(coalesce(pm.moderation_status, '')) IN ('approved', 'published')
              AND pp.is_visible = true
              AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
          )
        )
      );

    -- Upload autorisé uniquement aux prestataires non suspendus dans leur propre dossier.
    CREATE POLICY "Provider media upload"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'sunga-provider-media'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND app_private.is_provider_account(auth.uid())
        AND EXISTS (
          SELECT 1
          FROM public.provider_profiles pp
          WHERE pp.user_id = auth.uid()
            AND lower(coalesce(pp.account_status, '')) NOT IN ('suspended', 'disabled')
        )
      );

    -- Mise à jour limitée au propriétaire actif ou à l'administrateur.
    CREATE POLICY "Provider media update"
      ON storage.objects
      FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'sunga-provider-media'
        AND (
          public.is_admin()
          OR (
            (storage.foldername(name))[1] = auth.uid()::text
            AND app_private.is_provider_account(auth.uid())
            AND EXISTS (
              SELECT 1
              FROM public.provider_profiles pp
              WHERE pp.user_id = auth.uid()
                AND lower(coalesce(pp.account_status, '')) NOT IN ('suspended', 'disabled')
            )
          )
        )
      )
      WITH CHECK (
        bucket_id = 'sunga-provider-media'
        AND (
          public.is_admin()
          OR (
            (storage.foldername(name))[1] = auth.uid()::text
            AND app_private.is_provider_account(auth.uid())
          )
        )
      );

    -- Suppression limitée au propriétaire ou à l'administrateur.
    CREATE POLICY "Provider media delete"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'sunga-provider-media'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_admin()
        )
      );
  END IF;
END $$;

-- ============================================================================
-- 5. LIENS PUBLICS `/u/CODE_PUBLIC` (128 BITS, SANS `provider_id`) & QR INTACT
-- ============================================================================
-- `public.get_my_qr_code()` et `public.resolve_user_qr_code(uuid)` ne sont
-- NI modifiés NI supprimés afin de préserver tous les QR déjà distribués.
-- `/u/CODE_PUBLIC` et le QR existant pointent vers la même ligne `public.profiles`.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS public_code text;

-- Backfill unique : 16 octets aléatoires = 128 bits d'entropie (32 caractères hex).
-- Aucun lien avec `auth.uid()`, l'e-mail ou le téléphone.
UPDATE public.profiles
SET public_code = pg_catalog.encode(extensions.gen_random_bytes(16), 'hex')
WHERE public_code IS NULL OR btrim(public_code) = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_public_code_unique
  ON public.profiles (lower(public_code))
  WHERE public_code IS NOT NULL;

CREATE OR REPLACE FUNCTION app_private.ensure_profile_public_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_jwt_role text := lower(coalesce(auth.jwt() ->> 'role', ''));
  v_is_privileged boolean := (
    public.is_admin()
    OR v_jwt_role = 'service_role'
    OR (
      session_user IN ('postgres', 'supabase_admin')
      AND auth.uid() IS NULL
      AND v_jwt_role NOT IN ('anon', 'authenticated')
    )
  );
BEGIN
  IF NEW.public_code IS NULL OR btrim(NEW.public_code) = '' THEN
    NEW.public_code := pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');
  ELSIF TG_OP = 'UPDATE' AND NEW.public_code IS DISTINCT FROM OLD.public_code THEN
    IF NOT v_is_privileged THEN
      NEW.public_code := OLD.public_code;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app_private.ensure_profile_public_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app_private.ensure_profile_public_code() TO service_role;

DROP TRIGGER IF EXISTS trg_profiles_ensure_public_code ON public.profiles;
CREATE TRIGGER trg_profiles_ensure_public_code
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION app_private.ensure_profile_public_code();

-- Retourne le code public 128 bits ET le QR code existant (sans recréer le système QR).
CREATE OR REPLACE FUNCTION public.get_my_public_share_identity()
RETURNS TABLE (
  public_code text,
  qr_code uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_public_code text;
  v_qr_code uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.' USING ERRCODE = '42501';
  END IF;

  SELECT p.public_code
  INTO v_public_code
  FROM public.profiles p
  WHERE p.id = v_uid;

  IF v_public_code IS NULL OR btrim(v_public_code) = '' THEN
    UPDATE public.profiles
    SET public_code = pg_catalog.encode(extensions.gen_random_bytes(16), 'hex')
    WHERE id = v_uid
    RETURNING public.profiles.public_code INTO v_public_code;
  END IF;

  -- Réutilise la RPC QR existante sans créer de second système QR.
  IF pg_catalog.to_regprocedure('public.get_my_qr_code()') IS NOT NULL THEN
    SELECT public.get_my_qr_code() INTO v_qr_code;
  END IF;

  RETURN QUERY SELECT v_public_code, v_qr_code;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_public_share_identity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_public_share_identity() TO authenticated;

-- Résolution publique anonyme ou connectée via `/u/CODE_PUBLIC`.
-- DROP préalable nécessaire car la signature RETURNS TABLE change (retrait de `provider_id`).
-- Ne retourne JAMAIS : `provider_id`, `auth.uid()`, `user_id`, `email`,
-- `phone_e164`, coordonnées privées ni documents d'identité.
-- Retourne 0 ligne si le code est invalide ou si le compte prestataire est suspendu/désactivé.
DROP FUNCTION IF EXISTS public.resolve_public_profile(text);
CREATE FUNCTION public.resolve_public_profile(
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
    COALESCE(NULLIF(btrim(pp.display_name), ''), btrim(concat_ws(' ', p.first_name, p.last_name))) AS display_name,
    COALESCE(NULLIF(btrim(pp.commune), ''), p.commune) AS commune,
    CASE WHEN p.account_type = 'provider' THEN COALESCE(NULLIF(btrim(pp.neighborhood), ''), p.neighborhood) ELSE NULL END AS neighborhood,
    CASE WHEN p.account_type = 'provider' THEN pp.bio ELSE NULL END AS bio,
    CASE WHEN p.account_type = 'provider' THEN pp.avatar_path ELSE NULL END AS avatar_path,
    CASE WHEN p.account_type = 'provider' THEN pp.years_experience ELSE NULL END AS years_experience,
    CASE WHEN p.account_type = 'provider' THEN pp.min_price ELSE NULL END AS min_price,
    CASE WHEN p.account_type = 'provider' THEN pp.max_price ELSE NULL END AS max_price,
    CASE WHEN p.account_type = 'provider' THEN COALESCE(pp.currency, 'CDF') ELSE NULL END AS currency,
    CASE
      WHEN p.account_type = 'provider'
        THEN lower(coalesce(pp.verification_badge_status, '')) = 'verified'
      ELSE false
    END AS is_verified,
    CASE
      WHEN p.account_type = 'provider'
        THEN pp.is_visible = true AND lower(coalesce(pp.account_status, '')) IN ('active', 'approved')
      ELSE true
    END AS is_available
  FROM public.profiles p
  LEFT JOIN public.provider_profiles pp ON pp.user_id = p.id
  WHERE p.public_code IS NOT NULL
    AND char_length(btrim(coalesce(p_public_code, ''))) >= 8
    AND lower(p.public_code) = lower(btrim(coalesce(p_public_code, '')))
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

-- ============================================================================
-- CHECKLIST D'AUDIT DISTANT (LECTURE SEULE — À EXÉCUTER AVANT DÉPLOIEMENT)
-- ============================================================================
-- 1. Triggers réellement attachés :
--      SELECT tgrelid::regclass, tgname, pg_get_triggerdef(oid)
--      FROM pg_trigger
--      WHERE tgrelid IN ('public.provider_profiles'::regclass, 'public.provider_media'::regclass)
--        AND NOT tgisinternal;
-- 2. Politiques RLS actives (vérifier qu'aucune politique permissive OR résiduelle ne subsiste) :
--      SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
--      FROM pg_policies
--      WHERE (schemaname = 'public' AND tablename IN ('provider_profiles', 'provider_media'))
--         OR (schemaname = 'storage' AND tablename = 'objects');
-- 3. Colonnes réelles de la table de vérification :
--      SELECT table_name, column_name, data_type
--      FROM information_schema.columns
--      WHERE table_schema = 'public'
--        AND table_name IN ('verification_requests', 's1_verification_requests')
--      ORDER BY table_name, ordinal_position;
-- 4. Anciens codes publics éventuels < 32 caractères (si un test antérieur a existé) :
--      SELECT count(*) FROM public.profiles WHERE char_length(btrim(coalesce(public_code, ''))) < 32;
