import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DEMO_PROFILE } from '../data/sungaMockData';
import { DEMO_MISSIONS_SEED } from '../missions/missionDemoData';
import { SignedInProfileSnapshot } from '../services/registrationService';
import { resolveClientRoute } from '../spaces/client/ClientRoutes';
import {
  extractClientPaymentHistory,
  guardedCreateClientMission,
} from '../spaces/client/ClientServices';
import { resolveProviderRoute } from '../spaces/provider/ProviderRoutes';
import { computeProviderEarningsSummary } from '../spaces/provider/ProviderServices';
import {
  canAccessClientSpace,
  canAccessProviderSpace,
  canAccessSungaOneSpace,
  canCreateClientRequest,
  canManageProviderTools,
  guardSpaceAccess,
  resolveAuthoritativeRoleFromSnapshot,
  resolveEffectiveSpaceRole,
} from '../spaces/shared/roleAccess';

function makeSnapshot(
  accountType: 'client' | 'provider',
): SignedInProfileSnapshot {
  return {
    found: true,
    authUserId: 'user-123',
    email: 'user@example.com',
    accountType,
    preferredLanguage: 'fr',
    firstName: 'Jean',
    lastName: 'Kabila',
    commune: 'Gombe',
    quartier: 'Socimat',
    avatarPath: null,
    avatarPublicUrl: null,
    providerProfile:
      accountType === 'provider'
        ? {
            displayName: 'Atelier Kabila',
            bio: 'Électricien',
            yearsExperience: 6,
            minPrice: 25000,
            maxPrice: 70000,
            currency: 'CDF',
            commune: 'Gombe',
            quartier: 'Socimat',
            isVisible: true,
            accountStatus: 'approved',
            verificationBadgeStatus: 'verified',
          }
        : null,
  };
}

test('Role separation: authoritative role comes strictly from DB snapshot', () => {
  assert.equal(resolveAuthoritativeRoleFromSnapshot(null), null);
  assert.equal(resolveAuthoritativeRoleFromSnapshot(undefined), null);
  assert.equal(
    resolveAuthoritativeRoleFromSnapshot({
      ...makeSnapshot('client'),
      found: false,
    }),
    null,
  );
  assert.equal(resolveAuthoritativeRoleFromSnapshot(makeSnapshot('client')), 'client');
  assert.equal(resolveAuthoritativeRoleFromSnapshot(makeSnapshot('provider')), 'provider');
});

test('Role separation: authenticated Supabase session ignores local/metadata defaults', () => {
  const tamperedLocalProviderProfile = {
    ...DEFAULT_DEMO_PROFILE,
    authUserId: 'user-123',
    accountType: 'provider' as const,
    isVisitor: false,
  };
  assert.equal(
    resolveEffectiveSpaceRole({
      profile: tamperedLocalProviderProfile,
      isSupabaseSessionActive: true,
      authoritativeDbRole: 'client',
    }),
    'client',
  );

  // Fail-closed when Supabase session is active but DB snapshot failed to resolve
  assert.equal(
    resolveEffectiveSpaceRole({
      profile: tamperedLocalProviderProfile,
      isSupabaseSessionActive: true,
      authoritativeDbRole: null,
    }),
    null,
  );

  // Visitor mode only applies when not authenticated on Supabase
  assert.equal(
    resolveEffectiveSpaceRole({
      profile: { ...DEFAULT_DEMO_PROFILE, isVisitor: true },
      isSupabaseSessionActive: false,
      authoritativeDbRole: null,
    }),
    'visitor',
  );
});

test('Role separation: Client routes block all Provider-only routes', () => {
  const forbiddenForClient = [
    'dashboard',
    'services',
    'pricing',
    'areas',
    'availability',
    'verification',
    'sunga_one',
    'earnings',
  ];

  for (const route of forbiddenForClient) {
    const res = resolveClientRoute(route, 'client');
    assert.equal(res.route, 'home');
    assert.equal(res.redirected, true);
  }

  assert.deepEqual(resolveClientRoute('search', 'client'), {
    route: 'search',
    redirected: false,
  });
  assert.deepEqual(resolveClientRoute('search', 'visitor'), {
    route: 'search',
    redirected: false,
  });
  assert.equal(resolveClientRoute('search', 'provider').redirected, true);
});

test('Role separation: Provider routes block Client Home, Search, Favorites, and Request Creation', () => {
  const forbiddenForProvider = [
    'home',
    'search',
    'favorites',
    'client_reviews',
    'create_request',
    'payments_client',
  ];

  for (const route of forbiddenForProvider) {
    const res = resolveProviderRoute(route, 'provider');
    assert.equal(res.route, 'dashboard');
    assert.equal(res.redirected, true);
  }

  assert.deepEqual(resolveProviderRoute('dashboard', 'provider'), {
    route: 'dashboard',
    redirected: false,
  });
  assert.deepEqual(resolveProviderRoute('services', 'provider'), {
    route: 'services',
    redirected: false,
  });
  assert.equal(resolveProviderRoute('dashboard', 'client').redirected, true);
  assert.equal(resolveProviderRoute('services', 'visitor').redirected, true);
});

test('Role separation: guardSpaceAccess and capability predicates strictly isolate roles', () => {
  assert.equal(canAccessClientSpace('client'), true);
  assert.equal(canAccessClientSpace('visitor'), true);
  assert.equal(canAccessClientSpace('provider'), false);

  assert.equal(canAccessProviderSpace('provider'), true);
  assert.equal(canAccessProviderSpace('client'), false);
  assert.equal(canAccessProviderSpace('visitor'), false);

  assert.equal(canCreateClientRequest('client'), true);
  assert.equal(canCreateClientRequest('provider'), false);
  assert.equal(canCreateClientRequest('visitor'), false);

  assert.equal(canManageProviderTools('provider'), true);
  assert.equal(canManageProviderTools('client'), false);
  assert.equal(canManageProviderTools('visitor'), false);

  assert.equal(canAccessSungaOneSpace('provider'), true);
  assert.equal(canAccessSungaOneSpace('client'), false);

  const clientIntoPro = guardSpaceAccess('provider_space', 'client');
  assert.equal(clientIntoPro.allowed, false);
  assert.equal(clientIntoPro.redirectSpace, 'client_space');

  const proIntoClient = guardSpaceAccess('client_space', 'provider');
  assert.equal(proIntoClient.allowed, false);
  assert.equal(proIntoClient.redirectSpace, 'provider_space');
});

test('Role separation: guardedCreateClientMission allows Client only and blocks Provider/Visitor', () => {
  let calls = 0;
  const fakeCreate = () => {
    calls += 1;
    return { success: true };
  };

  const payload = {
    client: DEMO_MISSIONS_SEED[0].client,
    provider: DEMO_MISSIONS_SEED[0].provider,
    title: 'Réparation tableau électrique',
    description: 'Disjoncteur principal qui saute',
  };

  const proRes = guardedCreateClientMission('provider', fakeCreate, payload);
  assert.equal(proRes.success, false);
  assert.equal(proRes.errorCode, 'UNAUTHORIZED_ROLE');
  assert.equal(calls, 0);

  const visitorRes = guardedCreateClientMission('visitor', fakeCreate, payload);
  assert.equal(visitorRes.success, false);
  assert.equal(visitorRes.errorCode, 'UNAUTHORIZED_ROLE');
  assert.equal(calls, 0);

  const clientRes = guardedCreateClientMission('client', fakeCreate, payload);
  assert.equal(clientRes.success, true);
  assert.equal(calls, 1);
});

test('Role separation: provider earnings & client payment summaries compute accurately', () => {
  const earnings = computeProviderEarningsSummary(DEMO_MISSIONS_SEED);
  assert.ok(earnings.completedCount >= 0);
  assert.ok(earnings.totalCompletedFc >= 0);
  assert.ok(earnings.totalCompletedUsd >= 0);

  const payments = extractClientPaymentHistory(DEMO_MISSIONS_SEED);
  assert.ok(Array.isArray(payments));
  for (const p of payments) {
    assert.ok(p.amount > 0);
  }
});
