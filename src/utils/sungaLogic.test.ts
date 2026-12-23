import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DEMO_PROMOTIONS,
  DEMO_PROVIDERS,
  SERVICE_CATEGORIES,
} from '../data/sungaMockData';
import {
  appendDemoMessage,
  filterAndSortProviders,
  filterConversations,
  filterPromotedShowcase,
  getActivePromotedShowcase,
  getDiscoverProviders,
  getNearbyProviders,
  getTopRatedProviders,
  INITIAL_SEARCH_FILTERS,
  isPromotionActive,
  maskPhoneNumber,
  formatSystemNotificationSender,
  getProfileHeaderSummary,
  openOrCreateProviderConversation,
  paginateShowcaseItems,
  resolveHomeFeedState,
  validateProfileEdit,
} from './sungaLogic';

test('SERVICE_CATEGORIES defines all 8 required SUNGA service categories', () => {
  assert.equal(SERVICE_CATEGORIES.length, 8);
  const labels = SERVICE_CATEGORIES.map((c) => c.label);
  for (const required of [
    'Plomberie',
    'Électricité',
    'Mécanique',
    'Réparation téléphone',
    'Informatique',
    'Ménage',
    'Livraison',
    'Autres services',
  ]) {
    assert.ok(labels.includes(required), `Missing category: ${required}`);
  }
});

test('DEMO_CONVERSATIONS includes at least 6 demo conversations', () => {
  assert.ok(DEMO_CONVERSATIONS.length >= 6);
});

test('maskPhoneNumber partially hides phone digits', () => {
  assert.equal(maskPhoneNumber('+243', '812 345 678'), '+243 81 ••• •• 78');
});

test('filterAndSortProviders filters by category, commune, price range, verification, and sorts cleanly', () => {
  const byCategory = filterAndSortProviders(DEMO_PROVIDERS, {
    ...INITIAL_SEARCH_FILTERS,
    categoryId: 'plomberie',
  });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].fullName, 'Patrick Nzuzi');

  const verifiedCheap = filterAndSortProviders(DEMO_PROVIDERS, {
    ...INITIAL_SEARCH_FILTERS,
    verifiedOnly: true,
    maxPriceFc: '20000',
    sortBy: 'price_asc',
  });
  assert.ok(verifiedCheap.length >= 2);
  assert.ok(verifiedCheap[0].basePriceFc <= verifiedCheap[1].basePriceFc);

  const empty = filterAndSortProviders(DEMO_PROVIDERS, {
    ...INITIAL_SEARCH_FILTERS,
    query: 'introuvablexyz',
  });
  assert.equal(empty.length, 0);
});

test('filterConversations supports search query and unread tab', () => {
  const unread = filterConversations(DEMO_CONVERSATIONS, '', 'unread');
  assert.ok(unread.every((c) => c.unreadCount > 0));
  assert.ok(unread.length >= 2);

  const byName = filterConversations(DEMO_CONVERSATIONS, 'Patrick', 'all');
  assert.equal(byName.length, 1);
});

test('appendDemoMessage adds local message and clears unread count without mutating original array', () => {
  const updated = appendDemoMessage(DEMO_CONVERSATIONS, 'conv-1', 'Parfait pour 15h30 !', '14:15');
  const conv = updated.find((c) => c.id === 'conv-1');
  assert.ok(conv);
  assert.equal(conv.unreadCount, 0);
  assert.equal(conv.lastMessage, 'Parfait pour 15h30 !');
  assert.equal(conv.messages[conv.messages.length - 1].sender, 'me');
  assert.equal(DEMO_CONVERSATIONS[0].unreadCount, 2);
});

test('openOrCreateProviderConversation opens existing thread or creates a local demo one', () => {
  const existing = openOrCreateProviderConversation(DEMO_CONVERSATIONS, DEMO_PROVIDERS[0]);
  assert.equal(existing.conversationId, 'conv-1');
  assert.equal(existing.conversations.length, DEMO_CONVERSATIONS.length);

  const created = openOrCreateProviderConversation(DEMO_CONVERSATIONS, DEMO_PROVIDERS[3]);
  assert.equal(created.conversations.length, DEMO_CONVERSATIONS.length + 1);
});

test('validateProfileEdit enforces mandatory fields and provider profession when Prestataire', () => {
  const validClient = validateProfileEdit(DEFAULT_DEMO_PROFILE);
  assert.equal(validClient.isValid, true);

  const invalidProvider = validateProfileEdit({
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'provider',
    providerDetails: { ...DEFAULT_DEMO_PROFILE.providerDetails, mainProfession: '' },
  });
  assert.equal(invalidProvider.isValid, false);
  assert.ok(invalidProvider.errors.mainProfession);
});

test('getActivePromotedShowcase enforces strict commercial rule, automatic expiration, and no paid auto-verification', () => {
  const activeOnDec12 = getActivePromotedShowcase(
    DEMO_PROVIDERS,
    DEMO_PROMOTIONS,
    new Date(2026, 11, 12),
  );
  // Only the 6 active promotions appear; prov-6 (expired) and prov-4/7/8/9 (free) never appear
  assert.equal(activeOnDec12.length, 6);
  const activeIds = activeOnDec12.map((item) => item.provider.id);
  assert.ok(!activeIds.includes('prov-6'), 'Expired promotion must not appear');
  assert.ok(!activeIds.includes('prov-4'), 'Free provider must not appear');
  assert.ok(!activeIds.includes('prov-7'), 'Free provider must not appear');
  assert.ok(!activeIds.includes('prov-8'), 'Free provider must not appear');
  assert.ok(!activeIds.includes('prov-9'), 'Free provider must not appear');

  // Paying for promotion never automatically grants professional verification
  const paidUnverified = activeOnDec12.find((item) => item.provider.id === 'prov-10');
  assert.ok(paidUnverified);
  assert.equal(paidUnverified.provider.isVerified, false);

  // At Dec 26, prov-3 (ends Dec 25) and prov-5 (ends Dec 24) automatically expire
  const activeOnDec26 = getActivePromotedShowcase(
    DEMO_PROVIDERS,
    DEMO_PROMOTIONS,
    new Date(2026, 11, 26),
  );
  assert.equal(activeOnDec26.length, 4);
  assert.deepEqual(
    activeOnDec26.map((item) => item.provider.id),
    ['prov-1', 'prov-2', 'prov-10', 'prov-11'],
  );

  // Past all promotionEndDates -> 0 active promotions
  const afterAllExpired = getActivePromotedShowcase(
    DEMO_PROVIDERS,
    DEMO_PROMOTIONS,
    new Date(2027, 0, 5),
  );
  assert.equal(afterAllExpired.length, 0);

  assert.equal(
    isPromotionActive(
      {
        providerId: 'prov-1',
        isPromoted: false,
        promotionStatus: 'active',
        promotionStartDate: '2026-12-01',
        promotionEndDate: '2026-12-31',
        mediaType: 'photo',
        mediaUrl: '/assets/sunga/prov-1-photo.svg',
        mediaTitle: 'Test',
        mediaCaption: 'Test',
      },
      new Date(2026, 11, 12),
    ),
    false,
  );
});

test('filterPromotedShowcase filters by Tous, Photos, Vidéos, and search query', () => {
  const active = getActivePromotedShowcase(
    DEMO_PROVIDERS,
    DEMO_PROMOTIONS,
    new Date(2026, 11, 12),
  );
  assert.equal(filterPromotedShowcase(active, 'all', '').length, 6);
  const videosOnly = filterPromotedShowcase(active, 'videos', '');
  assert.equal(videosOnly.length, 3);
  assert.ok(videosOnly.every((i) => i.promotion.mediaType === 'video'));

  const photosOnly = filterPromotedShowcase(active, 'photos', '');
  assert.equal(photosOnly.length, 3);
  assert.ok(photosOnly.every((i) => i.promotion.mediaType !== 'video'));

  const byProfession = filterPromotedShowcase(active, 'all', 'Plombier');
  assert.equal(byProfession.length, 1);
  assert.equal(byProfession[0].provider.id, 'prov-1');

  const empty = filterPromotedShowcase(active, 'videos', 'Menuiserie');
  assert.equal(empty.length, 0);
});

test('paginateShowcaseItems returns progressive batches accurately', () => {
  const items = [1, 2, 3, 4, 5, 6];
  const page1 = paginateShowcaseItems(items, 4);
  assert.deepEqual(page1.visibleItems, [1, 2, 3, 4]);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.remainingCount, 2);

  const page2 = paginateShowcaseItems(items, 8);
  assert.deepEqual(page2.visibleItems, [1, 2, 3, 4, 5, 6]);
  assert.equal(page2.hasMore, false);
  assert.equal(page2.remainingCount, 0);
});

test('getNearbyProviders prioritizes matching commune and quartier equally for free and promoted providers', () => {
  const nearbyGombe = getNearbyProviders(DEMO_PROVIDERS, 'Gombe', 'Socimat', null, 4);
  assert.equal(nearbyGombe[0].id, 'prov-1'); // Gombe + Socimat
  assert.equal(nearbyGombe[1].id, 'prov-9'); // Gombe + Kalina (free provider included fairly)
});

test('getTopRatedProviders ranks strictly by rating and review count regardless of promotion status', () => {
  const topRated = getTopRatedProviders(DEMO_PROVIDERS, null, 6);
  // Miriam (4.9, 51) > Patrick (4.9, 42) > Clarisse (4.9, 38) > Jonathan (4.8, 64) > David (4.8, 33, expired/free) > Chantal (4.8, 19, free)
  assert.equal(topRated[0].id, 'prov-5');
  assert.equal(topRated[1].id, 'prov-1');
  assert.equal(topRated[2].id, 'prov-2');
  assert.equal(topRated[3].id, 'prov-3');
  assert.equal(topRated[4].id, 'prov-6');
  assert.equal(topRated[5].id, 'prov-9');
});

test('getDiscoverProviders exposes diverse trades including free and promoted providers', () => {
  const discover = getDiscoverProviders(DEMO_PROVIDERS, null, 6);
  assert.equal(discover.length, 6);
});

test('resolveHomeFeedState distinguishes all 5 home screen states cleanly', () => {
  assert.equal(
    resolveHomeFeedState({
      isLoading: true,
      loadError: null,
      searchQuery: '',
      mediaFilter: 'all',
      filteredItemsCount: 0,
    }),
    'loading',
  );

  assert.equal(
    resolveHomeFeedState({
      isLoading: false,
      loadError: 'Erreur réseau',
      searchQuery: '',
      mediaFilter: 'all',
      filteredItemsCount: 0,
    }),
    'error',
  );

  assert.equal(
    resolveHomeFeedState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      mediaFilter: 'all',
      filteredItemsCount: 0,
    }),
    'initial_empty',
  );

  assert.equal(
    resolveHomeFeedState({
      isLoading: false,
      loadError: null,
      searchQuery: 'plombier',
      mediaFilter: 'all',
      filteredItemsCount: 0,
    }),
    'empty_search',
  );

  assert.equal(
    resolveHomeFeedState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      mediaFilter: 'videos',
      filteredItemsCount: 0,
    }),
    'empty_search',
  );

  assert.equal(
    resolveHomeFeedState({
      isLoading: false,
      loadError: null,
      searchQuery: '',
      mediaFilter: 'all',
      filteredItemsCount: 3,
    }),
    'results',
  );
});

test('formatSystemNotificationSender preserves full name and appends explicit verified indicator', () => {
  assert.equal(
    formatSystemNotificationSender('Jean-Paul Mbuyi', true),
    'Jean-Paul Mbuyi (Vérifié)',
  );
  assert.equal(
    formatSystemNotificationSender('Jean-Paul Mbuyi', false),
    'Jean-Paul Mbuyi',
  );
});

test('getProfileHeaderSummary displays full name without truncation or ellipsis', () => {
  const profileWithLongName = {
    ...DEFAULT_DEMO_PROFILE,
    firstName: 'Cayo',
    middleName: 'Katambwa',
    lastName: 'Mukendi-Tshisekedi',
    accountType: 'provider' as const,
    providerDetails: {
      ...DEFAULT_DEMO_PROFILE.providerDetails,
      isVerifiedDemo: true,
      verificationBadgeStatus: 'verified' as const,
    },
  };

  const summary = getProfileHeaderSummary(profileWithLongName);
  assert.equal(summary.fullName, 'Cayo Katambwa Mukendi-Tshisekedi');
  assert.equal(summary.showVerifiedBadge, true);
  assert.ok(!summary.fullName.includes('...'), 'Name must never contain truncation ellipsis');
});

test('formatSystemNotificationSender handles whitespace, empty fallback, default flag, and duplicate verified suffix', () => {
  assert.equal(formatSystemNotificationSender('  Marie Kabila  ', true), 'Marie Kabila (Vérifié)');
  assert.equal(formatSystemNotificationSender('  Marie Kabila  '), 'Marie Kabila');
  assert.equal(formatSystemNotificationSender('', false), 'SUNGA');
  assert.equal(formatSystemNotificationSender('   ', true), 'SUNGA (Vérifié)');
  assert.equal(
    formatSystemNotificationSender('SUNGA Officiel (Vérifié)', true),
    'SUNGA Officiel (Vérifié)',
  );
  assert.equal(
    formatSystemNotificationSender('Cayo Katambwa Mukendi-Tshisekedi', true),
    'Cayo Katambwa Mukendi-Tshisekedi (Vérifié)',
  );
});
