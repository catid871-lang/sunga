import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSupabaseChatAdapter,
  SupabaseChatClientLike,
} from '../chat/supabaseChatAdapter';
import { CHAT_STORAGE_BUCKET } from '../chat/chatAttachmentUtils';
import {
  fetchProviderSubscriptionsBatchWithClient,
  fetchProviderSubscriptionSummaryWithClient,
  ProviderProfileQueryClient,
  toggleProviderSubscriptionWithClient,
} from '../services/providerProfileService';
import { isVerificationBadgeValid } from './sungaLogic';
import {
  addMediaLikeWithClient,
  MediaLikeClientLike,
  toggleMediaLikeWithClient,
} from '../video/videoMediaService';

const USER_CLIENT_1 = '11111111-1111-4111-8111-111111111111';
const USER_CLIENT_2 = '22222222-2222-4222-8222-222222222222';
const USER_PROVIDER_VERIFIED = '33333333-3333-4333-8333-333333333333';
const USER_PROVIDER_EXPIRED = '44444444-4444-4444-8444-444444444444';
const USER_PROVIDER_UNVERIFIED = '55555555-5555-4555-8555-555555555555';

const CONV_C2C = 'aaaaaaa1-1111-4111-8111-111111111111';
const CONV_C2P_VERIFIED = 'aaaaaaa2-2222-4222-8222-222222222222';
const CONV_C2P_EXPIRED = 'aaaaaaa3-3333-4333-8333-333333333333';
const CONV_C2P_UNVERIFIED = 'aaaaaaa4-4444-4444-8444-444444444444';

const MEDIA_1 = 'bbbbbbb1-1111-4111-8111-111111111111';

test('Verification badge validity helper strictly requires verified status and non-expired valid_until', () => {
  const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const pastIso = new Date(Date.now() - 60_000).toISOString();

  assert.equal(isVerificationBadgeValid('verified', null), true);
  assert.equal(isVerificationBadgeValid('verified', futureIso), true);
  assert.equal(isVerificationBadgeValid('verified', pastIso), false);
  assert.equal(isVerificationBadgeValid('pending', futureIso), false);
  assert.equal(isVerificationBadgeValid('rejected', null), false);
  assert.equal(isVerificationBadgeValid('unverified', null), false);
});

test('Messaging resolves real names, avatars, and conditional blue badges for client-to-client and client-to-provider via get_conversation_participants', async () => {
  const conversations = [
    {
      id: CONV_C2C,
      created_by: USER_CLIENT_1,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-25T09:00:00.000Z',
      last_message_at: '2026-12-25T10:30:00.000Z',
    },
    {
      id: CONV_C2P_VERIFIED,
      created_by: USER_CLIENT_1,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-25T08:00:00.000Z',
      last_message_at: '2026-12-25T10:15:00.000Z',
    },
    {
      id: CONV_C2P_EXPIRED,
      created_by: USER_CLIENT_1,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-25T07:00:00.000Z',
      last_message_at: '2026-12-25T09:45:00.000Z',
    },
  ];

  const members = [
    { conversation_id: CONV_C2C, user_id: USER_CLIENT_1, joined_at: '2026-12-25T09:00:00.000Z', last_read_at: '2026-12-25T10:00:00.000Z', is_muted: false },
    { conversation_id: CONV_C2C, user_id: USER_CLIENT_2, joined_at: '2026-12-25T09:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_VERIFIED, user_id: USER_CLIENT_1, joined_at: '2026-12-25T08:00:00.000Z', last_read_at: '2026-12-25T10:30:00.000Z', is_muted: false },
    { conversation_id: CONV_C2P_VERIFIED, user_id: USER_PROVIDER_VERIFIED, joined_at: '2026-12-25T08:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_EXPIRED, user_id: USER_CLIENT_1, joined_at: '2026-12-25T07:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_EXPIRED, user_id: USER_PROVIDER_EXPIRED, joined_at: '2026-12-25T07:00:00.000Z', last_read_at: null, is_muted: false },
  ];

  const messages = [
    {
      id: 'm1',
      conversation_id: CONV_C2C,
      sender_id: USER_CLIENT_2,
      message_type: 'text',
      body: 'Bonjour, je recommande ce technicien !',
      reply_to: null,
      created_at: '2026-12-25T10:30:00.000Z',
      edited_at: null,
      deleted_at: null,
    },
    {
      id: 'm2',
      conversation_id: CONV_C2P_VERIFIED,
      sender_id: USER_PROVIDER_VERIFIED,
      message_type: 'text',
      body: 'Je suis disponible demain à Gombe.',
      reply_to: null,
      created_at: '2026-12-25T10:15:00.000Z',
      edited_at: null,
      deleted_at: null,
    },
  ];

  const buildSelect = (table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const source: Record<string, unknown>[] =
      table === 'conversations'
        ? (conversations as unknown as Record<string, unknown>[])
        : table === 'conversation_members'
          ? (members as unknown as Record<string, unknown>[])
          : table === 'messages'
            ? (messages as unknown as Record<string, unknown>[])
            : [];
    const chain = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return chain;
      },
      in: (col: string, vals: readonly unknown[]) => {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return chain;
      },
      is: (col: string, val: null) => {
        filters.push((r) => r[col] === val);
        return chain;
      },
      lt: () => chain,
      order: () => chain,
      async limit(n: number) {
        return {
          data: source.filter((r) => filters.every((f) => f(r))).slice(0, n),
          error: null,
        };
      },
    };
    return chain;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: USER_CLIENT_1 } } },
        error: null,
      }),
    },
    from: (table: string) => buildSelect(table),
    async rpc(fnName: string) {
      if (fnName === 'get_conversation_participants') {
        return {
          data: [
            {
              conversation_id: CONV_C2C,
              user_id: USER_CLIENT_2,
              account_type: 'client',
              first_name: 'Merveille',
              last_name: 'Kasongo',
              display_name: null,
              avatar_path: null,
              commune: 'Ngaliema',
              neighborhood: 'Macampagne',
              is_verified: false,
            },
            {
              conversation_id: CONV_C2P_VERIFIED,
              user_id: USER_PROVIDER_VERIFIED,
              account_type: 'provider',
              first_name: 'Patrick',
              last_name: 'Kambale',
              display_name: 'Patrick Kambale Élec',
              avatar_path: `${USER_PROVIDER_VERIFIED}/avatar-1.webp`,
              commune: 'Gombe',
              neighborhood: 'Socimat',
              is_verified: true,
            },
            {
              conversation_id: CONV_C2P_EXPIRED,
              user_id: USER_PROVIDER_EXPIRED,
              account_type: 'provider',
              first_name: 'Junior',
              last_name: 'Tshisekedi',
              display_name: 'Atelier Junior',
              avatar_path: `${USER_PROVIDER_EXPIRED}/avatar.jpg`,
              commune: 'Kalamu',
              neighborhood: 'Matonge',
              is_verified: false,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: { message: 'Unknown RPC' } };
    },
    storage: {
      from: (bucket: string) => {
        assert.equal(bucket, CHAT_STORAGE_BUCKET);
        return {
          upload: async () => ({ data: null, error: null }),
          createSignedUrl: async () => ({ data: { signedUrl: null }, error: null }),
          remove: async () => ({ data: null, error: null }),
        };
      },
    },
  };

  const adapter = createSupabaseChatAdapter(() => client);
  const res = await adapter.loadConversations({ currentUserId: USER_CLIENT_1 });
  assert.equal(res.success, true);
  assert.equal(res.data?.length, 3);

  const c2c = res.data?.find((c) => c.id === CONV_C2C);
  assert.equal(c2c?.participantName, 'Merveille Kasongo');
  assert.equal(c2c?.initials, 'MK');
  assert.equal(c2c?.avatarUrl, undefined);
  assert.equal(c2c?.isVerified, false);
  assert.equal(c2c?.participantRole, 'Client SUNGA');
  assert.equal(c2c?.unreadCount, 1);

  const c2pVerified = res.data?.find((c) => c.id === CONV_C2P_VERIFIED);
  assert.equal(c2pVerified?.participantName, 'Patrick Kambale Élec');
  assert.equal(
    c2pVerified?.avatarUrl,
    `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/sunga-avatars/${USER_PROVIDER_VERIFIED}/avatar-1.webp`,
  );
  assert.equal(c2pVerified?.isVerified, true);
  assert.equal(c2pVerified?.participantRole, 'Prestataire SUNGA');
  assert.equal(c2pVerified?.unreadCount, 0);

  const c2pExpired = res.data?.find((c) => c.id === CONV_C2P_EXPIRED);
  assert.equal(c2pExpired?.participantName, 'Atelier Junior');
  assert.equal(c2pExpired?.isVerified, false);
});

test('Messaging fallback resolves provider display_name, photo, and expired verification_valid_until when RPC is missing', async () => {
  const conversations = [
    {
      id: CONV_C2P_EXPIRED,
      created_by: USER_CLIENT_1,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-25T07:00:00.000Z',
      last_message_at: '2026-12-25T09:45:00.000Z',
    },
    {
      id: CONV_C2P_UNVERIFIED,
      created_by: USER_CLIENT_1,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-25T06:00:00.000Z',
      last_message_at: '2026-12-25T08:00:00.000Z',
    },
  ];
  const members = [
    { conversation_id: CONV_C2P_EXPIRED, user_id: USER_CLIENT_1, joined_at: '2026-12-25T07:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_EXPIRED, user_id: USER_PROVIDER_EXPIRED, joined_at: '2026-12-25T07:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_UNVERIFIED, user_id: USER_CLIENT_1, joined_at: '2026-12-25T06:00:00.000Z', last_read_at: null, is_muted: false },
    { conversation_id: CONV_C2P_UNVERIFIED, user_id: USER_PROVIDER_UNVERIFIED, joined_at: '2026-12-25T06:00:00.000Z', last_read_at: null, is_muted: false },
  ];

  const expiredDate = new Date(Date.now() - 86_400_000).toISOString();
  const validFuture = new Date(Date.now() + 86_400_000).toISOString();

  const buildSelect = (table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const source: Record<string, unknown>[] =
      table === 'conversations'
        ? (conversations as unknown as Record<string, unknown>[])
        : table === 'conversation_members'
          ? (members as unknown as Record<string, unknown>[])
          : table === 'provider_profiles'
            ? [
                {
                  user_id: USER_PROVIDER_EXPIRED,
                  display_name: 'Plomberie Éclair',
                  commune: 'Limete',
                  neighborhood: 'Industriel',
                  avatar_path: `${USER_PROVIDER_EXPIRED}/p.png`,
                  verification_badge_status: 'verified',
                  verification_valid_until: expiredDate,
                },
                {
                  user_id: USER_PROVIDER_UNVERIFIED,
                  display_name: 'Menuiserie Congo',
                  commune: 'Bandalungwa',
                  neighborhood: null,
                  avatar_path: `${USER_PROVIDER_UNVERIFIED}/m.webp`,
                  verification_badge_status: 'verified',
                  verification_valid_until: validFuture,
                },
              ]
            : [];
    const chain = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return chain;
      },
      in: (col: string, vals: readonly unknown[]) => {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return chain;
      },
      is: (col: string, val: null) => {
        filters.push((r) => r[col] === val);
        return chain;
      },
      lt: () => chain,
      order: () => chain,
      async limit(n: number) {
        return {
          data: source.filter((r) => filters.every((f) => f(r))).slice(0, n),
          error: null,
        };
      },
    };
    return chain;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: USER_CLIENT_1 } } },
        error: null,
      }),
    },
    from: (table: string) => buildSelect(table),
    async rpc() {
      return { data: null, error: { code: '42883', message: 'function does not exist' } };
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: null }),
        createSignedUrl: async () => ({ data: { signedUrl: null }, error: null }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  };

  const adapter = createSupabaseChatAdapter(() => client);
  const res = await adapter.loadConversations({ currentUserId: USER_CLIENT_1 });
  assert.equal(res.success, true);

  const expiredConv = res.data?.find((c) => c.id === CONV_C2P_EXPIRED);
  assert.equal(expiredConv?.participantName, 'Plomberie Éclair');
  assert.equal(expiredConv?.isVerified, false);

  const validConv = res.data?.find((c) => c.id === CONV_C2P_UNVERIFIED);
  assert.equal(validConv?.participantName, 'Menuiserie Congo');
  assert.equal(validConv?.isVerified, true);
});

test('Video likes support add, double-tap idempotency, toggle remove, two distinct users, and RLS/network error rollback', async () => {
  const likesTable = new Set<string>();
  let forceError: { message: string; code?: string } | null = null;

  const client: MediaLikeClientLike = {
    from: (table: string) => {
      assert.ok(table === 'provider_media_likes' || table === 'provider_media_engagement_stats');
      return {
        async insert(payload: Record<string, unknown>) {
          if (forceError) return { error: forceError };
          const key = `${payload.media_id}:${payload.user_id}`;
          if (likesTable.has(key)) {
            return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
          }
          likesTable.add(key);
          return { error: null };
        },
        delete() {
          return {
            eq(c1: string, v1: string) {
              return {
                async eq(c2: string, v2: string) {
                  if (forceError) return { error: forceError };
                  const mediaId = c1 === 'media_id' ? v1 : v2;
                  const userId = c1 === 'user_id' ? v1 : v2;
                  likesTable.delete(`${mediaId}:${userId}`);
                  return { error: null };
                },
              };
            },
          };
        },
        select() {
          return {
            async in(_col: string, vals: string[]) {
              const targetId = vals[0];
              const count = Array.from(likesTable).filter((k) =>
                k.startsWith(`${targetId}:`),
              ).length;
              return {
                data: [
                  {
                    media_id: targetId,
                    likes_count: count,
                    comments_count: 2,
                    views_count: 15,
                    updated_at: '2026-12-26T00:00:00.000Z',
                  },
                ],
                error: null,
              };
            },
          };
        },
      };
    },
  };

  // 1. User 1 likes video
  const add1 = await toggleMediaLikeWithClient(client, {
    mediaId: MEDIA_1,
    userId: USER_CLIENT_1,
    currentlyLiked: false,
  });
  assert.equal(add1.success, true);
  assert.equal(add1.data?.liked, true);
  assert.equal(add1.data?.stats?.likesCount, 1);

  // 2. Double tap by User 1 never removes like and never duplicates count
  const dblTap = await addMediaLikeWithClient(client, {
    mediaId: MEDIA_1,
    userId: USER_CLIENT_1,
  });
  assert.equal(dblTap.success, true);
  assert.equal(dblTap.data?.liked, true);
  assert.equal(dblTap.data?.stats?.likesCount, 1);

  // 3. User 2 likes same video -> count becomes 2
  const add2 = await addMediaLikeWithClient(client, {
    mediaId: MEDIA_1,
    userId: USER_CLIENT_2,
  });
  assert.equal(add2.success, true);
  assert.equal(add2.data?.stats?.likesCount, 2);

  // 4. User 1 removes like -> count returns to 1
  const rem1 = await toggleMediaLikeWithClient(client, {
    mediaId: MEDIA_1,
    userId: USER_CLIENT_1,
    currentlyLiked: true,
  });
  assert.equal(rem1.success, true);
  assert.equal(rem1.data?.liked, false);
  assert.equal(rem1.data?.stats?.likesCount, 1);

  // 5. RLS / self-like rejection returns clear French error so UI can roll back
  forceError = { code: '42501', message: 'new row violates row-level security policy' };
  const errRes = await toggleMediaLikeWithClient(client, {
    mediaId: MEDIA_1,
    userId: USER_CLIENT_1,
    currentlyLiked: false,
  });
  assert.equal(errRes.success, false);
  assert.equal(errRes.isPermissionError, true);
  assert.ok(errRes.error && errRes.error.length > 0);
  assert.equal(likesTable.size, 1);
});

test('Provider subscriptions support follow, unfollow, duplicate idempotency, self-follow guard, batch sync, and error rejection', async () => {
  const subs = new Set<string>();
  let forceSubError: { message?: string; code?: string } | null = null;

  const client: ProviderProfileQueryClient = {
    async rpc(fnName: string, args?: Record<string, unknown>) {
      if (fnName === 'get_provider_subscription_summary') {
        if (forceSubError) {
          return { data: null, error: forceSubError };
        }
        const providerId = String(args?.p_provider_id ?? '');
        const followerCount = Array.from(subs).filter((k) =>
          k.endsWith(`:${providerId}`),
        ).length;
        return {
          data: {
            follower_count: followerCount,
            is_following: subs.has(`${USER_CLIENT_1}:${providerId}`),
          },
          error: null,
        };
      }
      return { data: null, error: { code: '42883', message: 'Unknown rpc' } };
    },
    from: (table: string) => {
      assert.equal(table, 'provider_subscriptions');
      return {
        async insert(payload: Record<string, unknown>) {
          if (forceSubError) return { error: forceSubError };
          if (payload.subscriber_id === payload.provider_id) {
            return { error: { code: '23514', message: 'self subscription forbidden' } };
          }
          const key = `${payload.subscriber_id}:${payload.provider_id}`;
          if (subs.has(key)) {
            return { error: { code: '23505', message: 'duplicate subscription' } };
          }
          subs.add(key);
          return { error: null };
        },
        delete() {
          return {
            eq(_c1: string, v1: string) {
              return {
                async eq(_c2: string, v2: string) {
                  if (forceSubError) return { error: forceSubError };
                  subs.delete(`${v1}:${v2}`);
                  return { error: null };
                },
              };
            },
          };
        },
      };
    },
  };

  // 1. Self-follow rejected immediately
  const selfRes = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: USER_PROVIDER_VERIFIED,
    providerId: USER_PROVIDER_VERIFIED,
    currentlyFollowing: false,
  });
  assert.equal(selfRes.success, false);

  // 2. Client 1 follows verified provider
  const followRes = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: USER_CLIENT_1,
    providerId: USER_PROVIDER_VERIFIED,
    currentlyFollowing: false,
  });
  assert.equal(followRes.success, true);
  assert.equal(followRes.isFollowing, true);
  assert.equal(followRes.followerCount, 1);

  // 3. Duplicate follow is idempotent
  const dupRes = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: USER_CLIENT_1,
    providerId: USER_PROVIDER_VERIFIED,
    currentlyFollowing: false,
  });
  assert.equal(dupRes.success, true);
  assert.equal(dupRes.followerCount, 1);

  // 4. Persists on reload / batch read across feed providers
  const summaryAfterFollow = await fetchProviderSubscriptionSummaryWithClient(
    client,
    USER_PROVIDER_VERIFIED,
    USER_CLIENT_1,
  );
  assert.equal(summaryAfterFollow.status, 'ready');
  assert.equal(summaryAfterFollow.isFollowing, true);
  assert.equal(summaryAfterFollow.followerCount, 1);

  const batch = await fetchProviderSubscriptionsBatchWithClient(
    client,
    [USER_PROVIDER_VERIFIED, USER_PROVIDER_EXPIRED],
    USER_CLIENT_1,
  );
  assert.equal(batch.get(USER_PROVIDER_VERIFIED)?.isFollowing, true);
  assert.equal(batch.get(USER_PROVIDER_EXPIRED)?.isFollowing, false);

  // 5. Network / RLS error rejected cleanly
  forceSubError = { code: '42501', message: 'row-level security policy violation' };
  const failUnfollow = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: USER_CLIENT_1,
    providerId: USER_PROVIDER_VERIFIED,
    currentlyFollowing: true,
  });
  assert.equal(failUnfollow.success, false);
  forceSubError = null;

  // 6. Unfollow removes row and decrements count
  const unfollowRes = await toggleProviderSubscriptionWithClient(client, {
    subscriberId: USER_CLIENT_1,
    providerId: USER_PROVIDER_VERIFIED,
    currentlyFollowing: true,
  });
  assert.equal(unfollowRes.success, true);
  assert.equal(unfollowRes.isFollowing, false);
  assert.equal(unfollowRes.followerCount, 0);
});
