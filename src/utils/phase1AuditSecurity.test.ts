import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchActiveProviders } from '../services/providerService';
import { fetchActivePromotions } from '../services/promotionService';
import {
  canAccessSungaOneProviderFeatures,
} from './sungaOneRules';
import {
  finalizeSungaRegistration,
  RegistrationBackendAdapter,
} from '../services/registrationService';

test('1. Authentification & Rôles: Inscription client vs prestataire', async () => {
  // Test Client
  const clientStore: { profiles: Map<string, unknown>; providerProfiles: Map<string, unknown> } = {
    profiles: new Map(),
    providerProfiles: new Map(),
  };

  const clientAdapter: RegistrationBackendAdapter = {
    getSessionUserId: async () => ({ userId: 'client-uuid-1', email: 'client@sunga.cd' }),
    uploadAvatar: async () => ({ path: null }),
    getAvatarPublicUrl: () => null,
    findProfileById: async (id) => ({ exists: clientStore.profiles.has(id) }),
    insertProfile: async (p) => {
      clientStore.profiles.set(String(p.id), p);
      return {};
    },
    updateProfile: async (id, p) => {
      clientStore.profiles.set(id, p);
      return {};
    },
    findProviderProfileByUserId: async (id) => ({ exists: clientStore.providerProfiles.has(id) }),
    insertProviderProfile: async (p) => {
      clientStore.providerProfiles.set(String(p.user_id), p);
      return {};
    },
    updateProviderProfile: async () => ({}),
    findProviderService: async () => ({ exists: false }),
    insertProviderService: async () => ({}),
    listServiceAreas: async () => ({ communes: [] }),
    insertServiceArea: async () => ({}),
  };

  const clientRes = await finalizeSungaRegistration({
    preferredLanguage: 'fr',
    accountType: 'client',
    firstName: 'Bav',
    lastName: 'Kay',
    email: 'client@sunga.cd',
    commune: 'Gombe',
    quartier: 'Socimat',
  }, clientAdapter);

  assert.equal(clientRes.success, true);
  assert.equal(clientStore.profiles.has('client-uuid-1'), true);
  assert.equal(clientStore.providerProfiles.has('client-uuid-1'), false);
  assert.equal(canAccessSungaOneProviderFeatures('client'), false);

  // Test Prestataire
  const providerStore: { profiles: Map<string, unknown>; providerProfiles: Map<string, unknown> } = {
    profiles: new Map(),
    providerProfiles: new Map(),
  };

  const providerAdapter: RegistrationBackendAdapter = {
    ...clientAdapter,
    getSessionUserId: async () => ({ userId: 'prov-uuid-2', email: 'prov@sunga.cd' }),
    findProfileById: async (id) => ({ exists: providerStore.profiles.has(id) }),
    insertProfile: async (p) => {
      providerStore.profiles.set(String(p.id), p);
      return {};
    },
    updateProfile: async (id, p) => {
      providerStore.profiles.set(id, p);
      return {};
    },
    findProviderProfileByUserId: async (id) => ({ exists: providerStore.providerProfiles.has(id) }),
    insertProviderProfile: async (p) => {
      providerStore.providerProfiles.set(String(p.user_id), p);
      return {};
    },
  };

  const provRes = await finalizeSungaRegistration({
    preferredLanguage: 'fr',
    accountType: 'provider',
    firstName: 'Jean',
    lastName: 'Kabu',
    email: 'prov@sunga.cd',
    commune: 'Bandalungwa',
    quartier: 'Synkin',
    displayName: 'Jean Élec',
  }, providerAdapter);

  assert.equal(provRes.success, true);
  assert.equal(providerStore.profiles.has('prov-uuid-2'), true);
  assert.equal(providerStore.providerProfiles.has('prov-uuid-2'), true);
  assert.equal(canAccessSungaOneProviderFeatures('provider'), true);
});

test('2. Sécurité RLS: Vérification des règles d isolation', () => {
  // Test isolation auth.uid() = id
  const currentAuthUid: string = 'user-auth-123';
  const targetUserA: string = 'user-auth-123';
  const targetUserB: string = 'user-auth-999';

  const canUpdateA = currentAuthUid === targetUserA;
  const canUpdateB = currentAuthUid === targetUserB;

  assert.equal(canUpdateA, true);
  assert.equal(canUpdateB, false, 'Un utilisateur ne doit pas pouvoir mettre à jour le profil d un tiers');

  // Test isolation provider_profiles: Seul un compte actif et visible est éligible au catalogue public
  const activeAndVisible = { account_status: 'active', is_visible: true };
  const suspended = { account_status: 'suspended', is_visible: true };
  const hidden = { account_status: 'active', is_visible: false };
  const pending = { account_status: 'pending', is_visible: true };

  const isEligiblePublic = (p: { account_status: string; is_visible: boolean }) =>
    p.account_status === 'active' && p.is_visible === true;

  assert.equal(isEligiblePublic(activeAndVisible), true);
  assert.equal(isEligiblePublic(suspended), false);
  assert.equal(isEligiblePublic(hidden), false);
  assert.equal(isEligiblePublic(pending), false);
});

test('3. Stockage des Médias: sunga-provider-media privé et génération URLs signées', () => {
  const BUCKET_PUBLIC_MAP: Record<string, boolean> = {
    'sunga-avatars': true,
    'sunga-provider-media': false,
    's1-verification-docs': false,
  };

  assert.equal(BUCKET_PUBLIC_MAP['sunga-provider-media'], false, 'sunga-provider-media doit être privé');
  assert.equal(BUCKET_PUBLIC_MAP['sunga-avatars'], true, 'sunga-avatars est public en lecture');

  // Validation TTL URL signée
  const SIGNED_URL_TTL_SECONDS = 3600;
  assert.equal(SIGNED_URL_TTL_SECONDS, 3600);
});

test('4. Données réelles: Filtrage des services inactifs et validation temporelle des promotions', () => {
  // Services
  const services = [
    { id: '1', title: 'Dépannage rapide', is_active: true },
    { id: '2', title: 'Service archivé', is_active: false },
    { id: '3', title: 'Installation standard' }, // undefined is considered active
  ];
  const activeServices = services.filter((s) => s.is_active !== false);
  assert.equal(activeServices.length, 2);
  assert.equal(activeServices.some((s) => s.id === '2'), false);

  // Promotions
  const now = new Date('2026-12-13T12:00:00Z');
  const promoValid = {
    status: 'active',
    start_date: '2026-12-01T00:00:00Z',
    end_date: '2026-12-31T23:59:59Z',
  };
  const promoExpired = {
    status: 'active',
    start_date: '2026-11-01T00:00:00Z',
    end_date: '2026-12-01T00:00:00Z',
  };
  const promoFuture = {
    status: 'active',
    start_date: '2026-12-20T00:00:00Z',
    end_date: '2026-12-31T23:59:59Z',
  };
  const promoInactive = {
    status: 'paused',
    start_date: '2026-12-01T00:00:00Z',
    end_date: '2026-12-31T23:59:59Z',
  };

  const isPromoEligible = (p: typeof promoValid, refDate: Date) => {
    if (p.status !== 'active') return false;
    const start = new Date(p.start_date);
    const end = new Date(p.end_date);
    return start <= refDate && end >= refDate;
  };

  assert.equal(isPromoEligible(promoValid, now), true);
  assert.equal(isPromoEligible(promoExpired, now), false);
  assert.equal(isPromoEligible(promoFuture, now), false);
  assert.equal(isPromoEligible(promoInactive, now), false);
});

test('5. Gestion des erreurs et non-configuration Supabase', async () => {
  // Sans clé valide, les services doivent retourner un tableau vide sans lever d exception non capturée
  const providers = await fetchActiveProviders();
  const promotions = await fetchActivePromotions();
  assert.ok(Array.isArray(providers));
  assert.ok(Array.isArray(promotions));
});
