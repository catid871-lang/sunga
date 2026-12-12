import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DEMO_PROVIDERS,
  SERVICE_CATEGORIES,
} from '../data/sungaMockData';
import {
  appendDemoMessage,
  filterAndSortProviders,
  filterConversations,
  INITIAL_SEARCH_FILTERS,
  maskPhoneNumber,
  openOrCreateProviderConversation,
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
