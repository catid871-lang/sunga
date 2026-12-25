# Dossier de réconciliation Frontend / Supabase — SUNGA GUARD & SUNGA LINGUA

- **Date de l'audit** : 2026-12-25
- **Projet Supabase cible** : `esmgbldyqkyqusyvdpdt` (région `eu-west-1`, PostgreSQL 17.12 selon les en-têtes des migrations locales)
- **Statut de synchronisation** : **INCOMPLÈTE (NON SYNCHRONISÉ)** — les définitions SQL distantes de `SUNGA GUARD` et `SUNGA LINGUA` ainsi que la DDL de base du module messagerie sont absentes du dépôt local, et aucun accès direct (ni clé `service_role`, ni chaîne PostgreSQL) n'est présent localement pour les extraire.
- **Décision migration** : **aucune migration SQL idempotente n'a été générée**, car inventer des définitions non vérifiées pour `submit_guarded_message`, `message_guard_events`, `message_guard_sanctions` ou `message_translations` violerait les règles de sécurité, de fidélité et de non-régression.

> Un script d'extraction **strictement en lecture seule (`SELECT` uniquement)** est fourni dans `supabase/audit_guard_lingua_readonly.sql` (volontairement hors de `supabase/migrations/`) pour récupérer les définitions réelles depuis le SQL Editor Supabase.

---

## A. Périmètre inspecté localement

### 1. Configuration Supabase & types générés
| Élément | Présence locale | Détail |
| --- | --- | --- |
| `supabase/config.toml` | **ABSENT** | `supabase/` ne contient que `migrations/`. |
| Types Supabase générés (`database.types.ts`, etc.) | **ABSENT** | Seuls `src/i18n/types.ts`, `src/services/supabaseClient.ts`, `src/chat/supabaseChatAdapter.ts` et `src/missions/supabaseMissionAdapter.ts` existent. |
| Connexion / secrets distants | **ABSENT** | `.env.example` ne contient que `VITE_SUPABASE_URL` et un placeholder `VITE_SUPABASE_ANON_KEY`. Aucune clé `service_role` ni URL PostgreSQL. |
| Historique Git (`.git`) | **ABSENT** | Dépôt sans `.git` local dans l'environnement. |

### 2. Migrations locales inspectées (`supabase/migrations/`)
1. `20261213_sunga_production_schema.sql` (190 lignes) — Schéma initial `profiles`, `provider_profiles`, `categories`, `provider_services`, `service_areas`, `s1_orders`, `s1_entitlements`, `s1_absence_settings`, buckets `sunga-avatars` et `s1-verification-docs`. Inclut `public.profiles.preferred_language text NOT NULL DEFAULT 'fr'`. **Aucune table/fonction messagerie.**
2. `20261213_add_profiles_avatar_path.sql` (26 lignes) — Ajout non destructif de `public.profiles.avatar_path`.
3. `20261213_security_and_rls_hardening.sql` (1 335 lignes) — Durcissement RLS/grants (`admin_users`, `public.is_admin()`, `profiles`, `provider_profiles`, `missions`, `s1_*`, bucket `sunga-provider-media`). Inclut `GRANT INSERT/UPDATE (..., preferred_language, ...)` sur `public.profiles` (lignes 437–438). **Contient un risque critique section 0.8 sur `storage.objects` (voir §C.7).**
4. `20261222_sunga_one_missing_dependencies_draft.sql` (112 lignes) — Brouillon d'audit SUNGA ONE sans DDL active.
5. `20261223_public_profiles_provider_hardening.sql` (144 lignes) — Création de `app_private`, `app_private.is_provider_account(uuid)`, `app_private.list_public_provider_profiles()`, redéfinition de `public.public_profiles` (`security_barrier = true, security_invoker = true`) et séparation des politiques SELECT `provider_profiles_public_read` / `provider_profiles_authenticated_read`.
6. `20261223_chat_realtime_publication_local_draft.sql` — Audit lecture seule + ajout idempotent à `supabase_realtime` pour **4 tables seulement** (`conversations`, `conversation_members`, `messages`, `message_attachments`). **N'inclut pas `public.message_translations`.**
7. `20261223_chat_security_audit_remediation_draft.sql` (485 lignes) — Requêtes d'audit (section 1) et SQL **entièrement commenté** (section 2). **La section 2.3 est obsolète (pré-GUARD) — ne pas l'exécuter (voir §C.4 et §C.7).**
8. `20261224_strict_client_provider_separation.sql` (343 lignes) — Contrainte `profiles_account_type_check`, trigger `profiles_account_type_immutable`, `app_private.is_client_account(uuid)`, politiques `provider_profiles`, `provider_services`, `service_areas`, `missions_client_insert`.

### 3. Services messagerie inspectés
- `src/chat/supabaseChatAdapter.ts` (contrat RPC, lectures tables, URL signées, mise à jour `last_read_at` / `is_muted`)
- `src/chat/sungaGuard.ts` (UUID `p_client_request_id`, parsing strict des statuts `'sent' | 'blocked_by_guard' | 'messaging_suspended'`, explication des `rule_codes`)
- `src/chat/sungaLingua.ts` (normalisation `target_language`, fusion stricte par `recipient_id` + `target_language`, réconciliation Realtime)
- `src/chat/chatTypes.ts` (types TypeScript du contrat distant)
- `src/chat/chatRealtime.ts` (souscriptions `messages`, `message_attachments`, `conversation_members`, `conversations`, `message_translations`)
- `src/services/supabaseClient.ts` (configuration PKCE, URL officielle, garde `isSupabaseConfigured()`)

---

## B. Comparaison Local vs Distant (objets présents sur Supabase, absents des migrations locales)

| Objet Supabase | Catégorie | Présent dans `supabase/migrations/` ? | Preuve / Statut local |
| --- | --- | --- | --- |
| `public.submit_guarded_message` | Fonction RPC | **NON (0 occurrence)** | Appelée exclusivement par `src/chat/supabaseChatAdapter.ts:963`. Définition SQL distante **manquante**. |
| `app_private.submit_guarded_message` | Fonction interne | **NON (0 occurrence)** | Aucune mention ni définition locale. Signature/corps **manquants**. |
| `app_private.message_guard_events` | Table privée | **NON (0 occurrence)** | Aucune DDL ni politique/index local. Structure **manquante**. |
| `app_private.message_guard_sanctions` | Table privée | **NON (0 occurrence)** | Aucune DDL ni politique/index local. Structure **manquante**. |
| `public.message_translations` | Table publique (RLS) | **NON (0 occurrence)** | Lue par `src/chat/supabaseChatAdapter.ts:1194` et écoutée en Realtime (`src/chat/chatRealtime.ts:570`). DDL, RLS, grants, index et entrée `supabase_realtime` **manquants**. |
| `public.conversations` | Table publique (DDL de base) | **NON (pas de `CREATE TABLE`)** | Citée seulement dans les brouillons `20261223_chat_*`. |
| `public.conversation_members` | Table publique (DDL de base) | **NON (pas de `CREATE TABLE`)** | Citée seulement dans les brouillons `20261223_chat_*`. |
| `public.messages` | Table publique (DDL de base) | **NON (pas de `CREATE TABLE`)** | Citée seulement dans les brouillons `20261223_chat_*`. |
| `public.message_attachments` | Table publique (DDL de base) | **NON (pas de `CREATE TABLE`)** | Citée seulement dans les brouillons `20261223_chat_*`. |
| `public.create_direct_conversation(uuid)` | Fonction RPC | **NON (pas de `CREATE FUNCTION`)** | Appelée par `src/chat/supabaseChatAdapter.ts:749` avec `p_other_user_id`. |
| `app_private.create_direct_conversation(uuid)` | Fonction interne | **NON (pas de `CREATE FUNCTION`)** | Mentionnée en commentaire dans `src/chat/supabaseChatAdapter.ts:60` et `src/chat/chatRealtime.ts:16`. |
| `public.is_conversation_member(uuid)` | Fonction | **NON (pas de `CREATE FUNCTION`)** | Mentionnée dans `20261223_chat_realtime_publication_local_draft.sql:21`. |
| `app_private.is_conversation_member(uuid)` | Fonction | **NON (pas de `CREATE FUNCTION`)** | Mentionnée dans les brouillons `20261223_chat_*`. |
| Bucket `sunga-chat-files` et ses politiques `storage.objects` | Storage privé | **NON (commenté uniquement)** | Défini seulement en commentaire dans `20261223_chat_security_audit_remediation_draft.sql:383-437`. |
| Publication `supabase_realtime` pour `message_translations` | Realtime | **NON** | `20261223_chat_realtime_publication_local_draft.sql` ne couvre que les 4 tables historiques. |
| `supabase/config.toml` | Config CLI | **NON** | Fichier inexistant. |
| Types TS générés (`supabase gen types`) | Typage | **NON** | Fichier inexistant. |

*(Pour mémoire, les objets SUNGA ONE `s1_public_catalog`, `my_s1_entitlements`, `s1_payment_events`, `s1_verification_requests`, `create_s1_order`, `submit_s1_verification` restent également inventoriés dans `20261222_sunga_one_missing_dependencies_draft.sql`, hors périmètre direct GUARD/LINGUA.)*

---

## C. Dossier de réconciliation (7 volets)

### 1. Signatures SQL exactes des fonctions

| Fonction | Statut de vérification | Signature connue / inférée |
| --- | --- | --- |
| `app_private.is_provider_account(p_user_id uuid)` | **Vérifiée localement** (`20261223_public_profiles_provider_hardening.sql:33`) | `RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp` |
| `app_private.list_public_provider_profiles()` | **Vérifiée localement** (`20261223_public_profiles_provider_hardening.sql:54`) | `RETURNS TABLE (id uuid, first_name text, last_name text, commune text, neighborhood text, avatar_path text, account_type text) LANGUAGE sql STABLE SECURITY DEFINER` |
| `app_private.is_client_account(p_user_id uuid)` | **Vérifiée localement** (`20261224_strict_client_provider_separation.sql:112`) | `RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp` |
| `app_private.prevent_profile_account_type_change()` | **Vérifiée localement** (`20261224_strict_client_provider_separation.sql:77`) | `RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, auth, pg_temp` |
| `public.is_admin()` | **Vérifiée localement** (`20261213_security_and_rls_hardening.sql:287`) | Vérifie `admin_users` / `app_metadata.is_admin`. |
| `public.submit_guarded_message(...)` | **NON vérifiée (`pg_proc` requis)** | Paramètres *inférés depuis le frontend* (`src/chat/supabaseChatAdapter.ts:963-968`) : `(p_conversation_id uuid, p_body text, p_client_request_id uuid, p_reply_to uuid DEFAULT NULL)`. Type de retour exact (`jsonb` vs `TABLE`), `SECURITY DEFINER`/`INVOKER`, `search_path` et `volatility` **inconnus localement**. |
| `app_private.submit_guarded_message(...)` | **NON vérifiée (`pg_proc` requis)** | Signature exacte, type de retour, attributs de sécurité et logique de modération/sanction **inconnus localement**. |
| `public.create_direct_conversation(...)` | **NON vérifiée (`pg_proc` requis)** | Paramètre *inféré depuis le frontend* (`src/chat/supabaseChatAdapter.ts:749-752`) : `(p_other_user_id uuid)`. Type de retour exact (`uuid` ou objet) **non vérifié en DDL locale**. |
| `app_private.create_direct_conversation(...)` | **NON vérifiée (`pg_proc` requis)** | Signature et corps **inconnus localement**. |
| `public.is_conversation_member(uuid)` / `app_private.is_conversation_member(uuid)` | **NON vérifiées (`pg_proc` requis)** | Mentionnées en brouillon uniquement ; signatures exactes et corps **inconnus localement**. |

### 2. Définitions SQL récupérables localement vs non récupérables

- **Récupérables localement** :
  - `app_private` (création schéma) : `20261223_public_profiles_provider_hardening.sql:30-31` et `20261224_strict_client_provider_separation.sql:33-34`
  - `app_private.is_provider_account(uuid)`, `app_private.list_public_provider_profiles()`, `public.public_profiles` : `20261223_public_profiles_provider_hardening.sql:33-107`
  - `app_private.is_client_account(uuid)`, `app_private.prevent_profile_account_type_change()`, trigger `profiles_account_type_immutable` : `20261224_strict_client_provider_separation.sql:77-131`
  - `public.profiles` (incluant `preferred_language`) : `20261213_sunga_production_schema.sql:8-20` + grants `20261213_security_and_rls_hardening.sql:434-450`
- **NON récupérables localement (extraction distante obligatoire via `supabase/audit_guard_lingua_readonly.sql`)** :
  - `public.submit_guarded_message`
  - `app_private.submit_guarded_message`
  - `app_private.message_guard_events`
  - `app_private.message_guard_sanctions`
  - `public.message_translations` (+ trigger/worker de traduction éventuel, RLS, grants, index, contrainte unique, `REPLICA IDENTITY`, publication Realtime)
  - DDL de base, contraintes, index et triggers de `public.conversations`, `public.conversation_members`, `public.messages`, `public.message_attachments`
  - `public.create_direct_conversation`, `app_private.create_direct_conversation`, `public.is_conversation_member`, `app_private.is_conversation_member`
  - Politiques `storage.objects` réelles du bucket `sunga-chat-files`
  - Réglages réels des sanctions cumulatives et des règles GUARD (patterns, seuils, durées).

### 3. Tables et colonnes nécessaires (contrat vérifié côté frontend)

- **`public.profiles`** (présente localement) : `preferred_language text NOT NULL DEFAULT 'fr'` (colonne déjà prévue dans `20261213_sunga_production_schema.sql:12` et autorisée en `INSERT`/`UPDATE` dans `20261213_security_and_rls_hardening.sql:437-438`).
- **`public.conversations`** *(colonnes lues par `supabaseChatAdapter.ts:645`, types distants à confirmer)* : `id`, `created_by`, `conversation_type`, `title`, `created_at`, `last_message_at`.
- **`public.conversation_members`** *(colonnes lues/mises à jour par `supabaseChatAdapter.ts:624,665,1118,1154`)* : `conversation_id`, `user_id`, `joined_at`, `last_read_at`, `is_muted`.
- **`public.messages`** *(colonnes lues par `supabaseChatAdapter.ts:684,809,1049`)* : `id`, `conversation_id`, `sender_id`, `message_type`, `body`, `reply_to`, `created_at`, `edited_at`, `deleted_at` *(pas de `delivered_at`)*.
- **`public.message_attachments`** *(colonnes lues par `supabaseChatAdapter.ts:849`)* : `id`, `message_id`, `conversation_id`, `uploader_id`, `object_path`, `file_name`, `mime_type`, `size_bytes`, `created_at`.
- **`public.message_translations`** *(colonnes lues par `supabaseChatAdapter.ts:1198` et écoutées en Realtime par `chatRealtime.ts:570`)* : `message_id`, `recipient_id`, `target_language`, `translated_body`, `provider`, `created_at`. *(Contraintes, PK/UNIQUE, FK, types exacts, index et éventuelles colonnes supplémentaires à confirmer sur distant.)*
- **`app_private.message_guard_events`** : **schéma totalement absent localement** (à extraire via `audit_guard_lingua_readonly.sql`).
- **`app_private.message_guard_sanctions`** : **schéma totalement absent localement** (à extraire via `audit_guard_lingua_readonly.sql`).
- **Contrat de réponse RPC `submit_guarded_message`** *(statuts consommés par `src/chat/sungaGuard.ts:289-371`)* :
  - `status`: `'sent' | 'blocked_by_guard' | 'messaging_suspended'`
  - Champs optionnels traités selon le statut : `message_id`/`id`, `conversation_id`, `sender_id`, `body`, `reply_to`, `created_at`, `message_type`, `edited_at`, `deleted_at`, `rule_codes`, `violations_30d`, `suspended_until`, `message`/`reason`/`warning`/`detail`. *(Clés canoniques exactes à figer après inspection de `pg_get_functiondef`.)*

### 4. Politiques RLS

- **Politiques vérifiées localement** :
  - `public.profiles` : `preferred_language` modifiable par le propriétaire (`auth.uid() = id`), `account_type` protégé par `profiles_account_type_immutable`.
  - `public.provider_profiles`, `public.provider_services`, `public.service_areas`, `public.missions` : sécurisées par `20261223_public_profiles_provider_hardening.sql` et `20261224_strict_client_provider_separation.sql`.
- **Politiques messagerie / GUARD / LINGUA à extraire du distant** :
  - `public.conversations`, `public.conversation_members`, `public.messages`, `public.message_attachments`
  - `public.message_translations` *(doit limiter `SELECT` au destinataire `recipient_id = auth.uid()` et interdire tout `INSERT`/`UPDATE`/`DELETE` client direct)*
  - `app_private.message_guard_events` & `app_private.message_guard_sanctions` *(vérifier que RLS est activée et qu'aucun accès direct `anon`/`authenticated` n'est ouvert)*
  - `storage.objects` pour le bucket privé `sunga-chat-files`.
- **Alerte critique sur `20261223_chat_security_audit_remediation_draft.sql` section 2.3 (lignes 320–377)** :
  - Ce brouillon commenté reflète l'**ancien modèle pré-GUARD** : il propose `GRANT INSERT` + `"Members can send own messages"` sur `public.messages`, `GRANT UPDATE (body, edited_at, deleted_at)` + `"Senders can edit or soft-delete own messages"` sur `public.messages`, et `GRANT INSERT` + `"Uploaders can attach files to own messages"` sur `public.message_attachments`.
  - **Ne jamais décommenter ni appliquer la section 2.3** : cela permettrait de contourner `submit_guarded_message` et SUNGA GUARD.

### 5. Permissions (`PUBLIC`, `anon`, `authenticated`, `service_role`)

- **Vérifiées localement** :
  - `app_private` : `USAGE` accordé à `anon`, `authenticated`, `service_role` (dans `20261223_public_profiles_provider_hardening.sql:31`). **À auditer côté distant** : vérifier que `anon` n'a aucun `EXECUTE` sur `app_private.submit_guarded_message` ni aucun privilège sur `app_private.message_guard_events` / `app_private.message_guard_sanctions`.
  - `public.profiles` : `REVOKE ALL` de `PUBLIC, anon, authenticated` ; `GRANT SELECT` à `authenticated` ; `GRANT INSERT/UPDATE` par colonne (incluant `preferred_language`) à `authenticated` (`20261213_security_and_rls_hardening.sql:434-438`).
- **À vérifier sur la base distante (via `audit_guard_lingua_readonly.sql`)** :
  - `public.submit_guarded_message` : `EXECUTE` révoqué de `PUBLIC`/`anon`, accordé à `authenticated` (et `service_role`).
  - `app_private.submit_guarded_message` : privilèges exacts (`EXECUTE` attendu limité au strict nécessaire côté wrapper / `service_role`).
  - `public.messages` : absence de `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` pour `PUBLIC`, `anon` et `authenticated`.
  - `public.message_attachments` : absence de `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` pour `PUBLIC`, `anon` et `authenticated` (en attente pipeline sécurité).
  - `public.message_translations` : absence de `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` pour `PUBLIC`, `anon` et `authenticated` ; `SELECT` pour `authenticated` uniquement.
  - `app_private.message_guard_events` et `app_private.message_guard_sanctions` : aucun accès direct pour `PUBLIC`, `anon`, `authenticated`.

### 6. Dépendances et ordre de création recommandé (pour une future réconciliation fidèle)

Une fois les définitions réelles extraites depuis Supabase :
1. **Schéma & prérequis** : `CREATE SCHEMA IF NOT EXISTS app_private;` + `public.profiles` (dont `preferred_language`), `public.provider_profiles`, `public.is_admin()`.
2. **Helpers de rôle & profils publics** : `app_private.is_provider_account`, `app_private.list_public_provider_profiles`, `public.public_profiles`, `app_private.is_client_account`, trigger `profiles_account_type_immutable`.
3. **Tables messagerie de base** : `public.conversations`, `public.conversation_members`, `public.messages`, `public.message_attachments` (+ contraintes, FK, index, triggers `last_message_at`, `REPLICA IDENTITY`).
4. **Helpers d'appartenance & création directe** : `app_private.is_conversation_member`, `public.is_conversation_member`, `app_private.create_direct_conversation`, `public.create_direct_conversation`.
5. **Tables privées SUNGA GUARD** : `app_private.message_guard_events`, `app_private.message_guard_sanctions` (+ index, contraintes, FK, RLS fermée).
6. **Table SUNGA LINGUA** : `public.message_translations` (+ FK vers `public.messages`, contrainte unique, index sur `(recipient_id, target_language, message_id)`, RLS `SELECT` destinataire, `REPLICA IDENTITY`).
7. **Fonctions RPC SUNGA GUARD** : `app_private.submit_guarded_message` puis wrapper `public.submit_guarded_message` (+ `REVOKE`/`GRANT` stricts).
8. **Politiques RLS finales & Storage privé** : RLS sur les 5 tables `public.*` (sans `INSERT`/`UPDATE`/`DELETE` direct sur `messages`, `message_attachments`, `message_translations`) + bucket privé `sunga-chat-files` et politiques `storage.objects`.
9. **Publication Realtime** : vérification/ajout idempotent de `conversations`, `conversation_members`, `messages`, `message_attachments` et `message_translations` à `supabase_realtime`.
10. **Régénération des artefacts locaux** : `supabase/config.toml` et `supabase gen types typescript` après validation complète.

### 7. Risques de réexécution par migration locale existante

| Fichier | Risque de réexécution sur distant | Motif précis |
| --- | --- | --- |
| `20261213_sunga_production_schema.sql` | **ÉLEVÉ** | Recrée des politiques permissives (`USING (true)` sur `profiles`, `provider_profiles`, `provider_services`, `service_areas`, `s1_entitlements`, `s1_absence_settings`) qui écraseraient le durcissement ultérieur. |
| `20261213_add_profiles_avatar_path.sql` | Faible | `ADD COLUMN IF NOT EXISTS` + `UPDATE` ciblant uniquement `avatar_path IS NULL`. |
| `20261213_security_and_rls_hardening.sql` | **CRITIQUE** | **(1)** Section 0.8 (lignes 175–206) : la purge dynamique sur `storage.objects` exclut uniquement `sunga-avatars`, `s1-verification-docs` et une liste blanche figée — **elle supprime toute politique `sunga-chat-files`**. **(2)** Redéfinit `public.public_profiles` en lisant directement `public.profiles` (écrasant `security_invoker = true` + `app_private.list_public_provider_profiles()` de `20261223`). **(3)** Re-accorde `UPDATE (account_type)` sur `profiles` (bien que le trigger de `20261224` le bloque encore si présent). |
| `20261222_sunga_one_missing_dependencies_draft.sql` | Aucun | `SELECT` informatif uniquement. |
| `20261223_public_profiles_provider_hardening.sql` | Faible / Modéré | Idempotent, mais son en-tête déconseille la réexécution aveugle sur distant (risque d'écraser des ajustements postérieurs sur `public_profiles` ou `provider_profiles`). |
| `20261223_chat_realtime_publication_local_draft.sql` | Faible | Vérifie `relrowsecurity` avant d'ajouter les 4 tables à `supabase_realtime`, mais **ignore `public.message_translations`**. |
| `20261223_chat_security_audit_remediation_draft.sql` | **CRITIQUE si décommenté** | Section 2.3 (lignes 320–377) ré-ouvrirait `INSERT`/`UPDATE` direct sur `public.messages` et `INSERT` direct sur `public.message_attachments`, contournant `submit_guarded_message` / SUNGA GUARD. |
| `20261224_strict_client_provider_separation.sql` | Faible / Modéré | Idempotent ; son en-tête indique qu'il est déjà appliqué sur le distant et déconseille une réexécution aveugle. |

---

## D. Validation de protection & conformité frontend (Section E)

- **Aucun fichier fonctionnel frontend modifié** lors de cet audit (`src/chat/*`, UI chat, `supabase/migrations/*` intacts).
- **Aucune modification distante** ni suppression de migration locale.
- **Exclusivité RPC vérifiée** (`grep` sur `src/` hors `*.test.ts`) :
  - Seul appel d'envoi de message : `client.rpc(CHAT_SCHEMA_CONTRACT.rpcs.submitGuardedMessage, { p_conversation_id, p_body, p_client_request_id, p_reply_to })` (`src/chat/supabaseChatAdapter.ts:963`).
  - Seules mutations directes dans `src/chat/` : `conversation_members.update({ last_read_at })` (ligne 1118) et `conversation_members.update({ is_muted })` (ligne 1154).
  - **Zéro** `.insert(`, `.update(`, `.delete(`, `.upsert(` sur `messages`, `message_attachments` ou `message_translations`.
  - **Zéro** `.upload(` vers `sunga-chat-files` (upload direct bloqué côté client avec `ATTACHMENTS_TEMPORARILY_DISABLED`).

---

## E. Actions requises pour finaliser la synchronisation

1. Exécuter `supabase/audit_guard_lingua_readonly.sql` dans le **SQL Editor** du projet `esmgbldyqkyqusyvdpdt` (requêtes `SELECT` 100 % en lecture seule).
2. Fournir les résultats (ou un dump schéma seul via `supabase db dump --schema public --schema app_private --schema-only`) afin d'archiver les vraies définitions SQL dans le dépôt.
3. Initialiser `supabase/config.toml` et régénérer les types TypeScript (`supabase gen types typescript --project-id esmgbldyqkyqusyvdpdt`).
4. Vérifier et mettre à jour uniquement en brouillon la documentation de `20261213_security_and_rls_hardening.sql` (section 0.8) et `20261223_chat_security_audit_remediation_draft.sql` (section 2.3) si une relecture historique est prévue — **sans toucher aux migrations déjà appliquées**.
