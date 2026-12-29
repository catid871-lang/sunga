import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AppNotification,
  computeUnreadCount,
  dedupeNotifications,
  fetchNotificationPreferences,
  fetchNotifications,
  fetchUnreadNotificationsCount,
  formatRelativeNotificationDate,
  mapSupabaseNotificationRow,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  mergeRealtimeNotification,
  normalizeNotificationCategory,
  NotificationBellButton,
  NotificationsCenterSheet,
  resolveNotificationRoute,
  subscribeToUserNotifications,
  updateNotificationPreferences,
} from './index';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function makeNotif(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: overrides.id ?? 'n-1',
    userId: overrides.userId ?? USER_A,
    title: overrides.title ?? 'Nouveau message',
    message: overrides.message ?? 'Bonjour depuis Kinshasa',
    category: overrides.category ?? 'messages',
    rawType: overrides.rawType ?? 'message_received',
    metadata: overrides.metadata ?? { raw: {} },
    readAt: overrides.readAt ?? null,
    createdAt: overrides.createdAt ?? '2026-05-01T10:00:00.000Z',
  };
}

test('normalizeNotificationCategory maps all supported SUNGA backend events', () => {
  assert.equal(normalizeNotificationCategory('new_message'), 'messages');
  assert.equal(normalizeNotificationCategory('mission_requested'), 'missions');
  assert.equal(normalizeNotificationCategory('quote_received'), 'quotes');
  assert.equal(normalizeNotificationCategory('devis_accepte'), 'quotes');
  assert.equal(normalizeNotificationCategory('payment_confirmed'), 'payments');
  assert.equal(normalizeNotificationCategory('comment_added'), 'comments');
  assert.equal(normalizeNotificationCategory('post_like'), 'likes');
  assert.equal(normalizeNotificationCategory('new_follower'), 'follows');
  assert.equal(normalizeNotificationCategory('provider_verification_approved'), 'verification');
  assert.equal(normalizeNotificationCategory('live_session_started'), 'live');
  assert.equal(normalizeNotificationCategory('unknown_event'), 'general');
});

test('mapSupabaseNotificationRow handles variant column shapes and rejects incomplete rows', () => {
  assert.equal(mapSupabaseNotificationRow(null), null);
  assert.equal(mapSupabaseNotificationRow({ id: 'n-1' }), null);
  assert.equal(mapSupabaseNotificationRow({ user_id: USER_A }), null);

  const mapped = mapSupabaseNotificationRow({
    id: 'n-42',
    user_id: USER_A,
    title: 'Paiement reçu',
    body: 'Votre paiement de 50 USD est confirmé.',
    type: 'payment_confirmed',
    data: JSON.stringify({ payment_id: 'pay-9', conversation_id: 'conv-7' }),
    read_at: null,
    created_at: '2026-05-01T12:00:00.000Z',
  });

  assert.ok(mapped);
  assert.equal(mapped.id, 'n-42');
  assert.equal(mapped.userId, USER_A);
  assert.equal(mapped.category, 'payments');
  assert.equal(mapped.message, 'Votre paiement de 50 USD est confirmé.');
  assert.equal(mapped.metadata.paymentId, 'pay-9');
  assert.equal(mapped.metadata.conversationId, 'conv-7');
  assert.equal(mapped.readAt, null);
});

test('resolveNotificationRoute only returns existing verified routes per role', () => {
  const msg = makeNotif({
    category: 'messages',
    metadata: { conversationId: 'conv-1', raw: {} },
  });
  assert.deepEqual(resolveNotificationRoute(msg, 'client'), {
    kind: 'client_route',
    route: 'chat',
    conversationId: 'conv-1',
  });
  assert.deepEqual(resolveNotificationRoute(msg, 'provider'), {
    kind: 'provider_route',
    route: 'chat',
    conversationId: 'conv-1',
  });

  const mission = makeNotif({
    category: 'missions',
    metadata: { missionId: 'm-1', raw: {} },
  });
  assert.equal(resolveNotificationRoute(mission, 'client'), null);
  assert.deepEqual(resolveNotificationRoute(mission, 'provider'), {
    kind: 'provider_route',
    route: 'missions',
    missionId: 'm-1',
  });

  assert.deepEqual(resolveNotificationRoute(makeNotif({ category: 'live' }), 'provider'), {
    kind: 'provider_live',
  });
  assert.equal(resolveNotificationRoute(makeNotif({ category: 'live' }), 'client'), null);

  assert.deepEqual(
    resolveNotificationRoute(makeNotif({ category: 'verification' }), 'provider'),
    { kind: 'provider_sunga_one', screen: 'one_verified_mgr' },
  );
  assert.equal(resolveNotificationRoute(makeNotif({ category: 'general' }), 'provider'), null);
  assert.equal(resolveNotificationRoute(makeNotif({ category: 'general' }), 'client'), null);
});

test('dedupeNotifications, mergeRealtimeNotification, and computeUnreadCount enforce sorting and account isolation', () => {
  const older = makeNotif({ id: 'n-1', createdAt: '2026-05-01T08:00:00.000Z', readAt: null });
  const newer = makeNotif({ id: 'n-2', createdAt: '2026-05-01T12:00:00.000Z', readAt: null });
  const dupRead = makeNotif({
    id: 'n-1',
    createdAt: '2026-05-01T08:00:00.000Z',
    readAt: '2026-05-01T09:00:00.000Z',
  });

  const deduped = dedupeNotifications([older, newer, dupRead]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, 'n-2');
  assert.equal(deduped[1].readAt, '2026-05-01T09:00:00.000Z');
  assert.equal(computeUnreadCount(deduped), 1);

  const foreignEvent = makeNotif({ id: 'n-foreign', userId: USER_B });
  const afterForeign = mergeRealtimeNotification(deduped, foreignEvent, USER_A, 'INSERT');
  assert.equal(afterForeign.length, 2);

  const afterInsert = mergeRealtimeNotification(
    deduped,
    makeNotif({ id: 'n-3', userId: USER_A, createdAt: '2026-05-01T13:00:00.000Z' }),
    USER_A,
    'INSERT',
  );
  assert.equal(afterInsert.length, 3);
  assert.equal(afterInsert[0].id, 'n-3');
  assert.equal(computeUnreadCount(afterInsert), 2);
});

test('fetchNotifications isolates rows by user_id and handles unconfigured/error states honestly', async () => {
  const unconf = await fetchNotifications(null, USER_A);
  assert.equal(unconf.status, 'unconfigured');
  assert.deepEqual(unconf.data, []);

  const mockClient = {
    from: (table: string) => {
      assert.equal(table, 'notifications');
      return {
        select: () => ({
          eq: (col: string, val: string) => {
            assert.equal(col, 'user_id');
            assert.equal(val, USER_A);
            return {
              order: () => ({
                limit: async () => ({
                  data: [
                    { id: 'a1', user_id: USER_A, title: 'Mine', created_at: '2026-05-01T10:00:00Z' },
                    { id: 'b1', user_id: USER_B, title: 'Other', created_at: '2026-05-01T11:00:00Z' },
                  ],
                  error: null,
                }),
              }),
            };
          },
        }),
      };
    },
  };

  const res = await fetchNotifications(mockClient, USER_A);
  assert.equal(res.status, 'ok');
  assert.equal(res.data.length, 1);
  assert.equal(res.data[0].id, 'a1');

  const countClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          is: async () => ({ count: 4, error: null }),
        }),
      }),
    }),
  };
  const countRes = await fetchUnreadNotificationsCount(countClient, USER_A);
  assert.equal(countRes.status, 'ok');
  assert.equal(countRes.data, 4);
});

test('markNotificationAsRead and markAllNotificationsAsRead strictly update only read_at for connected user', async () => {
  const calls: Array<{ payload: Record<string, unknown>; filters: Array<[string, string, unknown]> }> = [];

  const makeUpdateClient = () => ({
    from: (table: string) => {
      assert.equal(table, 'notifications');
      return {
        update: (payload: Record<string, unknown>) => {
          const entry = { payload, filters: [] as Array<[string, string, unknown]> };
          calls.push(entry);
          const chain: any = {
            eq: (col: string, val: unknown) => {
              entry.filters.push(['eq', col, val]);
              return chain;
            },
            is: (col: string, val: unknown) => {
              entry.filters.push(['is', col, val]);
              return Promise.resolve({ error: null });
            },
          };
          return chain;
        },
      };
    },
  });

  const singleRes = await markNotificationAsRead(
    makeUpdateClient(),
    USER_A,
    'notif-99',
    '2026-05-01T15:00:00.000Z',
  );
  assert.equal(singleRes.status, 'ok');
  assert.deepEqual(Object.keys(calls[0].payload), ['read_at']);
  assert.deepEqual(calls[0].filters, [
    ['eq', 'id', 'notif-99'],
    ['eq', 'user_id', USER_A],
    ['is', 'read_at', null],
  ]);

  const allRes = await markAllNotificationsAsRead(
    makeUpdateClient(),
    USER_A,
    '2026-05-01T15:05:00.000Z',
  );
  assert.equal(allRes.status, 'ok');
  assert.deepEqual(Object.keys(calls[1].payload), ['read_at']);
  assert.deepEqual(calls[1].filters, [
    ['eq', 'user_id', USER_A],
    ['is', 'read_at', null],
  ]);
});

test('notification_preferences fetch and update preserve real columns and reject invalid fields', async () => {
  const fetchClient = {
    from: (table: string) => {
      assert.equal(table, 'notification_preferences');
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                user_id: USER_A,
                social: false,
                payments: true,
                live: false,
                updated_at: '2026-05-01T10:00:00Z',
              },
              error: null,
            }),
          }),
        }),
      };
    },
  };

  const loaded = await fetchNotificationPreferences(fetchClient, USER_A);
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.hasRemoteRow, true);
  assert.deepEqual(loaded.data?.availableKeys, ['social', 'payments', 'live']);
  assert.equal(loaded.data?.values.social, false);
  assert.equal(loaded.data?.values.payments, true);
  assert.equal(loaded.data?.values.live, false);

  let receivedPatch: Record<string, unknown> | null = null;
  const updateClient = {
    from: () => ({
      update: (patch: Record<string, unknown>) => {
        receivedPatch = patch;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({
                data: { user_id: USER_A, social: true, payments: true, live: false },
                error: null,
              }),
            }),
          }),
        };
      },
    }),
  };

  const updated = await updateNotificationPreferences(
    updateClient,
    USER_A,
    { social: true, fake_invented_col: true },
    { hasExistingRow: true },
  );
  assert.equal(updated.status, 'ok');
  assert.deepEqual(receivedPatch, { social: true });

  const errorClient = {
    from: () => ({
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { code: '42501', message: 'permission denied' },
            }),
          }),
        }),
      }),
    }),
  };
  const failed = await updateNotificationPreferences(errorClient, USER_A, { live: true });
  assert.equal(failed.status, 'error');
  assert.ok(failed.error);
});

test('subscribeToUserNotifications filters by user_id, deduplicates, isolates, and cleans up cleanly', async () => {
  let capturedFilter: Record<string, unknown> | null = null;
  let capturedCallback: ((payload: any) => void) | null = null;
  let statusCallback: ((status: string) => void) | null = null;
  let removedCount = 0;

  const mockChannel = {
    on: (_type: any, filter: any, cb: (payload: any) => void) => {
      capturedFilter = filter;
      capturedCallback = cb;
      return mockChannel;
    },
    subscribe: (cb?: (status: string) => void) => {
      statusCallback = cb ?? null;
      return mockChannel;
    },
  };

  const mockClient = {
    channel: (name: string) => {
      assert.equal(name, `sunga-notifications:${USER_A}`);
      return mockChannel;
    },
    removeChannel: async () => {
      removedCount += 1;
    },
  };

  const received: AppNotification[] = [];
  const statuses: string[] = [];

  const sub = subscribeToUserNotifications({
    client: mockClient,
    userId: USER_A,
    onEvent: (ev) => received.push(ev.notification),
    onStatusChange: (s) => statuses.push(s),
  });

  await Promise.resolve();
  assert.deepEqual(capturedFilter, {
    event: '*',
    schema: 'public',
    table: 'notifications',
    filter: `user_id=eq.${USER_A}`,
  });

  const emitStatus = statusCallback as ((status: string) => void) | null;
  const emitPayload = capturedCallback as ((payload: any) => void) | null;
  emitStatus?.('SUBSCRIBED');
  assert.ok(statuses.includes('subscribed'));

  const payload = {
    eventType: 'INSERT',
    new: { id: 'rt-1', user_id: USER_A, title: 'Live', type: 'live_session_started', created_at: '2026-05-01T14:00:00Z' },
  };
  emitPayload?.(payload);
  emitPayload?.(payload); // doublon ignoré
  emitPayload?.({
    eventType: 'INSERT',
    new: { id: 'rt-2', user_id: USER_B, title: 'Intrus', type: 'new_message', created_at: '2026-05-01T14:01:00Z' },
  });

  assert.equal(received.length, 1);
  assert.equal(received[0].id, 'rt-1');

  await sub.unsubscribe();
  assert.equal(removedCount, 1);

  // Après désabonnement, aucun événement ne doit être traité.
  emitPayload?.({
    eventType: 'INSERT',
    new: { id: 'rt-3', user_id: USER_A, title: 'Late', created_at: '2026-05-01T14:02:00Z' },
  });
  assert.equal(received.length, 1);
});

test('NotificationBellButton hides badge at 0 and caps display at 99+', () => {
  const zeroHtml = renderToStaticMarkup(
    React.createElement(NotificationBellButton, { unreadCount: 0, onClick: () => {} }),
  );
  assert.doesNotMatch(zeroHtml, /notifications-unread-badge/);

  const threeHtml = renderToStaticMarkup(
    React.createElement(NotificationBellButton, { unreadCount: 3, onClick: () => {} }),
  );
  assert.match(threeHtml, /notifications-unread-badge/);
  assert.match(threeHtml, />3</);

  const capHtml = renderToStaticMarkup(
    React.createElement(NotificationBellButton, { unreadCount: 150, onClick: () => {} }),
  );
  assert.match(capHtml, />99\+</);
});

test('NotificationsCenterSheet renders loading, unconfigured, error, empty, and list states accurately', () => {
  const baseProps = {
    isOpen: true,
    role: 'client' as const,
    notifications: [] as AppNotification[],
    unreadCount: 0,
    error: null,
    onClose: () => {},
    onRetry: () => {},
    onMarkAsRead: () => true,
    onMarkAllAsRead: () => true,
    usePortal: false,
  };

  assert.match(
    renderToStaticMarkup(React.createElement(NotificationsCenterSheet, { ...baseProps, syncState: 'loading' })),
    /notifications-state-loading/,
  );
  assert.match(
    renderToStaticMarkup(React.createElement(NotificationsCenterSheet, { ...baseProps, syncState: 'unconfigured' })),
    /notifications-state-unconfigured/,
  );
  assert.match(
    renderToStaticMarkup(
      React.createElement(NotificationsCenterSheet, { ...baseProps, syncState: 'error', error: 'Boom' }),
    ),
    /Boom/,
  );
  assert.match(
    renderToStaticMarkup(React.createElement(NotificationsCenterSheet, { ...baseProps, syncState: 'ready' })),
    /notifications-state-empty/,
  );

  const listHtml = renderToStaticMarkup(
    React.createElement(NotificationsCenterSheet, {
      ...baseProps,
      syncState: 'ready',
      unreadCount: 1,
      notifications: [
        makeNotif({ id: 'n-unread', title: 'Devis reçu', category: 'quotes', readAt: null }),
        makeNotif({ id: 'n-read', title: 'Ancien message', category: 'messages', readAt: '2026-05-01T11:00:00Z' }),
      ],
    }),
  );
  assert.match(listHtml, /Devis reçu/);
  assert.match(listHtml, /notifications-mark-all-read-btn/);
  assert.match(listHtml, /data-unread="true"/);
  assert.match(listHtml, /data-unread="false"/);
});

test('Bottom navigations remain strictly at 5 slots (client unchanged, provider with Notifications and + button)', () => {
  const clientNav = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebBottomNavigation.tsx'),
    'utf8',
  );
  const providerNav = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderNavigation.tsx'),
    'utf8',
  );
  assert.match(clientNav, /grid-cols-5/);
  assert.doesNotMatch(clientNav, /id:\s*['"]notifications['"]/);
  assert.match(providerNav, /grid-cols-5/);
  assert.match(providerNav, /id:\s*['"]notifications['"]/);
  assert.match(providerNav, /provider-nav-create/);
});

test('formatRelativeNotificationDate returns clean French relative dates', () => {
  const now = Date.parse('2026-05-01T12:00:00.000Z');
  assert.equal(formatRelativeNotificationDate('2026-05-01T11:59:30.000Z', now), 'À l’instant');
  assert.equal(formatRelativeNotificationDate('2026-05-01T11:45:00.000Z', now), 'Il y a 15 min');
  assert.equal(formatRelativeNotificationDate('2026-05-01T09:00:00.000Z', now), 'Il y a 3 h');
  assert.equal(formatRelativeNotificationDate('2026-04-30T10:00:00.000Z', now), 'Hier');
});
