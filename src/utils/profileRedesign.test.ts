import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DEMO_PROFILE, DEMO_PROVIDERS } from '../data/sungaMockData';
import { DEMO_MISSIONS_SEED } from '../missions/missionDemoData';
import {
  addLocalClientReview,
  getClientHistoryMissions,
  getFavoriteProviders,
  getProfileHeaderSummary,
  resolveProfileRoleView,
  resolveProfileScreenState,
  toggleFavoriteProviderId,
} from './sungaLogic';

test('Profile redesign: resolves visitor, client, and provider roles accurately', () => {
  assert.equal(resolveProfileRoleView(DEFAULT_DEMO_PROFILE), 'client');
  assert.equal(
    resolveProfileRoleView({ ...DEFAULT_DEMO_PROFILE, accountType: 'provider' }),
    'provider',
  );
  assert.equal(
    resolveProfileRoleView({ ...DEFAULT_DEMO_PROFILE, isVisitor: true }),
    'visitor',
  );
});

test('Profile redesign: resolves loading, error, visitor, client, and provider screen states', () => {
  assert.equal(
    resolveProfileScreenState({ isLoading: true, profile: DEFAULT_DEMO_PROFILE }),
    'loading',
  );
  assert.equal(
    resolveProfileScreenState({
      isLoading: false,
      loadError: 'Erreur de chargement du profil.',
      profile: DEFAULT_DEMO_PROFILE,
    }),
    'error',
  );
  assert.equal(
    resolveProfileScreenState({
      profile: { ...DEFAULT_DEMO_PROFILE, isVisitor: true },
    }),
    'visitor',
  );
  assert.equal(
    resolveProfileScreenState({ profile: DEFAULT_DEMO_PROFILE }),
    'client',
  );
  assert.equal(
    resolveProfileScreenState({
      profile: { ...DEFAULT_DEMO_PROFILE, accountType: 'provider' },
    }),
    'provider',
  );
});

test('Profile redesign: builds compact header summary without exposing verified badge for client or unverified provider', () => {
  const clientSummary = getProfileHeaderSummary(DEFAULT_DEMO_PROFILE);
  assert.equal(clientSummary.fullName, 'Cédric Katanga Mwamba');
  assert.equal(clientSummary.roleLabel, 'Client');
  assert.equal(clientSummary.showVerifiedBadge, false);

  const verifiedProvider = getProfileHeaderSummary({
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'provider',
  });
  assert.equal(verifiedProvider.roleLabel, 'Prestataire');
  assert.equal(verifiedProvider.showVerifiedBadge, true);

  const unverifiedProvider = getProfileHeaderSummary({
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'provider',
    providerDetails: {
      ...DEFAULT_DEMO_PROFILE.providerDetails,
      verificationBadgeStatus: 'unverified',
    },
  });
  assert.equal(unverifiedProvider.showVerifiedBadge, false);

  const visitorSummary = getProfileHeaderSummary({
    ...DEFAULT_DEMO_PROFILE,
    isVisitor: true,
  });
  assert.equal(visitorSummary.fullName, 'Visiteur');
  assert.equal(visitorSummary.showVerifiedBadge, false);
});

test('Profile redesign: manages client favorites and reviews locally without fake data', () => {
  const fav1 = toggleFavoriteProviderId([], 'prov-1');
  assert.deepEqual(fav1, ['prov-1']);
  const fav2 = toggleFavoriteProviderId(fav1, 'prov-2');
  assert.deepEqual(getFavoriteProviders(DEMO_PROVIDERS, fav2).map((p) => p.id), [
    'prov-2',
    'prov-1',
  ]);
  assert.deepEqual(toggleFavoriteProviderId(fav2, 'prov-1'), ['prov-2']);

  const invalid = addLocalClientReview([], {
    missionId: 'm-1',
    providerId: 'prov-1',
    providerName: 'Patrick Nzuzi',
    providerProfession: 'Plombier',
    rating: 5,
    comment: 'ok',
  });
  assert.ok(invalid.error);
  assert.equal(invalid.reviews.length, 0);

  const valid = addLocalClientReview([], {
    missionId: 'm-1',
    providerId: 'prov-1',
    providerName: 'Patrick Nzuzi',
    providerProfession: 'Plombier',
    rating: 5,
    comment: 'Intervention rapide et propre.',
  });
  assert.equal(valid.error, undefined);
  assert.equal(valid.reviews.length, 1);

  const duplicate = addLocalClientReview(valid.reviews, {
    missionId: 'm-1',
    providerId: 'prov-1',
    providerName: 'Patrick Nzuzi',
    providerProfession: 'Plombier',
    rating: 4,
    comment: 'Doublon test',
  });
  assert.ok(duplicate.error);

  const history = getClientHistoryMissions(DEMO_MISSIONS_SEED);
  assert.ok(history.every((m) => ['completed', 'cancelled', 'disputed', 'work_declared_completed'].includes(m.stage)));
});
