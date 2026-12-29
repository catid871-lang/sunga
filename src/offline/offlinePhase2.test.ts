import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFLINE_CACHE_TTL_MS } from './offlineTypes';
import {
  getOnlineOnlyActionGuardResult,
  isExpiredRecord,
  isSafeToPersistKey,
  isSignedUrlUsable,
  normalizeAccountScope,
  redactSensitiveFields,
} from './offlineSecurity';
import {
  clearAccountOfflineData,
  getOfflineStorageBackend,
  purgeExpiredOfflineRecords,
  resetOfflineMemoryStoreForTests,
  setOfflineStorageBackendForTests,
  SungaOfflineStorageBackend,
} from './sungaIndexedDb';
import {
  createSungaQueryClient,
  fetchWithOfflineCache,
  hydrateQueryClientFromIndexedDb,
  persistQuerySnapshot,
  readQuerySnapshot,
  switchOfflineAccountScope,
} from './queryClient';

test('Phase 2: security guards block sensitive keys and redact credentials before persistence', async () => {
  resetOfflineMemoryStoreForTests();

  assert.equal(isSafeToPersistKey(['feed', 'user-1']), true);
  assert.equal(isSafeToPersistKey(['auth', 'session']), false);
  assert.equal(isSafeToPersistKey(['providers', 'access_token']), false);
  assert.equal(isSafeToPersistKey(['payment', 'mobile_money']), false);
  assert.equal(isSafeToPersistKey(['s1_verification_docs', 'user-1']), false);

  const redacted = redactSensitiveFields({
    id: 'p1',
    displayName: 'Maman Rose',
    access_token: 'secret-jwt',
    refresh_token: 'secret-refresh',
    password: '123',
    nested: {
      service_role: 'leak',
      commune: 'Gombe',
    },
  }) as Record<string, unknown>;

  assert.equal(redacted.displayName, 'Maman Rose');
  assert.equal('access_token' in redacted, false);
  assert.equal('refresh_token' in redacted, false);
  assert.equal('password' in redacted, false);
  assert.equal((redacted.nested as Record<string, unknown>).commune, 'Gombe');
  assert.equal('service_role' in (redacted.nested as Record<string, unknown>), false);

  const blockedSave = await persistQuerySnapshot({
    accountId: 'user-1',
    category: 'feed',
    queryKey: ['auth', 'session', 'user-1'],
    data: { token: 'never' },
  });
  assert.equal(blockedSave, false);
});

test('Phase 2: 7-day TTL purge removes expired records and preserves valid ones', async () => {
  resetOfflineMemoryStoreForTests();
  const baseNow = 1_750_000_000_000;

  await persistQuerySnapshot({
    accountId: 'user-1',
    category: 'feed',
    queryKey: ['feed', 'old'],
    data: [{ id: 'old-item' }],
    nowMs: baseNow - OFFLINE_CACHE_TTL_MS - 10_000,
    ttlMs: OFFLINE_CACHE_TTL_MS,
  });

  await persistQuerySnapshot({
    accountId: 'user-1',
    category: 'feed',
    queryKey: ['feed', 'fresh'],
    data: [{ id: 'fresh-item' }],
    nowMs: baseNow - 60_000,
    ttlMs: OFFLINE_CACHE_TTL_MS,
  });

  const purged = await purgeExpiredOfflineRecords(baseNow);
  assert.equal(purged.removedQueries, 1);

  const oldSnap = await readQuerySnapshot({
    accountId: 'user-1',
    category: 'feed',
    queryKey: ['feed', 'old'],
    nowMs: baseNow,
  });
  const freshSnap = await readQuerySnapshot({
    accountId: 'user-1',
    category: 'feed',
    queryKey: ['feed', 'fresh'],
    nowMs: baseNow,
  });

  assert.equal(oldSnap, null);
  assert.ok(freshSnap);
  assert.deepEqual(freshSnap.data, [{ id: 'fresh-item' }]);
  assert.equal(isExpiredRecord(baseNow - 1, baseNow), true);
  assert.equal(isExpiredRecord(baseNow + 5000, baseNow), false);
});

test('Phase 2: strict multi-account isolation and instant startup hydration', async () => {
  resetOfflineMemoryStoreForTests();
  const qc = createSungaQueryClient();
  const now = Date.now();

  await persistQuerySnapshot({
    accountId: 'user-A',
    category: 'chat_conversations',
    queryKey: ['chat', 'conversations'],
    data: [{ id: 'conv-A' }],
    nowMs: now,
  });

  await persistQuerySnapshot({
    accountId: 'user-B',
    category: 'chat_conversations',
    queryKey: ['chat', 'conversations'],
    data: [{ id: 'conv-B' }],
    nowMs: now,
  });

  const hydratedCountA = await hydrateQueryClientFromIndexedDb(qc, 'user-A', now);
  assert.equal(hydratedCountA, 1);
  assert.deepEqual(qc.getQueryData(['chat', 'conversations']), [{ id: 'conv-A' }]);

  // Switch account to B without wiping A, checking zero bleed in React Query memory
  const hydratedCountB = await switchOfflineAccountScope({
    queryClient: qc,
    previousUserId: 'user-A',
    nextUserId: 'user-B',
    wipePreviousAccountData: false,
  });
  assert.equal(hydratedCountB, 1);
  assert.deepEqual(qc.getQueryData(['chat', 'conversations']), [{ id: 'conv-B' }]);

  // Sign out wipes ONLY user-B when requested, leaving user-A intact
  await switchOfflineAccountScope({
    queryClient: qc,
    previousUserId: 'user-B',
    nextUserId: null,
    wipePreviousAccountData: true,
  });
  assert.equal(qc.getQueryData(['chat', 'conversations']), undefined);

  const afterWipeB = await readQuerySnapshot({
    accountId: 'user-B',
    category: 'chat_conversations',
    queryKey: ['chat', 'conversations'],
  });
  const intactA = await readQuerySnapshot({
    accountId: 'user-A',
    category: 'chat_conversations',
    queryKey: ['chat', 'conversations'],
  });
  assert.equal(afterWipeB, null);
  assert.ok(intactA);

  await clearAccountOfflineData('user-A');
  assert.equal((await getOfflineStorageBackend().listQueriesByAccount('user-A')).length, 0);
  assert.equal(normalizeAccountScope(null), 'anon');
});

test('Phase 2: corrupt / throwing IndexedDB backend falls back safely without crashing', async () => {
  const brokenBackend: SungaOfflineStorageBackend = {
    getQuery: async () => {
      throw new Error('IDB_CORRUPT');
    },
    putQuery: async () => {
      throw new Error('QuotaExceededError');
    },
    deleteQuery: async () => {},
    listQueriesByAccount: async () => {
      throw new Error('IDB_READ_FAILED');
    },
    listAllQueries: async () => {
      throw new Error('IDB_READ_FAILED');
    },
    getOutboxItem: async () => undefined,
    putOutboxItem: async () => {},
    deleteOutboxItem: async () => {},
    listOutboxByAccount: async () => [],
    listAllOutbox: async () => [],
    getSyncCursor: async () => undefined,
    putSyncCursor: async () => {},
    deleteSyncCursor: async () => {},
    listSyncCursorsByAccount: async () => [],
    getMediaMeta: async () => undefined,
    putMediaMeta: async () => {},
    deleteMediaMeta: async () => {},
    listMediaMetaByAccount: async () => [],
    listAllMediaMeta: async () => [],
  };

  setOfflineStorageBackendForTests(brokenBackend);
  try {
    const qc = createSungaQueryClient();
    const hydrated = await hydrateQueryClientFromIndexedDb(qc, 'user-1');
    assert.equal(hydrated, 0);

    const offlineRes = await fetchWithOfflineCache({
      accountId: 'user-1',
      category: 'feed',
      queryKey: ['feed', 'main'],
      isOnline: false,
      fetcher: async () => ({ ok: true, data: [{ id: '1' }] }),
      queryClient: qc,
    });
    assert.equal(offlineRes.data, null);
    assert.equal(offlineRes.fromCache, false);
    assert.ok(offlineRes.error);
  } finally {
    setOfflineStorageBackendForTests(null);
  }
});

test('Phase 2: signed URL TTL validation and online-only financial/S1/auth guards', () => {
  const now = 1_750_000_000_000;
  assert.equal(isSignedUrlUsable(new Date(now + 120_000).toISOString(), now), true);
  assert.equal(isSignedUrlUsable(new Date(now + 10_000).toISOString(), now), false);
  assert.equal(isSignedUrlUsable(new Date(now - 5_000).toISOString(), now), false);

  assert.equal(getOnlineOnlyActionGuardResult(false, 'payment').allowed, false);
  assert.equal(getOnlineOnlyActionGuardResult(false, 's1_order').allowed, false);
  assert.equal(getOnlineOnlyActionGuardResult(false, 'verification_upload').allowed, false);
  assert.equal(getOnlineOnlyActionGuardResult(false, 'auth').allowed, false);
  assert.equal(getOnlineOnlyActionGuardResult(true, 'payment').allowed, true);
});
