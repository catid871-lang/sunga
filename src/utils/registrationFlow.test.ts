import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REGISTER_FLOW_LOCALES,
  RegisterFlowCopy,
  getRegisterFlowCopy,
} from '../i18n/registerLocales';
import {
  buildRegistrationPayloadFromDraftOrUser,
  fetchActiveCategories,
  finalizeSungaRegistration,
  mapRegistrationError,
  RegistrationBackendAdapter,
} from '../services/registrationService';
import {
  AVATAR_BUCKET_NAME,
  AVATAR_MAX_BYTES,
  buildSungaAvatarStoragePath,
  isClientRegisterSubmittable,
  isProviderRegisterSubmittable,
  isRegistrationLanguageCode,
  PROVIDER_BIO_MAX_LENGTH,
  REGISTRATION_LANGUAGES,
  RegistrationLanguageCode,
  validateAvatarFileSpec,
  validateClientRegisterFields,
  validateProviderRegisterFields,
} from './authValidation';

interface MockAdapterStore {
  sessionUserId: string | null;
  uploadedPaths: string[];
  failUploadError?: string;
  failMissingAvatarPathOnce?: boolean;
  failProviderProfileError?: string;
  profiles: Map<string, Record<string, unknown>>;
  providerProfiles: Map<string, Record<string, unknown>>;
  providerServices: Array<Record<string, unknown>>;
  serviceAreas: Array<Record<string, unknown>>;
  updateProfileCalls: number;
  insertProfileCalls: number;
}

function createHarness(
  overrides: Partial<MockAdapterStore> = {},
): { adapter: RegistrationBackendAdapter; store: MockAdapterStore } {
  const store: MockAdapterStore = {
    sessionUserId: '11111111-2222-3333-4444-555555555555',
    uploadedPaths: [],
    profiles: new Map(),
    providerProfiles: new Map(),
    providerServices: [],
    serviceAreas: [],
    updateProfileCalls: 0,
    insertProfileCalls: 0,
    ...overrides,
  };

  let missingAvatarTriggered = false;

  const adapter: RegistrationBackendAdapter = {
    getSessionUserId: async () => ({
      userId: store.sessionUserId,
      email: 'user@sunga.cd',
    }),
    uploadAvatar: async (_userId, path) => {
      if (store.failUploadError) {
        return { path: null, error: store.failUploadError };
      }
      store.uploadedPaths.push(path);
      return { path };
    },
    getAvatarPublicUrl: (path) =>
      `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/${AVATAR_BUCKET_NAME}/${path}`,
    findProfileById: async (userId) => ({
      exists: store.profiles.has(userId),
    }),
    insertProfile: async (payload) => {
      store.insertProfileCalls += 1;
      if (
        store.failMissingAvatarPathOnce &&
        !missingAvatarTriggered &&
        'avatar_path' in payload
      ) {
        missingAvatarTriggered = true;
        return {
          code: 'PGRST204',
          error: "Could not find the 'avatar_path' column of 'profiles' in the schema cache",
        };
      }
      const id = String(payload.id);
      store.profiles.set(id, { ...payload });
      return {};
    },
    updateProfile: async (userId, payload) => {
      store.updateProfileCalls += 1;
      if (
        store.failMissingAvatarPathOnce &&
        !missingAvatarTriggered &&
        'avatar_path' in payload
      ) {
        missingAvatarTriggered = true;
        return {
          code: 'PGRST204',
          error: "Could not find the 'avatar_path' column of 'profiles' in the schema cache",
        };
      }
      const prev = store.profiles.get(userId) ?? {};
      store.profiles.set(userId, { ...prev, ...payload });
      return {};
    },
    findProviderProfileByUserId: async (userId) => ({
      exists: store.providerProfiles.has(userId),
    }),
    insertProviderProfile: async (payload) => {
      if (store.failProviderProfileError) {
        return { error: store.failProviderProfileError };
      }
      store.providerProfiles.set(String(payload.user_id), { ...payload });
      return {};
    },
    updateProviderProfile: async (userId, payload) => {
      if (store.failProviderProfileError) {
        return { error: store.failProviderProfileError };
      }
      const prev = store.providerProfiles.get(userId) ?? {};
      store.providerProfiles.set(userId, { ...prev, ...payload });
      return {};
    },
    findProviderService: async (providerId, categoryId) => ({
      exists: store.providerServices.some(
        (item) =>
          item.provider_id === providerId && item.category_id === categoryId,
      ),
    }),
    insertProviderService: async (payload) => {
      store.providerServices.push({ ...payload });
      return {};
    },
    listServiceAreas: async (providerId) => ({
      communes: store.serviceAreas
        .filter((a) => a.provider_id === providerId)
        .map((a) => String(a.commune)),
    }),
    insertServiceArea: async (payload) => {
      store.serviceAreas.push({ ...payload });
      return {};
    },
  };

  return { adapter, store };
}

test('Registration supports all 6 required languages with French as default', () => {
  const codes = REGISTRATION_LANGUAGES.map((l) => l.code);
  assert.deepEqual(codes, ['fr', 'ln', 'en', 'sw', 'kg', 'lua']);
  assert.equal(isRegistrationLanguageCode('fr'), true);
  assert.equal(isRegistrationLanguageCode('ln'), true);
  assert.equal(isRegistrationLanguageCode('xx'), false);

  const requiredKeys = Object.keys(REGISTER_FLOW_LOCALES.fr) as Array<
    keyof RegisterFlowCopy
  >;
  for (const code of codes) {
    const locale = getRegisterFlowCopy(code as RegistrationLanguageCode);
    for (const key of requiredKeys) {
      assert.ok(locale[key], `Missing key "${key}" in register locale "${code}"`);
    }
    assert.equal(locale.clientBenefits.length, 5);
    assert.equal(locale.providerBenefits.length, 5);
  }
});

test('Client registration form validates only client fields, password, and keeps location optional', () => {
  const minimalValid = {
    firstName: 'Grâce',
    lastName: 'Kabila',
    email: 'grace.kabila@sunga.cd',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    commune: '',
    quartier: '',
    acceptedTerms: true,
  };
  assert.equal(isClientRegisterSubmittable(minimalValid), true);
  assert.equal(validateClientRegisterFields(minimalValid).isValid, true);

  const mismatchedPass = validateClientRegisterFields({
    ...minimalValid,
    confirmPassword: 'OtherPassword!',
  });
  assert.equal(mismatchedPass.isValid, false);
  assert.ok(mismatchedPass.errors.confirmPassword);

  const missingConsent = { ...minimalValid, acceptedTerms: false };
  assert.equal(isClientRegisterSubmittable(missingConsent), false);
  const consentRes = validateClientRegisterFields(missingConsent);
  assert.equal(consentRes.isValid, false);
  assert.ok(consentRes.errors.acceptedTerms);
});

test('Provider registration form validates required professional fields, password, and price bounds', () => {
  const validInput = {
    firstName: 'Patrick',
    lastName: 'Nzuzi',
    displayName: 'Atelier Nzuzi Électricité',
    email: 'patrick.nzuzi@sunga.cd',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    categoryId: 'cat-elec-01',
    bio: 'Installation et dépannage électrique à Kinshasa.',
    yearsExperience: '6',
    commune: 'Gombe',
    quartier: 'Socimat',
    minPrice: '20000',
    maxPrice: '75000',
    serviceAreas: ['Gombe', 'Lingwala'],
    acceptedTerms: true,
  };
  assert.equal(isProviderRegisterSubmittable(validInput), true);
  const ok = validateProviderRegisterFields(validInput);
  assert.equal(ok.isValid, true);
  assert.equal(ok.parsedYearsExperience, 6);
  assert.equal(ok.parsedMinPrice, 20000);
  assert.equal(ok.parsedMaxPrice, 75000);

  const invertedPrices = validateProviderRegisterFields({
    ...validInput,
    minPrice: '80000',
    maxPrice: '30000',
  });
  assert.equal(invertedPrices.isValid, false);
  assert.ok(invertedPrices.errors.maxPrice);

  const longBio = validateProviderRegisterFields({
    ...validInput,
    bio: 'x'.repeat(PROVIDER_BIO_MAX_LENGTH + 1),
  });
  assert.equal(longBio.isValid, false);
  assert.ok(longBio.errors.bio);
});

test('Avatar validation enforces allowed MIME types, 5 MB cap, and uid-scoped paths', () => {
  assert.equal(AVATAR_BUCKET_NAME, 'sunga-avatars');
  assert.equal(validateAvatarFileSpec({ mimeType: 'image/jpeg', sizeBytes: 120_000 }).isValid, true);
  assert.equal(validateAvatarFileSpec({ mimeType: 'image/png', sizeBytes: 120_000 }).isValid, true);
  assert.equal(validateAvatarFileSpec({ mimeType: 'image/webp', sizeBytes: 120_000 }).isValid, true);
  assert.equal(validateAvatarFileSpec({ mimeType: 'image/gif', sizeBytes: 120_000 }).isValid, false);
  assert.equal(
    validateAvatarFileSpec({ mimeType: 'image/jpeg', sizeBytes: AVATAR_MAX_BYTES + 1 }).isValid,
    false,
  );

  const path = buildSungaAvatarStoragePath('uid-abc-123', 'image/webp', 'xyz99');
  assert.equal(path, 'uid-abc-123/avatar-xyz99.webp');
  assert.equal(path.includes('@'), false);
});

test('Client registration in French and Lingala creates profiles only without provider_profiles', async () => {
  for (const lang of ['fr', 'ln'] as const) {
    const { adapter, store } = createHarness();
    const res = await finalizeSungaRegistration(
      {
        preferredLanguage: lang,
        accountType: 'client',
        firstName: 'Grâce',
        lastName: 'Kabila',
        email: 'grace@sunga.cd',
        commune: '',
        quartier: '',
        avatar: null,
      },
      adapter,
    );

    assert.equal(res.success, true);
    assert.equal(res.profileCreated, true);
    assert.equal(res.providerProfileCreated, false);
    assert.equal(store.profiles.size, 1);
    assert.equal(store.providerProfiles.size, 0);

    const savedProfile = store.profiles.get('11111111-2222-3333-4444-555555555555');
    assert.equal(savedProfile?.preferred_language, lang);
    assert.equal(savedProfile?.account_type, 'client');
    assert.equal(savedProfile?.city, 'Kinshasa');
    assert.equal('avatar_path' in (savedProfile ?? {}), false);
    assert.equal('email' in (savedProfile ?? {}), false);
  }
});

test('Provider registration persists photo, pending/hidden/unverified flags, category and deduplicated service_areas', async () => {
  const { adapter, store } = createHarness();
  const fakeBlob = new Blob(['avatar-bytes'], { type: 'image/jpeg' });

  const res = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Patrick',
      lastName: 'Nzuzi',
      displayName: 'Atelier Nzuzi Électricité',
      email: 'patrick@sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
      avatar: { blob: fakeBlob, mimeType: 'image/jpeg', sizeBytes: 4096 },
      category: { id: 'cat-1', name: 'Électricité' },
      bio: 'Installations solaires et tableaux électriques.',
      yearsExperience: 7,
      minPrice: 15000,
      maxPrice: 60000,
      serviceAreas: ['Gombe', 'Lingwala', 'Gombe'],
    },
    adapter,
  );

  assert.equal(res.success, true);
  assert.equal(res.profileCreated, true);
  assert.equal(res.providerProfileCreated, true);
  assert.equal(res.providerServiceCreated, true);
  assert.equal(res.serviceAreasCount, 2);
  assert.ok(res.avatarPath?.startsWith('11111111-2222-3333-4444-555555555555/avatar-'));

  const p = store.providerProfiles.get('11111111-2222-3333-4444-555555555555');
  assert.equal(p?.account_status, 'pending');
  assert.equal(p?.is_visible, false);
  assert.equal(p?.verification_badge_status, 'unverified');
  assert.equal(p?.currency, 'CDF');
  assert.equal(p?.city, 'Kinshasa');
  assert.equal(p?.avatar_path, res.avatarPath);

  assert.equal(store.providerServices.length, 1);
  assert.equal(store.providerServices[0]?.category_id, 'cat-1');
  assert.equal(store.serviceAreas.length, 2);
});

test('Idempotent retry updates existing records without duplicates or privilege escalation', async () => {
  const { adapter, store } = createHarness({
    failProviderProfileError: 'network timeout',
  });

  const firstAttempt = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Patrick',
      lastName: 'Nzuzi',
      displayName: 'Nzuzi Pro',
      email: 'patrick@sunga.cd',
      commune: 'Limete',
      quartier: 'Industriel',
      avatar: { blob: new Blob(['ok'], { type: 'image/png' }), mimeType: 'image/png', sizeBytes: 512 },
      category: { id: 'cat-2', name: 'Plomberie' },
      serviceAreas: ['Limete'],
    },
    adapter,
  );

  assert.equal(firstAttempt.success, false);
  assert.equal(firstAttempt.failure?.stage, 'provider_profile');
  assert.equal(store.profiles.size, 1);
  assert.equal(store.uploadedPaths.length, 1);

  // Reprise après erreur réseau en conservant existingAvatarPath
  store.failProviderProfileError = undefined;
  const retryAttempt = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Patrick',
      lastName: 'Nzuzi',
      displayName: 'Nzuzi Pro',
      email: 'patrick@sunga.cd',
      commune: 'Limete',
      quartier: 'Industriel',
      existingAvatarPath: firstAttempt.avatarPath,
      category: { id: 'cat-2', name: 'Plomberie' },
      serviceAreas: ['Limete'],
    },
    adapter,
  );

  assert.equal(retryAttempt.success, true);
  assert.equal(store.insertProfileCalls, 1);
  assert.equal(store.updateProfileCalls, 1);
  assert.equal(store.uploadedPaths.length, 1); // pas de double upload
  assert.equal(store.providerServices.length, 1);
  assert.equal(store.serviceAreas.length, 1);
});

test('Never sends avatar_path to public.profiles when uploading an avatar (provider stores it in provider_profiles)', async () => {
  const { adapter, store } = createHarness({
    failMissingAvatarPathOnce: true,
  });

  const clientRes = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'client',
      firstName: 'Grace',
      lastName: 'Kabila',
      email: 'grace@sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
      avatar: { blob: new Blob(['img'], { type: 'image/webp' }), mimeType: 'image/webp', sizeBytes: 1024 },
    },
    adapter,
  );

  assert.equal(clientRes.success, true);
  assert.equal(clientRes.warnings.length, 0);
  assert.ok(clientRes.avatarPath);
  assert.equal(store.profiles.size, 1);
  const savedClientProfile = store.profiles.get('11111111-2222-3333-4444-555555555555');
  assert.equal('avatar_path' in (savedClientProfile ?? {}), false);
  assert.equal('email' in (savedClientProfile ?? {}), false);
});

test('Unauthenticated session blocks profile persistence and never creates orphan rows', async () => {
  const { adapter, store } = createHarness({ sessionUserId: null });
  const res = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'client',
      firstName: 'Test',
      lastName: 'User',
      email: 'test@sunga.cd',
      commune: '',
      quartier: '',
    },
    adapter,
  );

  assert.equal(res.success, false);
  assert.equal(res.failure?.stage, 'auth');
  assert.equal(store.profiles.size, 0);
});

test('Avatar upload error maps cleanly and never leaks raw stack traces', async () => {
  const { adapter } = createHarness({ failUploadError: 'Payload too large (413)' });
  const res = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'client',
      firstName: 'Test',
      lastName: 'User',
      email: 'test@sunga.cd',
      commune: '',
      quartier: '',
      avatar: { blob: new Blob(['big']), mimeType: 'image/jpeg', sizeBytes: 2048 },
    },
    adapter,
  );

  assert.equal(res.success, false);
  assert.equal(res.failure?.stage, 'avatar');
  assert.match(res.failure?.message ?? '', /5 Mo/i);
  assert.match(mapRegistrationError('profile', 'JWT expired'), /session a expiré/i);
});

test('fetchActiveCategories never invents fake categories when Supabase is unconfigured', async () => {
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_ANON_KEY = 'À_CONFIGURER_AVEC_LA_CLÉ_PUBLIQUE';
  try {
    const res = await fetchActiveCategories();
    assert.equal(res.isAvailable, false);
    assert.equal(res.requiresConfiguration, true);
    assert.deepEqual(res.categories, []);
  } finally {
    if (prevKey === undefined) {
      delete process.env.VITE_SUPABASE_ANON_KEY;
    } else {
      process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    }
  }
});

test('Scenario 4 & 5: Callback draft restoration preserves Client/Provider role without duplicate profiles on repeated opens', async () => {
  const { adapter, store } = createHarness();
  const providerPayload = buildRegistrationPayloadFromDraftOrUser({
    userId: '11111111-2222-3333-4444-555555555555',
    email: 'patrick@sunga.cd',
    userMetadata: {
      account_type: 'provider',
      preferred_language: 'ln',
      first_name: 'Patrick',
      last_name: 'Nzuzi',
      display_name: 'Nzuzi Pro',
      commune: 'Gombe',
      quartier: 'Socimat',
    },
    draft: null,
  });

  assert.equal(providerPayload.accountType, 'provider');
  assert.equal(providerPayload.preferredLanguage, 'ln');
  assert.equal(providerPayload.displayName, 'Nzuzi Pro');

  const firstCall = await finalizeSungaRegistration(providerPayload, adapter);
  const repeatCall = await finalizeSungaRegistration(providerPayload, adapter);

  assert.equal(firstCall.success, true);
  assert.equal(repeatCall.success, true);
  assert.equal(store.profiles.size, 1);
  assert.equal(store.providerProfiles.size, 1);
  assert.equal(store.insertProfileCalls, 1);
  assert.equal(store.updateProfileCalls, 1);
});
