import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

/**
 * SUNGA — PHASE 1.9 : TESTS POSTGRESQL RÉELS SUR BASE ISOLÉE (PGlite / WebAssembly PostgreSQL)
 *
 * Ces tests exécutent les véritables fichiers SQL de migration :
 * - supabase/migrations/20261213_sunga_production_schema.sql
 * - supabase/migrations/20261213_add_profiles_avatar_path.sql
 * - supabase/migrations/20261213_security_and_rls_hardening.sql
 * dans une instance PostgreSQL réelle isolée en mémoire (aucune connexion ni modification distante).
 */

const CLIENT_A_ID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_B_ID = '22222222-2222-4222-8222-222222222222';
const PROVIDER_C_ID = '33333333-3333-4333-8333-333333333333';
const MODERATOR_ID = '44444444-4444-4444-8444-444444444444';
const ADMIN_ID = '55555555-5555-4555-8555-555555555555';
const SUPERADMIN_ID = '66666666-6666-4666-8666-666666666666';
const THIRD_PARTY_ID = '77777777-7777-4777-8777-777777777777';

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: { query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> }) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const claims: Record<string, unknown> = {
      role,
      ...(userId ? { sub: userId } : {}),
    };
    await tx.exec(`SET LOCAL ROLE ${role};`);
    await tx.query(`SELECT pg_catalog.set_config('request.jwt.claims', $1, true);`, [
      JSON.stringify(claims),
    ]);
    await tx.query(`SELECT pg_catalog.set_config('request.jwt.claim.sub', $1, true);`, [
      userId ?? '',
    ]);
    return fn(tx as unknown as { query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> });
  });
}

async function createIsolatedSupabasePostgres(): Promise<PGlite> {
  const db = new PGlite();

  // 1. Bootstrap des rôles Supabase & schémas auth / storage
  await db.exec(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN BYPASSRLS;
      END IF;
    END $$;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS storage;

    GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;

    -- Simulation des privilèges par défaut de Supabase dans le schéma public
    -- afin de vérifier que la migration 1.9 révoque bien les privilèges hérités excessifs
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY,
      email text UNIQUE NOT NULL
    );

    CREATE OR REPLACE FUNCTION auth.jwt()
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    $$;

    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$
      SELECT NULLIF(COALESCE(auth.jwt() ->> 'sub', current_setting('request.jwt.claim.sub', true)), '')::uuid;
    $$;

    CREATE TABLE IF NOT EXISTS storage.buckets (
      id text PRIMARY KEY,
      name text NOT NULL,
      public boolean NOT NULL DEFAULT false
    );

    CREATE TABLE IF NOT EXISTS storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE,
      name text NOT NULL,
      owner uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    CREATE OR REPLACE FUNCTION storage.foldername(name text)
    RETURNS text[]
    LANGUAGE sql
    IMMUTABLE
    AS $$
      SELECT string_to_array(name, '/');
    $$;

    GRANT SELECT ON storage.buckets TO anon, authenticated, service_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    GRANT ALL ON storage.buckets, storage.objects TO service_role;
  `);

  // 2. Exécution des migrations SUNGA existantes
  const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
  const prodSchemaSql = fs.readFileSync(path.join(migrationsDir, '20261213_sunga_production_schema.sql'), 'utf8');
  const avatarMigrationSql = fs.readFileSync(path.join(migrationsDir, '20261213_add_profiles_avatar_path.sql'), 'utf8');
  const hardeningSql = fs.readFileSync(path.join(migrationsDir, '20261213_security_and_rls_hardening.sql'), 'utf8');

  await db.exec(prodSchemaSql);
  await db.exec(avatarMigrationSql);

  // 3. Injection de politiques permissives héritées simulées (pour vérifier la purge dynamique)
  await db.exec(`
    CREATE POLICY "Legacy overly permissive profiles read" ON public.profiles FOR SELECT TO anon USING (true);
    CREATE POLICY "Legacy public provider media read" ON storage.objects FOR SELECT TO anon USING (bucket_id = 'sunga-provider-media');
    CREATE POLICY "Legacy global true storage policy" ON storage.objects FOR SELECT TO anon USING (true);
  `);

  // 4. Exécution de la migration 1.9 + seconde exécution pour vérifier l'idempotence totale
  await db.exec(hardeningSql);
  await db.exec(hardeningSql);

  // 5. Création des utilisateurs de test dans auth.users
  await db.exec(`
    INSERT INTO auth.users (id, email) VALUES
      ('${CLIENT_A_ID}', 'client.a@sunga.cd'),
      ('${PROVIDER_B_ID}', 'provider.b@sunga.cd'),
      ('${PROVIDER_C_ID}', 'provider.c@sunga.cd'),
      ('${MODERATOR_ID}', 'moderator@sunga.cd'),
      ('${ADMIN_ID}', 'admin@sunga.cd'),
      ('${SUPERADMIN_ID}', 'superadmin@sunga.cd'),
      ('${THIRD_PARTY_ID}', 'third.party@sunga.cd');
  `);

  return db;
}

test('PostgreSQL Réel (PGlite) - 1. Audit SECURITY DEFINER, search_path, objets qualifiés et privilèges EXECUTE minimaux', async () => {
  const db = await createIsolatedSupabasePostgres();
  try {
    const funcs = await db.query<{
      proname: string;
      prosecdef: boolean;
      proconfig: string[] | null;
    }>(`
      SELECT p.proname, p.prosecdef, p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
      ORDER BY p.proname;
    `);

    const expectedDefs = [
      'accept_mission',
      'activate_s1_promotion',
      'bootstrap_initial_superadmin',
      'cancel_mission',
      'check_mission_mutation',
      'check_profile_mutation',
      'check_provider_media_mutation',
      'check_provider_profile_mutation',
      'check_review_mutation',
      'complete_mission',
      'is_admin',
      'is_moderator',
      'is_superadmin',
      'start_mission',
    ];

    assert.deepEqual(funcs.rows.map((r) => r.proname), expectedDefs);
    for (const row of funcs.rows) {
      assert.equal(row.prosecdef, true, `${row.proname} doit être SECURITY DEFINER`);
      assert.ok(
        row.proconfig?.some((c) => c === 'search_path=pg_catalog, public, auth, pg_temp'),
        `${row.proname} doit fixer search_path = pg_catalog, public, auth, pg_temp (trouvé : ${JSON.stringify(row.proconfig)})`,
      );
    }

    // Vérification stricte des privilèges EXECUTE effectifs via has_function_privilege
    const privs = await db.query<{
      fn: string;
      anon_exec: boolean;
      auth_exec: boolean;
      srv_exec: boolean;
    }>(`
      SELECT
        p.proname AS fn,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv_exec
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
      ORDER BY p.proname;
    `);

    for (const row of privs.rows) {
      assert.equal(row.anon_exec, false, `anon ne doit JAMAIS pouvoir exécuter ${row.fn}`);
      assert.equal(row.srv_exec, true, `service_role doit pouvoir exécuter ${row.fn}`);

      if (
        row.fn === 'bootstrap_initial_superadmin' ||
        row.fn === 'activate_s1_promotion' ||
        row.fn.startsWith('check_')
      ) {
        assert.equal(row.auth_exec, false, `authenticated ne doit PAS pouvoir exécuter ${row.fn}`);
      } else {
        assert.equal(row.auth_exec, true, `authenticated doit pouvoir exécuter ${row.fn}`);
      }
    }
  } finally {
    await db.close();
  }
});

test('PostgreSQL Réel (PGlite) - 2. Purge dynamique des politiques RLS (public.* et storage.objects) avec liste blanche', async () => {
  const db = await createIsolatedSupabasePostgres();
  try {
    const policies = await db.query<{ schemaname: string; tablename: string; policyname: string }>(`
      SELECT schemaname, tablename, policyname
      FROM pg_policies
      WHERE schemaname IN ('public', 'storage')
      ORDER BY schemaname, tablename, policyname;
    `);

    const policyNames = policies.rows.map((r) => `${r.schemaname}.${r.tablename}:${r.policyname}`);

    // Les politiques permissives injectées doivent avoir été purgées
    assert.equal(policyNames.includes('public.profiles:Legacy overly permissive profiles read'), false);
    assert.equal(policyNames.includes('storage.objects:Legacy public provider media read'), false);
    assert.equal(policyNames.includes('storage.objects:Legacy global true storage policy'), false);

    // Les politiques légitimes des avatars doivent être préservées
    assert.equal(policyNames.includes('storage.objects:Avatar public access'), true);
    assert.equal(policyNames.includes('storage.objects:User avatar upload'), true);

    // Les politiques sunga-provider-media de la migration 1.9 doivent être présentes
    assert.equal(policyNames.includes('storage.objects:Provider media owner read'), true);
    assert.equal(policyNames.includes('storage.objects:Provider media upload'), true);
    assert.equal(policyNames.includes('storage.objects:Provider media update'), true);
    assert.equal(policyNames.includes('storage.objects:Provider media delete'), true);

    // Vérification qu'aucune politique publique n'existe sur public.profiles
    const profilePolicies = policies.rows.filter((r) => r.schemaname === 'public' && r.tablename === 'profiles');
    assert.deepEqual(
      profilePolicies.map((p) => p.policyname),
      [
        'Admins can view all profiles',
        'Users can insert their own profile',
        'Users can read own profile',
        'Users can update their own profile',
      ],
    );
  } finally {
    await db.close();
  }
});

test('PostgreSQL Réel (PGlite) - 3. Vérification des droits effectifs hérités et par colonne sur tables et vues', async () => {
  const db = await createIsolatedSupabasePostgres();
  try {
    const checks = await db.query<{
      anon_profiles_select: boolean;
      anon_public_profiles_select: boolean;
      anon_mission_participants_select: boolean;
      auth_profiles_delete: boolean;
      auth_profiles_email_update: boolean;
      auth_provider_badge_update: boolean;
      auth_missions_status_update: boolean;
      auth_reviews_status_update: boolean;
      auth_media_approved_update: boolean;
      auth_s1_orders_insert: boolean;
      auth_s1_orders_update: boolean;
      auth_admin_users_select: boolean;
    }>(`
      SELECT
        has_table_privilege('anon', 'public.profiles', 'SELECT') AS anon_profiles_select,
        has_table_privilege('anon', 'public.public_profiles', 'SELECT') AS anon_public_profiles_select,
        has_table_privilege('anon', 'public.mission_participant_profiles', 'SELECT') AS anon_mission_participants_select,
        has_table_privilege('authenticated', 'public.profiles', 'DELETE') AS auth_profiles_delete,
        has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE') AS auth_profiles_email_update,
        has_column_privilege('authenticated', 'public.provider_profiles', 'verification_badge_status', 'UPDATE') AS auth_provider_badge_update,
        has_column_privilege('authenticated', 'public.missions', 'status', 'UPDATE') AS auth_missions_status_update,
        has_column_privilege('authenticated', 'public.reviews', 'status', 'UPDATE') AS auth_reviews_status_update,
        has_column_privilege('authenticated', 'public.provider_media', 'is_approved', 'UPDATE') AS auth_media_approved_update,
        has_table_privilege('authenticated', 'public.s1_orders', 'INSERT') AS auth_s1_orders_insert,
        has_table_privilege('authenticated', 'public.s1_orders', 'UPDATE') AS auth_s1_orders_update,
        has_table_privilege('authenticated', 'public.admin_users', 'SELECT') AS auth_admin_users_select;
    `);

    const c = checks.rows[0];
    assert.equal(c.anon_profiles_select, false, 'anon ne doit pas avoir SELECT sur public.profiles');
    assert.equal(c.anon_public_profiles_select, true, 'anon doit avoir SELECT sur public.public_profiles');
    assert.equal(c.anon_mission_participants_select, false, 'anon ne doit pas avoir SELECT sur mission_participant_profiles');
    assert.equal(c.auth_profiles_delete, false, 'authenticated ne doit pas avoir DELETE hérité sur profiles');
    assert.equal(c.auth_profiles_email_update, false, 'authenticated ne doit pas pouvoir modifier profiles.email');
    assert.equal(c.auth_provider_badge_update, false, 'authenticated ne doit pas pouvoir modifier verification_badge_status');
    assert.equal(c.auth_missions_status_update, false, 'authenticated ne doit pas pouvoir modifier missions.status directement');
    assert.equal(c.auth_reviews_status_update, false, 'authenticated ne doit pas pouvoir modifier reviews.status');
    assert.equal(c.auth_media_approved_update, false, 'authenticated ne doit pas pouvoir modifier provider_media.is_approved');
    assert.equal(c.auth_s1_orders_insert, false, 'authenticated ne doit pas pouvoir insérer directement dans s1_orders');
    assert.equal(c.auth_s1_orders_update, false, 'authenticated ne doit pas pouvoir modifier s1_orders');
    assert.equal(c.auth_admin_users_select, false, 'authenticated ne doit pas pouvoir lire admin_users');
  } finally {
    await db.close();
  }
});

test('PostgreSQL Réel (PGlite) - 4. Étanchéité des profils, bootstrap admin, vues sécurisées et zéro fuite d e-mail', async () => {
  const db = await createIsolatedSupabasePostgres();
  try {
    // 1. Bootstrap superadmin refusé à anon et authenticated
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(`SELECT public.bootstrap_initial_superadmin($1);`, [CLIENT_A_ID]),
      ),
      /permission denied/,
    );

    // Bootstrap superadmin autorisé pour service_role
    await asRole(db, 'service_role', null, async (tx) => {
      await tx.query(`SELECT public.bootstrap_initial_superadmin($1);`, [SUPERADMIN_ID]);
      await tx.query(
        `INSERT INTO public.admin_users (user_id, role) VALUES ($1, 'admin'), ($2, 'moderator');`,
        [ADMIN_ID, MODERATOR_ID],
      );
    });

    // 2. Tentative d'auto-attribution de rôle admin à l'inscription -> bloquée par trigger BEFORE INSERT
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(
          `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune)
           VALUES ($1, 'client.a@sunga.cd', 'admin', 'Alice', 'Client', 'Gombe');`,
          [CLIENT_A_ID],
        ),
      ),
      /Type de compte non autorisé/,
    );

    // 3. Inscriptions légitimes (Client A, Prestataire B actif+visible, Prestataire C en attente, Tiers)
    await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query(
        `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune, neighborhood)
         VALUES ($1, 'client.a@sunga.cd', 'client', 'Alice', 'Client', 'Gombe', 'Centre');`,
        [CLIENT_A_ID],
      ),
    );
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query(
        `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune, neighborhood)
         VALUES ($1, 'provider.b@sunga.cd', 'provider', 'Bob', 'Plombier', 'Limete', 'Résidentiel');`,
        [PROVIDER_B_ID],
      ),
    );
    await asRole(db, 'authenticated', PROVIDER_C_ID, (tx) =>
      tx.query(
        `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune, neighborhood)
         VALUES ($1, 'provider.c@sunga.cd', 'provider', 'Charlie', 'Electricien', 'Kalamu', 'Matonge');`,
        [PROVIDER_C_ID],
      ),
    );
    await asRole(db, 'authenticated', THIRD_PARTY_ID, (tx) =>
      tx.query(
        `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune)
         VALUES ($1, 'third.party@sunga.cd', 'client', 'Tiers', 'Externe', 'Ngaliema');`,
        [THIRD_PARTY_ID],
      ),
    );

    // Création des profils prestataires (même si le prestataire tente d'insérer approved/verified, le trigger force pending/unverified)
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query(
        `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune, is_visible, account_status, verification_badge_status)
         VALUES ($1, 'Bob Plomberie', 'Plombier', 'Limete', true, 'approved', 'verified');`,
        [PROVIDER_B_ID],
      ),
    );
    const provBRow = await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query<{ account_status: string; verification_badge_status: string }>(
        `SELECT account_status, verification_badge_status FROM public.provider_profiles WHERE user_id = $1;`,
        [PROVIDER_B_ID],
      ),
    );
    assert.equal(provBRow.rows[0].account_status, 'pending');
    assert.equal(provBRow.rows[0].verification_badge_status, 'unverified');

    // Validation admin de Prestataire B uniquement
    await asRole(db, 'service_role', null, (tx) =>
      tx.query(
        `UPDATE public.provider_profiles SET account_status = 'approved', verification_badge_status = 'verified' WHERE user_id = $1;`,
        [PROVIDER_B_ID],
      ),
    );
    await asRole(db, 'authenticated', PROVIDER_C_ID, (tx) =>
      tx.query(
        `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune, is_visible)
         VALUES ($1, 'Charlie Elec', 'Electricien', 'Kalamu', true);`,
        [PROVIDER_C_ID],
      ),
    );

    // 4. Lecture directe sur public.profiles :
    // - anon interdit
    await assert.rejects(
      asRole(db, 'anon', null, (tx) => tx.query(`SELECT * FROM public.profiles;`)),
      /permission denied/,
    );
    // - Client A ne voit QUE son propre profil (jamais l'e-mail du prestataire B ni d'un tiers)
    const clientASelfOnly = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ id: string; email: string }>(`SELECT id, email FROM public.profiles;`),
    );
    assert.equal(clientASelfOnly.rows.length, 1);
    assert.equal(clientASelfOnly.rows[0].id, CLIENT_A_ID);

    // - Prestataire B ne voit QUE son propre profil (jamais Client A ni Prestataire C)
    const provBSelfOnly = await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query<{ id: string; email: string }>(`SELECT id, email FROM public.profiles;`),
    );
    assert.equal(provBSelfOnly.rows.length, 1);
    assert.equal(provBSelfOnly.rows[0].id, PROVIDER_B_ID);

    // - Admin voit tous les profils
    const adminAll = await asRole(db, 'authenticated', ADMIN_ID, (tx) =>
      tx.query<{ id: string }>(`SELECT id FROM public.profiles;`),
    );
    assert.equal(adminAll.rows.length, 4);

    // 5. Consultation publique via public.public_profiles :
    // - Ne retourne que Prestataire B (approuvé+visible), jamais Prestataire C (pending) ni Client A
    const publicList = await asRole(db, 'anon', null, (tx) =>
      tx.query<{ id: string; first_name: string }>(`SELECT id, first_name FROM public.public_profiles;`),
    );
    assert.equal(publicList.rows.length, 1);
    assert.equal(publicList.rows[0].id, PROVIDER_B_ID);

    // - Vérification qu'aucune colonne email n'existe sur public_profiles
    await assert.rejects(
      asRole(db, 'anon', null, (tx) => tx.query(`SELECT email FROM public.public_profiles;`)),
      /column "email" does not exist/,
    );

    // 6. Vue mission_participant_profiles :
    // Création d'une mission par Client A pour Prestataire B
    const missionInsert = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ id: string }>(
        `INSERT INTO public.missions (client_id, provider_id, title, description)
         VALUES ($1, $2, 'Fuite cuisine', 'Réparation robinet') RETURNING id;`,
        [CLIENT_A_ID, PROVIDER_B_ID],
      ),
    );
    const missionId = missionInsert.rows[0].id;

    // Client A voit les 2 participants via la vue (sans colonne email)
    const clientMissionView = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ user_id: string; role_in_mission: string }>(
        `SELECT user_id, role_in_mission FROM public.mission_participant_profiles WHERE mission_id = $1 ORDER BY role_in_mission;`,
        [missionId],
      ),
    );
    assert.equal(clientMissionView.rows.length, 2);
    assert.deepEqual(
      clientMissionView.rows.map((r) => r.role_in_mission),
      ['client', 'provider'],
    );
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(`SELECT email FROM public.mission_participant_profiles;`),
      ),
      /column "email" does not exist/,
    );

    // Un tiers (THIRD_PARTY_ID) ne voit 0 ligne dans mission_participant_profiles
    const thirdPartyMissionView = await asRole(db, 'authenticated', THIRD_PARTY_ID, (tx) =>
      tx.query<{ user_id: string }>(
        `SELECT user_id FROM public.mission_participant_profiles WHERE mission_id = $1;`,
        [missionId],
      ),
    );
    assert.equal(thirdPartyMissionView.rows.length, 0);
  } finally {
    await db.close();
  }
});

test('PostgreSQL Réel (PGlite) - 5. Cycle de vie missions (RPC), avis vérifiés, médias portfolio, promotions et Storage privé', async () => {
  const db = await createIsolatedSupabasePostgres();
  try {
    // Préparation des comptes et rôles
    await asRole(db, 'service_role', null, async (tx) => {
      await tx.query(`SELECT public.bootstrap_initial_superadmin($1);`, [SUPERADMIN_ID]);
      await tx.query(
        `INSERT INTO public.admin_users (user_id, role) VALUES ($1, 'admin'), ($2, 'moderator');`,
        [ADMIN_ID, MODERATOR_ID],
      );
      await tx.query(
        `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune) VALUES
          ($1, 'client.a@sunga.cd', 'client', 'Alice', 'Client', 'Gombe'),
          ($2, 'provider.b@sunga.cd', 'provider', 'Bob', 'Plombier', 'Limete'),
          ($3, 'provider.c@sunga.cd', 'provider', 'Charlie', 'Elec', 'Kalamu');`,
        [CLIENT_A_ID, PROVIDER_B_ID, PROVIDER_C_ID],
      );
      await tx.query(
        `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune, is_visible, account_status) VALUES
          ($1, 'Bob Plomberie', 'Plombier', 'Limete', true, 'approved'),
          ($2, 'Charlie Elec', 'Electricien', 'Kalamu', true, 'approved');`,
        [PROVIDER_B_ID, PROVIDER_C_ID],
      );
    });

    // A. Missions : insertion directe de statut completed interdite + cycle RPC complet
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(
          `INSERT INTO public.missions (client_id, provider_id, title, status) VALUES ($1, $2, 'Fraude', 'completed');`,
          [CLIENT_A_ID, PROVIDER_B_ID],
        ),
      ),
      /permission denied/,
    );

    const misRes = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ id: string; status: string }>(
        `INSERT INTO public.missions (client_id, provider_id, title) VALUES ($1, $2, 'Installation chauffe-eau') RETURNING id, status;`,
        [CLIENT_A_ID, PROVIDER_B_ID],
      ),
    );
    const missionId = misRes.rows[0].id;
    assert.equal(misRes.rows[0].status, 'requested');

    // Avis avant achèvement de mission -> refusé
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(
          `INSERT INTO public.reviews (provider_id, client_id, mission_id, rating, comment) VALUES ($1, $2, $3, 5, 'Faux avis');`,
          [PROVIDER_B_ID, CLIENT_A_ID, missionId],
        ),
      ),
      /la mission spécifiée n est pas terminée/,
    );

    // Client A ou Prestataire C ne peuvent pas accepter la mission de Prestataire B
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) => tx.query(`SELECT public.accept_mission($1);`, [missionId])),
      /Seul le prestataire assigné/,
    );
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_C_ID, (tx) => tx.query(`SELECT public.accept_mission($1);`, [missionId])),
      /Seul le prestataire assigné/,
    );

    // Transitions légitimes via RPC
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) => tx.query(`SELECT public.accept_mission($1);`, [missionId]));
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) => tx.query(`SELECT public.start_mission($1);`, [missionId]));
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) => tx.query(`SELECT public.complete_mission($1);`, [missionId]));

    // Double clôture refusée
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_B_ID, (tx) => tx.query(`SELECT public.complete_mission($1);`, [missionId])),
      /Statut non valide pour clôture/,
    );

    // B. Avis client sur mission terminée : pending par défaut, unique par mission, modération réservée
    const revRes = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ id: string; status: string; is_verified_service: boolean }>(
        `INSERT INTO public.reviews (provider_id, client_id, mission_id, rating, comment)
         VALUES ($1, $2, $3, 5, 'Excellent travail') RETURNING id, status, is_verified_service;`,
        [PROVIDER_B_ID, CLIENT_A_ID, missionId],
      ),
    );
    assert.equal(revRes.rows[0].status, 'pending');
    assert.equal(revRes.rows[0].is_verified_service, false);

    // Deuxième avis sur la même mission -> refusé
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(
          `INSERT INTO public.reviews (provider_id, client_id, mission_id, rating, comment) VALUES ($1, $2, $3, 4, 'Doublon');`,
          [PROVIDER_B_ID, CLIENT_A_ID, missionId],
        ),
      ),
      /Un avis a déjà été soumis/,
    );

    // Publication réservée au modérateur (client refusé)
    await assert.rejects(
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
        tx.query(`UPDATE public.reviews SET status = 'published' WHERE id = $1;`, [revRes.rows[0].id]),
      ),
      /permission denied/,
    );
    await asRole(db, 'service_role', null, (tx) =>
      tx.query(`UPDATE public.reviews SET status = 'published', is_verified_service = true WHERE id = $1;`, [revRes.rows[0].id]),
    );

    // C. Médias du portfolio et Storage privé
    const bucketRes = await db.query<{ public: boolean }>(
      `SELECT public FROM storage.buckets WHERE id = 'sunga-provider-media';`,
    );
    assert.equal(bucketRes.rows[0].public, false, 'sunga-provider-media doit être strictement privé');

    // Upload dossier d'un autre prestataire -> bloqué par RLS Storage
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
        tx.query(
          `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('sunga-provider-media', $1, $2);`,
          [`${PROVIDER_C_ID}/vole.jpg`, PROVIDER_B_ID],
        ),
      ),
      /row-level security/,
    );

    // Upload dans son propre dossier -> autorisé, et invisible pour Prestataire C ou Client A
    await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query(
        `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('sunga-provider-media', $1, $2);`,
        [`${PROVIDER_B_ID}/realisation1.jpg`, PROVIDER_B_ID],
      ),
    );
    const otherReadsStorage = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query(`SELECT name FROM storage.objects WHERE bucket_id = 'sunga-provider-media';`),
    );
    assert.equal(otherReadsStorage.rows.length, 0);

    // Insertion dans provider_media : force is_approved = false, refuse chemin d'autrui
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
        tx.query(
          `INSERT INTO public.provider_media (provider_id, media_type, media_url, title)
           VALUES ($1, 'photo', $2, 'Intrus');`,
          [PROVIDER_B_ID, `${PROVIDER_C_ID}/realisation1.jpg`],
        ),
      ),
      /dossier Storage personnel/,
    );
    const mediaInsert = await asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
      tx.query<{ id: string; is_approved: boolean }>(
        `INSERT INTO public.provider_media (provider_id, media_type, media_url, title)
         VALUES ($1, 'photo', $2, 'Chauffe-eau posé') RETURNING id, is_approved;`,
        [PROVIDER_B_ID, `${PROVIDER_B_ID}/realisation1.jpg`],
      ),
    );
    assert.equal(mediaInsert.rows[0].is_approved, false);

    // Tentative d'auto-approbation par le prestataire -> refusée
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
        tx.query(`UPDATE public.provider_media SET is_approved = true WHERE id = $1;`, [mediaInsert.rows[0].id]),
      ),
      /permission denied/,
    );

    // D. Promotions et activation serveur
    const orders = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ id: string; status: string }>(
        `INSERT INTO public.s1_orders (user_id, offer_code, amount_usd, amount_fc, payment_method, status) VALUES
          ($1, 'one_product', 5, 15000, 'mpesa', 'pending'),
          ($1, 'one_product', 5, 15000, 'mpesa', 'paid')
         RETURNING id, status;`,
        [PROVIDER_B_ID],
      ),
    );
    const pendingOrderId = orders.rows[0].id;
    const paidOrderId = orders.rows[1].id;

    // Utilisateur ordinaire interdit d'appeler activate_s1_promotion
    await assert.rejects(
      asRole(db, 'authenticated', PROVIDER_B_ID, (tx) =>
        tx.query(`SELECT public.activate_s1_promotion($1, 7);`, [paidOrderId]),
      ),
      /permission denied/,
    );

    // Commande impayée rejetée même par service_role
    await assert.rejects(
      asRole(db, 'service_role', null, (tx) =>
        tx.query(`SELECT public.activate_s1_promotion($1, 7);`, [pendingOrderId]),
      ),
      /Paiement non confirmé/,
    );

    // Commande payée activée par service_role, puis double activation rejetée
    const promoRes = await asRole(db, 'service_role', null, (tx) =>
      tx.query<{ activate_s1_promotion: string }>(`SELECT public.activate_s1_promotion($1, 7);`, [paidOrderId]),
    );
    assert.ok(promoRes.rows[0].activate_s1_promotion);

    await assert.rejects(
      asRole(db, 'service_role', null, (tx) =>
        tx.query(`SELECT public.activate_s1_promotion($1, 7);`, [paidOrderId]),
      ),
      /déjà été activée/,
    );

    // E. Annulation via cancel_mission et hiérarchie des rôles PostgreSQL
    const misCancel = await asRole(db, 'authenticated', CLIENT_A_ID, (tx) =>
      tx.query<{ id: string }>(`INSERT INTO public.missions (client_id, provider_id, title) VALUES ($1, $2, 'Mission annulable') RETURNING id;`, [CLIENT_A_ID, PROVIDER_B_ID]),
    );
    await assert.rejects(
      asRole(db, 'authenticated', THIRD_PARTY_ID, (tx) => tx.query(`SELECT public.cancel_mission($1, 'test');`, [misCancel.rows[0].id])),
      /Seuls les participants/,
    );
    await asRole(db, 'authenticated', CLIENT_A_ID, (tx) => tx.query(`SELECT public.cancel_mission($1, 'changement plan');`, [misCancel.rows[0].id]));

    const rolesMatrix = await Promise.all([
      asRole(db, 'authenticated', SUPERADMIN_ID, (tx) => tx.query<{ s: boolean; a: boolean; m: boolean }>(`SELECT public.is_superadmin() AS s, public.is_admin() AS a, public.is_moderator() AS m;`)),
      asRole(db, 'authenticated', ADMIN_ID, (tx) => tx.query<{ s: boolean; a: boolean; m: boolean }>(`SELECT public.is_superadmin() AS s, public.is_admin() AS a, public.is_moderator() AS m;`)),
      asRole(db, 'authenticated', MODERATOR_ID, (tx) => tx.query<{ s: boolean; a: boolean; m: boolean }>(`SELECT public.is_superadmin() AS s, public.is_admin() AS a, public.is_moderator() AS m;`)),
      asRole(db, 'authenticated', CLIENT_A_ID, (tx) => tx.query<{ s: boolean; a: boolean; m: boolean }>(`SELECT public.is_superadmin() AS s, public.is_admin() AS a, public.is_moderator() AS m;`)),
    ]);
    assert.deepEqual(rolesMatrix[0].rows[0], { s: true, a: true, m: true });
    assert.deepEqual(rolesMatrix[1].rows[0], { s: false, a: true, m: true });
    assert.deepEqual(rolesMatrix[2].rows[0], { s: false, a: false, m: true });
    assert.deepEqual(rolesMatrix[3].rows[0], { s: false, a: false, m: false });
  } finally {
    await db.close();
  }
});
