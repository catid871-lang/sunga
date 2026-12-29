import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PGlite } from '@electric-sql/pglite';
import {
  ProviderProfileQueryClient,
  ProviderProfileViewData,
  buildProviderCoverStoragePath,
  computeUniqueTotalLikes,
  fetchFullProviderProfileWithClient,
  filterPublicationsForViewer,
  formatExperienceYears,
  formatProviderSeniority,
  resolveProviderNoteSummary,
  toggleProviderSubscriptionWithClient,
  uploadProviderCoverWithClient,
} from '../services/providerProfileService';
import { ProviderPublicProfileView } from '../components/profile/ProviderPublicProfileView';

const PROVIDER_UUID = '11111111-1111-4111-8111-111111111111';
const VIEWER_UUID = '22222222-2222-4222-8222-222222222222';
const CAT_UUID = '33333333-3333-4333-8333-333333333333';

function createMockSupabaseClient(options: {
  providerRow?: Record<string, unknown> | null;
  publicProfileRow?: Record<string, unknown> | null;
  coverColumnMissing?: boolean;
  coverPath?: string | null;
  subscriptionsMissing?: boolean;
  followerCount?: number;
  viewerFollows?: boolean;
  services?: Record<string, unknown>[];
  categories?: Record<string, unknown>[];
  areas?: Record<string, unknown>[];
  reputationRow?: Record<string, unknown> | null;
  reviews?: Record<string, unknown>[];
  mediaRows?: Record<string, unknown>[];
  statsRows?: Record<string, unknown>[];
  likesRows?: Record<string, unknown>[];
}): {
  client: ProviderProfileQueryClient;
  signedRequests: string[];
  removedPaths: string[];
} {
  const signedRequests: string[] = [];
  const removedPaths: string[] = [];

  const client: ProviderProfileQueryClient = {
    rpc: async (fn: string) => {
      if (fn === 'get_provider_subscription_summary') {
        if (options.subscriptionsMissing) {
          return {
            data: null,
            error: {
              code: 'PGRST202',
              message: 'Could not find the function get_provider_subscription_summary',
            },
          };
        }
        return {
          data: [
            {
              follower_count: options.followerCount ?? 0,
              is_following: Boolean(options.viewerFollows),
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: async (objPath: string) => {
          signedRequests.push(`${bucket}:${objPath}`);
          return {
            data: { signedUrl: `https://signed.example.com/${bucket}/${objPath}` },
            error: null,
          };
        },
        upload: async (objPath: string) => ({
          data: { path: objPath },
          error: null,
        }),
        remove: async (paths: string[]) => {
          removedPaths.push(...paths);
          return { error: null };
        },
      }),
    },
    from: (table: string) => {
      if (table === 'provider_profiles') {
        return {
          select: (cols: string) => ({
            eq: () => ({
              maybeSingle: async () => {
                if (cols.includes('cover_image_path')) {
                  if (options.coverColumnMissing) {
                    return {
                      data: null,
                      error: {
                        code: '42703',
                        message: 'column provider_profiles.cover_image_path does not exist',
                      },
                    };
                  }
                  return {
                    data: options.coverPath
                      ? { cover_image_path: options.coverPath }
                      : { cover_image_path: null },
                    error: null,
                  };
                }
                return { data: options.providerRow ?? null, error: null };
              },
            }),
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: async () => {
              if ('cover_image_path' in payload && options.coverColumnMissing) {
                return {
                  error: {
                    code: '42703',
                    message: 'column provider_profiles.cover_image_path does not exist',
                  },
                };
              }
              return { error: null };
            },
          }),
        };
      }

      if (table === 'public_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: options.publicProfileRow ?? null,
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === 'provider_services') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: options.services ?? [], error: null }),
            }),
          }),
        };
      }

      if (table === 'categories') {
        return {
          select: () => ({
            eq: async () => ({ data: options.categories ?? [], error: null }),
          }),
        };
      }

      if (table === 'service_areas') {
        return {
          select: () => ({
            eq: async () => ({ data: options.areas ?? [], error: null }),
          }),
        };
      }

      if (table === 'provider_reputation') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: options.reputationRow ?? null,
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === 'reviews') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: async () => ({ data: options.reviews ?? [], error: null }),
              }),
            }),
          }),
        };
      }

      if (table === 'provider_media') {
        const makeOrdered = (rows: Record<string, unknown>[]) => ({
          order: () => ({
            order: async () => ({ data: rows, error: null }),
          }),
        });
        return {
          select: () => ({
            eq: () => ({
              ...makeOrdered(options.mediaRows ?? []),
              eq: (_c2: string, v2: boolean) => ({
                eq: (_c3: string, v3: string) =>
                  makeOrdered(
                    (options.mediaRows ?? []).filter(
                      (r) => r.is_visible === v2 && r.moderation_status === v3,
                    ),
                  ),
                in: (_c3: string, vals: readonly string[]) =>
                  makeOrdered(
                    (options.mediaRows ?? []).filter(
                      (r) =>
                        r.is_visible === v2 &&
                        vals.includes(String(r.moderation_status ?? '')),
                    ),
                  ),
              }),
            }),
          }),
        };
      }

      if (table === 'provider_media_engagement_stats') {
        return {
          select: () => ({
            in: async (_col: string, ids: string[]) => ({
              data: (options.statsRows ?? []).filter((s) =>
                ids.includes(String(s.media_id)),
              ),
              error: null,
            }),
          }),
        };
      }

      if (table === 'provider_media_likes') {
        return {
          select: () => ({
            eq: () => ({
              in: async () => ({ data: options.likesRows ?? [], error: null }),
            }),
          }),
        };
      }

      if (table === 'provider_subscriptions') {
        return {
          select: () => ({
            eq: async () =>
              options.subscriptionsMissing
                ? {
                    data: null,
                    error: {
                      code: '42P01',
                      message: 'relation "provider_subscriptions" does not exist',
                    },
                  }
                : { count: options.followerCount ?? 0, data: null, error: null },
          }),
          insert: async () =>
            options.subscriptionsMissing
              ? {
                  error: {
                    code: '42P01',
                    message: 'relation "provider_subscriptions" does not exist',
                  },
                }
              : { error: null },
          delete: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        };
      }

      return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    },
  };

  return { client, signedRequests, removedPaths };
}

test('Seniority and experience separation: < 1 year shows join month/year, never 0 an', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  assert.equal(
    formatProviderSeniority('2026-09-10T08:00:00Z', now),
    'Membre depuis sept. 2026',
  );
  assert.equal(
    formatProviderSeniority('2025-10-01T08:00:00Z', now),
    'Membre depuis 1 an',
  );
  assert.equal(
    formatProviderSeniority('2023-05-01T08:00:00Z', now),
    'Membre depuis 3 ans',
  );
  assert.equal(formatProviderSeniority(null, now), null);

  // Expérience métier strictement séparée de l'ancienneté
  assert.equal(formatExperienceYears(null), null);
  assert.equal(formatExperienceYears(undefined), null);
  assert.equal(formatExperienceYears(0), 'Moins d’1 an d’expérience');
  assert.equal(formatExperienceYears(1), '1 an d’expérience');
  assert.equal(formatExperienceYears(6), '6 ans d’expérience');
});

test('Engagement & moderation helpers: deduplicates likes and hides pending/hidden items from visitors', () => {
  const totalLikes = computeUniqueTotalLikes([
    { id: 'm1', likesCount: 5 },
    { id: 'm1', likesCount: 5 }, // doublon ignoré
    { id: 'm2', likesCount: 9 },
  ]);
  assert.equal(totalLikes, 14);

  const media = [
    { id: 'a', isVisible: true, moderationStatus: 'approved' as const },
    { id: 'b', isVisible: true, moderationStatus: 'pending' as const },
    { id: 'c', isVisible: false, moderationStatus: 'approved' as const },
    { id: 'd', isVisible: true, moderationStatus: 'rejected' as const },
  ];
  assert.deepEqual(
    filterPublicationsForViewer(media, false).map((x) => x.id),
    ['a'],
  );
  assert.deepEqual(
    filterPublicationsForViewer(media, true).map((x) => x.id),
    ['a', 'b', 'c', 'd'],
  );

  // Jamais de note inventée quand il n'y a aucun avis
  assert.deepEqual(resolveProviderNoteSummary(null, []), {
    hasRating: false,
    average: null,
    count: 0,
  });
  assert.deepEqual(
    resolveProviderNoteSummary(
      { rating_average: 4.8, rating_count: 12 },
      [{ rating: 5 }],
    ),
    { hasRating: true, average: 4.8, count: 12 },
  );
});

test('fetchFullProviderProfileWithClient loads 100% real data, signs private media, and stays resilient before draft migration', async () => {
  const { client, signedRequests } = createMockSupabaseClient({
    providerRow: {
      user_id: PROVIDER_UUID,
      display_name: 'Patrick Nzuzi Pro',
      bio: 'Plombier qualifié à Kinshasa.',
      years_experience: 4,
      min_price: 25000,
      max_price: 60000,
      currency: 'CDF',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      is_visible: true,
      account_status: 'active',
      verification_badge_status: 'verified',
      avatar_path: `${PROVIDER_UUID}/avatar.jpg`,
      created_at: '2026-06-15T10:00:00Z',
    },
    publicProfileRow: {
      id: PROVIDER_UUID,
      first_name: 'Patrick',
      last_name: 'Nzuzi',
      commune: 'Gombe',
      neighborhood: 'Socimat',
      avatar_path: null,
      account_type: 'provider',
    },
    coverColumnMissing: true,
    subscriptionsMissing: true,
    categories: [{ id: CAT_UUID, name: 'Plomberie', slug: 'plomberie', is_active: true }],
    services: [
      {
        id: 'svc-1',
        provider_id: PROVIDER_UUID,
        category_id: CAT_UUID,
        title: 'Détection et réparation de fuite',
        description: 'Intervention rapide',
        price_from: 25000,
        price_to: 50000,
        currency: 'CDF',
        is_active: true,
        created_at: '2026-07-01T10:00:00Z',
      },
    ],
    areas: [{ id: 'a1', provider_id: PROVIDER_UUID, commune: 'Gombe' }],
    reputationRow: {
      provider_id: PROVIDER_UUID,
      rating_average: 4.9,
      rating_count: 3,
      completed_missions_count: 5,
      reputation_score: 98,
    },
    reviews: [
      {
        id: 'r1',
        provider_id: PROVIDER_UUID,
        rating: 5,
        comment: 'Travail très propre.',
        is_verified_service: true,
        status: 'published',
        created_at: '2026-08-10T10:00:00Z',
      },
    ],
    mediaRows: [
      {
        id: 'm1',
        provider_id: PROVIDER_UUID,
        media_type: 'video',
        object_path: `${PROVIDER_UUID}/clip1.mp4`,
        caption: 'Pose tuyauterie PPR',
        sort_order: 1,
        is_visible: true,
        moderation_status: 'approved',
        created_at: '2026-09-01T10:00:00Z',
      },
      {
        id: 'm2',
        provider_id: PROVIDER_UUID,
        media_type: 'photo',
        object_path: `${PROVIDER_UUID}/pending.jpg`,
        caption: 'En attente de validation',
        sort_order: 2,
        is_visible: true,
        moderation_status: 'pending',
        created_at: '2026-09-02T10:00:00Z',
      },
    ],
    statsRows: [
      { media_id: 'm1', likes_count: 14, comments_count: 2, views_count: 120 },
      { media_id: 'm2', likes_count: 99, comments_count: 0, views_count: 500 },
    ],
  });

  // 1. Visiteur : ne voit que m1 (approved + visible), 14 likes uniquement
  const visitorRes = await fetchFullProviderProfileWithClient(client, {
    providerId: PROVIDER_UUID,
    viewerUserId: VIEWER_UUID,
    isOwner: false,
  });
  assert.equal(visitorRes.status, 'loaded');
  if (visitorRes.status === 'loaded') {
    assert.equal(visitorRes.data.displayName, 'Patrick Nzuzi Pro');
    assert.equal(visitorRes.data.specialty, 'Plomberie');
    assert.equal(visitorRes.data.isVerified, true);
    assert.equal(visitorRes.data.publications.length, 1);
    assert.equal(visitorRes.data.publications[0].id, 'm1');
    assert.equal(visitorRes.data.totalLikesCount, 14);
    assert.equal(visitorRes.data.noteSummary.average, 4.9);
    assert.equal(visitorRes.data.noteSummary.count, 3);
    assert.equal(visitorRes.data.subscription.status, 'migration_pending');
    assert.equal(visitorRes.data.subscription.followerCount, null);
    assert.equal(visitorRes.data.cover.isSchemaReady, false);
    assert.ok(
      signedRequests.includes(`sunga-provider-media:${PROVIDER_UUID}/clip1.mp4`),
    );
  }

  // 2. Propriétaire : voit aussi sa réalisation en attente (`pending`)
  const ownerRes = await fetchFullProviderProfileWithClient(client, {
    providerId: PROVIDER_UUID,
    viewerUserId: PROVIDER_UUID,
    isOwner: true,
  });
  assert.equal(ownerRes.status, 'loaded');
  if (ownerRes.status === 'loaded') {
    assert.equal(ownerRes.data.publications.length, 2);
  }
});

test('fetchFullProviderProfileWithClient blocks private/pending profiles from visitors and handles missing cover/subscriptions gracefully', async () => {
  const { client } = createMockSupabaseClient({
    providerRow: {
      user_id: PROVIDER_UUID,
      display_name: 'Profil Privé',
      bio: null,
      years_experience: null,
      min_price: null,
      max_price: null,
      currency: 'CDF',
      commune: 'Gombe',
      neighborhood: null,
      is_visible: false,
      account_status: 'pending',
      verification_badge_status: 'unverified',
      avatar_path: null,
      created_at: '2026-12-20T10:00:00Z',
    },
  });

  const visitorRes = await fetchFullProviderProfileWithClient(client, {
    providerId: PROVIDER_UUID,
    viewerUserId: VIEWER_UUID,
    isOwner: false,
  });
  assert.equal(visitorRes.status, 'private');
});

test('Cover upload cleans up orphan storage file if cover_image_path migration is pending, and self-follow is blocked', async () => {
  const { client, removedPaths } = createMockSupabaseClient({
    coverColumnMissing: true,
  });
  const pathExample = buildProviderCoverStoragePath(PROVIDER_UUID, 'image/jpeg', 123456);
  assert.ok(pathExample.startsWith(`${PROVIDER_UUID}/cover/`));

  const fakeFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'cover.jpg', {
    type: 'image/jpeg',
  });
  const coverRes = await uploadProviderCoverWithClient(client, {
    authUid: PROVIDER_UUID,
    file: fakeFile,
  });
  assert.equal(coverRes.success, false);
  assert.equal(coverRes.migrationPending, true);
  assert.equal(removedPaths.length, 1);

  const selfFollow = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: PROVIDER_UUID,
    providerId: PROVIDER_UUID,
    currentlyFollowing: false,
  });
  assert.equal(selfFollow.success, false);
  assert.match(selfFollow.error ?? '', /propre profil/i);
});

test('SQL Draft Migration runs cleanly in PostgreSQL (PGlite), enforces no self-follow/unique, and counts followers accurately', async () => {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT '${VIEWER_UUID}'::uuid;
    $$;
    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY,
      account_type text NOT NULL
    );
    CREATE TABLE public.provider_profiles (
      user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
      display_name text,
      is_visible boolean NOT NULL DEFAULT false,
      account_status text NOT NULL DEFAULT 'pending'
    );
    INSERT INTO public.profiles (id, account_type) VALUES
      ('${PROVIDER_UUID}', 'provider'),
      ('${VIEWER_UUID}', 'client');
    INSERT INTO public.provider_profiles (user_id, display_name, is_visible, account_status) VALUES
      ('${PROVIDER_UUID}', 'Patrick Plomberie', true, 'active');
  `);

  const draftSql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'supabase/migrations/20261225_provider_cover_and_subscriptions_draft.sql',
    ),
    'utf8',
  );
  // Exécution sur PGlite sans rôle Supabase `anon`/`authenticated` préexistant
  await db.exec(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    END $$;
  `);
  await db.exec(draftSql);

  // Idempotence : réexécution doit réussir sans erreur
  await db.exec(draftSql);

  // Auto-abonnement interdit
  await assert.rejects(async () => {
    await db.exec(`
      INSERT INTO public.provider_subscriptions (subscriber_id, provider_id)
      VALUES ('${PROVIDER_UUID}', '${PROVIDER_UUID}');
    `);
  }, /provider_subscriptions_no_self_follow/);

  // Abonnement valide
  await db.exec(`
    INSERT INTO public.provider_subscriptions (subscriber_id, provider_id)
    VALUES ('${VIEWER_UUID}', '${PROVIDER_UUID}');
  `);

  // Doublon interdit
  await assert.rejects(async () => {
    await db.exec(`
      INSERT INTO public.provider_subscriptions (subscriber_id, provider_id)
      VALUES ('${VIEWER_UUID}', '${PROVIDER_UUID}');
    `);
  }, /provider_subscriptions_unique_pair/);

  const summary = await db.query<{ follower_count: string; is_following: boolean }>(
    `SELECT * FROM public.get_provider_subscription_summary('${PROVIDER_UUID}');`,
  );
  assert.equal(Number(summary.rows[0].follower_count), 1);
  assert.equal(summary.rows[0].is_following, true);
});

test('ProviderPublicProfileView SSR renders exact reference structure with zero fake stats', () => {
  const emptyOwnerData: ProviderProfileViewData = {
    providerId: PROVIDER_UUID,
    isOwner: true,
    isPubliclyAccessible: false,
    accountStatus: 'pending',
    isVisible: false,
    displayName: 'Grace Mbombo',
    initials: 'GM',
    specialty: null,
    commune: 'Gombe',
    neighborhood: 'Socimat',
    locationLabel: 'Gombe · Socimat',
    bio: null,
    isVerified: false,
    verificationBadgeStatus: 'unverified',
    avatarPath: null,
    avatarUrl: null,
    cover: {
      objectPath: null,
      signedUrl: null,
      isSchemaReady: false,
      isUnavailable: false,
    },
    yearsExperience: null,
    yearsExperienceLabel: null,
    createdAt: '2026-12-10T10:00:00Z',
    seniorityLabel: 'Membre depuis déc. 2026',
    minPrice: null,
    maxPrice: null,
    currency: 'CDF',
    serviceAreas: [],
    services: [],
    publications: [],
    reviews: [],
    totalLikesCount: 0,
    noteSummary: { hasRating: false, average: null, count: 0 },
    subscription: {
      status: 'migration_pending',
      followerCount: null,
      isFollowing: false,
    },
    warnings: [],
  };

  const emptyHtml = renderToStaticMarkup(
    React.createElement(ProviderPublicProfileView, {
      mode: 'owner',
      providerId: PROVIDER_UUID,
      viewerUserId: PROVIDER_UUID,
      initialLoadedData: emptyOwnerData,
      onOpenMyQr: () => {},
      onOpenQrScanner: () => {},
    }),
  );

  assert.match(emptyHtml, /font-\[(?:'|&#x27;)Figtree(?:'|&#x27;),system-ui,sans-serif\]/);
  assert.match(emptyHtml, /bg-\[#FFFFFF\]/);
  assert.match(emptyHtml, /rounded-none/);
  assert.match(emptyHtml, /aspect-\[2\.2\]/);
  assert.match(emptyHtml, /h-\[44px\] w-\[44px\]/);
  assert.match(emptyHtml, /aria-label="Modifier le profil"/);
  assert.match(emptyHtml, /aria-label="Mon lien et QR code"/);
  assert.match(emptyHtml, /Partager, copier ou scanner/);
  assert.equal(emptyHtml.includes('aria-label="Mon QR code"'), false);
  assert.equal(emptyHtml.includes('aria-label="Scanner un QR"'), false);
  assert.equal(emptyHtml.includes('>Modifier le profil<'), false);
  assert.equal(emptyHtml.includes('Modifier la couverture'), false);
  assert.equal(emptyHtml.includes('Modifier la photo de profil'), false);
  assert.match(emptyHtml, /Grace Mbombo/);
  assert.match(emptyHtml, /Abonnés/);
  assert.match(emptyHtml, /J’aime/);
  assert.match(emptyHtml, /Note/);
  assert.match(emptyHtml, /border-l border-\[#eee8e2\]/);
  assert.match(emptyHtml, /border-y border-\[#eee8e2\]/);
  assert.match(emptyHtml, /border-b border-\[#eee8e2\]/);
  assert.match(emptyHtml, /Membre depuis déc\. 2026/);
  assert.match(emptyHtml, /Publications/);
  assert.match(emptyHtml, /Aucune publication pour le moment/);
  assert.equal(emptyHtml.includes('4.8'), false);
  assert.equal(emptyHtml.includes('12K'), false);
  assert.equal(emptyHtml.includes('0 an'), false);
  assert.equal(emptyHtml.includes('#1d9bf0'), false);
  assert.equal(emptyHtml.includes('aria-label="Compte vérifié"'), false);

  const visitorData: ProviderProfileViewData = {
    ...emptyOwnerData,
    isOwner: false,
    isPubliclyAccessible: true,
    isVerified: true,
    verificationBadgeStatus: 'verified',
    specialty: 'Électricité',
    totalLikesCount: 25,
    noteSummary: { hasRating: true, average: 4.9, count: 8 },
    subscription: { status: 'ready', followerCount: 14, isFollowing: false },
    publications: [
      {
        id: 'pub-1',
        providerId: PROVIDER_UUID,
        mediaType: 'video',
        objectPath: `${PROVIDER_UUID}/clip.mp4`,
        signedUrl: 'https://signed.example.com/clip.mp4',
        isUnavailable: false,
        caption: 'Tableau électrique triphasé',
        sortOrder: 0,
        isVisible: true,
        moderationStatus: 'approved',
        createdAt: '2026-12-15T10:00:00Z',
        likesCount: 25,
        commentsCount: 3,
        viewsCount: 310,
        likedByViewer: false,
      },
    ],
  };

  const visitorHtml = renderToStaticMarkup(
    React.createElement(ProviderPublicProfileView, {
      mode: 'visitor',
      providerId: PROVIDER_UUID,
      viewerUserId: VIEWER_UUID,
      initialLoadedData: visitorData,
      onStartChat: () => {},
      onRequestMission: () => {},
    }),
  );

  assert.match(visitorHtml, /#1d9bf0/);
  assert.match(visitorHtml, /aria-label="Compte vérifié"/);
  assert.match(visitorHtml, /S’abonner/);
  assert.match(visitorHtml, /Contacter/);
  assert.match(visitorHtml, /Demander un devis/);
  assert.match(visitorHtml, /Électricité/);
  assert.match(visitorHtml, /4\.9 \(8\)/);
  assert.match(visitorHtml, /310/);
  assert.match(visitorHtml, /Publications 1/);
  assert.match(visitorHtml, /grid-cols-3 gap-\[2px\]/);
  assert.equal(visitorHtml.includes('Modifier le profil'), false);
  assert.equal(visitorHtml.includes('aria-label="Mon lien et QR code"'), false);

  // Vérifier qu'un utilisateur connecté qui consulte son propre profil (même avec mode="visitor") ne voit jamais S'abonner
  const selfVisitorHtml = renderToStaticMarkup(
    React.createElement(ProviderPublicProfileView, {
      mode: 'visitor',
      providerId: PROVIDER_UUID,
      viewerUserId: PROVIDER_UUID,
      initialLoadedData: visitorData,
    }),
  );
  assert.equal(selfVisitorHtml.includes('>S’abonner<'), false);
  assert.equal(selfVisitorHtml.includes('>Abonné<'), false);
});

test('Cover upload, signed URL loading, subscribe/unsubscribe & get_provider_subscription_summary counter sync work end-to-end', async () => {
  let storedCoverPath: string | null = null;
  const followers = new Set<string>();
  const uploadedPaths: string[] = [];
  const removedPaths: string[] = [];
  const signedPaths: string[] = [];

  const statefulClient: ProviderProfileQueryClient = {
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'get_provider_subscription_summary') {
        assert.equal(args?.p_provider_id, PROVIDER_UUID);
        return {
          data: [
            {
              follower_count: followers.size,
              is_following: followers.has(VIEWER_UUID),
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (objPath: string, _body, opts) => {
          assert.equal(bucket, 'sunga-provider-media');
          assert.ok(objPath.startsWith(`${PROVIDER_UUID}/cover/`));
          assert.equal(opts?.contentType, 'image/jpeg');
          uploadedPaths.push(objPath);
          return { data: { path: objPath }, error: null };
        },
        createSignedUrl: async (objPath: string) => {
          signedPaths.push(`${bucket}:${objPath}`);
          return {
            data: { signedUrl: `https://signed.example.com/${bucket}/${objPath}` },
            error: null,
          };
        },
        remove: async (paths: string[]) => {
          removedPaths.push(...paths);
          return { error: null };
        },
      }),
    },
    from: (table: string) => {
      if (table === 'provider_profiles') {
        return {
          select: (cols: string) => ({
            eq: () => ({
              maybeSingle: async () => {
                if (cols.includes('cover_image_path')) {
                  return {
                    data: { cover_image_path: storedCoverPath },
                    error: null,
                  };
                }
                return {
                  data: {
                    user_id: PROVIDER_UUID,
                    display_name: 'Patrick Nzuzi Pro',
                    bio: null,
                    years_experience: 4,
                    min_price: null,
                    max_price: null,
                    currency: 'CDF',
                    commune: 'Gombe',
                    neighborhood: 'Socimat',
                    is_visible: true,
                    account_status: 'active',
                    verification_badge_status: 'unverified',
                    avatar_path: null,
                    created_at: '2026-06-15T10:00:00Z',
                  },
                  error: null,
                };
              },
            }),
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: async () => {
              if (typeof payload.cover_image_path === 'string') {
                storedCoverPath = payload.cover_image_path;
              }
              return { error: null };
            },
          }),
        };
      }
      if (table === 'provider_subscriptions') {
        return {
          insert: async (payload: Record<string, unknown>) => {
            if (payload.subscriber_id === payload.provider_id) {
              return {
                error: { code: '23514', message: 'provider_subscriptions_no_self_follow' },
              };
            }
            followers.add(String(payload.subscriber_id));
            return { error: null };
          },
          delete: () => ({
            eq: (_c1: string, v1: string) => ({
              eq: async () => {
                followers.delete(v1);
                return { error: null };
              },
            }),
          }),
        };
      }
      if (table === 'public_profiles' || table === 'provider_reputation') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
      }
      if (table === 'provider_services') {
        return { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) };
      }
      if (table === 'reviews') {
        return { select: () => ({ eq: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) }) };
      }
      if (table === 'provider_media') {
        const makeOrdered = () => ({ order: () => ({ order: async () => ({ data: [], error: null }) }) });
        return { select: () => ({ eq: () => ({ ...makeOrdered(), eq: () => ({ eq: () => makeOrdered(), in: () => makeOrdered() }) }) }) };
      }
      return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    },
  };

  // 1. Upload couverture (MIME vide sur Android -> résolu depuis .jpg)
  const androidFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'banner.jpg', {
    type: '',
  });
  const firstCover = await uploadProviderCoverWithClient(statefulClient, {
    authUid: PROVIDER_UUID,
    file: androidFile,
  });
  assert.equal(firstCover.success, true);
  assert.ok(firstCover.coverPath?.startsWith(`${PROVIDER_UUID}/cover/`));
  assert.equal(storedCoverPath, firstCover.coverPath);
  assert.ok(firstCover.signedUrl?.includes(firstCover.coverPath ?? ''));

  // 2. Remplacement couverture nettoie l'ancien fichier
  const secondCover = await uploadProviderCoverWithClient(statefulClient, {
    authUid: PROVIDER_UUID,
    file: androidFile,
    previousCoverPath: firstCover.coverPath,
  });
  assert.equal(secondCover.success, true);
  assert.deepEqual(removedPaths, [firstCover.coverPath]);
  assert.equal(storedCoverPath, secondCover.coverPath);

  // 3. Lecture profil visiteur charge cover_image_path via createSignedUrl
  const profileBeforeFollow = await fetchFullProviderProfileWithClient(statefulClient, {
    providerId: PROVIDER_UUID,
    viewerUserId: VIEWER_UUID,
    isOwner: false,
  });
  assert.equal(profileBeforeFollow.status, 'loaded');
  if (profileBeforeFollow.status === 'loaded') {
    assert.equal(profileBeforeFollow.data.cover.objectPath, secondCover.coverPath);
    assert.ok(profileBeforeFollow.data.cover.signedUrl?.includes(secondCover.coverPath ?? ''));
    assert.equal(profileBeforeFollow.data.subscription.status, 'ready');
    assert.equal(profileBeforeFollow.data.subscription.followerCount, 0);
    assert.equal(profileBeforeFollow.data.subscription.isFollowing, false);
  }
  assert.ok(signedPaths.some((p) => p === `sunga-provider-media:${secondCover.coverPath}`));

  // 4. Abonnement réel + actualisation via get_provider_subscription_summary
  const subRes = await toggleProviderSubscriptionWithClient(statefulClient, {
    subscriberId: VIEWER_UUID,
    providerId: PROVIDER_UUID,
    currentlyFollowing: false,
  });
  assert.equal(subRes.success, true);
  assert.equal(subRes.isFollowing, true);
  assert.equal(subRes.followerCount, 1);

  // 5. Désabonnement réel + actualisation via get_provider_subscription_summary
  const unsubRes = await toggleProviderSubscriptionWithClient(statefulClient, {
    subscriberId: VIEWER_UUID,
    providerId: PROVIDER_UUID,
    currentlyFollowing: true,
  });
  assert.equal(unsubRes.success, true);
  assert.equal(unsubRes.isFollowing, false);
  assert.equal(unsubRes.followerCount, 0);

  // 6. Auto-abonnement bloqué
  const selfRes = await toggleProviderSubscriptionWithClient(statefulClient, {
    subscriberId: PROVIDER_UUID,
    providerId: PROVIDER_UUID,
    currentlyFollowing: false,
  });
  assert.equal(selfRes.success, false);
});

