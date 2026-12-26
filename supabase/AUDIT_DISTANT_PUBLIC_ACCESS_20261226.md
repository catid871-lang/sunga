# SUNGA — Audit de compatibilité distant du brouillon `20261226_public_access_verification_and_share_links_draft.sql`

- **Date de l'audit** : 2026-12-26
- **Projet Supabase cible** : `esmgbldyqkyqusyvdpdt` (`eu-west-1`, PostgreSQL 17)
- **Fichier audité (non modifié)** : `supabase/migrations/20261226_public_access_verification_and_share_links_draft.sql` (`42301` octets, `1058` lignes)
- **Statut global de la migration** : **NON PRÊTE POUR EXÉCUTION DISTANTE** (points bloquants non vérifiés sur la base réelle)
- **Modification de la base distante** : **AUCUNE** (zéro connexion, zéro SQL d'écriture exécuté)
- **Modification du brouillon SQL** : **AUCUNE**

> **Limite critique d'accès (zéro fabrication)** : Cet environnement ne dispose ni du CLI `supabase`, ni de `psql`, ni de variable `DATABASE_URL`/`SUPABASE_DB_URL`, ni de clé `service_role`, ni d'un export `pg_dump --schema-only` récent de `esmgbldyqkyqusyvdpdt` (seul `.env.example` est présent, sans identifiants).
> Conformément aux règles de l'audit, **aucune valeur distante n'a été inventée ou supposée**. Ce rapport sépare strictement :
> - ce qui est **vérifié localement** dans le dépôt et dans le brouillon SQL ;
> - ce qui est **NON VÉRIFIÉ** car inaccessible sans exécution manuelle en lecture seule dans le SQL Editor de Supabase.

---

## Synthèse des conclusions par section

| Section | Objet | Conclusion | Motif |
| --- | --- | --- | --- |
| 1 | Structure réelle de `public.verification_requests` | **NON VÉRIFIÉ** | Aucune définition `CREATE TABLE` locale ni dump distant ; divergence connue entre `public.verification_requests` (distant signalé) et `public.s1_verification_requests` (frontend `src/services/sungaOneService.ts:429`). |
| 2 | Triggers existants (`provider_profiles`, `provider_media`, `profiles`) | **NON VÉRIFIÉ** *(risque local **À CORRIGER** identifié)* | Les définitions `pg_trigger` distantes sont absentes. En local, `trg_check_provider_profile_mutation` (`p` < `t`) écraserait `account_status := 'active'` s'il coexiste encore avec `protect_provider_moderation_fields`. |
| 3 | Politiques RLS actives (`provider_profiles`, `provider_media`, `storage.objects`) | **NON VÉRIFIÉ** *(risque local **À CORRIGER** identifié)* | `pg_policies` distant inaccessible. Le brouillon supprime uniquement une liste fermée de noms connus : toute politique permissive nommée différemment resterait active en `OR`. |
| 4 | Buckets (`sunga-provider-media`, `s1-verification-docs`, `sunga-chat-files`, `sunga-avatars`, `sunga-editorial-media`) | **NON VÉRIFIÉ** | `storage.buckets` et `storage.objects` distants inaccessibles. Risque mineur identifié localement sur `DELETE` de `s1-verification-docs` par le propriétaire pendant une demande en cours. |
| 5 | Fonctions (`is_provider_account`, `is_admin`, `admin_review_provider_verification`, `get_my_qr_code`, `resolve_user_qr_code`) | **NON VÉRIFIÉ** | Définitions `pg_get_functiondef` distantes absentes (`get_my_qr_code` et `resolve_user_qr_code` n'ont aucun `CREATE FUNCTION` dans les migrations locales). |
| 6 | Cohérence de `resolve_public_profile(text)` et `get_my_public_share_identity()` | **À CORRIGER** *(partiellement **NON VÉRIFIÉ**)* | Test local PGlite validé, mais colonnes distantes de `profiles` / `provider_profiles` non confirmées, `char_length >= 8` trop permissif face aux codes 128 bits (`32` hex), et `neighborhood` exposé publiquement pour les prestataires (à confirmer produit). |
| 7 | Privilèges `EXECUTE` / droits colonnes (`anon`, `authenticated`, `service_role`) | **À CORRIGER** *(distants **NON VÉRIFIÉS**)* | `information_schema.routine_privileges` distant inaccessible. En local, absence de `GRANT` explicite permettant à un admin authentifié REST de modifier `provider_profiles.account_status`/`verification_badge_status` ou `provider_media.moderation_status` hors `service_role`/RPC. |

---

## 1. Structure réelle de `public.verification_requests` — **NON VÉRIFIÉ**

### Constat exact (local uniquement)
- **Aucune** migration locale ne contient `CREATE TABLE public.verification_requests` ni `CREATE TABLE public.s1_verification_requests`.
- Divergence confirmée entre :
  - le **distant signalé** par l'utilisateur (`public.verification_requests`), et
  - le **frontend actuel** (`src/services/sungaOneService.ts:429`) qui interroge encore `.from('s1_verification_requests')` en attendant `id, status, professional_name, main_activity, description, identity_document_path, trade_proof_path, additional_info, created_at, reviewed_at, admin_comment` (inventorié dans `20261222_sunga_one_missing_dependencies_draft.sql:41-45`).
- Le brouillon (`lignes 590-721`) ne crée aucune table doublon et inspecte dynamiquement :
  - table prioritaire : `public.verification_requests`, puis repli `public.s1_verification_requests` ;
  - colonne propriétaire : `provider_id` sinon `user_id` ;
  - colonne commentaire : `admin_comment`, sinon `review_note`, sinon `rejection_reason` ;
  - colonne date de révision : `reviewed_at`, sinon `updated_at`.

### Incompatibilités / risques potentiels
1. **Contraintes `CHECK` / `ENUM` inconnues sur `status`** : le brouillon écrit `'approved'` ou `'rejected'` (en texte). Si la table distante utilise un type `ENUM` ou un `CHECK` différent (ex. `'validated'`, `'refused'`, `'verified'`), l'appel `admin_review_provider_verification(...)` échouera (`22P02` ou `23514`).
2. **Colonne de commentaire ou de date nommée autrement** : si elle s'appelle par exemple `decision_reason`, `moderator_note` ou `decided_at`, le brouillon ignorera silencieusement la mise à jour du commentaire/de la date sans lever d'erreur.
3. **Colonne propriétaire nommée différemment** (ex. `profile_id` ou `applicant_id`) : la RPC lèvera `42703`.
4. **Absence éventuelle de colonne `reviewed_by`** : si la table distante trace l'admin réviseur, le brouillon ne la renseigne pas.
5. **Désalignement frontend** : même après correction SQL, `src/services/sungaOneService.ts` continuera à lire `s1_verification_requests` tant que le nom réel distant n'est pas confirmé.

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN ('verification_requests', 's1_verification_requests')
ORDER BY c.table_name, c.ordinal_position;

SELECT
  t.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_catalog.pg_get_constraintdef(con.oid) AS definition
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class t ON t.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname IN ('verification_requests', 's1_verification_requests')
ORDER BY t.relname, con.conname;
```

---

## 2. Triggers existants (`provider_profiles`, `provider_media`, `profiles`) — **NON VÉRIFIÉ**

### Constat exact (local uniquement)
Les définitions réellement déployées sur `esmgbldyqkyqusyvdpdt` ne sont pas lisibles depuis cet environnement. Les triggers connus uniquement dans les **migrations locales** sont :

| Table | Nom du trigger (local) | Fonction appelée (local) | Source locale |
| --- | --- | --- | --- |
| `public.provider_profiles` | `trg_check_provider_profile_mutation` | `public.check_provider_profile_mutation()` | `20261213_security_and_rls_hardening.sql:514-518` (force `NEW.account_status := 'pending'` à l'INSERT !) |
| `public.provider_profiles` | `protect_provider_moderation_fields` *(signalé distant)* | `app_private.protect_provider_moderation_fields()` | Remplacé dans le brouillon `20261226`, **absent** des anciennes migrations locales |
| `public.provider_media` | `trg_check_provider_media_mutation` | `public.check_provider_media_mutation()` | `20261213_security_and_rls_hardening.sql:1102-1106` (référence `media_url` / `is_approved`, force `is_approved := false`) |
| `public.provider_media` | `protect_provider_media_moderation` *(signalé distant)* | `app_private.protect_provider_media_moderation()` | Remplacé dans le brouillon `20261226`, **absent** des anciennes migrations locales |
| `public.profiles` | `profiles_account_type_immutable` | `app_private.prevent_profile_account_type_change()` | `20261224_strict_client_provider_separation.sql:101-105` |
| `public.profiles` | `trg_profiles_ensure_public_code` *(nouveau)* | `app_private.ensure_profile_public_code()` | Brouillon `20261226:912-916` |

### Risques et incompatibilités critiques détectés (À CORRIGER après lecture distante)
1. **Écrasement par ordre alphabétique des triggers `BEFORE INSERT`** : dans PostgreSQL, les triggers d'un même timing s'exécutent dans l'ordre **alphabétique de leur nom**. Si `trg_check_provider_profile_mutation` coexiste encore sur le distant avec `protect_provider_moderation_fields`, l'ordre est :
   - 1er : `protect_provider_moderation_fields` -> met `account_status := 'active'` ;
   - 2e : `trg_check_provider_profile_mutation` -> **écrase** `account_status := 'pending'` !
2. **Conflit de colonnes sur `provider_media`** : si `trg_check_provider_media_mutation` (`public.check_provider_media_mutation()`) est encore actif sur `public.provider_media` avec des références à `media_url` / `is_approved`, tout `INSERT`/`UPDATE` échouera (`42703`) ou forcera `is_approved = false`.
3. **Autres protections préexistantes dans `app_private.protect_provider_moderation_fields()` et `protect_provider_media_moderation()`** : les corps originaux distants n'ayant pas été extraits, impossible de garantir qu'aucune protection métier supplémentaire (colonnes d'audit, modérateur, timestamps, compteur, `banned_until`, etc.) n'a été involontairement omise lors de la réécriture.

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT
  tg.tgrelid::regclass AS table_name,
  tg.tgname AS trigger_name,
  pg_catalog.pg_get_triggerdef(tg.oid) AS trigger_definition,
  p.pronamespace::regnamespace || '.' || p.proname AS function_name,
  pg_catalog.pg_get_functiondef(p.oid) AS function_definition
FROM pg_catalog.pg_trigger tg
JOIN pg_catalog.pg_proc p ON p.oid = tg.tgfoid
WHERE NOT tg.tgisinternal
  AND tg.tgrelid IN (
    'public.provider_profiles'::regclass,
    'public.provider_media'::regclass,
    'public.profiles'::regclass
  )
ORDER BY tg.tgrelid::regclass::text, tg.tgname;
```

---

## 3. Politiques RLS réellement actives (`provider_profiles`, `provider_media`, `storage.objects`) — **NON VÉRIFIÉ**

### Constat exact (local uniquement)
Les politiques actives sur `esmgbldyqkyqusyvdpdt` ne sont pas lisibles depuis cet environnement. Les politiques manipulées par le brouillon `20261226` reposent exclusivement sur les noms inventoriés dans les migrations locales :
- `public.provider_profiles` (brouillon lignes 186-256) : supprime 12 noms connus, crée 5 politiques (`provider_profiles_public_read` pour `anon` sans `is_admin()`, `provider_profiles_authenticated_read`, `provider_profiles_owner_insert`, `provider_profiles_owner_update` bloquant `suspended`/`disabled`, `provider_profiles_admin_update`).
- `public.provider_media` (brouillon lignes 410-511) : supprime 15 noms connus, crée 6 politiques (`Anyone can view approved provider media`, `Providers can view their own media`, `Providers can insert their own media`, `Providers can update their own media`, `Providers can delete their own media`, `Admins can manage provider media`).
- `storage.objects` (brouillon lignes 544-579 et 742-856) : supprime 13 noms ciblés (`s1_verif_docs_*` et politiques connues de `sunga-provider-media`), sans boucle dynamique de purge (préserve les autres buckets).

### Risques de sécurité (À CORRIGER après lecture distante)
1. **Combinaison permissive `OR` de PostgreSQL** : si une seule politique `PERMISSIVE` créée manuellement dans le Dashboard Supabase ou par une autre migration porte un nom absent de la liste des `DROP POLICY IF EXISTS` (par ex. `"Enable read access for all users"`, `"Allow public select"`, `"provider_media_read_all"`, `"Give users access to own folder"`), elle restera active et **contournera immédiatement** les restrictions du brouillon (lecture de profils suspendus, médias rejetés/masqués ou objets privés `sunga-provider-media` / `s1-verification-docs`).
2. **Chevauchement `Providers can update their own media` vs `Admins can manage provider media`** : pour un admin également propriétaire d'un média rejeté, la politique `FOR ALL` autorise l'accès (attendu). En revanche, `GRANT UPDATE (caption, sort_order, is_visible)` empêchera un admin authentifié REST de modifier `moderation_status` directement sans `service_role` ou RPC dédiée (voir section 7).
3. **Politique `Provider cover public signed read` (`20261225_provider_cover_and_subscriptions_draft.sql:38`)** : si elle existe sur le distant, vérifier qu'elle reste strictement filtrée sur `pp.cover_image_path = name`, `pp.is_visible = true` et `account_status IN ('active', 'approved')`.

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_catalog.pg_policies
WHERE (schemaname = 'public' AND tablename IN ('provider_profiles', 'provider_media'))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, cmd, policyname;
```

---

## 4. Buckets Storage — **NON VÉRIFIÉ**

### État attendu d'après les fichiers locaux (non confirmé sur le distant)

| Bucket | Visibilité attendue (local) | Source locale | Politiques concernées dans le brouillon `20261226` | Statut distant |
| --- | --- | --- | --- | --- |
| `sunga-provider-media` | **Privé (`public = false`)** | `20261213_security_and_rls_hardening.sql:1241-1243` | Remplacées explicitement (`Provider published media anon signed read`, `Provider published media auth read`, `Provider media upload`, `Provider media update`, `Provider media delete`) | **NON VÉRIFIÉ** |
| `s1-verification-docs` | **Privé (`public = false`)** | `20261213_sunga_production_schema.sql:170-172` | Recréées (`s1_verif_docs_owner_insert`, `s1_verif_docs_owner_or_admin_select`, `s1_verif_docs_owner_delete`) | **NON VÉRIFIÉ** |
| `sunga-chat-files` | **Privé (`public = false`)** | `20261223_chat_security_audit_remediation_draft.sql:383-404` | **Aucune** politique touchée | **NON VÉRIFIÉ** |
| `sunga-avatars` | Public (`public = true`) | `20261213_sunga_production_schema.sql:166-168` | **Aucune** politique touchée | **NON VÉRIFIÉ** |
| `sunga-editorial-media` | Public (`public = true`) | `20261225_admin_editorial_contents.sql:123-125` | **Aucune** politique touchée | **NON VÉRIFIÉ** |

### Risques / corrections potentielles
1. **Rappel historique critique (`RECONCILIATION_SUNGA_GUARD_LINGUA.md:164`)** : l'ancienne migration `20261213_security_and_rls_hardening.sql` contenait une purge dynamique qui supprimait les politiques de `sunga-chat-files`. Le brouillon `20261226` a bien supprimé cette purge dynamique, mais l'état distant actuel des politiques de `sunga-chat-files` doit être vérifié.
2. **Suppression de justificatifs pendant l'instruction (`s1-verification-docs`)** : `s1_verif_docs_owner_delete` autorise le prestataire à supprimer son propre fichier à tout moment, y compris s'il est référencé par une demande de badge bleu en cours (`pending`). À évaluer côté produit (limiter `DELETE` aux brouillons ou restreindre à `public.is_admin()`).
3. **`file_size_limit` / `allowed_mime_types` sur `sunga-provider-media` et `sunga-editorial-media`** : le brouillon ne modifie que `public = false` sur `sunga-provider-media` ; vérifier la configuration MIME/taille existante sur le distant.
4. **Absence d'appel `public.is_admin()` côté `anon`** : conforme dans le brouillon (`Provider published media anon signed read` n'appelle pas `is_admin()`).

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT id, name, public, file_size_limit, allowed_mime_types, created_at, updated_at
FROM storage.buckets
WHERE id IN (
  'sunga-provider-media',
  's1-verification-docs',
  'sunga-chat-files',
  'sunga-avatars',
  'sunga-editorial-media'
)
ORDER BY id;
```

---

## 5. Fonctions SQL vérifiées — **NON VÉRIFIÉ**

| Fonction | Présente dans migrations locales ? | Remarque d'audit | Statut distant |
| --- | --- | --- | --- |
| `app_private.is_provider_account(uuid)` | Oui (`20261223_public_profiles_provider_hardening.sql:33`) | `SECURITY DEFINER`, `search_path = pg_catalog, public, pg_temp`, `EXECUTE` accordé à `anon, authenticated, service_role`. Utilisée par les politiques RLS de `provider_profiles`, `provider_media` et `storage.objects`. | **NON VÉRIFIÉ** |
| `public.is_admin()` | Oui (`20261213_security_and_rls_hardening.sql:287`) | `SECURITY DEFINER`, `EXECUTE` révoqué de `PUBLIC, anon` et accordé à `authenticated, service_role`. Vérifie `admin_users` et `app_metadata`. | **NON VÉRIFIÉ** |
| `public.admin_review_provider_verification(uuid, text, text)` | Uniquement dans brouillon `20261226:590` | Vérifier si une fonction du même nom ou avec une autre signature existe déjà sur le distant (évite surcharge ambiguë PostgREST). | **NON VÉRIFIÉ** |
| `public.get_my_qr_code()` | **Non** (référencée par le frontend et les tests) | Le brouillon ne la redéfinit pas et l'appelle dynamiquement si `to_regprocedure('public.get_my_qr_code()') IS NOT NULL`. Vérifier son type de retour exact (`uuid` vs `text` vs `TABLE` !). | **NON VÉRIFIÉ** |
| `public.resolve_user_qr_code(uuid)` | **Non** (référencée par le frontend et les tests) | Le brouillon ne la touche pas. Vérifier sa signature exacte et ses droits `EXECUTE`. | **NON VÉRIFIÉ** |

### Risque critique à vérifier pour `public.get_my_qr_code()`
- Dans `get_my_public_share_identity()` (`lignes 950-952`), le brouillon exécute :
  ```sql
  IF pg_catalog.to_regprocedure('public.get_my_qr_code()') IS NOT NULL THEN
    SELECT public.get_my_qr_code() INTO v_qr_code;
  END IF;
  ```
- Si sur le distant `public.get_my_qr_code()` retourne `text` au lieu de `uuid`, ou un `record`/plusieurs colonnes, l'appel `INTO v_qr_code` (typé `uuid`) échouera à l'exécution (`42804` ou `22P02`).

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
  pg_catalog.pg_get_function_result(p.oid) AS returns_type,
  p.prosecdef AS security_definer,
  p.proconfig AS function_config,
  pg_catalog.pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname = 'app_private' AND p.proname IN (
         'is_provider_account',
         'protect_provider_moderation_fields',
         'protect_provider_media_moderation',
         'ensure_profile_public_code'
       ))
   OR (n.nspname = 'public' AND p.proname IN (
         'is_admin',
         'admin_review_provider_verification',
         'get_my_qr_code',
         'resolve_user_qr_code',
         'resolve_public_profile',
         'get_my_public_share_identity'
       ))
ORDER BY n.nspname, p.proname, args;
```

---

## 6. Cohérence de `public.resolve_public_profile(text)` et `public.get_my_public_share_identity()` — **À CORRIGER** / **NON VÉRIFIÉ**

### Colonnes référencées par le brouillon
- Sur `public.profiles` : `id`, `public_code` *(ajoutée)*, `account_type`, `first_name`, `last_name`, `commune`, `neighborhood`.
- Sur `public.provider_profiles` : `user_id`, `display_name`, `commune`, `neighborhood`, `bio`, `avatar_path`, `years_experience`, `min_price`, `max_price`, `currency`, `verification_badge_status`, `is_visible`, `account_status`.
- **Statut distant des colonnes réelles** : **NON VÉRIFIÉ** (ex. vérifier si `provider_profiles.min_price`, `max_price`, `currency`, `neighborhood`, `avatar_path` ou `profiles.neighborhood` existent bien tous avec ces types exacts sur `esmgbldyqkyqusyvdpdt`).
- **Confidentialité (conforme côté code)** : `resolve_public_profile(text)` ne retourne ni `provider_id`, ni `user_id`, ni `auth.uid()`, ni `email`, ni `phone_e164`, ni document d'identité, ni coordonnées GPS.

### Points à corriger / confirmer avant déploiement
1. **Longueur minimale dans `resolve_public_profile(text)` (ligne 1019)** : le filtre `char_length(btrim(coalesce(p_public_code, ''))) >= 8` accepte des codes plus courts que les 32 caractères hex (128 bits) générés par `extensions.gen_random_bytes(16)`. Si aucun code historique court n'existe en base, durcir à `= 32` (ou `>= 32` avec regex hex) ; sinon documenter la compatibilité.
2. **Exposition de `neighborhood` (quartier) pour les prestataires (ligne 999)** : `neighborhood` est `NULL` pour les clients mais exposé pour les prestataires. Confirmer que le quartier du prestataire est bien considéré comme information publique non sensible (sans adresse de rue ni numéro de parcelle).
3. **Extension `pgcrypto` dans le schéma `extensions`** : vérifier sur le distant que `extensions.gen_random_bytes(integer)` existe bien (sinon le backfill et le trigger échoueront avec `42883`).
4. **Existence préalable de `public.resolve_public_profile` avec une autre signature** : le brouillon fait `DROP FUNCTION IF EXISTS public.resolve_public_profile(text);`, ce qui suffit si le seul argument est `text`.
5. **Action contacter/messagerie côté frontend** : puisque `provider_id` est volontairement retiré de `resolve_public_profile(text)`, un visiteur anonyme sur `/u/CODE_PUBLIC` ne peut pas ouvrir le chat tant qu'il n'est pas connecté ; lorsqu'il se connecte, le frontend aura besoin d'un mécanisme authentifié (ex. RPC `create_direct_conversation` ou résolution authentifiée par `public_code`) si l'on veut initier la discussion directement depuis `/u/CODE_PUBLIC`.

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
SELECT table_name, ordinal_position, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'provider_profiles', 'provider_media')
ORDER BY table_name, ordinal_position;

SELECT n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'extensions' AND p.proname = 'gen_random_bytes';
```

---

## 7. Privilèges `EXECUTE` et droits par colonne (`anon`, `authenticated`, `service_role`) — **À CORRIGER** / **NON VÉRIFIÉ**

### État distant
**NON VÉRIFIÉ** — `information_schema.routine_privileges` et `information_schema.role_column_grants` distants ne sont pas accessibles.

### Vérification des `REVOKE` / `GRANT` prévus dans le brouillon
| Fonction | `PUBLIC` | `anon` | `authenticated` | `service_role` | Évaluation |
| --- | --- | --- | --- | --- | --- |
| `app_private.protect_provider_moderation_fields()` | Révoqué | Révoqué | Révoqué | `EXECUTE` | Conforme (fonction trigger) |
| `app_private.protect_provider_media_moderation()` | Révoqué | Révoqué | Révoqué | `EXECUTE` | Conforme (fonction trigger) |
| `app_private.ensure_profile_public_code()` | Révoqué | Révoqué | Révoqué | `EXECUTE` | Conforme (fonction trigger) |
| `public.admin_review_provider_verification(uuid, text, text)` | Révoqué | Révoqué | `EXECUTE` (filtré par `is_admin()`) | *(à accorder explicitement si appelé par Edge Function)* | **À confirmer** : ajouter `GRANT EXECUTE ... TO service_role` si appelé serveur-à-serveur |
| `public.get_my_public_share_identity()` | Révoqué | Révoqué | `EXECUTE` (filtré par `auth.uid()`) | *(non accordé explicitement)* | Conforme pour usage client |
| `public.resolve_public_profile(text)` | Révoqué | `EXECUTE` | `EXECUTE` | *(hérité propriétaire/super)* | Conforme |

### Incompatibilités / points à corriger au niveau des droits de table
1. **Administrateur authentifié REST sur `public.provider_profiles`** : `20261213_security_and_rls_hardening.sql:530` n'accordait pas `UPDATE (account_status, verification_badge_status)` à `authenticated`. La politique `provider_profiles_admin_update` créée par le brouillon ne suffira donc pas pour qu'un admin authentifié suspende/réactive un compte directement via PostgREST — il devra passer par `service_role` ou par une RPC `SECURITY DEFINER` dédiée.
2. **Administrateur authentifié REST sur `public.provider_media`** : le brouillon garde `GRANT UPDATE (caption, sort_order, is_visible)` uniquement. Même conséquence : pour passer `moderation_status` à `'rejected'` ou `'hidden'`, un admin devra utiliser `service_role` ou une RPC `SECURITY DEFINER` dédiée.
3. **Privilège `USAGE` sur `app_private`** : vérifier que `anon` et `authenticated` ont bien `USAGE` sur `app_private` si des politiques RLS y appellent `app_private.is_provider_account(uuid)`, tout en s'assurant qu'ils n'ont **pas** `EXECUTE` sur les fonctions trigger `protect_*` ni `ensure_profile_public_code`.

### Requête de contrôle en lecture seule à exécuter sur Supabase distant
```sql
-- Privilèges EXECUTE sur les fonctions concernées
SELECT
  routine_schema,
  routine_name,
  grantee,
  privilege_type
FROM information_schema.routine_privileges
WHERE (routine_schema = 'app_private' AND routine_name IN (
         'is_provider_account',
         'protect_provider_moderation_fields',
         'protect_provider_media_moderation',
         'ensure_profile_public_code'
       ))
   OR (routine_schema = 'public' AND routine_name IN (
         'is_admin',
         'admin_review_provider_verification',
         'get_my_qr_code',
         'resolve_user_qr_code',
         'resolve_public_profile',
         'get_my_public_share_identity'
       ))
ORDER BY routine_schema, routine_name, grantee;

-- Privilèges par colonne sur provider_profiles et provider_media
SELECT table_name, grantee, column_name, privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('provider_profiles', 'provider_media')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type, column_name;

-- Privilèges sur le schéma app_private
SELECT
  r.rolname AS grantee,
  pg_catalog.has_schema_privilege(r.rolname, 'app_private', 'USAGE') AS has_usage,
  pg_catalog.has_schema_privilege(r.rolname, 'app_private', 'CREATE') AS has_create
FROM pg_catalog.pg_roles r
WHERE r.rolname IN ('anon', 'authenticated', 'service_role');
```

---

## Plan d'action avant toute décision d'exécution

1. Exécuter les **6 requêtes strictement en lecture seule (`SELECT`)** ci-dessus dans le SQL Editor du projet `esmgbldyqkyqusyvdpdt`.
2. Fournir les résultats bruts afin de remplacer chaque mention **NON VÉRIFIÉ** par les faits réels.
3. Ajuster le brouillon SQL local **uniquement après** validation de :
   - la structure exacte et des contraintes `CHECK`/`ENUM` de `public.verification_requests` ;
   - l'absence de trigger concurrent (`trg_check_provider_profile_mutation`, `trg_check_provider_media_mutation`) ou d'autres protections internes à préserver dans `app_private.protect_provider_moderation_fields()` / `protect_provider_media_moderation()` ;
   - l'intégralité des politiques `PERMISSIVE` réellement présentes sur `provider_profiles`, `provider_media` et `storage.objects` ;
   - la signature exacte et le type de retour de `public.get_my_qr_code()` et `public.resolve_user_qr_code(uuid)`.
4. Aligner ensuite le frontend `src/services/sungaOneService.ts` si la table distante est bien `verification_requests` (et non `s1_verification_requests`).

---

## Déclaration explicite

**La base Supabase distante (`esmgbldyqkyqusyvdpdt`) n'a subi aucune modification.**
Aucune migration distante, aucun `CREATE`, `ALTER`, `DROP`, `UPDATE`, `DELETE`, `INSERT` ni `TRUNCATE` n'a été exécuté, et le brouillon `supabase/migrations/20261226_public_access_verification_and_share_links_draft.sql` n'a pas été modifié lors de cet audit.
