-- ============================================================================
-- SUNGA — MIGRATION LOCALE PRÉPARATOIRE : PUBLICATION REALTIME MESSAGERIE
-- Projet cible : esmgbldyqkyqusyvdpdt (eu-west-1 — PostgreSQL 17.12)
-- Date : 2026-12-23
-- STATUT : BROUILLON LOCAL UNIQUEMENT — NE PAS EXÉCUTER SANS AUDIT PRÉALABLE
-- ============================================================================
--
-- OBJECTIF :
-- Ajouter les tables de messagerie existantes à la publication `supabase_realtime`
-- afin d'activer les événements Postgres Changes (filtrés par RLS côté serveur).
--
-- PRÉREQUIS DE SÉCURITÉ OBLIGATOIRES AVANT EXÉCUTION :
--   1. Vérifier que RLS est ACTIVÉ sur les 4 tables :
--        public.conversations
--        public.conversation_members
--        public.messages
--        public.message_attachments
--      (Supabase Realtime applique les politiques RLS SELECT pour chaque abonné.)
--   2. Auditer le corps SQL et les privilèges EXECUTE de :
--        - public.create_direct_conversation(uuid) (SECURITY DEFINER)
--        - public.is_conversation_member(uuid)
--        - app_private.is_conversation_member(uuid)
--      Points critiques à confirmer :
--        - `SET search_path = pg_catalog, public, pg_temp` (pas de search_path mutable)
--        - Vérification `auth.uid() IS NOT NULL`
--        - Interdiction d'auto-conversation (`auth.uid() <> p_other_user_id`)
--        - Vérification d'existence / autorisation du compte cible
--        - `REVOKE ALL ... FROM PUBLIC, anon;`
--        - `GRANT EXECUTE ... TO authenticated;`
--   3. Vérifier `20261213_security_and_rls_hardening.sql` section 0.8 :
--      la liste blanche dynamique sur `storage.objects` ne mentionne pas encore
--      `sunga-chat-files`. Ne pas relancer cette ancienne migration sans y ajouter
--      `sunga-chat-files` pour éviter de supprimer ses politiques Storage !
--   4. Vérifier `REPLICA IDENTITY` si vous souhaitez recevoir `old` sur UPDATE/DELETE :
--      pour les événements DELETE/UPDATE filtrés sur conversation_id, Supabase
--      recommande de vérifier la replica identity (par défaut DEFAULT suffit pour
--      INSERT et UPDATE sur PK, mais FULL est parfois requis pour filtrer DELETE).
--      Aucun changement de REPLICA IDENTITY n'est appliqué automatiquement ici.
--
-- ============================================================================
-- 1. REQUÊTES D'AUDIT EN LECTURE SEULE (EXÉCUTER D'ABORD EN CONSOLE SQL)
-- ============================================================================
/*
-- 1.1 Vérifier RLS et REPLICA IDENTITY
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relreplident
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('conversations', 'conversation_members', 'messages', 'message_attachments');

-- 1.2 Lister les politiques RLS existantes sur la messagerie
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('conversations', 'conversation_members', 'messages', 'message_attachments')
ORDER BY tablename, policyname;

-- 1.3 Auditer le corps et la config SECURITY DEFINER des RPC de messagerie
SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef, p.proconfig, pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname IN ('create_direct_conversation', 'is_conversation_member')
ORDER BY n.nspname, p.proname;

-- 1.4 Vérifier les politiques Storage du bucket privé sunga-chat-files
SELECT policyname, cmd, roles, qual, with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND (qual ILIKE '%sunga-chat-files%' OR with_check ILIKE '%sunga-chat-files%');

-- 1.5 Vérifier l'état actuel de la publication supabase_realtime
SELECT schemaname, tablename
FROM pg_catalog.pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
ORDER BY tablename;
*/

-- ============================================================================
-- 2. AJOUT IDEMPOTENT À LA PUBLICATION supabase_realtime
--    (Ne s'exécute que lorsque cette migration aura été relue et validée)
-- ============================================================================
DO $$
DECLARE
  v_table text;
  v_rls_enabled boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'Publication supabase_realtime introuvable.';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments'
  ]
  LOOP
    -- Ignorer proprement si la table n'existe pas dans cet environnement
    IF pg_catalog.to_regclass(pg_catalog.format('public.%I', v_table)) IS NULL THEN
      RAISE NOTICE 'Table public.% absente, ignorée.', v_table;
      CONTINUE;
    END IF;

    -- Garde sécurité : refuser d'exposer une table sans RLS activée
    SELECT c.relrowsecurity
      INTO v_rls_enabled
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = v_table;

    IF COALESCE(v_rls_enabled, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'RLS désactivée sur public.% — publication Realtime refusée.', v_table;
    END IF;

    -- Ajout idempotent si non déjà membre de la publication
    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_publication_tables pt
      WHERE pt.pubname = 'supabase_realtime'
        AND pt.schemaname = 'public'
        AND pt.tablename = v_table
    ) THEN
      EXECUTE pg_catalog.format(
        'ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;',
        v_table
      );
      RAISE NOTICE 'Table public.% ajoutée à supabase_realtime.', v_table;
    ELSE
      RAISE NOTICE 'Table public.% déjà présente dans supabase_realtime.', v_table;
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 3. NOTE SUR LE STATUT DE LIVRAISON (AUCUN ALTER EXÉCUTÉ)
-- ============================================================================
-- La colonne `delivered_at` n'existe pas dans `public.messages`.
-- Proposition non appliquée pour une phase ultérieure :
--   Ajouter une colonne `last_delivered_at timestamptz` sur `public.conversation_members`
--   (ou une table `public.message_receipts`) mise à jour par RPC sécurisée lors de la
--   réception d'une page ou d'un événement Realtime côté destinataire.
-- ============================================================================
