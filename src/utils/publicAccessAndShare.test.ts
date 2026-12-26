import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PGlite } from '@electric-sql/pglite';
import {
  buildPersonalQrFromUuid,
  buildPublicProfileUrl,
  isValidPublicCode,
  parseSungaQrPayload,
  SUNGA_QR_CANONICAL_ORIGIN,
} from '../qr/qrIdentity';
import {
  fetchMyPublicShareLinkWithClient,
  parsePublicProfilePath,
  resolvePublicProfileByCodeWithClient,
} from '../services/publicProfileShareService';
import { isPubliclyApprovedProviderMediaRow } from '../services/providerService';
import { resolveProviderVerificationState } from '../spaces/provider/ProviderDashboard';
import { PublicProfileRouteView } from '../components/profile/PublicProfileRouteView';
import { SupabaseChatClientLike } from '../chat/supabaseChatAdapter';

const AUTH_UID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_UID = '22222222-2222-4222-8222-222222222222';
const SUSPENDED_UID = '33333333-3333-4333-8333-333333333333';
const ADMIN_UID = '44444444-4444-4444-8444-444444444444';
const QR_UUID = '91111111-1111-4111-8111-111111111111';
const PROVIDER_QR_UUID = '92222222-2222-4222-8222-222222222222';
const PUBLIC_CODE = 'a8f3b2c1d9e047120123456789abcdef';

async function asRole<T>(
  db: PGlite,
  role: 'anon' | 'authenticated' | 'service_role',
  userId: string | null,
  fn: (tx: {
    query: <R = Record<string, unknown>>(
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: R[] }>;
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
        query: <R = Record<string, unknown>>(
          sql: string,
          params?: unknown[],
        ) => Promise<{ rows: R[] }>;
      },
    );
  });
}

test('1. Compte prestataire actif immédiatement sans badge bleu, et compte suspendu bloqué', () => {
  const active = resolveProviderVerificationState({
    accountStatus: 'active',
    verificationBadgeStatus: 'unverified',
    isVisible: true,
  });
  assert.equal(active.tone, 'active');
  assert.equal(active.isPublicVisible, true);
  assert.equal(active.isVerified, false);

  const rejected = resolveProviderVerificationState({
    accountStatus: 'active',
    verificationBadgeStatus: 'rejected',
    isVisible: true,
  });
  assert.equal(rejected.tone, 'active');
  assert.equal(rejected.isPublicVisible, true);
  assert.equal(rejected.isVerified, false);

  const suspended = resolveProviderVerificationState({
    accountStatus: 'suspended',
    verificationBadgeStatus: 'verified',
    isVisible: true,
  });
  assert.equal(suspended.tone, 'suspended');
  assert.equal(suspended.isPublicVisible, false);
  assert.equal(suspended.isVerified, false);
});

test('2. Lien public /u/CODE_PUBLIC (128 bits) unifié avec le QR code, sans UUID auth ni données sensibles', () => {
  assert.equal(isValidPublicCode(PUBLIC_CODE), true);
  assert.equal(PUBLIC_CODE.length, 32);
  assert.equal(isValidPublicCode('abc'), false);
  assert.equal(isValidPublicCode('../admin'), false);

  const canonicalUrl = buildPublicProfileUrl(PUBLIC_CODE);
  assert.equal(canonicalUrl, `${SUNGA_QR_CANONICAL_ORIGIN}/u/${PUBLIC_CODE}`);
  assert.equal(canonicalUrl.includes(AUTH_UID), false);

  const qr = buildPersonalQrFromUuid(QR_UUID, PUBLIC_CODE);
  assert.equal(qr.ok, true);
  assert.equal(qr.payloadUrl, canonicalUrl);
  assert.equal(qr.publicCode, PUBLIC_CODE);
  assert.equal(qr.qrCodeUuid, QR_UUID);

  const parsedNew = parseSungaQrPayload(canonicalUrl);
  assert.equal(parsedNew.valid, true);
  assert.equal(parsedNew.publicCode, PUBLIC_CODE);

  const parsedDeep = parseSungaQrPayload(`sunga://u/${PUBLIC_CODE}`);
  assert.equal(parsedDeep.valid, true);
  assert.equal(parsedDeep.publicCode, PUBLIC_CODE);

  const parsedLegacy = parseSungaQrPayload(`${SUNGA_QR_CANONICAL_ORIGIN}/q/${QR_UUID}`);
  assert.equal(parsedLegacy.valid, true);
  assert.equal(parsedLegacy.qrCodeUuid, QR_UUID);

  assert.equal(parseSungaQrPayload(`https://evil.example/u/${PUBLIC_CODE}`).valid, false);
  assert.equal(parseSungaQrPayload(`javascript:alert(1)`).valid, false);
  assert.equal(parsePublicProfilePath(`/u/${PUBLIC_CODE}`)?.code, PUBLIC_CODE);
  assert.equal(parsePublicProfilePath(`/q/${QR_UUID}`)?.source, 'legacy_qr');
  assert.equal(parsePublicProfilePath(`/other/path`), null);
});

test('3. Résolution publique hors connexion sans provider_id (client et prestataire)', async () => {
  const mockClient = {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
    },
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'get_my_public_share_identity') {
        return { data: [{ public_code: PUBLIC_CODE, qr_code: QR_UUID }], error: null };
      }
      if (fn === 'resolve_public_profile') {
        const code = String(args?.p_public_code ?? '');
        if (code === PUBLIC_CODE) {
          return {
            data: [
              {
                public_code: PUBLIC_CODE,
                account_type: 'client',
                first_name: 'Nadine',
                last_name: 'Kabila',
                display_name: 'Nadine Kabila',
                commune: 'Gombe',
                is_verified: false,
                is_available: true,
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      }
      return { data: null, error: { code: 'PGRST202', message: 'not found' } };
    },
  } as unknown as SupabaseChatClientLike;

  const shareRes = await fetchMyPublicShareLinkWithClient({
    client: mockClient,
    currentUserId: AUTH_UID,
  });
  assert.equal(shareRes.ok, true);
  assert.equal(shareRes.url, `${SUNGA_QR_CANONICAL_ORIGIN}/u/${PUBLIC_CODE}`);

  const found = await resolvePublicProfileByCodeWithClient({
    client: mockClient,
    code: PUBLIC_CODE,
    isAuthenticated: false,
  });
  assert.equal(found.status, 'found');
  if (found.status === 'found') {
    assert.equal(found.profile.accountType, 'client');
    assert.equal(found.profile.displayName, 'Nadine Kabila');
    assert.equal(found.profile.providerId, null);
  }

  const missing = await resolvePublicProfileByCodeWithClient({
    client: mockClient,
    code: 'ffffffffffffffffffffffffffffffff',
    isAuthenticated: false,
  });
  assert.equal(missing.status, 'unavailable');

  // SSR d'un profil prestataire sans provider_id : affiché comme prestataire, sans UUID exposé
  const providerHtml = renderToStaticMarkup(
    React.createElement(PublicProfileRouteView, {
      code: PUBLIC_CODE,
      isAuthenticated: false,
      onBackHome: () => {},
      onRequireLogin: () => {},
      initialResolved: {
        publicCode: PUBLIC_CODE,
        accountType: 'provider',
        firstName: 'Patrick',
        lastName: 'Mbuyi',
        displayName: 'Patrick Mbuyi',
        initials: 'PM',
        commune: 'Lingwala',
        neighborhood: 'Camp Luka',
        bio: 'Électricien bâtiment à Kinshasa.',
        avatarPath: null,
        yearsExperience: 6,
        minPrice: 25000,
        maxPrice: 90000,
        currency: 'CDF',
        isVerified: false,
        isAvailable: true,
        providerId: null,
      },
    }),
  );
  assert.match(providerHtml, /Patrick Mbuyi/);
  assert.match(providerHtml, /Prestataire SUNGA/);
  assert.match(providerHtml, /6 ans d’expérience/);
  assert.match(providerHtml, /Se connecter pour contacter/);
  assert.equal(providerHtml.includes(PROVIDER_UID), false);
});

test('4. Audit statique du brouillon SQL corrigé (vrais triggers app_private, 128 bits, zéro provider_id, zéro purge aveugle)', () => {
  assert.equal(
    isPubliclyApprovedProviderMediaRow({ is_visible: true, moderation_status: 'approved' }),
    true,
  );
  assert.equal(
    isPubliclyApprovedProviderMediaRow({ is_visible: true, moderation_status: 'rejected' }),
    false,
  );
  assert.equal(
    isPubliclyApprovedProviderMediaRow({ is_visible: true, moderation_status: 'hidden' }),
    false,
  );
  assert.equal(
    isPubliclyApprovedProviderMediaRow({ is_visible: false, moderation_status: 'approved' }),
    false,
  );

  const sqlPath = path.resolve(
    'supabase/migrations/20261226_public_access_verification_and_share_links_draft.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /CREATE OR REPLACE FUNCTION app_private\.protect_provider_moderation_fields\(\)/);
  assert.match(sql, /CREATE TRIGGER protect_provider_moderation_fields/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION app_private\.protect_provider_media_moderation\(\)/);
  assert.match(sql, /CREATE TRIGGER protect_provider_media_moderation/);
  assert.equal(sql.includes('CREATE OR REPLACE FUNCTION public.check_provider_profile_mutation'), false);
  assert.match(sql, /extensions\.gen_random_bytes\(16\)/);
  assert.equal(sql.includes('gen_random_bytes(8)'), false);
  assert.match(sql, /public\.verification_requests/);
  assert.match(sql, /'s1-verification-docs'/);
  assert.match(sql, /public = false/);
  assert.match(sql, /public\.is_admin\(\)/);
  assert.equal(sql.includes('admin_users'), false);
  assert.equal(sql.includes('CREATE OR REPLACE FUNCTION public.get_my_qr_code'), false);
  assert.equal(sql.includes('CREATE OR REPLACE FUNCTION public.resolve_user_qr_code'), false);
  assert.equal(sql.includes('FOR pol IN'), false);

  const resolveBlock = sql.slice(sql.indexOf('CREATE FUNCTION public.resolve_public_profile('));
  const returnsTable = resolveBlock.slice(0, resolveBlock.indexOf('LANGUAGE sql'));
  assert.equal(/\bprovider_id\b/.test(returnsTable), false);
  assert.equal(/\bemail\b|\bphone\b|\bphone_e164\b/.test(returnsTable), false);
});

test('5. Exécution PostgreSQL réelle (PGlite) du brouillon SQL corrigé sur schéma distant simulé', async () => {
  const db = new PGlite();

  try {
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
      CREATE SCHEMA IF NOT EXISTS extensions;
      CREATE SCHEMA IF NOT EXISTS app_private;

      GRANT USAGE ON SCHEMA public, auth, storage, extensions, app_private TO anon, authenticated, service_role;

      -- Équivalent déterministe/aléatoire léger de pgcrypto.gen_random_bytes(int) pour PGlite
      CREATE OR REPLACE FUNCTION extensions.gen_random_bytes(n integer)
      RETURNS bytea
      LANGUAGE sql
      VOLATILE
      AS $$
        SELECT decode(
          repeat(md5(random()::text || clock_timestamp()::text || n::text), ceil(n::numeric / 16.0)::integer),
          'hex'
        );
      $$;

      -- Vérification : si n=16, 16 octets exacts (32 hex chars)
      CREATE OR REPLACE FUNCTION extensions.gen_random_bytes(n integer)
      RETURNS bytea
      LANGUAGE sql
      VOLATILE
      AS $$
        SELECT substring(
          decode(
            md5(random()::text || clock_timestamp()::text) || md5(clock_timestamp()::text || random()::text),
            'hex'
          )
          FROM 1 FOR n
        );
      $$;

      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text UNIQUE NOT NULL);
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
      $$;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT NULLIF(COALESCE(auth.jwt() ->> 'sub', current_setting('request.jwt.claim.sub', true)), '')::uuid;
      $$;

      CREATE TABLE storage.buckets (
        id text PRIMARY KEY,
        name text NOT NULL,
        public boolean NOT NULL DEFAULT false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      CREATE TABLE storage.objects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id text NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE,
        name text NOT NULL,
        owner uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
        SELECT string_to_array(name, '/');
      $$;

      INSERT INTO storage.buckets (id, name, public) VALUES
        ('sunga-provider-media', 'sunga-provider-media', true),
        ('s1-verification-docs', 's1-verification-docs', false),
        ('sunga-chat-files', 'sunga-chat-files', false);

      -- Politique tierce (chat) qui DOIT survivre à la migration
      CREATE POLICY "Chat files member read" ON storage.objects
        FOR SELECT TO authenticated
        USING (bucket_id = 'sunga-chat-files' AND (storage.foldername(name))[1] = auth.uid()::text);

      -- Anciennes politiques permissives à supprimer
      CREATE POLICY "Anyone can view provider media" ON storage.objects
        FOR SELECT TO anon, authenticated
        USING (bucket_id = 'sunga-provider-media');

      -- Admin helper (sans table admin_users exposée)
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT auth.uid() = '${ADMIN_UID}'::uuid;
      $$;
      REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
      GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

      CREATE TABLE public.profiles (
        id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
        email text NOT NULL,
        phone_e164 text,
        account_type text NOT NULL CHECK (account_type IN ('client', 'provider')),
        first_name text NOT NULL,
        last_name text NOT NULL,
        commune text NOT NULL,
        neighborhood text,
        qr_code uuid UNIQUE DEFAULT gen_random_uuid()
      );
      ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
      GRANT SELECT ON public.profiles TO authenticated;

      CREATE FUNCTION app_private.is_provider_account(p_user_id uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_user_id AND p.account_type = 'provider');
      $$;
      GRANT EXECUTE ON FUNCTION app_private.is_provider_account(uuid) TO anon, authenticated, service_role;

      -- QR existant (doit rester intact et pointer vers la même ligne)
      CREATE FUNCTION public.get_my_qr_code() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT qr_code FROM public.profiles WHERE id = auth.uid();
      $$;
      CREATE FUNCTION public.resolve_user_qr_code(p_qr_code uuid)
      RETURNS TABLE (user_id uuid, first_name text, last_name text, account_type text)
      LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT id, first_name, last_name, account_type FROM public.profiles WHERE qr_code = p_qr_code;
      $$;
      GRANT EXECUTE ON FUNCTION public.get_my_qr_code() TO authenticated;
      GRANT EXECUTE ON FUNCTION public.resolve_user_qr_code(uuid) TO authenticated;

      CREATE TABLE public.provider_profiles (
        user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
        display_name text NOT NULL,
        main_profession text NOT NULL DEFAULT 'plombier',
        bio text,
        years_experience integer,
        min_price numeric,
        max_price numeric,
        currency text NOT NULL DEFAULT 'CDF',
        commune text NOT NULL,
        neighborhood text,
        avatar_path text,
        is_visible boolean NOT NULL DEFAULT false,
        account_status text NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending', 'approved', 'suspended')),
        verification_badge_status text NOT NULL DEFAULT 'unverified',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE public.provider_profiles ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Anyone can view visible provider profiles" ON public.provider_profiles FOR SELECT USING (true);
      GRANT SELECT, INSERT, UPDATE ON public.provider_profiles TO authenticated;
      GRANT SELECT ON public.provider_profiles TO anon;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
      GRANT SELECT ON storage.objects TO anon;

      -- Ancien trigger distant protect_provider_moderation_fields (à remplacer)
      CREATE FUNCTION app_private.protect_provider_moderation_fields()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.account_status := 'pending';
        NEW.is_visible := false;
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER protect_provider_moderation_fields
        BEFORE INSERT OR UPDATE ON public.provider_profiles
        FOR EACH ROW EXECUTE FUNCTION app_private.protect_provider_moderation_fields();

      CREATE TABLE public.provider_media (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
        media_type text NOT NULL CHECK (media_type IN ('photo', 'video')),
        object_path text NOT NULL,
        caption text,
        sort_order integer NOT NULL DEFAULT 0,
        is_visible boolean NOT NULL DEFAULT true,
        moderation_status text NOT NULL DEFAULT 'pending',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE public.provider_media ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Providers can manage their own media" ON public.provider_media FOR ALL USING (true);

      -- Ancien trigger distant protect_provider_media_moderation (à remplacer)
      CREATE FUNCTION app_private.protect_provider_media_moderation()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.moderation_status := 'pending';
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER protect_provider_media_moderation
        BEFORE INSERT OR UPDATE ON public.provider_media
        FOR EACH ROW EXECUTE FUNCTION app_private.protect_provider_media_moderation();

      -- Vraie table distante verification_requests (sans s1_)
      CREATE TABLE public.verification_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider_id uuid NOT NULL REFERENCES public.provider_profiles(user_id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'pending',
        review_note text,
        reviewed_at timestamptz
      );

      INSERT INTO auth.users (id, email) VALUES
        ('${AUTH_UID}', 'client@example.test'),
        ('${PROVIDER_UID}', 'provider@example.test'),
        ('${SUSPENDED_UID}', 'suspended@example.test'),
        ('${ADMIN_UID}', 'admin@example.test');

      INSERT INTO public.profiles (id, email, phone_e164, account_type, first_name, last_name, commune, neighborhood, qr_code) VALUES
        ('${AUTH_UID}', 'client@example.test', '+243810000001', 'client', 'Nadine', 'Kabila', 'Gombe', 'Centre', '${QR_UUID}'),
        ('${PROVIDER_UID}', 'provider@example.test', '+243810000002', 'provider', 'Patrick', 'Mbuyi', 'Lingwala', 'Camp Luka', '${PROVIDER_QR_UUID}'),
        ('${SUSPENDED_UID}', 'suspended@example.test', '+243810000003', 'provider', 'Jean', 'Bloqué', 'Kintambo', 'Magasin', gen_random_uuid()),
        ('${ADMIN_UID}', 'admin@example.test', '+243810000004', 'client', 'Admin', 'Sunga', 'Gombe', NULL, gen_random_uuid());

      ALTER TABLE public.provider_profiles DISABLE TRIGGER protect_provider_moderation_fields;
      INSERT INTO public.provider_profiles (user_id, display_name, commune, is_visible, account_status) VALUES
        ('${SUSPENDED_UID}', 'Jean Bloqué', 'Kintambo', false, 'suspended');
      ALTER TABLE public.provider_profiles ENABLE TRIGGER protect_provider_moderation_fields;
    `);

    // Exécuter la vraie migration corrigée (idempotente : deux fois de suite !)
    const migrationSql = fs.readFileSync(
      path.resolve('supabase/migrations/20261226_public_access_verification_and_share_links_draft.sql'),
      'utf8',
    );
    await db.exec(migrationSql);
    await db.exec(migrationSql);

    // 1. La politique `sunga-chat-files` a survécu ; la politique permissive provider media a disparu
    const policiesRes = await db.query<{ policyname: string; tablename: string }>(`
      SELECT tablename, policyname FROM pg_policies
      WHERE tablename IN ('objects', 'provider_profiles', 'provider_media')
    `);
    const policyNames = policiesRes.rows.map((r) => r.policyname);
    assert.ok(policyNames.includes('Chat files member read'));
    assert.equal(policyNames.includes('Anyone can view provider media'), false);
    assert.equal(policyNames.includes('Anyone can view visible provider profiles'), false);
    assert.equal(policyNames.includes('Providers can manage their own media'), false);

    // 2. Nouveau prestataire : active + visible + unverified malgré tentative de triche
    await asRole(db, 'authenticated', PROVIDER_UID, async (tx) => {
      const ins = await tx.query<{
        account_status: string;
        is_visible: boolean;
        verification_badge_status: string;
      }>(`
        INSERT INTO public.provider_profiles (user_id, display_name, commune, account_status, is_visible, verification_badge_status)
        VALUES ('${PROVIDER_UID}', 'Patrick Mbuyi', 'Lingwala', 'suspended', false, 'verified')
        RETURNING account_status, is_visible, verification_badge_status
      `);
      assert.equal(ins.rows[0].account_status, 'active');
      assert.equal(ins.rows[0].is_visible, true);
      assert.equal(ins.rows[0].verification_badge_status, 'unverified');
    });

    // 3. Auto-attribution du badge bleu interdite
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', PROVIDER_UID, async (tx) => {
          await tx.query(`
            UPDATE public.provider_profiles
            SET verification_badge_status = 'verified'
            WHERE user_id = '${PROVIDER_UID}'
          `);
        }),
      /verification_badge_status/,
    );

    // 4. Compte suspendu bloqué (ne peut ni modifier son profil ni lever sa suspension)
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', SUSPENDED_UID, async (tx) => {
          const upd = await tx.query(`
            UPDATE public.provider_profiles
            SET account_status = 'active', is_visible = true
            WHERE user_id = '${SUSPENDED_UID}'
            RETURNING user_id
          `);
          if (upd.rows.length === 0) {
            throw new Error('Blocked by RLS');
          }
        }),
    );

    // 5. Prestataire actif publie immédiatement sans badge bleu ; suspendu refusé
    const mediaPath = `${PROVIDER_UID}/video/demo-1.mp4`;
    const mediaId = await asRole(db, 'authenticated', PROVIDER_UID, async (tx) => {
      const ins = await tx.query<{ id: string; moderation_status: string; is_visible: boolean }>(`
        INSERT INTO public.provider_media (provider_id, media_type, object_path, caption, moderation_status)
        VALUES ('${PROVIDER_UID}', 'video', '${mediaPath}', 'Chantier Gombe', 'pending')
        RETURNING id, moderation_status, is_visible
      `);
      assert.equal(ins.rows[0].moderation_status, 'approved');
      assert.equal(ins.rows[0].is_visible, true);
      return ins.rows[0].id;
    });

    await assert.rejects(
      () =>
        asRole(db, 'authenticated', SUSPENDED_UID, async (tx) => {
          await tx.query(`
            INSERT INTO public.provider_media (provider_id, media_type, object_path, caption)
            VALUES ('${SUSPENDED_UID}', 'photo', '${SUSPENDED_UID}/photo/x.jpg', 'Bloqué')
          `);
        }),
    );

    // 6. Admin masque un média -> le prestataire ne peut pas le réhabiliter
    await db.query(`UPDATE public.provider_media SET moderation_status = 'hidden' WHERE id = $1`, [mediaId]);
    await assert.rejects(
      () =>
        asRole(db, 'authenticated', PROVIDER_UID, async (tx) => {
          const upd = await tx.query(
            `UPDATE public.provider_media SET is_visible = true WHERE id = $1 RETURNING id`,
            [mediaId],
          );
          if (upd.rows.length === 0) {
            throw new Error('Blocked by RLS');
          }
        }),
    );
    await db.query(`UPDATE public.provider_media SET moderation_status = 'approved' WHERE id = $1`, [mediaId]);

    // 7. `sunga-provider-media` privé : anon voit UNIQUEMENT l'objet réellement publié
    await db.query(`
      INSERT INTO storage.objects (bucket_id, name, owner) VALUES
        ('sunga-provider-media', '${mediaPath}', '${PROVIDER_UID}'),
        ('sunga-provider-media', '${PROVIDER_UID}/photo/secret-hidden.jpg', '${PROVIDER_UID}'),
        ('s1-verification-docs', '${PROVIDER_UID}/id-card.pdf', '${PROVIDER_UID}');
    `);
    const bucketCheck = await db.query<{ id: string; public: boolean }>(
      `SELECT id, public FROM storage.buckets WHERE id IN ('sunga-provider-media', 's1-verification-docs')`,
    );
    assert.ok(bucketCheck.rows.every((b) => b.public === false));

    const anonObjects = await asRole(db, 'anon', null, (tx) =>
      tx.query<{ name: string }>(`SELECT name FROM storage.objects`),
    );
    assert.deepEqual(
      anonObjects.rows.map((r) => r.name),
      [mediaPath],
    );

    // 8. `admin_review_provider_verification` utilise `public.verification_requests` et un refus NE suspend JAMAIS le compte
    const reqRes = await db.query<{ id: string }>(
      `INSERT INTO public.verification_requests (provider_id, status) VALUES ($1, 'pending') RETURNING id`,
      [PROVIDER_UID],
    );
    const reqId = reqRes.rows[0].id;

    const rejectOut = await asRole(db, 'authenticated', ADMIN_UID, (tx) =>
      tx.query<{ res: Record<string, unknown> }>(
        `SELECT public.admin_review_provider_verification($1::uuid, 'rejected', 'Document illisible') AS res`,
        [reqId],
      ),
    );
    assert.equal(rejectOut.rows[0].res.table_used, 'verification_requests');
    assert.equal(rejectOut.rows[0].res.verification_badge_status, 'unverified');

    const afterReject = await db.query<{ account_status: string; is_visible: boolean; verification_badge_status: string }>(
      `SELECT account_status, is_visible, verification_badge_status FROM public.provider_profiles WHERE user_id = $1`,
      [PROVIDER_UID],
    );
    assert.equal(afterReject.rows[0].account_status, 'active');
    assert.equal(afterReject.rows[0].is_visible, true);
    assert.equal(afterReject.rows[0].verification_badge_status, 'unverified');

    // Approbation ensuite -> badge verified
    await asRole(db, 'authenticated', ADMIN_UID, (tx) =>
      tx.query(`SELECT public.admin_review_provider_verification($1::uuid, 'approved', 'OK')`, [reqId]),
    );
    const afterApprove = await db.query<{ verification_badge_status: string }>(
      `SELECT verification_badge_status FROM public.provider_profiles WHERE user_id = $1`,
      [PROVIDER_UID],
    );
    assert.equal(afterApprove.rows[0].verification_badge_status, 'verified');

    // 9. `public_code` 128 bits (32 hex) unifié avec QR existant, et `resolve_public_profile` sans `provider_id` ni PII
    const shareIdentity = await asRole(db, 'authenticated', PROVIDER_UID, (tx) =>
      tx.query<{ public_code: string; qr_code: string }>(
        `SELECT * FROM public.get_my_public_share_identity()`,
      ),
    );
    const providerPublicCode = shareIdentity.rows[0].public_code;
    assert.match(providerPublicCode, /^[0-9a-f]{32}$/);
    assert.equal(shareIdentity.rows[0].qr_code, PROVIDER_QR_UUID);

    // QR existant résout le même profil
    const qrResolved = await asRole(db, 'authenticated', AUTH_UID, (tx) =>
      tx.query<{ user_id: string }>(`SELECT * FROM public.resolve_user_qr_code($1::uuid)`, [
        PROVIDER_QR_UUID,
      ]),
    );
    assert.equal(qrResolved.rows[0].user_id, PROVIDER_UID);

    // Lien public résolu sans connexion (`anon`) SANS `provider_id`, `email`, ni `phone_e164`
    const anonResolved = await asRole(db, 'anon', null, (tx) =>
      tx.query<Record<string, unknown>>(`SELECT * FROM public.resolve_public_profile($1)`, [
        providerPublicCode,
      ]),
    );
    assert.equal(anonResolved.rows.length, 1);
    const row = anonResolved.rows[0];
    assert.equal(row.display_name, 'Patrick Mbuyi');
    assert.equal(row.is_verified, true);
    assert.equal('provider_id' in row, false);
    assert.equal('user_id' in row, false);
    assert.equal('email' in row, false);
    assert.equal('phone_e164' in row, false);

    // Prestataire suspendu invisible via lien public
    const suspendedCode = (
      await db.query<{ public_code: string }>(
        `SELECT public_code FROM public.profiles WHERE id = $1`,
        [SUSPENDED_UID],
      )
    ).rows[0].public_code;
    const anonSuspended = await asRole(db, 'anon', null, (tx) =>
      tx.query(`SELECT * FROM public.resolve_public_profile($1)`, [suspendedCode]),
    );
    assert.equal(anonSuspended.rows.length, 0);
  } finally {
    await db.close();
  }
});
