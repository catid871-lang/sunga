# SUNGA — Archive d’audit du schéma distant & plan de réconciliation SQL

- **Date d’archivage** : 2026-12-25
- **Projet Supabase cible** : `esmgbldyqkyqusyvdpdt` (`eu-west-1`, PostgreSQL 17.12 selon les en-têtes des migrations locales)
- **Sources examinées dans le dépôt** :
  - `supabase/RECONCILIATION_SUNGA_GUARD_LINGUA.md`
  - `supabase/audit_guard_lingua_readonly.sql` (13 requêtes `SELECT` strictement en lecture seule)
  - `supabase/migrations/` (8 fichiers locaux)
  - `src/chat/supabaseChatAdapter.ts`, `src/chat/sungaGuard.ts`, `src/chat/sungaLingua.ts`, `src/chat/chatRealtime.ts`
- **Base distante modifiée ?** : **NON** (aucune commande DDL/DML ni déploiement exécuté)
- **Règles de sanctions / données utilisateurs modifiées ?** : **NON**
- **Statut des définitions SQL distantes dans le dépôt** : **NON REÇUES / MANQUANTES**

> **Important (fidélité stricte, zéro SQL fictif)** : bien que l’audit distant ait été mentionné, **aucun export résultat de `supabase/audit_guard_lingua_readonly.sql` ni aucun `pg_dump --schema-only` n’est présent dans ce dépôt local** et aucun accès PostgreSQL / clé `service_role` n’est disponible dans cet environnement.
> Conformément aux règles de sécurité et de traçabilité, **aucune définition SQL de remplacement (`CREATE TABLE`, `CREATE FUNCTION`, `CREATE POLICY`, `GRANT`) n’a été reconstituée par supposition et aucune migration fictive n’a été ajoutée dans `supabase/migrations/`**.

---

## 1. Inventaire des objets vérifiés localement (`supabase/migrations/`)

| Objet | Schéma | Fichier source local | Détails vérifiés |
| --- | --- | --- | --- |
| `profiles` (`preferred_language text NOT NULL DEFAULT 'fr'`) | `public` | `20261213_sunga_production_schema.sql:8-20` + `20261213_security_and_rls_hardening.sql:434-450` | Grants `INSERT`/`UPDATE` par colonne incluant `preferred_language`. |
| `profiles.avatar_path` | `public` | `20261213_add_profiles_avatar_path.sql` | Ajout idempotent non destructif. |
| `profiles_account_type_check`, `profiles_account_type_immutable` | `public` | `20261224_strict_client_provider_separation.sql:77-131` | Immuabilité du rôle client/prestataire. |
| `app_private` | schéma | `20261223_public_profiles_provider_hardening.sql:30-31` | `USAGE` accordé à `anon`, `authenticated`, `service_role` (à restreindre/vérifier pour GUARD sur distant). |
| `is_provider_account(p_user_id uuid)` | `app_private` | `20261223_public_profiles_provider_hardening.sql:33` | `RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp`. |
| `list_public_provider_profiles()` | `app_private` | `20261223_public_profiles_provider_hardening.sql:54` | `SECURITY DEFINER`, utilisé par la vue `public.public_profiles`. |
| `public_profiles` | `public` | `20261223_public_profiles_provider_hardening.sql:33-107` | Vue `security_barrier = true, security_invoker = true`. |
| `is_client_account(p_user_id uuid)` | `app_private` | `20261224_strict_client_provider_separation.sql:112` | `RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp`. |
| `prevent_profile_account_type_change()` | `app_private` | `20261224_strict_client_provider_separation.sql:77` | Trigger `SECURITY DEFINER`. |
| `is_admin()` | `public` | `20261213_security_and_rls_hardening.sql:287` | Vérifie `admin_users` / `app_metadata.is_admin`. |

---

## 2. Objets distants SUNGA GUARD, SUNGA LINGUA & Messagerie — Définitions exactes MANQUANTES

| Objet | Catégorie | Requête d’extraction (`audit_guard_lingua_readonly.sql`) | Statut exact dans le dépôt |
| --- | --- | --- | --- |
| `public.submit_guarded_message` | Fonction RPC | §1 (`pg_get_functiondef`), §11 (`routine_privileges`) | **MANQUANTE** (appelée par `src/chat/supabaseChatAdapter.ts:963` avec `p_conversation_id`, `p_body`, `p_client_request_id`, `p_reply_to`). |
| `app_private.submit_guarded_message` | Fonction interne | §1, §11 | **MANQUANTE** (signature, corps, attributs de sécurité et privilèges inconnus localement). |
| `app_private.message_guard_events` | Table privée | §2, §3, §4, §5, §6, §7, §9, §10 | **MANQUANTE** (DDL, colonnes, index, contraintes, RLS et grants inconnus localement). |
| `app_private.message_guard_sanctions` | Table privée | §2, §3, §4, §5, §6, §7, §9, §10 | **MANQUANTE** (DDL, colonnes, index, contraintes, RLS et grants inconnus localement). |
| `public.message_translations` | Table publique (RLS + Realtime) | §2, §3, §4, §5, §6, §7, §9, §10, §12 | **MANQUANTE** (colonnes lues côté frontend : `message_id`, `recipient_id`, `target_language`, `translated_body`, `provider`, `created_at` ; PK/UNIQUE, FK, index, RLS, grants, `REPLICA IDENTITY` et entrée `supabase_realtime` inconnus localement). |
| `public.conversations` | Table publique (DDL base) | §2–§10, §12 | **MANQUANTE** (pas de `CREATE TABLE` local). |
| `public.conversation_members` | Table publique (DDL base) | §2–§10, §12 | **MANQUANTE** (pas de `CREATE TABLE` local). |
| `public.messages` | Table publique (DDL base) | §2–§10, §12 | **MANQUANTE** (pas de `CREATE TABLE` local). |
| `public.message_attachments` | Table publique (DDL base) | §2–§10, §12 | **MANQUANTE** (pas de `CREATE TABLE` local). |
| `public.create_direct_conversation` / `app_private.create_direct_conversation` | Fonctions RPC/internes | §1, §11 | **MANQUANTE**. |
| `public.is_conversation_member` / `app_private.is_conversation_member` | Fonctions helper | §1, §11 | **MANQUANTE**. |
| Bucket privé `sunga-chat-files` et politiques `storage.objects` | Storage privé | §7, §13 | **MANQUANTE** (seulement commentée dans `20261223_chat_security_audit_remediation_draft.sql:383-437`). |
| Entrée `supabase_realtime` pour `public.message_translations` | Publication Realtime | §12 | **MANQUANTE** (`20261223_chat_realtime_publication_local_draft.sql` ne couvre que les 4 tables historiques : `conversations`, `conversation_members`, `messages`, `message_attachments`). |
| `supabase/config.toml` & types TS générés | Outillage CLI | — | **ABSENTS**. |

---

## 3. Migrations historiques dangereuses ou obsolètes — NE PAS RÉEXÉCUTER

| Fichier | Niveau de risque | Motif précis |
| --- | --- | --- |
| `supabase/migrations/20261213_sunga_production_schema.sql` | **ÉLEVÉ** | Recrée des politiques permissives (`USING (true)`) écrasant le durcissement ultérieur. |
| `supabase/migrations/20261213_security_and_rls_hardening.sql` | **CRITIQUE** | **(1)** Section 0.8 (lignes 175–206) : la purge dynamique sur `storage.objects` supprime toute politique du bucket `sunga-chat-files`. **(2)** Écrase la vue `public.public_profiles` durcie par `20261223`. **(3)** Ré-accorde `UPDATE (account_type)` sur `public.profiles`. |
| `supabase/migrations/20261223_chat_security_audit_remediation_draft.sql` | **CRITIQUE si décommenté** | Section 2.3 (lignes 320–377) reflète l’ancien modèle pré-GUARD (`INSERT`/`UPDATE` direct sur `public.messages` et `INSERT` sur `public.message_attachments`), ce qui contournerait `submit_guarded_message` et SUNGA GUARD. |
| `supabase/migrations/20261223_public_profiles_provider_hardening.sql` | Modéré | Déjà appliqué sur distant ; ne pas relancer aveuglément. |
| `supabase/migrations/20261224_strict_client_provider_separation.sql` | Modéré | Déjà appliqué sur distant ; ne pas relancer aveuglément. |

---

## 4. Contrôles de sécurité attendus lors de la réception des définitions réelles

Une fois les sorties de `supabase/audit_guard_lingua_readonly.sql` fournies :
1. **`public.submit_guarded_message`** : `EXECUTE` révoqué de `PUBLIC`/`anon`, accordé à `authenticated` (et `service_role`) ; vérifier `SET search_path` sûr.
2. **`app_private.submit_guarded_message`** : vérifier qui possède `EXECUTE` (`anon` doit être refusé).
3. **`public.messages`**, **`public.message_attachments`**, **`public.message_translations`** : aucun `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` pour `PUBLIC`, `anon`, `authenticated`.
4. **`public.message_translations`** : RLS `SELECT` limitée au destinataire (`recipient_id = auth.uid()`), `REPLICA IDENTITY` confirmée, présente dans `supabase_realtime`.
5. **`app_private.message_guard_events`** et **`app_private.message_guard_sanctions`** : RLS activée et aucun accès direct `anon`/`authenticated`.
6. **`storage.objects` (`sunga-chat-files`)** : bucket privé (`public = false`) et politiques RLS cohérentes.

---

## 5. Ordre de déploiement et de réconciliation recommandé (après réception des vraies définitions)

Ne générer et versionner la migration idempotente dans `supabase/migrations/` **qu’après avoir collé les définitions réelles** extraites du projet `esmgbldyqkyqusyvdpdt`, dans l’ordre strict suivant :

1. **Schéma & socle** : `app_private`, `public.profiles` (incluant `preferred_language`), `public.provider_profiles`, `public.is_admin()`.
2. **Helpers de rôle & vue publique** : `app_private.is_provider_account`, `app_private.list_public_provider_profiles`, `public.public_profiles`, `app_private.is_client_account`, trigger `profiles_account_type_immutable`.
3. **Tables messagerie de base** : `public.conversations`, `public.conversation_members`, `public.messages`, `public.message_attachments` (+ contraintes, FK, index, triggers, `REPLICA IDENTITY`).
4. **Helpers d’appartenance & création directe** : `app_private.is_conversation_member`, `public.is_conversation_member`, `app_private.create_direct_conversation`, `public.create_direct_conversation`.
5. **Tables privées SUNGA GUARD** : `app_private.message_guard_events`, `app_private.message_guard_sanctions` (+ contraintes, index, RLS fermée, grants).
6. **Table SUNGA LINGUA** : `public.message_translations` (+ FK vers `public.messages`, contrainte unique, index, RLS `SELECT` destinataire, `REPLICA IDENTITY`).
7. **Fonctions SUNGA GUARD** : `app_private.submit_guarded_message` puis wrapper `public.submit_guarded_message` (+ `REVOKE`/`GRANT` exacts).
8. **Politiques RLS finales & Storage privé** : RLS sur les 5 tables `public.*` (sans écriture directe sur `messages`, `message_attachments`, `message_translations`) + bucket privé `sunga-chat-files` et politiques `storage.objects`.
9. **Publication Realtime** : vérification/ajout idempotent de `conversations`, `conversation_members`, `messages`, `message_attachments` et `message_translations` à `supabase_realtime`.
10. **Synchronisation outillage local** : créer `supabase/config.toml` et régénérer les types TypeScript (`supabase gen types typescript --project-id esmgbldyqkyqusyvdpdt`), puis valider sur une branche/base vierge de test avant toute opération.

---

## 6. Statut de conformité frontend (vérifié)

- Seul point d’envoi de message : `public.submit_guarded_message` (`src/chat/supabaseChatAdapter.ts:963`).
- Aucun `INSERT` / `UPDATE` / `DELETE` direct sur `messages`, `message_attachments` ou `message_translations`.
- Aucun upload direct vers `sunga-chat-files`.
- **Aucune migration de `supabase/migrations/` n’a été modifiée ou ajoutée fictivement.**

---

## 7. Action attendue pour compléter l’archive SQL

Exécutez `supabase/audit_guard_lingua_readonly.sql` dans le SQL Editor du projet `esmgbldyqkyqusyvdpdt` (ou exportez `supabase db dump --schema public --schema app_private --schema-only`) puis fournissez les résultats bruts : ils seront archivés tels quels dans la migration locale de réconciliation sans supposition ni perte de fidélité.
