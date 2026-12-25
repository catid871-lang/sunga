import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  fetchActiveProvidersWithClient,
  PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS,
  ProviderQueryClient,
  searchProvidersWithClient,
} from '../services/providerService';
import { DEMO_PROVIDERS } from '../data/sungaMockData';
import { INITIAL_SEARCH_FILTERS, ProviderSearchFilters } from './sungaLogic';

interface DatasetFixture {
  categories?: Record<string, unknown>[];
  public_profiles?: Record<string, unknown>[];
  provider_profiles?: Record<string, unknown>[];
  provider_services?: Record<string, unknown>[];
  service_areas?: Record<string, unknown>[];
  reviews?: Record<string, unknown>[];
  provider_media?: Record<string, unknown>[];
  failTable?: 'public_profiles' | 'provider_profiles';
  failMessage?: string;
  respectQueryFilters?: boolean;
}

/**
 * Client Supabase simulé fidèle au comportement PostgREST (.select, .eq, .in, .gte, .lte, .order, .range).
 * Permet d'exposer volontairement des lignes interdites (client, pending, suspended, is_visible=false)
 * afin de prouver que la requête ET la logique métier les excluent strictement.
 */
function createSearchMockClient(
  fixture: DatasetFixture,
  tracker?: {
    queriedTables: string[];
    capturedFilters: Array<{ table: string; op: string; col: string; val: unknown }>;
    capturedSelects?: Array<{ table: string; cols: string }>;
  },
): ProviderQueryClient {
  const respectFilters = fixture.respectQueryFilters !== false;

  const makeChain = (table: string) => {
    let rows: Record<string, unknown>[] = [
      ...((fixture[table as keyof DatasetFixture] as Record<string, unknown>[] | undefined) ?? []),
    ];
    let rangeBounds: { from: number; to: number } | null = null;
    let selectedMainProfession = false;
    let wantSingle = false;

    const chain: Record<string, unknown> = {
      select: (cols: string) => {
        tracker?.capturedSelects?.push({ table, cols });
        if (table === 'provider_profiles' && cols.includes('main_profession')) {
          selectedMainProfession = true;
        }
        return chain;
      },
      eq: (col: string, val: unknown) => {
        tracker?.capturedFilters.push({ table, op: 'eq', col, val });
        if (respectFilters) {
          rows = rows.filter((r) => r[col] === val);
        }
        return chain;
      },
      in: (col: string, vals: readonly unknown[]) => {
        tracker?.capturedFilters.push({ table, op: 'in', col, val: vals });
        if (respectFilters) {
          const set = new Set(vals);
          rows = rows.filter((r) => set.has(r[col]));
        }
        return chain;
      },
      gte: (col: string, val: unknown) => {
        tracker?.capturedFilters.push({ table, op: 'gte', col, val });
        if (respectFilters && typeof val === 'number') {
          rows = rows.filter((r) => typeof r[col] === 'number' && (r[col] as number) >= val);
        }
        return chain;
      },
      lte: (col: string, val: unknown) => {
        tracker?.capturedFilters.push({ table, op: 'lte', col, val });
        if (respectFilters && typeof val === 'number') {
          rows = rows.filter((r) => typeof r[col] === 'number' && (r[col] as number) <= val);
        }
        return chain;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        const asc = opts?.ascending !== false;
        rows = [...rows].sort((a, b) => {
          const va = a[col];
          const vb = b[col];
          if (va === vb) return 0;
          if (va === null || va === undefined) return 1;
          if (vb === null || vb === undefined) return -1;
          return va < vb ? (asc ? -1 : 1) : asc ? 1 : -1;
        });
        return chain;
      },
      range: (from: number, to: number) => {
        rangeBounds = { from, to };
        return chain;
      },
      maybeSingle: () => {
        wantSingle = true;
        return chain;
      },
      then: (
        onFulfilled: (value: {
          data: unknown;
          error: { message?: string } | null;
          count?: number | null;
        }) => unknown,
      ) => {
        if (selectedMainProfession) {
          return Promise.resolve(
            onFulfilled({
              data: null,
              error: { message: 'column provider_profiles.main_profession does not exist' },
              count: null,
            }),
          );
        }
        if (fixture.failTable === table) {
          return Promise.resolve(
            onFulfilled({
              data: null,
              error: { message: fixture.failMessage ?? `Erreur distante sur ${table}` },
              count: null,
            }),
          );
        }
        const totalCount = rows.length;
        const sliced = rangeBounds ? rows.slice(rangeBounds.from, rangeBounds.to + 1) : rows;
        return Promise.resolve(
          onFulfilled({
            data: wantSingle ? (sliced[0] ?? null) : sliced,
            error: null,
            count: totalCount,
          }),
        );
      },
    };
    return chain;
  };

  return {
    from: (table: string) => {
      tracker?.queriedTables.push(table);
      if (table === 'profiles') {
        throw new Error('Interdiction absolue de lire la table privée public.profiles');
      }
      return makeChain(table);
    },
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({
          data: { signedUrl: `https://signed.sunga.test/storage/v1/object/sign/sunga-provider-media/${path}` },
          error: null,
        }),
      }),
    },
  };
}

const BASE_FIXTURE: DatasetFixture = {
  categories: [
    { id: 'cat-plomb', name: 'Plomberie', slug: 'plomberie', is_active: true },
    { id: 'cat-elec', name: 'Électricité', slug: 'electricite', is_active: true },
    { id: 'cat-info', name: 'Informatique', slug: 'informatique', is_active: true },
  ],
  public_profiles: [
    {
      id: 'prov-active-verified',
      first_name: 'Patrick',
      last_name: 'Mbuyi',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      avatar_path: 'prov-active-verified/avatar.jpg',
      account_type: 'provider',
    },
    {
      id: 'prov-approved-unverified',
      first_name: 'Chantal',
      last_name: 'Nzita',
      commune: 'Ngaliema',
      neighborhood: 'Ma Campagne',
      avatar_path: null,
      account_type: 'provider',
    },
    {
      id: 'client-user-1',
      first_name: 'Client',
      last_name: 'Ordinaire',
      commune: 'Gombe',
      neighborhood: 'Centre',
      avatar_path: null,
      account_type: 'client',
    },
    {
      id: 'prov-pending',
      first_name: 'Pending',
      last_name: 'User',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      account_type: 'provider',
    },
    {
      id: 'prov-suspended',
      first_name: 'Suspended',
      last_name: 'User',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      account_type: 'provider',
    },
    {
      id: 'prov-invisible',
      first_name: 'Hidden',
      last_name: 'User',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      account_type: 'provider',
    },
  ],
  provider_profiles: [
    {
      user_id: 'prov-active-verified',
      display_name: 'Atelier Mbuyi',
      bio: 'Installation et réparation de tuyauterie.',
      years_experience: 7,
      min_price: 25000,
      currency: 'CDF',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      is_visible: true,
      account_status: 'active',
      verification_badge_status: 'verified',
      avatar_path: 'https://cdn.sunga.test/avatars/patrick.jpg',
      created_at: '2026-12-10T10:00:00Z',
    },
    {
      user_id: 'prov-approved-unverified',
      display_name: null,
      bio: 'Tableaux et dépannage.',
      years_experience: 4,
      min_price: 15000,
      currency: 'CDF',
      commune: 'Ngaliema',
      neighborhood: 'Ma Campagne',
      is_visible: true,
      account_status: 'approved',
      verification_badge_status: 'pending',
      avatar_path: null,
      created_at: '2026-12-11T10:00:00Z',
    },
    {
      user_id: 'client-user-1',
      display_name: 'Compte Client',
      commune: 'Gombe',
      neighborhood: 'Centre',
      is_visible: true,
      account_status: 'active',
      verification_badge_status: 'verified',
      created_at: '2026-12-12T10:00:00Z',
    },
    {
      user_id: 'prov-pending',
      display_name: 'En Attente',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      is_visible: true,
      account_status: 'pending',
      verification_badge_status: 'unverified',
      created_at: '2026-12-12T10:00:00Z',
    },
    {
      user_id: 'prov-suspended',
      display_name: 'Compte Suspendu',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      is_visible: true,
      account_status: 'suspended',
      verification_badge_status: 'verified',
      created_at: '2026-12-12T10:00:00Z',
    },
    {
      user_id: 'prov-invisible',
      display_name: 'Profil Masqué',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      is_visible: false,
      account_status: 'active',
      verification_badge_status: 'verified',
      created_at: '2026-12-12T10:00:00Z',
    },
  ],
  provider_services: [
    {
      id: 'srv-1',
      provider_id: 'prov-active-verified',
      category_id: 'cat-plomb',
      title: 'Détection fuite d’eau',
      is_active: true,
    },
    {
      id: 'srv-2',
      provider_id: 'prov-approved-unverified',
      category_id: 'cat-elec',
      title: 'Installation solaire',
      is_active: true,
    },
  ],
  service_areas: [
    { id: 'area-1', provider_id: 'prov-active-verified', commune: 'Lingwala' },
  ],
  reviews: [
    {
      id: 'rev-1',
      provider_id: 'prov-active-verified',
      status: 'published',
      rating: 5,
      comment: 'Intervention rapide et propre.',
      created_at: '2026-12-15T09:00:00Z',
    },
    {
      id: 'rev-hidden',
      provider_id: 'prov-approved-unverified',
      status: 'pending',
      rating: 5,
      comment: 'Avis non publié',
    },
  ],
  provider_media: [
    {
      id: 'med-1',
      provider_id: 'prov-active-verified',
      object_path: 'prov-active-verified/photo1.jpg',
      media_url: 'prov-active-verified/photo1.jpg',
      caption: 'Chantier Gombe',
      title: 'Chantier Gombe',
      is_visible: true,
      is_approved: true,
    },
  ],
};

test('1. Seuls les prestataires actifs/approuvés et visibles apparaissent avec vrai avatar et badge vérifié exact', async () => {
  const tracker = { queriedTables: [] as string[], capturedFilters: [] as Array<{ table: string; op: string; col: string; val: unknown }> };
  const client = createSearchMockClient(BASE_FIXTURE, tracker);

  const res = await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS);

  assert.equal(res.isConfigured, true);
  assert.equal(res.error, undefined);
  assert.equal(tracker.queriedTables.includes('profiles'), false);
  assert.equal(res.providers.length, 2);

  const ids = res.providers.map((p) => p.id);
  assert.ok(ids.includes('prov-active-verified'));
  assert.ok(ids.includes('prov-approved-unverified'));

  const verifiedProv = res.providers.find((p) => p.id === 'prov-active-verified')!;
  assert.equal(verifiedProv.fullName, 'Atelier Mbuyi');
  assert.equal(verifiedProv.searchablePersonName, 'Patrick Mbuyi');
  assert.equal(verifiedProv.avatarMediaUrl, 'https://cdn.sunga.test/avatars/patrick.jpg');
  assert.equal(verifiedProv.isVerified, true);
  assert.equal(verifiedProv.rating, 5);
  assert.equal(verifiedProv.reviewCount, 1);
  assert.equal(verifiedProv.isDemo, false);
  assert.equal('email' in verifiedProv, false);

  const unverifiedProv = res.providers.find((p) => p.id === 'prov-approved-unverified')!;
  assert.equal(unverifiedProv.fullName, 'Chantal Nzita');
  assert.equal(unverifiedProv.isVerified, false);
  assert.equal(unverifiedProv.hasRating, false);
  assert.equal(unverifiedProv.reviewCount, 0);

  // Vérifie que la requête Supabase filtre bien account_type='provider', account_status IN ('approved','active') et is_visible=true
  assert.ok(
    tracker.capturedFilters.some(
      (f) => f.table === 'public_profiles' && f.col === 'account_type' && f.val === 'provider',
    ),
  );
  assert.ok(
    tracker.capturedFilters.some(
      (f) => f.table === 'provider_profiles' && f.col === 'is_visible' && f.val === true,
    ),
  );
});

test('2-5. Clients, prestataires pending, suspended/disabled et is_visible=false sont strictement exclus même si le backend fuitait', async () => {
  const client = createSearchMockClient({
    ...BASE_FIXTURE,
    provider_profiles: [
      ...BASE_FIXTURE.provider_profiles!,
      {
        user_id: 'prov-disabled',
        display_name: 'Désactivé',
        commune: 'Gombe',
        is_visible: true,
        account_status: 'disabled',
        verification_badge_status: 'verified',
      },
    ],
    public_profiles: [
      ...BASE_FIXTURE.public_profiles!,
      {
        id: 'prov-disabled',
        first_name: 'Disabled',
        last_name: 'User',
        account_type: 'provider',
      },
    ],
    // Même si une vue ou un client renvoyait sans filtrer côté serveur, la garde JS les exclut absolument
    respectQueryFilters: false,
  });

  const res = await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS);
  const ids = res.providers.map((p) => p.id);

  assert.equal(ids.includes('client-user-1'), false);
  assert.equal(ids.includes('prov-pending'), false);
  assert.equal(ids.includes('prov-suspended'), false);
  assert.equal(ids.includes('prov-disabled'), false);
  assert.equal(ids.includes('prov-invisible'), false);
  assert.deepEqual(ids.sort(), ['prov-active-verified', 'prov-approved-unverified']);
});

test('6. Les filtres (nom, prénom, métier, catégorie, commune/service_areas, quartier, vérifiés, pagination) fonctionnent exactement', async () => {
  const client = createSearchMockClient(BASE_FIXTURE);

  // Recherche par prénom (même si display_name est "Atelier Mbuyi")
  const byFirstName = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    query: 'Patrick',
  });
  assert.deepEqual(
    byFirstName.providers.map((p) => p.id),
    ['prov-active-verified'],
  );

  // Recherche par titre de service (provider_services)
  const byServiceTitle = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    query: 'solaire',
  });
  assert.deepEqual(
    byServiceTitle.providers.map((p) => p.id),
    ['prov-approved-unverified'],
  );

  // Filtre par catégorie résolue depuis provider_services + categories
  const byCategory = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    categoryId: 'electricite',
  });
  assert.deepEqual(
    byCategory.providers.map((p) => p.id),
    ['prov-approved-unverified'],
  );

  // Filtre par commune secondaire via service_areas
  const byAreaCommune = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    commune: 'Lingwala',
  });
  assert.deepEqual(
    byAreaCommune.providers.map((p) => p.id),
    ['prov-active-verified'],
  );

  // Filtre par quartier + vérifié uniquement
  const byQuartier = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    quartier: 'Ma Campagne',
  });
  assert.deepEqual(
    byQuartier.providers.map((p) => p.id),
    ['prov-approved-unverified'],
  );

  const verifiedOnly = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    verifiedOnly: true,
  });
  assert.deepEqual(
    verifiedOnly.providers.map((p) => p.id),
    ['prov-active-verified'],
  );

  // Pagination (pageSize = 1 sur 2 prestataires éligibles)
  const page1 = await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS, {
    page: 1,
    pageSize: 1,
  });
  assert.equal(page1.providers.length, 1);
  assert.equal(page1.totalCount, 2);
  assert.equal(page1.hasMore, true);

  const page2 = await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS, {
    page: 2,
    pageSize: 1,
  });
  assert.equal(page2.providers.length, 1);
  assert.equal(page2.hasMore, false);
  assert.notEqual(page1.providers[0].id, page2.providers[0].id);
});

test('7. Une recherche sans résultat ou une base vide ne retourne aucune donnée fictive DEMO_PROVIDERS', async () => {
  const client = createSearchMockClient(BASE_FIXTURE);
  const noMatchFilters: ProviderSearchFilters = {
    ...INITIAL_SEARCH_FILTERS,
    query: 'MétierInexistantXYZ',
  };

  const noMatch = await searchProvidersWithClient(client, noMatchFilters);
  assert.equal(noMatch.error, undefined);
  assert.equal(noMatch.providers.length, 0);
  assert.equal(noMatch.totalCount, 0);
  assert.equal(noMatch.hasMore, false);

  const emptyClient = createSearchMockClient({
    categories: [],
    public_profiles: [],
    provider_profiles: [],
  });
  const emptyRes = await searchProvidersWithClient(emptyClient, INITIAL_SEARCH_FILTERS);
  assert.equal(emptyRes.providers.length, 0);
  for (const demo of DEMO_PROVIDERS) {
    assert.equal(
      emptyRes.providers.some((p) => p.id === demo.id),
      false,
    );
  }
});

test('8. Une erreur Supabase est remontée explicitement sans jamais basculer vers DEMO_PROVIDERS', async () => {
  const pubErrClient = createSearchMockClient({
    ...BASE_FIXTURE,
    failTable: 'public_profiles',
    failMessage: 'Failed to fetch',
  });
  const pubErrRes = await searchProvidersWithClient(pubErrClient, INITIAL_SEARCH_FILTERS);
  assert.equal(pubErrRes.providers.length, 0);
  assert.equal(pubErrRes.totalCount, 0);
  assert.equal(pubErrRes.hasMore, false);
  assert.ok(pubErrRes.error && pubErrRes.error.length > 0);

  const ppErrClient = createSearchMockClient({
    ...BASE_FIXTURE,
    failTable: 'provider_profiles',
    failMessage: 'permission denied for table provider_profiles',
  });
  const ppErrRes = await searchProvidersWithClient(ppErrClient, INITIAL_SEARCH_FILTERS);
  assert.equal(ppErrRes.providers.length, 0);
  assert.ok(ppErrRes.error && ppErrRes.error.includes('Accès refusé'));
});

test('9. Phase 2.4.1 : Aucune requête de recherche n utilise select("*") et provider_profiles demande uniquement les colonnes nécessaires', async () => {
  const tracker = {
    queriedTables: [] as string[],
    capturedFilters: [] as Array<{ table: string; op: string; col: string; val: unknown }>,
    capturedSelects: [] as Array<{ table: string; cols: string }>,
  };
  const client = createSearchMockClient(BASE_FIXTURE, tracker);
  await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS);

  assert.ok(tracker.capturedSelects.length >= 6);
  for (const s of tracker.capturedSelects) {
    assert.equal(s.cols.includes('*'), false, `${s.table} ne doit pas utiliser select('*')`);
    assert.equal(s.cols.includes('email'), false, `${s.table} ne doit jamais demander email`);
  }

  const ppSelect = tracker.capturedSelects.find((s) => s.table === 'provider_profiles');
  assert.ok(ppSelect);
  assert.equal(ppSelect.cols, PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS);

  const catSelect = tracker.capturedSelects.find((s) => s.table === 'categories');
  assert.ok(catSelect);
  assert.equal(catSelect.cols.includes('icon'), false);
});

test('10. Phase 2.4.1 (PostgreSQL réel PGlite) : la migration idempotente public_profiles exclut tout client même avec un profil prestataire actif', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
      END $$;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;
      GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
      CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text UNIQUE NOT NULL);
      CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
      $$;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT NULLIF(COALESCE(auth.jwt() ->> 'sub', current_setting('request.jwt.claim.sub', true)), '')::uuid;
      $$;
      CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean NOT NULL DEFAULT false);
      CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE, name text NOT NULL, owner uuid, created_at timestamptz NOT NULL DEFAULT now());
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT string_to_array(name, '/'); $$;
      GRANT SELECT ON storage.buckets TO anon, authenticated, service_role;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
      GRANT ALL ON storage.buckets, storage.objects TO service_role;
    `);

    const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
    await db.exec(fs.readFileSync(path.join(migrationsDir, '20261213_sunga_production_schema.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(migrationsDir, '20261213_add_profiles_avatar_path.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(migrationsDir, '20261213_security_and_rls_hardening.sql'), 'utf8'));

    const CLIENT_ROGUE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const REAL_PROVIDER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const PENDING_PROVIDER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const HIDDEN_PROVIDER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const ORDINARY_CLIENT_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const ADMIN_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

    await db.query(
      `INSERT INTO auth.users (id, email) VALUES
        ($1, 'client.rogue@sunga.cd'),
        ($2, 'real.provider@sunga.cd'),
        ($3, 'pending.provider@sunga.cd'),
        ($4, 'hidden.provider@sunga.cd'),
        ($5, 'ordinary.client@sunga.cd'),
        ($6, 'admin@sunga.cd');`,
      [CLIENT_ROGUE_ID, REAL_PROVIDER_ID, PENDING_PROVIDER_ID, HIDDEN_PROVIDER_ID, ORDINARY_CLIENT_ID, ADMIN_ID],
    );
    await db.query(
      `INSERT INTO public.profiles (id, email, account_type, first_name, last_name, commune, neighborhood) VALUES
        ($1, 'client.rogue@sunga.cd', 'client', 'Client', 'Intrus', 'Gombe', 'Centre'),
        ($2, 'real.provider@sunga.cd', 'provider', 'Patrick', 'Mbuyi', 'Gombe', 'Socimat'),
        ($3, 'pending.provider@sunga.cd', 'provider', 'EnAttente', 'Test', 'Gombe', 'Socimat'),
        ($4, 'hidden.provider@sunga.cd', 'provider', 'Cache', 'Test', 'Gombe', 'Socimat'),
        ($5, 'ordinary.client@sunga.cd', 'client', 'Lecteur', 'Client', 'Gombe', 'Centre'),
        ($6, 'admin@sunga.cd', 'client', 'Admin', 'Sunga', 'Gombe', 'Centre');`,
      [CLIENT_ROGUE_ID, REAL_PROVIDER_ID, PENDING_PROVIDER_ID, HIDDEN_PROVIDER_ID, ORDINARY_CLIENT_ID, ADMIN_ID],
    );
    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE service_role;`);
      await tx.query(`SELECT pg_catalog.set_config('request.jwt.claims', $1, true);`, [
        JSON.stringify({ role: 'service_role' }),
      ]);
      await tx.query(`INSERT INTO public.admin_users (user_id, role) VALUES ($1, 'admin');`, [ADMIN_ID]);
      await tx.query(
        `INSERT INTO public.provider_profiles (user_id, display_name, main_profession, commune, is_visible, account_status, verification_badge_status) VALUES
          ($1, 'Client Rogue', 'Plombier', 'Gombe', true, 'approved', 'verified'),
          ($2, 'Atelier Mbuyi', 'Plombier', 'Gombe', true, 'approved', 'verified'),
          ($3, 'Prestataire Pending', 'Plombier', 'Gombe', true, 'pending', 'unverified'),
          ($4, 'Prestataire Masqué', 'Plombier', 'Gombe', false, 'approved', 'verified');`,
        [CLIENT_ROGUE_ID, REAL_PROVIDER_ID, PENDING_PROVIDER_ID, HIDDEN_PROVIDER_ID],
      );
    });

    // Exécution de la nouvelle migration idempotente (2 fois pour prouver l'idempotence)
    const migration243 = fs.readFileSync(
      path.join(migrationsDir, '20261223_public_profiles_provider_hardening.sql'),
      'utf8',
    );
    await db.exec(migration243);
    await db.exec(migration243);

    // Vérification des options de vue (security_barrier=true & security_invoker=true) et des colonnes conservées
    const viewOptsRes = await db.query<{ reloptions: string[] | null }>(
      `SELECT c.reloptions FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'public_profiles';`,
    );
    const relOptions = viewOptsRes.rows[0]?.reloptions ?? [];
    assert.equal(relOptions.includes('security_barrier=true'), true);
    assert.equal(relOptions.includes('security_invoker=true'), true);

    const colsRes = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'public_profiles' ORDER BY ordinal_position;`,
    );
    assert.deepEqual(
      colsRes.rows.map((r) => r.column_name),
      ['id', 'first_name', 'last_name', 'commune', 'neighborhood', 'avatar_path', 'account_type'],
    );

    // Vérification des permissions anon / authenticated conservées et zéro exposition de profiles
    const privs = await db.query<{ anon_view: boolean; auth_view: boolean; anon_profiles: boolean }>(`
      SELECT
        has_table_privilege('anon', 'public.public_profiles', 'SELECT') AS anon_view,
        has_table_privilege('authenticated', 'public.public_profiles', 'SELECT') AS auth_view,
        has_table_privilege('anon', 'public.profiles', 'SELECT') AS anon_profiles;
    `);
    assert.equal(privs.rows[0].anon_view, true);
    assert.equal(privs.rows[0].auth_view, true);
    assert.equal(privs.rows[0].anon_profiles, false);

    // Vérification des politiques RLS SELECT séparées anon / authenticated (sans public.is_admin pour anon) + conservation des politiques owner
    const policyRes = await db.query<{ policyname: string; cmd: string; roles: string; qual: string | null }>(
      `SELECT policyname, cmd, roles::text, qual FROM pg_catalog.pg_policies WHERE schemaname = 'public' AND tablename = 'provider_profiles' ORDER BY cmd, policyname;`,
    );
    const selectPolicies = policyRes.rows.filter((r) => r.cmd === 'SELECT');
    assert.deepEqual(
      selectPolicies.map((r) => r.policyname),
      ['provider_profiles_authenticated_read', 'provider_profiles_public_read'],
    );
    const anonSelectPolicy = selectPolicies.find((r) => r.policyname === 'provider_profiles_public_read')!;
    assert.equal(anonSelectPolicy.roles.includes('anon'), true);
    assert.equal((anonSelectPolicy.qual ?? '').includes('is_admin'), false);
    assert.equal(
      policyRes.rows.some((r) => r.policyname === 'Providers can insert their own provider profile'),
      true,
    );
    assert.equal(
      policyRes.rows.some((r) => r.policyname === 'Providers can update their own profile fields'),
      true,
    );

    // 1. Lecture en tant que rôle anon sur public_profiles ET provider_profiles (sans crash permission denied for function is_admin)
    const anonResults = await db.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE anon;');
      const vRows = await tx.query<{ id: string; account_type: string }>(
        `SELECT id, account_type FROM public.public_profiles;`,
      );
      const ppRows = await tx.query<{ user_id: string }>(
        `SELECT user_id FROM public.provider_profiles;`,
      );
      return { vRows: vRows.rows, ppRows: ppRows.rows };
    });
    assert.deepEqual(anonResults.vRows, [{ id: REAL_PROVIDER_ID, account_type: 'provider' }]);
    assert.deepEqual(anonResults.ppRows, [{ user_id: REAL_PROVIDER_ID }]);

    // 2. Client authentifié ne voit lui aussi que REAL_PROVIDER_ID sur public_profiles ET provider_profiles (jamais client rogue, pending ou masqué)
    const clientResults = await db.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE authenticated;');
      await tx.query(`SELECT pg_catalog.set_config('request.jwt.claims', $1, true);`, [
        JSON.stringify({ role: 'authenticated', sub: ORDINARY_CLIENT_ID }),
      ]);
      const vRows = await tx.query<{ id: string; account_type: string }>(
        `SELECT id, account_type FROM public.public_profiles;`,
      );
      const ppRows = await tx.query<{ user_id: string }>(
        `SELECT user_id FROM public.provider_profiles;`,
      );
      return { vRows: vRows.rows, ppRows: ppRows.rows };
    });
    assert.deepEqual(clientResults.vRows, [{ id: REAL_PROVIDER_ID, account_type: 'provider' }]);
    assert.deepEqual(clientResults.ppRows, [{ user_id: REAL_PROVIDER_ID }]);

    // 3. Prestataire pending voit son propre profil + REAL_PROVIDER_ID
    const pendingOwnerRows = await db.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE authenticated;');
      await tx.query(`SELECT pg_catalog.set_config('request.jwt.claims', $1, true);`, [
        JSON.stringify({ role: 'authenticated', sub: PENDING_PROVIDER_ID }),
      ]);
      const res = await tx.query<{ user_id: string }>(
        `SELECT user_id FROM public.provider_profiles ORDER BY user_id;`,
      );
      return res.rows;
    });
    assert.deepEqual(
      pendingOwnerRows.map((r) => r.user_id),
      [REAL_PROVIDER_ID, PENDING_PROVIDER_ID],
    );

    // 4. Administrateur authentifié voit toutes les lignes via public.is_admin()
    const adminPpRows = await db.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE authenticated;');
      await tx.query(`SELECT pg_catalog.set_config('request.jwt.claims', $1, true);`, [
        JSON.stringify({ role: 'authenticated', sub: ADMIN_ID }),
      ]);
      const res = await tx.query<{ user_id: string }>(`SELECT user_id FROM public.provider_profiles;`);
      return res.rows;
    });
    assert.equal(adminPpRows.length, 4);
  } finally {
    await db.close();
  }
});

test('11. Accueil (fetchActiveProvidersWithClient) ne lit jamais main_profession, exclut les clients et résout le métier depuis provider_services + categories', async () => {
  const tracker = {
    queriedTables: [] as string[],
    capturedFilters: [] as Array<{ table: string; op: string; col: string; val: unknown }>,
    capturedSelects: [] as Array<{ table: string; cols: string }>,
  };

  const client = createSearchMockClient(BASE_FIXTURE, tracker);
  const homeRes = await fetchActiveProvidersWithClient(client);

  assert.equal(homeRes.isConfigured, true);
  assert.equal(homeRes.error, undefined);
  assert.equal(tracker.queriedTables.includes('profiles'), false);
  assert.equal(
    PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS.includes('main_profession'),
    false,
  );
  for (const s of tracker.capturedSelects) {
    assert.equal(
      s.cols.includes('main_profession'),
      false,
      `${s.table} ne doit jamais sélectionner main_profession`,
    );
  }

  // Le compte client est strictement exclu sur Accueil même s'il possède une ligne provider_profiles active
  const ids = homeRes.providers.map((p) => p.id);
  assert.equal(ids.includes('client-user-1'), false);
  assert.equal(ids.includes('prov-pending'), false);
  assert.equal(ids.includes('prov-suspended'), false);
  assert.equal(ids.includes('prov-invisible'), false);
  assert.deepEqual(ids.sort(), ['prov-active-verified', 'prov-approved-unverified']);

  const verifiedProv = homeRes.providers.find((p) => p.id === 'prov-active-verified')!;
  assert.equal(verifiedProv.profession, 'Plomberie');
  assert.equal(verifiedProv.categoryId, 'plomberie');
  assert.equal(verifiedProv.categoryKnown, true);
  assert.deepEqual(verifiedProv.skills, ['Détection fuite d’eau']);

  const unverifiedProv = homeRes.providers.find((p) => p.id === 'prov-approved-unverified')!;
  assert.equal(unverifiedProv.profession, 'Électricité');
  assert.equal(unverifiedProv.categoryId, 'electricite');
  assert.equal(unverifiedProv.categoryKnown, true);
  assert.deepEqual(unverifiedProv.skills, ['Installation solaire']);
});

test('12. États métier sans service, sans catégorie et avec plusieurs services (Accueil et Recherche)', async () => {
  const edgeFixture: DatasetFixture = {
    categories: [
      { id: 'cat-plomb', name: 'Plomberie', slug: 'plomberie', is_active: true },
      { id: 'cat-elec', name: 'Électricité', slug: 'electricite', is_active: true },
    ],
    public_profiles: [
      {
        id: 'prov-no-service',
        first_name: 'Paul',
        last_name: 'Banza',
        commune: 'Gombe',
        neighborhood: 'Socimat',
        account_type: 'provider',
      },
      {
        id: 'prov-no-category',
        first_name: 'Marie',
        last_name: 'Kiala',
        commune: 'Limete',
        neighborhood: 'Résidentiel',
        account_type: 'provider',
      },
      {
        id: 'prov-multi-services',
        first_name: 'Kofi',
        last_name: 'Tshisekedi',
        commune: 'Ngaliema',
        neighborhood: 'Binza',
        account_type: 'provider',
      },
      {
        id: 'client-intrus',
        first_name: 'Client',
        last_name: 'Masqué',
        commune: 'Gombe',
        neighborhood: 'Centre',
        account_type: 'client',
      },
    ],
    provider_profiles: [
      {
        user_id: 'prov-no-service',
        display_name: 'Atelier Banza',
        commune: 'Gombe',
        neighborhood: 'Socimat',
        is_visible: true,
        account_status: 'active',
        verification_badge_status: 'verified',
      },
      {
        user_id: 'prov-no-category',
        display_name: 'Atelier Kiala',
        commune: 'Limete',
        neighborhood: 'Résidentiel',
        is_visible: true,
        account_status: 'approved',
        verification_badge_status: 'unverified',
      },
      {
        user_id: 'prov-multi-services',
        display_name: 'Multi Services Kin',
        commune: 'Ngaliema',
        neighborhood: 'Binza',
        is_visible: true,
        account_status: 'active',
        verification_badge_status: 'verified',
      },
      {
        user_id: 'client-intrus',
        display_name: 'Faux Prestataire',
        commune: 'Gombe',
        is_visible: true,
        account_status: 'active',
        verification_badge_status: 'verified',
      },
    ],
    provider_services: [
      {
        id: 'srv-nocat-1',
        provider_id: 'prov-no-category',
        category_id: null,
        title: 'Réparation climatiseur Split',
        is_active: true,
      },
      {
        id: 'srv-multi-1',
        provider_id: 'prov-multi-services',
        category_id: 'cat-plomb',
        title: 'Détection fuite d’eau',
        is_active: true,
      },
      {
        id: 'srv-multi-2',
        provider_id: 'prov-multi-services',
        category_id: 'cat-elec',
        title: 'Installation tableau électrique',
        is_active: true,
      },
      {
        id: 'srv-multi-3',
        provider_id: 'prov-multi-services',
        category_id: 'cat-plomb',
        title: 'Débouchage canalisation',
        is_active: true,
      },
    ],
  };

  const client = createSearchMockClient(edgeFixture);
  const homeRes = await fetchActiveProvidersWithClient(client);
  const searchRes = await searchProvidersWithClient(client, INITIAL_SEARCH_FILTERS);

  for (const res of [homeRes, searchRes]) {
    assert.equal(res.error, undefined);
    assert.equal(res.providers.some((p) => p.id === 'client-intrus'), false);
    assert.equal(res.providers.length, 3);

    const noService = res.providers.find((p) => p.id === 'prov-no-service')!;
    assert.equal(noService.profession, 'Métier non précisé');
    assert.deepEqual(noService.skills, []);
    assert.equal(noService.categoryKnown, false);
    assert.equal(noService.categoryId, 'autres');

    const noCategory = res.providers.find((p) => p.id === 'prov-no-category')!;
    assert.equal(noCategory.profession, 'Réparation climatiseur Split');
    assert.deepEqual(noCategory.skills, ['Réparation climatiseur Split']);
    assert.equal(noCategory.categoryKnown, false);
    assert.equal(noCategory.categoryId, 'autres');

    const multi = res.providers.find((p) => p.id === 'prov-multi-services')!;
    assert.equal(multi.profession, 'Plomberie · Électricité');
    assert.deepEqual(multi.skills, [
      'Détection fuite d’eau',
      'Installation tableau électrique',
      'Débouchage canalisation',
    ]);
    assert.equal(multi.categoryKnown, true);
    assert.equal(multi.categoryId, 'plomberie');
    assert.ok(multi.serviceCategoryIds?.includes('electricite'));
  }

  // Le filtre par deuxième catégorie trouve bien le prestataire multi-services
  const elecSearch = await searchProvidersWithClient(client, {
    ...INITIAL_SEARCH_FILTERS,
    categoryId: 'electricite',
  });
  assert.deepEqual(
    elecSearch.providers.map((p) => p.id),
    ['prov-multi-services'],
  );
});
