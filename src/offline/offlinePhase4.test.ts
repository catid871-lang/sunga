import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAccountMediaBlobs,
  getOfflineCachedImageBlob,
  getTotalMediaCacheBytes,
  prefetchApprovedImageThumbnails,
  resolveOfflineOrSignedImageUrl,
  setMediaBlobStoreForTests,
  storeOfflineImageBlob,
} from './mediaCache';
import { readCachedProviderProfile } from './offlineReadCache';
import { persistQuerySnapshot, sungaQueryClient } from './queryClient';
import { resetOfflineMemoryStoreForTests } from './sungaIndexedDb';

function makeBlob(byteSize: number, mime = 'image/jpeg'): Blob {
  return new Blob([new Uint8Array(byteSize)], { type: mime });
}

test('Phase 4: media cache enforces quota budget with LRU eviction without deleting remote files', async () => {
  resetOfflineMemoryStoreForTests();
  const memBlobs = new Map<string, Blob>();
  setMediaBlobStoreForTests({
    putBlob: async (k, b) => {
      memBlobs.set(k, b);
    },
    getBlob: async (k) => memBlobs.get(k) ?? null,
    deleteBlob: async (k) => {
      memBlobs.delete(k);
    },
  });

  try {
    const quota = 1000; // 1000 octets pour test déterministe LRU
    const r1 = await storeOfflineImageBlob({
      accountId: 'user-1',
      stableKey: 'img-old',
      urlOrPath: 'prov/old.jpg',
      blob: makeBlob(400),
      mimeType: 'image/jpeg',
      isPublic: false,
      quotaBytes: quota,
      nowMs: 1000,
    });
    const r2 = await storeOfflineImageBlob({
      accountId: 'user-1',
      stableKey: 'img-mid',
      urlOrPath: 'prov/mid.jpg',
      blob: makeBlob(400),
      mimeType: 'image/jpeg',
      isPublic: false,
      quotaBytes: quota,
      nowMs: 2000,
    });
    assert.equal(r1.stored, true);
    assert.equal(r2.stored, true);
    assert.equal(await getTotalMediaCacheBytes(), 800);

    // Accéder à img-old pour qu'il devienne plus récent que img-mid (LRU)
    const touched = await getOfflineCachedImageBlob({
      accountId: 'user-1',
      stableKey: 'img-old',
      nowMs: 3000,
    });
    assert.ok(touched);

    // Ajouter 400 octets -> dépasse 1000 -> doit évincer img-mid (le moins récemment utilisé)
    const r3 = await storeOfflineImageBlob({
      accountId: 'user-1',
      stableKey: 'img-new',
      urlOrPath: 'prov/new.jpg',
      blob: makeBlob(400),
      mimeType: 'image/jpeg',
      isPublic: true,
      quotaBytes: quota,
      nowMs: 4000,
    });
    assert.equal(r3.stored, true);
    assert.equal(r3.evictedCount, 1);
    assert.equal(await getTotalMediaCacheBytes(), 800);

    const oldStill = await getOfflineCachedImageBlob({ accountId: 'user-1', stableKey: 'img-old', nowMs: 4100 });
    const midEvicted = await getOfflineCachedImageBlob({ accountId: 'user-1', stableKey: 'img-mid', nowMs: 4100 });
    const newPresent = await getOfflineCachedImageBlob({ accountId: 'user-1', stableKey: 'img-new', nowMs: 4100 });

    assert.ok(oldStill);
    assert.equal(midEvicted, null);
    assert.ok(newPresent);
  } finally {
    setMediaBlobStoreForTests(null);
  }
});

test('Phase 4: videos are never auto-downloaded and expired signed URLs are rejected when uncached', async () => {
  resetOfflineMemoryStoreForTests();
  const fetchedUrls: string[] = [];

  const prefetchRes = await prefetchApprovedImageThumbnails({
    accountId: 'user-1',
    isOnline: true,
    candidates: [
      { stableKey: 'vid-1', url: 'https://cdn.example/v1.mp4', mediaType: 'video', isPublic: false },
      { stableKey: 'vid-2', url: 'https://cdn.example/v2.mp4', mediaType: 'video', isPublic: false },
      { stableKey: 'img-1', url: 'https://cdn.example/p1.jpg', mediaType: 'photo', isPublic: true },
    ],
    fetcher: async (input) => {
      fetchedUrls.push(String(input));
      return new Response(makeBlob(250, 'image/jpeg'), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      });
    },
  });

  assert.equal(prefetchRes.skippedVideos, 2);
  assert.equal(prefetchRes.cachedCount, 1);
  assert.deepEqual(fetchedUrls, ['https://cdn.example/p1.jpg']);

  // URL signée privée expirée et absente du cache local -> ne doit pas être renvoyée comme valide
  const expiredRemote = await resolveOfflineOrSignedImageUrl({
    accountId: 'user-1',
    stableKey: 'uncached-private-photo',
    liveSignedOrPublicUrl: 'https://cdn.example/private-expired.jpg?token=old',
    signedExpiresAt: Date.now() - 60_000,
    isPublic: false,
    isOnline: true,
  });
  assert.equal(expiredRemote.url, null);
  assert.equal(expiredRemote.isExpiredRemote, true);

  // Nettoyage isolé par compte
  await clearAccountMediaBlobs('user-1');
  assert.equal(await getTotalMediaCacheBytes(), 0);
});

test('Phase 4: public provider profile hydrates from offline cache cleanly', async () => {
  resetOfflineMemoryStoreForTests();
  sungaQueryClient.clear();

  await persistQuerySnapshot({
    accountId: 'viewer-1',
    category: 'provider_profile',
    queryKey: ['provider', 'profile', 'prov-99', 'viewer-1', 'visitor'],
    data: {
      status: 'loaded',
      data: {
        providerId: 'prov-99',
        displayName: 'Atelier Lumière',
        specialty: 'Électricité',
        commune: 'Ngaliema',
        neighborhood: 'Ma Campagne',
        bio: 'Installation & dépannage',
        yearsExperience: 5,
        createdAt: '2024-01-01T00:00:00Z',
        isVerified: true,
        verificationBadgeStatus: 'verified',
        avatarPath: null,
        avatarUrl: null,
        cover: { objectPath: null, signedUrl: null, isSchemaReady: true, isUnavailable: false },
        zoneLabel: 'Ngaliema',
        seniorityLabel: '2 ans',
        minPrice: 20000,
        maxPrice: 50000,
        currency: 'CDF',
        serviceAreas: ['Ngaliema', 'Gombe'],
        services: [],
        publications: [],
        reviews: [],
        totalLikesCount: 0,
        noteSummary: { hasRating: false, ratingAverage: null, reviewCount: 0 },
        subscription: { status: 'ready', followerCount: 4, isFollowing: false },
        warnings: [],
      },
    },
  });

  sungaQueryClient.clear();
  const offlineProfile = await readCachedProviderProfile({
    providerId: 'prov-99',
    viewerUserId: 'viewer-1',
    isOwner: false,
  });
  assert.ok(offlineProfile);
  assert.equal(offlineProfile.status, 'loaded');
  assert.equal(offlineProfile.data.displayName, 'Atelier Lumière');
});
