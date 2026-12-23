-- ============================================================================
-- SUNGA — PHASE 2.3.1 : PACK D'AUDIT EN LECTURE SEULE & BROUILLON CORRECTIF LOCAL
-- Projet Supabase cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17.12)
-- Date : 2026-12-23
--
-- RÈGLE ABSOLUE :
-- - Aucune modification distante n'a été exécutée par ce fichier.
-- - La section 1 contient UNIQUEMENT des requêtes SELECT (lecture seule).
-- - La section 2 contient des modèles SQL correctifs commentés (/* ... */),
--   à NE PAS exécuter aveuglément : adaptez-les uniquement après avoir
--   collecté et vérifié les résultats réels de la section 1 sur la base distante.
-- ============================================================================


-- ============================================================================
-- SECTION 1 : REQUÊTES D'AUDIT EN LECTURE SEULE (À EXÉCUTER DANS SQL EDITOR)
-- ============================================================================

-- 1.1 Audit des RPC : SECURITY DEFINER, search_path, définition complète et droits EXECUTE
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_catalog.pg_get_userbyid(p.proowner) AS owner_role,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config,
  p.proacl AS acl_raw,
  pg_catalog.has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_execute,
  pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  pg_catalog.pg_get_functiondef(p.oid) AS sql_definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname = 'public' AND p.proname IN ('create_direct_conversation', 'is_conversation_member'))
   OR (n.nspname = 'app_private' AND p.proname = 'is_conversation_member')
ORDER BY n.nspname, p.proname;

-- 1.2 Audit RLS, FORCE RLS, REPLICA IDENTITY et triggers sur les 4 tables messagerie
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  CASE c.relreplident
    WHEN 'd' THEN 'DEFAULT (PK uniquement dans OLD)'
    WHEN 'f' THEN 'FULL (toutes colonnes dans OLD)'
    WHEN 'i' THEN 'INDEX'
    WHEN 'n' THEN 'NOTHING'
  END AS replica_identity
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('conversations', 'conversation_members', 'messages', 'message_attachments')
ORDER BY c.relname;

-- 1.3 Audit détaillé de toutes les politiques RLS sur les 4 tables messagerie
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expr,
  with_check AS with_check_expr
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('conversations', 'conversation_members', 'messages', 'message_attachments')
ORDER BY tablename, cmd, policyname;

-- 1.4 Audit des privilèges SQL (table et colonnes) accordés à PUBLIC, anon, authenticated
SELECT
  grantee,
  table_schema,
  table_name,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('conversations', 'conversation_members', 'messages', 'message_attachments')
ORDER BY table_name, grantee, privilege_type;

SELECT
  grantee,
  table_schema,
  table_name,
  column_name,
  privilege_type
FROM information_schema.role_column_grants
WHERE table_schema = 'public'
  AND table_name IN ('conversations', 'conversation_members', 'messages', 'message_attachments')
ORDER BY table_name, grantee, column_name, privilege_type;

-- 1.5 Audit du bucket Storage privé `sunga-chat-files` et de toutes les politiques `storage.objects`
SELECT
  id,
  name,
  public AS is_public,
  file_size_limit,
  allowed_mime_types,
  created_at,
  updated_at
FROM storage.buckets
WHERE id = 'sunga-chat-files';

SELECT
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expr,
  with_check AS with_check_expr
FROM pg_catalog.pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
ORDER BY policyname;

-- 1.6 Audit de la publication Realtime `supabase_realtime`
SELECT
  p.pubname,
  p.puballtables,
  p.pubinsert,
  p.pubupdate,
  p.pubdelete,
  p.pubtruncate
FROM pg_catalog.pg_publication p
WHERE p.pubname = 'supabase_realtime';

SELECT
  pt.schemaname,
  pt.tablename
FROM pg_catalog.pg_publication_tables pt
WHERE pt.pubname = 'supabase_realtime'
  AND pt.schemaname = 'public'
ORDER BY pt.tablename;

-- 1.7 Audit des vues et politiques sur les profils (interlocuteurs client/prestataire)
SELECT
  schemaname,
  viewname,
  viewowner,
  definition
FROM pg_catalog.pg_views
WHERE schemaname = 'public'
  AND viewname IN ('public_profiles', 'mission_participant_profiles', 'conversation_participant_profiles')
ORDER BY viewname;

SELECT
  tablename,
  policyname,
  roles,
  cmd,
  qual AS using_expr,
  with_check AS with_check_expr
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('profiles', 'provider_profiles')
ORDER BY tablename, policyname;


-- ============================================================================
-- SECTION 2 : MODÈLES SQL CORRECTIFS LOCAUX (NON EXÉCUTÉS — COMMENTÉS)
-- À décommenter et adapter UNIQUEMENT après inspection des preuves de Section 1.
-- ============================================================================

/*
-- ----------------------------------------------------------------------------
-- 2.1 Durcissement des fonctions d'appartenance (anti-récursion RLS)
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS app_private;

CREATE OR REPLACE FUNCTION app_private.is_conversation_member(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR p_conversation_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.conversation_members cm
      WHERE cm.conversation_id = p_conversation_id
        AND cm.user_id = auth.uid()
    )
  END;
$$;

REVOKE ALL ON FUNCTION app_private.is_conversation_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.is_conversation_member(uuid) TO authenticated, service_role;

-- Si public.is_conversation_member(uuid) est maintenue côté client,
-- elle doit appliquer exactement les mêmes garanties :
CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT app_private.is_conversation_member(p_conversation_id);
$$;

REVOKE ALL ON FUNCTION public.is_conversation_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_conversation_member(uuid) TO authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 2.2 Durcissement de public.create_direct_conversation(p_other_user_id uuid)
--     Note : préserver le type de retour exact constaté en base (uuid ou record).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_direct_conversation(p_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_conv_id uuid;
  v_pair_key text;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_other_user_id IS NULL OR p_other_user_id = v_me THEN
    RAISE EXCEPTION 'Impossible de créer une conversation avec soi-même ou un destinataire nul.';
  END IF;

  -- Vérifier l'existence réelle du destinataire dans public.profiles
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_other_user_id
  ) THEN
    RAISE EXCEPTION 'Utilisateur destinataire introuvable.';
  END IF;

  -- Verrou transactionnel déterministe sur la paire triée pour éviter les doublons
  v_pair_key := CASE
    WHEN v_me::text < p_other_user_id::text THEN v_me::text || ':' || p_other_user_id::text
    ELSE p_other_user_id::text || ':' || v_me::text
  END;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sunga_dm:' || v_pair_key));

  -- Réutiliser une conversation directe existante contenant exactement les 2 utilisateurs
  SELECT c.id
    INTO v_conv_id
  FROM public.conversations c
  JOIN public.conversation_members cm1
    ON cm1.conversation_id = c.id AND cm1.user_id = v_me
  JOIN public.conversation_members cm2
    ON cm2.conversation_id = c.id AND cm2.user_id = p_other_user_id
  WHERE c.conversation_type = 'direct'
    AND (SELECT count(*) FROM public.conversation_members cm_all WHERE cm_all.conversation_id = c.id) = 2
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF v_conv_id IS NOT NULL THEN
    RETURN v_conv_id;
  END IF;

  INSERT INTO public.conversations (created_by, conversation_type)
  VALUES (v_me, 'direct')
  RETURNING id INTO v_conv_id;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES
    (v_conv_id, v_me),
    (v_conv_id, p_other_user_id);

  RETURN v_conv_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_direct_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_direct_conversation(uuid) TO authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 2.3 Politiques RLS strictes et privilèges minimaux sur les 4 tables chat
-- ----------------------------------------------------------------------------
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.conversations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.conversation_members FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.message_attachments FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.conversations, public.conversation_members, public.messages, public.message_attachments TO service_role;

-- conversations : lecture aux membres ; last_message_at idéalement géré par trigger serveur
GRANT SELECT ON public.conversations TO authenticated;
CREATE POLICY "Members can view their conversations"
ON public.conversations
FOR SELECT
TO authenticated
USING (app_private.is_conversation_member(id));

-- conversation_members : lecture co-membres ; insertion via RPC uniquement ; update limité au membre courant
GRANT SELECT ON public.conversation_members TO authenticated;
GRANT UPDATE (last_read_at, is_muted) ON public.conversation_members TO authenticated;

CREATE POLICY "Members can view conversation memberships"
ON public.conversation_members
FOR SELECT
TO authenticated
USING (app_private.is_conversation_member(conversation_id));

CREATE POLICY "Members can update their own read or mute status"
ON public.conversation_members
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id AND app_private.is_conversation_member(conversation_id))
WITH CHECK (auth.uid() = user_id AND app_private.is_conversation_member(conversation_id));

-- messages : lecture membres ; écriture auteur membre ; édition/soft-delete auteur uniquement
GRANT SELECT ON public.messages TO authenticated;
GRANT INSERT (conversation_id, sender_id, message_type, body, reply_to) ON public.messages TO authenticated;
GRANT UPDATE (body, edited_at, deleted_at) ON public.messages TO authenticated;

CREATE POLICY "Members can read conversation messages"
ON public.messages
FOR SELECT
TO authenticated
USING (app_private.is_conversation_member(conversation_id));

CREATE POLICY "Members can send own messages"
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND app_private.is_conversation_member(conversation_id)
);

CREATE POLICY "Senders can edit or soft-delete own messages"
ON public.messages
FOR UPDATE
TO authenticated
USING (
  auth.uid() = sender_id
  AND app_private.is_conversation_member(conversation_id)
)
WITH CHECK (
  auth.uid() = sender_id
  AND app_private.is_conversation_member(conversation_id)
);

-- message_attachments : lecture membres ; insertion par uploader membre avec chemin strict
GRANT SELECT ON public.message_attachments TO authenticated;
GRANT INSERT (message_id, conversation_id, uploader_id, object_path, file_name, mime_type, size_bytes) ON public.message_attachments TO authenticated;

CREATE POLICY "Members can read message attachments"
ON public.message_attachments
FOR SELECT
TO authenticated
USING (app_private.is_conversation_member(conversation_id));

CREATE POLICY "Uploaders can attach files to own messages"
ON public.message_attachments
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = uploader_id
  AND app_private.is_conversation_member(conversation_id)
  AND object_path LIKE (conversation_id::text || '/' || auth.uid()::text || '/%')
  AND EXISTS (
    SELECT 1
    FROM public.messages m
    WHERE m.id = message_id
      AND m.conversation_id = conversation_id
      AND m.sender_id = auth.uid()
  )
);


-- ----------------------------------------------------------------------------
-- 2.4 Durcissement Storage privé `sunga-chat-files`
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sunga-chat-files',
  'sunga-chat-files',
  false,
  52428800,
  ARRAY[
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/wav', 'audio/webm',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.oasis.opendocument.text',
    'application/rtf', 'text/plain', 'text/csv'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Chat files member read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sunga-chat-files'
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND app_private.is_conversation_member(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Chat files member upload"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'sunga-chat-files'
  AND array_length(storage.foldername(name), 1) = 2
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND (storage.foldername(name))[2] = auth.uid()::text
  AND app_private.is_conversation_member(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Chat files owner delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'sunga-chat-files'
  AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND (storage.foldername(name))[2] = auth.uid()::text
  AND app_private.is_conversation_member(((storage.foldername(name))[1])::uuid)
);


-- ----------------------------------------------------------------------------
-- 2.5 Correctif de la section 0.8 de 20261213_security_and_rls_hardening.sql
--     (Empêcher la suppression accidentelle des politiques `sunga-chat-files`)
-- ----------------------------------------------------------------------------
-- Dans 20261213_security_and_rls_hardening.sql (lignes 183-202), il est indispensable
-- d'ajouter les politiques légitimes de `sunga-chat-files` dans `policyname NOT IN (...)`
-- ET d'ajouter dans le sous-filtre :
--   AND coalesce(p.qual, '') NOT ILIKE '%sunga-chat-files%'
--   AND coalesce(p.with_check, '') NOT ILIKE '%sunga-chat-files%'


-- ----------------------------------------------------------------------------
-- 2.6 Vue sécurisée pour résoudre l'identité minimale d'un interlocuteur (client ou prestataire)
--     sans jamais ouvrir public.profiles ni exposer les e-mails.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.conversation_participant_profiles
WITH (security_barrier = true)
AS
SELECT
  cm.conversation_id,
  p.id AS user_id,
  p.first_name,
  p.last_name,
  p.commune,
  p.neighborhood,
  p.avatar_path,
  p.account_type
FROM public.conversation_members cm
JOIN public.profiles p ON p.id = cm.user_id
WHERE app_private.is_conversation_member(cm.conversation_id);

REVOKE ALL ON public.conversation_participant_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.conversation_participant_profiles TO authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 2.7 Vérification renforcée avant ajout à supabase_realtime
-- ----------------------------------------------------------------------------
-- En complément de `c.relrowsecurity IS TRUE`, vérifier également :
--   1. L'existence effective d'au moins une politique SELECT sur la table dans pg_policies.
--   2. L'absence de privilèges anon ou PUBLIC sur les 4 tables.
--   3. `ALTER TABLE public.messages REPLICA IDENTITY FULL;` (et/ou conversation_members /
--      message_attachments) uniquement si des abonnements Realtime filtrent UPDATE/DELETE
--      sur une colonne non-clé primaire (ex. `conversation_id`).
*/
