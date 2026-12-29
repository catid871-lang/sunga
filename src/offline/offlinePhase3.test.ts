import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDiscoverFeedQueryKey,
  buildProviderSearchQueryKey,
  readCachedDiscoverFeed,
  readCachedEditorialFeed,
  readCachedProviderSearch,
} from './offlineReadCache';
import { persistQuerySnapshot, sungaQueryClient } from './queryClient';
import { resetOfflineMemoryStoreForTests } from './sungaIndexedDb';
import { INITIAL_SEARCH_FILTERS } from '../utils/sungaLogic';

test('Phase 3: discovery feed snapshot hydrates immediately from IndexedDB/QueryClient offline', async () => {
  resetOfflineMemoryStoreForTests();
  sungaQueryClient.clear();

  const params = {
    offset: 0,
    limit: 10,
    currentUserId: 'user-client-1',
    mediaTypes: ['video', 'photo'] as const,
  };
  const key = buildDiscoverFeedQueryKey(params);

  await persistQuerySnapshot({
    accountId: 'user-client-1',
    category: 'feed',
    queryKey: key,
    data: {
      items: [
        {
          media: {
            id: 'media-1',
            providerId: 'prov-1',
            mediaType: 'photo',
            mediaPath: 'prov-1/photo.jpg',
            signedUrl: 'https://cdn.example/photo.jpg',
            signedUrlExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
            title: 'Installation',
            caption: 'Plomberie Gombe',
            hashtags: ['plomberie'],
            moderationStatus: 'approved',
            createdAt: '2026-01-01T00:00:00Z',
            stats: { mediaId: 'media-1', viewsCount: 10, likesCount: 2, commentsCount: 0, sharesCount: 0 },
          },
          provider: {
            userId: 'prov-1',
            displayName: 'Plombier Pro',
            specialty: 'Plomberie',
            commune: 'Gombe',
            neighborhood: 'Centre',
            avatarUrl: null,
            bio: null,
            isVerified: true,
            minPrice: 15000,
            maxPrice: 30000,
            currency: 'CDF',
            ratingAverage: 4.9,
            reviewCount: 12,
          },
          likedByCurrentUser: false,
          score: 10,
        },
      ],
      hasMore: false,
      totalCount: 1,
    },
  });

  // Clear QueryClient memory to simulate reload offline
  sungaQueryClient.clear();
  const offlineFeed = await readCachedDiscoverFeed(params);
  assert.ok(offlineFeed);
  assert.equal(offlineFeed.items.length, 1);
  assert.equal(offlineFeed.items[0].media.id, 'media-1');
});

test('Phase 3: provider search and editorial feed retain distinct account-scoped cached snapshots', async () => {
  resetOfflineMemoryStoreForTests();
  sungaQueryClient.clear();

  const filters = { ...INITIAL_SEARCH_FILTERS, commune: 'Gombe' };
  const searchKey = buildProviderSearchQueryKey(filters, { page: 1 }, 'user-A');

  await persistQuerySnapshot({
    accountId: 'user-A',
    category: 'providers',
    queryKey: searchKey,
    data: {
      providers: [{ id: 'prov-1', name: 'Kabamba Elec', categoryLabel: 'Électricité' }],
      categories: [],
      isConfigured: true,
      page: 1,
      pageSize: 12,
      totalCount: 1,
      hasMore: false,
    },
  });

  await persistQuerySnapshot({
    accountId: 'user-A',
    category: 'editorial',
    queryKey: ['editorial', 'client', 'user-A'],
    data: {
      banner: { id: 'ed-1', title: 'Saison des pluies', contentType: 'announcement' },
      circles: [],
      error: null,
    },
  });

  sungaQueryClient.clear();

  const cachedSearchA = await readCachedProviderSearch(filters, { page: 1 }, 'user-A');
  const cachedSearchB = await readCachedProviderSearch(filters, { page: 1 }, 'user-B');
  const cachedEditorial = await readCachedEditorialFeed('client', 'user-A');

  assert.ok(cachedSearchA);
  assert.equal(cachedSearchA.providers[0].id, 'prov-1');
  assert.equal(cachedSearchB, null);
  assert.ok(cachedEditorial);
  assert.equal(cachedEditorial.banner?.id, 'ed-1');
});
