import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

/**
 * SUNGA — TESTS POSTGRESQL RÉELS (PGlite) : SÉPARATION STRICTE CLIENT / PROVIDER
 *
 * Exécute la chaîne complète des migrations jusqu'à :
 * - supabase/migrations/20261223_public_profiles_provider_hardening.sql
 * - supabase/migrations/20261224_strict_client_provider_separation.sql (exécutée 2 fois pour idempotence)
 */

const CLIENT_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_ROGUE_ID = '22222222-2222-4222-8222-222222222222';
const ACTIVE_PROVIDER_ID = '33333333-3333-4333-8333-333333333333';
const PENDING_PROVIDER_ID = '44444444-4444-4444-8444-444444444444';
const HIDDEN_PROVIDER_ID = '55555555-5555-4555-8555-555555555555';
const SUSPENDED_PROVIDER_ID = '66666666-6666-4666-8666-666666666666';
const NEW_PROVIDER_ID = '77777777-7777-4777-8777-777777777777';
const CATEGORY_ID = '88888888-8888-4888-8888-888888888888';

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: {
    query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
  }) => Promise<T>,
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
    return fn(
      tx as unknown as {
        query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
      },
    );
  });
}

async function createHardenedDatabase(): Promise<PGlite> {
  const db = new PGlite();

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

  const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
  const m1 = fs.readFileSync(path.join(migrationsDir, '20261213_sunga_production_schema.sql'), 'utf8');
  const m2 = fs.readFileSync(path.join(migrationsDir, '20261213_add_profiles_avatar_path.sql'), 'utf8');
  const m3 = fs.readFileSync(path.join(migrationsDir, '20261213_security_and_rls_hardening.sql'), 'utf8');
  const m4 = fs.readFileSync(path.join(migrationsDir, '20261223_public_profiles_provider_hardening.sql'), 'utf8');
  const m5 = fs.readFileSync(path.join(migrationsDir, '20261224_strict_client_provider_separation.sql'), 'utf8');

  await db.exec(m1);
  await db.exec(m2);
  await db.exec(m3);
  await db.exec(m4);
  // Exécution double pour prouver l'idempotence totale
  await db.exec(m5);
  await db.exec(m5);

  // Données de base via service_role / superuser
  await db.exec(`
    INSERT INTO auth.users (id, email) VALUES
      ('${CLIENT_A_ID}', 'client.a@sunga.cd'),
      ('${CLIENT_ROGUE_ID}', 'client.rogue@sunga.cd'),
      ('${ACTIVE_PROVIDER_ID}', 'active.provider@sunga.cd'),
      ('${PENDING_PROVIDER_ID}', 'pending.provider@sunga.cd'),
      ('${HIDDEN_PROVIDER_ID}', 'hidden.provider@sunga.cd'),
      ('${SUSPENDED_PROVIDER_ID}', 'suspended.provider@sunga.cd'),
      ('${NEW_PROVIDER_ID}', 'new.provider@sunga.cd');

    INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune, neighborhood) VALUES
      ('${CLIENT_A_ID}', 'client.a@sunga.cd', 'client', 'Alice', 'Kanza', 'Gombe', 'Centre'),
      ('${CLIENT_ROGUE_ID}', 'client.rogue@sunga.cd', 'client', 'Rogue', 'Client', 'Gombe', 'Centre'),
      ('${ACTIVE_PROVIDER_ID}', 'active.provider@sunga.cd', 'provider', 'Patrick', 'Mbuyi', 'Gombe', 'Socimat'),
      ('${PENDING_PROVIDER_ID}', 'pending.provider@sunga.cd', 'provider', 'Jean', 'EnAttente', 'Lingwala', 'Centre'),
      ('${HIDDEN_PROVIDER_ID}', 'hidden.provider@sunga.cd', 'provider', 'Paul', 'Masque', 'Kintambo', 'Magasin'),
      ('${SUSPENDED_PROVIDER_ID}', 'suspended.provider@sunga.cd', 'provider', 'Marc', 'Suspendu', 'Ngaliema', 'Ma Campagne'),
      ('${NEW_PROVIDER_ID}', 'new.provider@sunga.cd', 'provider', 'Nouveau', 'Artisan', 'Bandal', 'Adoula');

    INSERT INTO public.categories (id, name, slug, is_active) VALUES
      ('${CATEGORY_ID}', 'Plomberie', 'plomberie', true);
  `);

  await asRole(db, 'service_role', null, async (tx) => {
    await tx.query(`
      INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune, is_visible, account_status, verification_badge_status) VALUES
        ('${CLIENT_ROGUE_ID}', 'Client Rogue Injecte', 'Plomberie', 'Gombe', true, 'approved', 'verified'),
        ('${ACTIVE_PROVIDER_ID}', 'Atelier Mbuyi', 'Plomberie', 'Gombe', true, 'approved', 'verified'),
        ('${PENDING_PROVIDER_ID}', 'Atelier EnAttente', 'Plomberie', 'Lingwala', true, 'pending', 'unverified'),
        ('${HIDDEN_PROVIDER_ID}', 'Atelier Masque', 'Plomberie', 'Kintambo', false, 'approved', 'verified'),
        ('${SUSPENDED_PROVIDER_ID}', 'Atelier Suspendu', 'Plomberie', 'Ngaliema', true, 'suspended', 'unverified');
    `);

    await tx.query(`
      INSERT INTO public.provider_services (provider_id, category_id, title) VALUES
        ('${CLIENT_ROGUE_ID}', '${CATEGORY_ID}', 'Service Client Interdit'),
        ('${ACTIVE_PROVIDER_ID}', '${CATEGORY_ID}', 'Reparation fuite rapide'),
        ('${PENDING_PROVIDER_ID}', '${CATEGORY_ID}', 'Service en attente'),
        ('${HIDDEN_PROVIDER_ID}', '${CATEGORY_ID}', 'Service masque');
    `);

    await tx.query(`
      INSERT INTO public.service_areas (provider_id, commune) VALUES
        ('${CLIENT_ROGUE_ID}', 'Gombe'),
        ('${ACTIVE_PROVIDER_ID}', 'Gombe'),
        ('${PENDING_PROVIDER_ID}', 'Lingwala'),
        ('${HIDDEN_PROVIDER_ID}', 'Kintambo');
    `);
  });

  return db;
}

test('PGlite Role Separation 1 - Contrainte profiles_account_type_check, fonctions app_private sans doublon & trigger immutable', async () => {
  const db = await createHardenedDatabase();
  try {
    // 1. Vérifier que app_private.is_client_account et app_private.is_provider_account existent exactement une fois
    const fnRes = await db.query<{ proname: string; prosecdef: boolean; anon_exec: boolean; auth_exec: boolean }>(`
      SELECT
        p.proname,
        p.prosecdef,
        pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
        pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'app_private'
        AND p.proname IN ('is_client_account', 'is_provider_account', 'prevent_profile_account_type_change')
      ORDER BY p.proname;
    `);
    assert.deepEqual(
      fnRes.rows.map((r) => r.proname),
      ['is_client_account', 'is_provider_account', 'prevent_profile_account_type_change'],
    );
    const isClientFn = fnRes.rows.find((r) => r.proname === 'is_client_account')!;
    assert.equal(isClientFn.prosecdef, true);
    assert.equal(isClientFn.anon_exec, false);
    assert.equal(isClientFn.auth_exec, true);

    // 2. Vérifier profiles_account_type_check dans pg_constraint + rejet même sous service_role (au-delà du trigger)
    const conRes = await db.query<{ conname: string; condef: string }>(`
      SELECT c.conname, pg_catalog.pg_get_constraintdef(c.oid) AS condef
      FROM pg_catalog.pg_constraint c
      JOIN pg_catalog.pg_class t ON t.oid = c.conrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public' AND t.relname = 'profiles' AND c.conname = 'profiles_account_type_check';
    `);
    assert.equal(conRes.rows.length, 1);
    assert.match(conRes.rows[0].condef, /client/);
    assert.match(conRes.rows[0].condef, /provider/);

    const fakeId = '99999999-9999-4999-8999-999999999999';
    await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${fakeId}', 'admin.try@sunga.cd');`);
    await assert.rejects(
      () =>
        asRole(db, 'service_role', null, async (tx) => {
          await tx.query(`
            INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune)
            VALUES ('${fakeId}', 'admin.try@sunga.cd', 'admin', 'Bad', 'Role', 'Gombe');
          `);
        }),
      /profiles_account_type_check/,
    );

    // 3. Vérifier trigger profiles_account_type_immutable empêche un utilisateur authentifié de changer son account_type
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
          await tx.query(`UPDATE public.profiles SET account_type = 'provider' WHERE id = $1;`, [
            CLIENT_A_ID,
          ]);
        }),
      /immuable|interdite|profiles_account_type_immutable|account_type/i,
    );

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', ACTIVE_PROVIDER_ID, async (tx) => {
          await tx.query(`UPDATE public.profiles SET account_type = 'client' WHERE id = $1;`, [
            ACTIVE_PROVIDER_ID,
          ]);
        }),
      /immuable|interdite|profiles_account_type_immutable|account_type/i,
    );

    // 4. Vérifier que la mise à jour d'autres champs du profil par le propriétaire reste autorisée
    const updatedRes = await asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
      return tx.query<{ first_name: string; account_type: string }>(
        `UPDATE public.profiles SET first_name = 'Alice-Updated' WHERE id = $1 RETURNING first_name, account_type;`,
        [CLIENT_A_ID],
      );
    });
    assert.deepEqual(updatedRes.rows[0], { first_name: 'Alice-Updated', account_type: 'client' });
  } finally {
    await db.close();
  }
});

test('PGlite Role Separation 2 - provider_profiles_owner_insert/update bloquent les clients et préservent public_profiles', async () => {
  const db = await createHardenedDatabase();
  try {
    // 1. Un compte client ne peut pas créer ni modifier une fiche provider_profiles
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune)
             VALUES ($1, 'Client Faux Pro', 'Plomberie', 'Gombe');`,
            [CLIENT_A_ID],
          );
        }),
      /row-level security/i,
    );

    const rogueUpd = await asRole(db, 'authenticated', CLIENT_ROGUE_ID, async (tx) => {
      return tx.query<{ user_id: string }>(
        `UPDATE public.provider_profiles SET display_name = 'Hack' WHERE user_id = $1 RETURNING user_id;`,
        [CLIENT_ROGUE_ID],
      );
    });
    assert.equal(rogueUpd.rows.length, 0);
    const checkAfter = await db.query<{ display_name: string }>(
      `SELECT display_name FROM public.provider_profiles WHERE user_id = $1;`,
      [CLIENT_ROGUE_ID],
    );
    assert.equal(checkAfter.rows[0].display_name, 'Client Rogue Injecte');

    // 2. Un compte provider peut insérer et mettre à jour sa propre fiche provider_profiles
    await asRole(db, 'authenticated', NEW_PROVIDER_ID, async (tx) => {
      await tx.query(
        `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune)
         VALUES ($1, 'Atelier Bandal', 'Plomberie', 'Bandal');`,
        [NEW_PROVIDER_ID],
      );
      const upd = await tx.query<{ display_name: string }>(
        `UPDATE public.provider_profiles SET display_name = 'Atelier Bandal Pro' WHERE user_id = $1 RETURNING display_name;`,
        [NEW_PROVIDER_ID],
      );
      assert.equal(upd.rows[0].display_name, 'Atelier Bandal Pro');
    });

    // 3. Vérifier que public_profiles, provider_profiles_public_read et provider_profiles_authenticated_read sont préservés
    const anonVisible = await asRole(db, 'anon', null, async (tx) => {
      const vp = await tx.query<{ id: string }>(`SELECT id FROM public.public_profiles;`);
      const pp = await tx.query<{ user_id: string }>(`SELECT user_id FROM public.provider_profiles;`);
      return { vp: vp.rows, pp: pp.rows };
    });
    assert.deepEqual(anonVisible.vp, [{ id: ACTIVE_PROVIDER_ID }]);
    assert.deepEqual(anonVisible.pp, [{ user_id: ACTIVE_PROVIDER_ID }]);
  } finally {
    await db.close();
  }
});

test('PGlite Role Separation 3 - provider_services et service_areas : CRUD réservé aux providers + lecture publique Recherche/Accueil', async () => {
  const db = await createHardenedDatabase();
  try {
    // 1. Politiques séparées bien présentes
    const policiesRes = await db.query<{ tablename: string; policyname: string; cmd: string }>(`
      SELECT tablename, policyname, cmd
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public'
        AND tablename IN ('provider_services', 'service_areas')
      ORDER BY tablename, policyname;
    `);
    const servicePolicies = policiesRes.rows
      .filter((r) => r.tablename === 'provider_services')
      .map((r) => `${r.policyname}:${r.cmd}`);
    const areaPolicies = policiesRes.rows
      .filter((r) => r.tablename === 'service_areas')
      .map((r) => `${r.policyname}:${r.cmd}`);

    assert.deepEqual(servicePolicies, [
      'provider_services_owner_delete:DELETE',
      'provider_services_owner_insert:INSERT',
      'provider_services_owner_select:SELECT',
      'provider_services_owner_update:UPDATE',
      'provider_services_public_read:SELECT',
    ]);
    assert.deepEqual(areaPolicies, [
      'service_areas_owner_delete:DELETE',
      'service_areas_owner_insert:INSERT',
      'service_areas_owner_update:UPDATE',
      'service_areas_owner_select:SELECT',
      'service_areas_public_read:SELECT',
    ].sort());

    // 2. Recherche publique (anon et client authentifié) ne voit QUE les services/zones du provider actif+visible
    for (const caller of [
      { role: 'anon' as const, uid: null },
      { role: 'authenticated' as const, uid: CLIENT_A_ID },
    ]) {
      const visibleData = await asRole(db, caller.role, caller.uid, async (tx) => {
        const s = await tx.query<{ provider_id: string }>(`SELECT provider_id FROM public.provider_services;`);
        const a = await tx.query<{ provider_id: string }>(`SELECT provider_id FROM public.service_areas;`);
        return { s: s.rows, a: a.rows };
      });
      assert.deepEqual(visibleData.s, [{ provider_id: ACTIVE_PROVIDER_ID }]);
      assert.deepEqual(visibleData.a, [{ provider_id: ACTIVE_PROVIDER_ID }]);
    }

    // 3. Un client ne peut ni insérer, ni modifier, ni supprimer dans provider_services / service_areas (ni voir sa ligne rogue via owner_select)
    const rogueRead = await asRole(db, 'authenticated', CLIENT_ROGUE_ID, async (tx) => {
      const s = await tx.query<{ provider_id: string }>(
        `SELECT provider_id FROM public.provider_services WHERE provider_id = $1;`,
        [CLIENT_ROGUE_ID],
      );
      const a = await tx.query<{ provider_id: string }>(
        `SELECT provider_id FROM public.service_areas WHERE provider_id = $1;`,
        [CLIENT_ROGUE_ID],
      );
      return { s: s.rows, a: a.rows };
    });
    assert.deepEqual(rogueRead.s, []);
    assert.deepEqual(rogueRead.a, []);

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', CLIENT_ROGUE_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.provider_services (provider_id, category_id, title) VALUES ($1, $2, 'Pirate');`,
            [CLIENT_ROGUE_ID, CATEGORY_ID],
          );
        }),
      /row-level security/i,
    );

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', CLIENT_ROGUE_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.service_areas (provider_id, commune) VALUES ($1, 'Gombe');`,
            [CLIENT_ROGUE_ID],
          );
        }),
      /row-level security/i,
    );

    // 4. Un provider pending ou actif peut gérer ses propres services et zones (SELECT, INSERT, UPDATE, DELETE)
    await asRole(db, 'authenticated', PENDING_PROVIDER_ID, async (tx) => {
      const ownServices = await tx.query<{ id: string }>(
        `SELECT id FROM public.provider_services WHERE provider_id = $1;`,
        [PENDING_PROVIDER_ID],
      );
      assert.equal(ownServices.rows.length, 1);

      const ins = await tx.query<{ id: string }>(
        `INSERT INTO public.provider_services (provider_id, category_id, title) VALUES ($1, $2, 'Nouveau service') RETURNING id;`,
        [PENDING_PROVIDER_ID, CATEGORY_ID],
      );
      const newServiceId = ins.rows[0].id;

      await tx.query(
        `UPDATE public.provider_services SET title = 'Service mis a jour' WHERE id = $1;`,
        [newServiceId],
      );
      const del = await tx.query<{ id: string }>(
        `DELETE FROM public.provider_services WHERE id = $1 RETURNING id;`,
        [newServiceId],
      );
      assert.equal(del.rows.length, 1);

      const areaIns = await tx.query<{ id: string }>(
        `INSERT INTO public.service_areas (provider_id, commune) VALUES ($1, 'Ngaliema') RETURNING id;`,
        [PENDING_PROVIDER_ID],
      );
      await tx.query(`UPDATE public.service_areas SET commune = 'Kintambo' WHERE id = $1;`, [
        areaIns.rows[0].id,
      ]);
      const areaDel = await tx.query<{ id: string }>(
        `DELETE FROM public.service_areas WHERE id = $1 RETURNING id;`,
        [areaIns.rows[0].id],
      );
      assert.equal(areaDel.rows.length, 1);
    });
  } finally {
    await db.close();
  }
});

test('PGlite Role Separation 4 - missions_client_insert exige un compte client et un prestataire actif, visible et éligible', async () => {
  const db = await createHardenedDatabase();
  try {
    // 1. Client valide -> Prestataire actif et visible : SUCCÈS
    const created = await asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
      return tx.query<{ id: string; status: string }>(
        `INSERT INTO public.missions (client_id, provider_id, title, description)
         VALUES ($1, $2, 'Fuite cuisine', 'Intervention urgente')
         RETURNING id, status;`,
        [CLIENT_A_ID, ACTIVE_PROVIDER_ID],
      );
    });
    assert.equal(created.rows.length, 1);
    assert.equal(created.rows[0].status, 'requested');

    // 2. Un compte provider ne peut PAS créer de mission en tant que client
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', PENDING_PROVIDER_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.missions (client_id, provider_id, title)
             VALUES ($1, $2, 'Provider se faisant passer pour client');`,
            [PENDING_PROVIDER_ID, ACTIVE_PROVIDER_ID],
          );
        }),
      /row-level security/i,
    );

    // 3. Un client ne peut PAS cibler un compte client rogue ayant une fiche provider_profiles
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
          await tx.query(
            `INSERT INTO public.missions (client_id, provider_id, title)
             VALUES ($1, $2, 'Vers client rogue');`,
            [CLIENT_A_ID, CLIENT_ROGUE_ID],
          );
        }),
      /row-level security/i,
    );

    // 4. Un client ne peut PAS cibler un prestataire pending, masqué ou suspendu
    for (const ineligibleProvider of [PENDING_PROVIDER_ID, HIDDEN_PROVIDER_ID, SUSPENDED_PROVIDER_ID]) {
      await assert.rejects(
        () =>
          asRole(db, 'authenticated', CLIENT_A_ID, async (tx) => {
            await tx.query(
              `INSERT INTO public.missions (client_id, provider_id, title)
               VALUES ($1, $2, 'Vers prestataire non eligible');`,
              [CLIENT_A_ID, ineligibleProvider],
            );
          }),
        /row-level security/i,
      );
    }
  } finally {
    await db.close();
  }
});
