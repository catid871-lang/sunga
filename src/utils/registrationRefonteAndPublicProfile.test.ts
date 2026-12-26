import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ProviderRegisterFormInput,
  validateClientRegisterFields,
  validateOptionalPhoneE164,
  validateProviderRegisterFields,
  validateProviderStep1Personal,
  validateProviderStep2Identity,
  validateProviderStep3Services,
  validateProviderStep4Zone,
} from './authValidation';
import {
  ensureMissingProviderProfile,
  finalizeClientRegistration,
  finalizeProviderRegistration,
  RegistrationBackendAdapter,
} from '../services/registrationService';
import {
  fetchMyPublicShareLinkWithClient,
  isSignedMediaUrlExpired,
  PUBLIC_PROFILE_MEDIA_BUCKET,
  PUBLIC_PROFILE_SIGNED_URL_TTL_SECONDS,
  resolvePublicProfileByCodeWithClient,
  signPublicProfileMediaPath,
} from '../services/publicProfileShareService';
import { ProviderQueryClient } from '../services/providerService';
import { SupabaseChatClientLike } from '../chat/supabaseChatAdapter';
import { getRegisterFlowCopy } from '../i18n/registerLocales';
import { SUNGA_QR_CANONICAL_ORIGIN } from '../qr/qrIdentity';
import { WebClientRegistrationForm } from '../components/auth/WebClientRegistrationForm';
import {
  PROVIDER_STEPS,
  WebProviderRegistrationForm,
} from '../components/auth/WebProviderRegistrationForm';
import { PublicProfileRouteView } from '../components/profile/PublicProfileRouteView';
import { resolveProviderVerificationState } from '../spaces/provider/ProviderDashboard';
import { VERIFICATION_DOCS_BUCKET_NAME } from '../services/sungaOneService';

const CLIENT_UID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_UID = '22222222-2222-4222-8222-222222222222';
const QR_UUID = '91111111-1111-4111-8111-111111111111';
const PUBLIC_CODE = 'b7e4c2a1f9d048120123456789abcdef';

function createInMemoryAdapter(userId: string, email: string) {
  const profiles = new Map<string, Record<string, unknown>>();
  const providerProfiles = new Map<string, Record<string, unknown>>();
  const providerServices: Record<string, unknown>[] = [];
  const serviceAreas: Record<string, unknown>[] = [];
  let profileInsertCalls = 0;
  let providerInsertCalls = 0;

  const adapter: RegistrationBackendAdapter = {
    getSessionUserId: async () => ({ userId, email }),
    uploadAvatar: async (_uid, path) => ({ path }),
    getAvatarPublicUrl: (path) => `https://example.supabase.co/storage/v1/object/public/sunga-avatars/${path}`,
    findProfileById: async (uid) => {
      const row = profiles.get(uid);
      return row ? { exists: true, profile: { ...row } } : { exists: false };
    },
    insertProfile: async (payload) => {
      profileInsertCalls += 1;
      const id = String(payload.id);
      if (profiles.has(id)) {
        return { error: 'duplicate key value violates unique constraint', code: '23505' };
      }
      profiles.set(id, { ...payload });
      return {};
    },
    updateProfile: async (uid, payload) => {
      const existing = profiles.get(uid) ?? {};
      profiles.set(uid, { ...existing, ...payload });
      return {};
    },
    findProviderProfileByUserId: async (uid) => {
      const row = providerProfiles.get(uid);
      return row ? { exists: true, providerProfile: { ...row } } : { exists: false };
    },
    insertProviderProfile: async (payload) => {
      providerInsertCalls += 1;
      const uid = String(payload.user_id);
      if (providerProfiles.has(uid)) {
        return { error: 'duplicate key value violates unique constraint', code: '23505' };
      }
      providerProfiles.set(uid, { ...payload });
      return {};
    },
    updateProviderProfile: async (uid, payload) => {
      const existing = providerProfiles.get(uid) ?? {};
      providerProfiles.set(uid, { ...existing, ...payload });
      return {};
    },
    findProviderService: async (providerId, categoryId) => ({
      exists: providerServices.some(
        (s) => s.provider_id === providerId && s.category_id === categoryId,
      ),
    }),
    listProviderServiceTitles: async (providerId) => ({
      titles: providerServices
        .filter((s) => s.provider_id === providerId)
        .map((s) => String(s.title ?? '')),
    }),
    insertProviderService: async (payload) => {
      providerServices.push({ ...payload });
      return {};
    },
    listServiceAreas: async (providerId) => ({
      communes: serviceAreas
        .filter((a) => a.provider_id === providerId)
        .map((a) => String(a.commune ?? '')),
    }),
    insertServiceArea: async (payload) => {
      serviceAreas.push({ ...payload });
      return {};
    },
  };

  return {
    adapter,
    profiles,
    providerProfiles,
    providerServices,
    serviceAreas,
    getCounts: () => ({ profileInsertCalls, providerInsertCalls }),
  };
}

function makeProviderForm(overrides: Partial<ProviderRegisterFormInput> = {}): ProviderRegisterFormInput {
  return {
    firstName: 'Patrick',
    lastName: 'Nzuzi',
    displayName: 'Atelier Nzuzi Plomberie',
    email: 'patrick@sunga.cd',
    phone: '0812345678',
    password: 'Password123',
    confirmPassword: 'Password123',
    categoryId: 'cat-plomb',
    specialties: ['Dépannage urgent', 'Tuyauterie PVC'],
    primaryServiceDescription: 'Intervention rapide dans tout Kinshasa.',
    primaryBillingUnit: 'prestation',
    additionalServices: [
      {
        id: 'svc-1',
        categoryId: 'cat-plomb',
        title: 'Installation chauffe-eau',
        description: 'Pose et raccordement complet',
        priceFrom: '45000',
        priceTo: '80000',
        currency: 'CDF',
        billingUnit: 'forfait',
      },
    ],
    bio: 'Plombier professionnel depuis 7 ans.',
    yearsExperience: '7',
    languages: ['fr', 'ln'],
    commune: 'Gombe',
    quartier: 'Socimat',
    minPrice: '20000',
    maxPrice: '75000',
    serviceAreas: ['Gombe', 'Ngaliema'],
    portfolioDrafts: [],
    acceptedTerms: true,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// PART B — INSCRIPTION CLIENT & PRESTATAIRE DISTINCTES
// ---------------------------------------------------------------------------

test('Client registration: validation courte & stricte, aucun champ prestataire rendu', () => {
  const invalid = validateClientRegisterFields({
    firstName: 'A',
    lastName: '',
    email: 'bad-email',
    password: '123',
    confirmPassword: '456',
    commune: '',
    quartier: '',
    acceptedTerms: false,
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.firstName);
  assert.ok(invalid.errors.lastName);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);
  assert.ok(invalid.errors.confirmPassword);
  assert.ok(invalid.errors.acceptedTerms);

  const valid = validateClientRegisterFields({
    firstName: 'Grâce',
    lastName: 'Kabila',
    email: '  Grace@Sunga.cd ',
    password: 'Password123',
    confirmPassword: 'Password123',
    commune: '',
    quartier: '',
    acceptedTerms: true,
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.normalizedEmail, 'grace@sunga.cd');

  const html = renderToStaticMarkup(
    React.createElement(WebClientRegistrationForm, {
      copy: getRegisterFlowCopy('fr'),
      value: {
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        confirmPassword: '',
        commune: '',
        quartier: '',
        acceptedTerms: false,
      },
      isLoading: false,
      noticeMessage: null,
      onChangeValue: () => {},
      onSubmit: () => {},
    }),
  );
  assert.match(html, /Créer mon compte client/);
  assert.equal(html.includes('Catégorie principale'), false);
  assert.equal(html.includes('Années d&#x27;expérience'), false);
  assert.equal(html.includes('Prix min'), false);
});

test('Provider registration: wizard 5 étapes, téléphone E.164 optionnel, retour sans perte', () => {
  assert.deepEqual(
    PROVIDER_STEPS.map((s) => s.id),
    ['personal', 'identity', 'services', 'zone', 'preview'],
  );

  assert.deepEqual(validateOptionalPhoneE164(''), { isValid: true, phoneE164: null });
  assert.deepEqual(validateOptionalPhoneE164('0812345678'), {
    isValid: true,
    phoneE164: '+243812345678',
  });
  assert.equal(validateOptionalPhoneE164('12').isValid, false);

  const form = makeProviderForm();
  assert.equal(validateProviderStep1Personal(form).isValid, true);
  assert.equal(validateProviderStep2Identity(form).isValid, true);
  assert.equal(validateProviderStep3Services(form).isValid, true);
  assert.equal(validateProviderStep4Zone(form).isValid, true);
  assert.equal(validateProviderRegisterFields(form).isValid, true);

  // Vérifier erreur si tarif max < min
  const badPrice = validateProviderStep3Services(
    makeProviderForm({ minPrice: '80000', maxPrice: '20000' }),
  );
  assert.equal(badPrice.isValid, false);
  assert.ok(badPrice.errors.maxPrice);

  // SSR de l'étape aperçu (sans UUID ni fausse donnée)
  const previewHtml = renderToStaticMarkup(
    React.createElement(WebProviderRegistrationForm, {
      subStep: 'preview',
      copy: getRegisterFlowCopy('fr'),
      value: form,
      avatar: null,
      categories: [{ id: 'cat-plomb', name: 'Plomberie' }],
      categoriesLoading: false,
      categoriesError: null,
      isLoading: false,
      noticeMessage: null,
      onRetryCategories: () => {},
      onChangeValue: () => {},
      onChangeAvatar: () => {},
      onGoToSubStep: () => {},
      onNextSubStep: () => {},
      onSubmit: () => {},
    }),
  );
  assert.match(previewHtml, /Atelier Nzuzi Plomberie/);
  assert.match(previewHtml, /Plomberie/);
  assert.match(previewHtml, /Socimat, Gombe, Kinshasa/);
  assert.match(previewHtml, /Présentation et finalisation/);
});

test('Séparation stricte Client / Prestataire, idempotence multi-services et synchronisation profiles <-> provider_profiles', async () => {
  // 1. Succès client : jamais de provider_profiles
  const clientDb = createInMemoryAdapter(CLIENT_UID, 'client@sunga.cd');
  const clientRes = await finalizeClientRegistration(
    {
      preferredLanguage: 'fr',
      firstName: 'Grâce',
      lastName: 'Kabila',
      email: 'client@sunga.cd',
      commune: '',
      quartier: '',
    },
    clientDb.adapter,
  );
  assert.equal(clientRes.success, true);
  assert.equal(clientRes.accountType, 'client');
  assert.equal(clientDb.profiles.size, 1);
  assert.equal(clientDb.providerProfiles.size, 0);

  // 2. Impossible pour un compte client d'obtenir un provider_profiles via l'inscription prestataire
  const blockedUpgrade = await finalizeProviderRegistration(
    {
      preferredLanguage: 'fr',
      firstName: 'Grâce',
      lastName: 'Kabila',
      email: 'client@sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
      displayName: 'Tentative Pro',
    },
    clientDb.adapter,
  );
  assert.equal(blockedUpgrade.success, false);
  assert.equal(clientDb.providerProfiles.size, 0);

  // 3. Succès prestataire + services multiples + téléphone + idempotence au second appel
  const provDb = createInMemoryAdapter(PROVIDER_UID, 'patrick@sunga.cd');
  const payload = {
    preferredLanguage: 'fr' as const,
    firstName: 'Patrick',
    lastName: 'Nzuzi',
    email: 'patrick@sunga.cd',
    phoneE164: '+243812345678',
    commune: 'Gombe',
    quartier: 'Socimat',
    displayName: 'Atelier Nzuzi Plomberie',
    category: { id: 'cat-plomb', name: 'Plomberie' },
    primaryServiceDescription: 'Dépannage à domicile',
    primaryBillingUnit: 'prestation',
    specialties: ['Tuyauterie'],
    additionalServices: [
      {
        categoryId: 'cat-plomb',
        title: 'Installation chauffe-eau',
        priceFrom: 45000,
        priceTo: 80000,
        currency: 'CDF' as const,
        billingUnit: 'forfait',
      },
    ],
    bio: 'Plombier expérimenté.',
    yearsExperience: 7,
    minPrice: 20000,
    maxPrice: 75000,
    serviceAreas: ['Gombe', 'Ngaliema'],
  };

  const first = await finalizeProviderRegistration(payload, provDb.adapter);
  const second = await finalizeProviderRegistration(payload, provDb.adapter);
  assert.equal(first.success, true);
  assert.equal(second.success, true);
  assert.equal(provDb.profiles.size, 1);
  assert.equal(provDb.providerProfiles.size, 1);
  assert.equal(provDb.providerServices.length, 2); // Principal + 1 supplémentaire, aucun doublon
  assert.equal(provDb.serviceAreas.length, 2);
  assert.equal(provDb.profiles.get(PROVIDER_UID)?.phone_e164, '+243812345678');
  assert.equal(provDb.providerProfiles.get(PROVIDER_UID)?.account_status, 'active');
  assert.equal(provDb.providerProfiles.get(PROVIDER_UID)?.is_visible, true);
  assert.equal(provDb.providerProfiles.get(PROVIDER_UID)?.verification_badge_status, 'unverified');
  assert.equal(provDb.getCounts().profileInsertCalls, 1);
  assert.equal(provDb.getCounts().providerInsertCalls, 1);

  // 4. Impossible pour un prestataire existant de se convertir silencieusement en client
  const blockedDowngrade = await finalizeClientRegistration(
    {
      preferredLanguage: 'fr',
      firstName: 'Patrick',
      lastName: 'Nzuzi',
      email: 'patrick@sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
    },
    provDb.adapter,
  );
  assert.equal(blockedDowngrade.success, false);
  assert.equal(provDb.profiles.get(PROVIDER_UID)?.account_type, 'provider');
  assert.equal(provDb.providerProfiles.size, 1);
});

test('Récupération idempotente d’un compte prestataire existant sans ligne provider_profiles', async () => {
  const db = createInMemoryAdapter(PROVIDER_UID, 'legacy@sunga.cd');
  db.profiles.set(PROVIDER_UID, {
    id: PROVIDER_UID,
    account_type: 'provider',
    first_name: 'Serge',
    last_name: 'Mbuyi',
    commune: 'Lingwala',
    neighborhood: 'Camp Luka',
    preferred_language: 'fr',
  });

  const created = await ensureMissingProviderProfile({
    userId: PROVIDER_UID,
    email: 'legacy@sunga.cd',
    adapterOverride: db.adapter,
  });
  assert.equal(created.status, 'created');
  assert.equal(db.providerProfiles.get(PROVIDER_UID)?.account_status, 'active');
  assert.equal(db.providerProfiles.get(PROVIDER_UID)?.verification_badge_status, 'unverified');

  const secondCheck = await ensureMissingProviderProfile({
    userId: PROVIDER_UID,
    email: 'legacy@sunga.cd',
    adapterOverride: db.adapter,
  });
  assert.equal(secondCheck.status, 'already_present');
  assert.equal(db.providerProfiles.size, 1);
});

// ---------------------------------------------------------------------------
// PART A — PROFIL PUBLIC, STORAGE SIGNÉ 3600s, PARTAGE & BADGE
// ---------------------------------------------------------------------------

test('Profil public: chargement complet, services actifs, filtrage médias & aucun doc privé', async () => {
  let rpcCallCount = 0;
  const mockClient = {
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'get_my_public_share_identity') {
        return {
          data: [
            {
              public_code: PUBLIC_CODE,
              profile_path: `/u/${PUBLIC_CODE}`,
              qr_code: QR_UUID,
            },
          ],
          error: null,
        };
      }
      if (fn === 'resolve_public_profile') {
        rpcCallCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 15));
        const code = String(args?.p_public_code ?? '');
        if (code !== PUBLIC_CODE) {
          return { data: [], error: null };
        }
        return {
          data: [
            {
              public_code: PUBLIC_CODE,
              account_type: 'provider',
              first_name: 'Patrick',
              last_name: 'Nzuzi',
              display_name: 'Atelier Nzuzi',
              city: 'Kinshasa',
              commune: 'Gombe',
              neighborhood: 'Socimat',
              bio: 'Spécialiste plomberie.',
              avatar_path: `${PROVIDER_UID}/avatar.jpg`,
              cover_image_path: `${PROVIDER_UID}/cover.jpg`,
              years_experience: 7,
              min_price: 20000,
              max_price: 75000,
              currency: 'CDF',
              is_verified: true,
              is_available: true,
              services: [
                { title: 'Plomberie', price_from: 20000, price_to: 50000, currency: 'CDF', is_active: true },
                { title: 'Archive', price_from: 10000, currency: 'CDF', is_active: false },
              ],
              media: [
                { id: 'm1', media_type: 'image', object_path: `${PROVIDER_UID}/ok.jpg`, is_visible: true, moderation_status: 'approved' },
                { id: 'm2', media_type: 'image', object_path: `${PROVIDER_UID}/rej.jpg`, is_visible: true, moderation_status: 'rejected' },
                { id: 'm3', media_type: 'image', object_path: `${PROVIDER_UID}/hid.jpg`, is_visible: false, moderation_status: 'approved' },
                { id: 'm4', media_type: 'image', object_path: 's1-verification-docs/id.pdf', is_visible: true, moderation_status: 'approved' },
              ],
            },
          ],
          error: null,
        };
      }
      return { data: null, error: { code: 'PGRST202', message: 'not found' } };
    },
  } as unknown as SupabaseChatClientLike;

  // Partage : respecte profile_path backend et conserve qr_code
  const shareRes = await fetchMyPublicShareLinkWithClient({
    client: mockClient,
    currentUserId: PROVIDER_UID,
  });
  assert.equal(shareRes.ok, true);
  assert.equal(shareRes.profilePath, `/u/${PUBLIC_CODE}`);
  assert.equal(shareRes.url, `${SUNGA_QR_CANONICAL_ORIGIN}/u/${PUBLIC_CODE}`);
  assert.equal(shareRes.qrCodeUuid, QR_UUID);

  // Déduplication des requêtes concurrentes sur resolve_public_profile
  const [res1, res2] = await Promise.all([
    resolvePublicProfileByCodeWithClient({ client: mockClient, code: PUBLIC_CODE, isAuthenticated: false }),
    resolvePublicProfileByCodeWithClient({ client: mockClient, code: PUBLIC_CODE, isAuthenticated: false }),
  ]);
  assert.equal(rpcCallCount, 1);
  assert.equal(res1.status, 'found');
  assert.equal(res2.status, 'found');
  if (res1.status === 'found') {
    assert.equal(res1.profile.providerId, null);
    assert.equal(res1.profile.city, 'Kinshasa');
    assert.equal(res1.profile.services?.length, 1);
    assert.equal(res1.profile.services?.[0].title, 'Plomberie');
    assert.equal(res1.profile.media?.length, 1);
    assert.equal(res1.profile.media?.[0].id, 'm1');
  }

  // Code invalide / introuvable / erreur réseau
  const invalidRes = await resolvePublicProfileByCodeWithClient({
    client: mockClient,
    code: 'invalid!',
    isAuthenticated: false,
  });
  assert.equal(invalidRes.status, 'invalid_code');

  const notFoundRes = await resolvePublicProfileByCodeWithClient({
    client: mockClient,
    code: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    isAuthenticated: false,
  });
  assert.equal(notFoundRes.status, 'unavailable');

  const failingClient = {
    rpc: async () => {
      throw new Error('network down');
    },
  } as unknown as SupabaseChatClientLike;
  const errRes = await resolvePublicProfileByCodeWithClient({
    client: failingClient,
    code: PUBLIC_CODE,
    isAuthenticated: false,
    skipDedup: true,
  });
  assert.equal(errRes.status, 'error');

  // SSR profil vérifié hors connexion : badge affiché, services affichés, aucun UUID
  if (res1.status === 'found') {
    const html = renderToStaticMarkup(
      React.createElement(PublicProfileRouteView, {
        code: PUBLIC_CODE,
        isAuthenticated: false,
        onBackHome: () => {},
        onRequireLogin: () => {},
        initialResolved: res1.profile,
      }),
    );
    assert.match(html, /Badge vérifié SUNGA/);
    assert.match(html, /Services proposés/);
    assert.match(html, /Kinshasa/);
    assert.equal(html.includes(PROVIDER_UID), false);
  }
});

test('Storage privé (3600s): URL signée, expiration, jamais d’URL publique ni document de vérification', async () => {
  assert.equal(PUBLIC_PROFILE_MEDIA_BUCKET, 'sunga-provider-media');
  assert.equal(PUBLIC_PROFILE_SIGNED_URL_TTL_SECONDS, 3600);
  assert.equal(VERIFICATION_DOCS_BUCKET_NAME, 's1-verification-docs');

  let observedTtl = 0;
  const storageClient: ProviderQueryClient = {
    from: () => ({}),
    storage: {
      from: () => ({
        createSignedUrl: async (path, ttl) => {
          observedTtl = ttl;
          if (path.includes('fail')) {
            return { data: null, error: { message: 'expired or forbidden' } };
          }
          return {
            data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/sunga-provider-media/${path}?token=abc` },
            error: null,
          };
        },
      }),
    },
  };

  const ok = await signPublicProfileMediaPath(storageClient, `${PROVIDER_UID}/photo.jpg`);
  assert.equal(observedTtl, 3600);
  assert.equal(ok.isUnavailable, false);
  assert.ok(ok.url?.includes('/sign/'));
  assert.equal(isSignedMediaUrlExpired(ok.expiresAtMs, Date.now()), false);
  assert.equal(isSignedMediaUrlExpired(ok.expiresAtMs, Date.now() + 3601 * 1000), true);

  const failed = await signPublicProfileMediaPath(storageClient, `${PROVIDER_UID}/fail.jpg`);
  assert.equal(failed.isUnavailable, true);
  assert.equal(failed.url, null);

  const forbiddenDoc = await signPublicProfileMediaPath(
    storageClient,
    's1-verification-docs/id-card.pdf',
  );
  assert.equal(forbiddenDoc.isUnavailable, true);
  assert.equal(forbiddenDoc.reason, 'verification_doc_forbidden');

  // États du badge bleu : pending / verified / rejected sans bloquer le compte
  assert.equal(
    resolveProviderVerificationState({
      accountStatus: 'active',
      verificationBadgeStatus: 'pending',
      isVisible: true,
    }).isPublicVisible,
    true,
  );
  assert.equal(
    resolveProviderVerificationState({
      accountStatus: 'active',
      verificationBadgeStatus: 'verified',
      isVisible: true,
    }).isVerified,
    true,
  );
  assert.equal(
    resolveProviderVerificationState({
      accountStatus: 'active',
      verificationBadgeStatus: 'rejected',
      isVisible: true,
    }).isPublicVisible,
    true,
  );
});
