-- ============================================================================
-- SUNGA — EXTRACTION LECTURE SEULE (READ-ONLY) POUR RÉCONCILIATION DISTANTE
-- Projet cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17)
--
-- IMPORTANT :
--   - Ce fichier est volontairement placé HORS de `supabase/migrations/`.
--   - Il contient EXCLUSIVEMENT des requêtes `SELECT` (aucun DDL, aucun DML).
--   - Il ne modifie ni les sanctions, ni les règles GUARD, ni les permissions,
--     ni les données, ni les comptes utilisateurs.
--   - À exécuter dans le SQL Editor Supabase pour récupérer les définitions
--     réelles absentes des migrations locales.
-- ============================================================================

-- 1. Signatures exactes et définitions complètes des fonctions GUARD / Messagerie
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_args,
  pg_catalog.pg_get_function_result(p.oid) AS return_type,
  p.prosecdef AS is_security_definer,
  p.provolatile AS volatility,
  p.proconfig AS config_settings,
  pg_catalog.pg_get_functiondef(p.oid) AS full_definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname IN ('public', 'app_private'))
  AND p.proname IN (
    'submit_guarded_message',
    'create_direct_conversation',
    'is_conversation_member',
    'is_provider_account',
    'is_client_account',
    'list_public_provider_profiles',
    'prevent_profile_account_type_change',
    'is_admin'
  )
ORDER BY n.nspname, p.proname, identity_args;

-- 2. Tables ciblées : existence, RLS activée / forcée, REPLICA IDENTITY
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relkind,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  CASE c.relreplident
    WHEN 'd' THEN 'DEFAULT'
    WHEN 'n' THEN 'NOTHING'
    WHEN 'f' THEN 'FULL'
    WHEN 'i' THEN 'INDEX'
  END AS replica_identity
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE (n.nspname = 'public' AND c.relname IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations',
    'profiles'
  ))
  OR (n.nspname = 'app_private' AND c.relname IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY n.nspname, c.relname;

-- 3. Colonnes exactes des tables ciblées
SELECT
  c.table_schema,
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
WHERE (c.table_schema = 'public' AND c.table_name IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  ))
  OR (c.table_schema = 'app_private' AND c.table_name IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY c.table_schema, c.table_name, c.ordinal_position;

-- 4. Contraintes (PK, UNIQUE, FK, CHECK)
SELECT
  n.nspname AS schema_name,
  t.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_catalog.pg_get_constraintdef(con.oid) AS constraint_def
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class t ON t.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
WHERE (n.nspname = 'public' AND t.relname IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  ))
  OR (n.nspname = 'app_private' AND t.relname IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY n.nspname, t.relname, con.contype, con.conname;

-- 5. Index
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_catalog.pg_indexes
WHERE (schemaname = 'public' AND tablename IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  ))
  OR (schemaname = 'app_private' AND tablename IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY schemaname, tablename, indexname;

-- 6. Triggers sur les tables ciblées (détection de hooks GUARD / LINGUA / updated_at)
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  pg_catalog.pg_get_triggerdef(t.oid) AS trigger_def
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND (
    (n.nspname = 'public' AND c.relname IN (
      'conversations',
      'conversation_members',
      'messages',
      'message_attachments',
      'message_translations',
      'profiles'
    ))
    OR (n.nspname = 'app_private' AND c.relname IN (
      'message_guard_events',
      'message_guard_sanctions'
    ))
  )
ORDER BY n.nspname, c.relname, t.tgname;

-- 7. Politiques RLS sur les tables ciblées et sur storage.objects (sunga-chat-files)
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_catalog.pg_policies
WHERE (schemaname = 'public' AND tablename IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  ))
  OR (schemaname = 'app_private' AND tablename IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
  OR (schemaname = 'storage' AND tablename = 'objects' AND (
    coalesce(qual, '') ILIKE '%sunga-chat-files%'
    OR coalesce(with_check, '') ILIKE '%sunga-chat-files%'
  ))
ORDER BY schemaname, tablename, cmd, policyname;

-- 8. Privilèges de schéma (app_private, public)
SELECT
  n.nspname AS schema_name,
  r.rolname AS grantee,
  pg_catalog.has_schema_privilege(r.rolname, n.nspname, 'USAGE') AS has_usage,
  pg_catalog.has_schema_privilege(r.rolname, n.nspname, 'CREATE') AS has_create
FROM pg_catalog.pg_namespace n
CROSS JOIN pg_catalog.pg_roles r
WHERE n.nspname IN ('public', 'app_private')
  AND r.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY n.nspname, r.rolname;

-- 9. Privilèges par table (PUBLIC, anon, authenticated, service_role)
SELECT
  table_schema,
  table_name,
  grantee,
  privilege_type,
  is_grantable
FROM information_schema.role_table_grants
WHERE (table_schema = 'public' AND table_name IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  ))
  OR (table_schema = 'app_private' AND table_name IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY table_schema, table_name, grantee, privilege_type;

-- 10. Privilèges par colonne (détection des GRANT INSERT/UPDATE granulaires)
SELECT
  table_schema,
  table_name,
  column_name,
  grantee,
  privilege_type
FROM information_schema.role_column_grants
WHERE (table_schema = 'public' AND table_name IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations',
    'profiles'
  ))
  OR (table_schema = 'app_private' AND table_name IN (
    'message_guard_events',
    'message_guard_sanctions'
  ))
ORDER BY table_schema, table_name, grantee, privilege_type, column_name;

-- 11. Privilèges EXECUTE sur les fonctions ciblées
SELECT
  specific_schema,
  routine_name,
  grantee,
  privilege_type
FROM information_schema.routine_privileges
WHERE specific_schema IN ('public', 'app_private')
  AND routine_name IN (
    'submit_guarded_message',
    'create_direct_conversation',
    'is_conversation_member',
    'is_provider_account',
    'is_client_account',
    'list_public_provider_profiles',
    'prevent_profile_account_type_change'
  )
ORDER BY specific_schema, routine_name, grantee, privilege_type;

-- 12. État de la publication Realtime `supabase_realtime`
SELECT
  pubname,
  schemaname,
  tablename
FROM pg_catalog.pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
  AND tablename IN (
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_translations'
  )
ORDER BY tablename;

-- 13. Configuration du bucket privé `sunga-chat-files`
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id = 'sunga-chat-files';
