import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchActiveProvidersWithClient,
  isEligiblePublicProvider,
  PRIVATE_PROVIDER_MEDIA_BUCKET,
  ProviderQueryClient,
  resolvePrivateMediaUrl,
} from '../services/providerService';
import {
  S1AbsenceUpsertClient,
  saveAbsenceSettingsWithClient,
} from '../services/sungaOneService';
import {
  finalizeSungaRegistration,
  RegistrationBackendAdapter,
} from '../services/registrationService';
import { DEMO_PROVIDERS } from '../data/sungaMockData';

test('resolvePrivateMediaUrl refuse tout repli vers une URL publique du bucket privé', async () => {
  // 1. Chemin vide -> indisponible (jamais d'image SVG fictive)
  const emptyRes = await resolvePrivateMediaUrl(null, '   ');
  assert.equal(emptyRes.url, null);
  assert.equal(emptyRes.isUnavailable, true);
  assert.equal(emptyRes.reason, 'empty_path');

  // 2. URL publique vers le bucket privé -> rejetée explicitement
  const publicUrl = `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/${PRIVATE_PROVIDER_MEDIA_BUCKET}/prov-1/photo.jpg`;
  const rejectedRes = await resolvePrivateMediaUrl(null, publicUrl);
  assert.equal(rejectedRes.url, null);
  assert.equal(rejectedRes.isUnavailable, true);
  assert.equal(rejectedRes.reason, 'public_url_forbidden');

  // 3. Échec createSignedUrl -> indisponible (aucune URL publique fabriquée)
  const failingClient: ProviderQueryClient = {
    from: () => ({}),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({
          data: null,
          error: { message: 'Object not found' },
        }),
      }),
    },
  };
  const failRes = await resolvePrivateMediaUrl(failingClient, 'prov-1/realisation-1.jpg');
  assert.equal(failRes.url, null);
  assert.equal(failRes.isUnavailable, true);
  assert.equal(failRes.reason, 'signing_failed');

  // 4. Exception réseau lors de la signature -> indisponible
  const throwingClient: ProviderQueryClient = {
    from: () => ({}),
    storage: {
      from: () => ({
        createSignedUrl: async () => {
          throw new Error('network error');
        },
      }),
    },
  };
  const throwRes = await resolvePrivateMediaUrl(throwingClient, 'prov-1/realisation-2.jpg');
  assert.equal(throwRes.url, null);
  assert.equal(throwRes.isUnavailable, true);
  assert.equal(throwRes.reason, 'signing_failed');

  // 5. Réponse contenant par erreur une URL publique -> rejetée
  const badSignedClient: ProviderQueryClient = {
    from: () => ({}),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({
          data: { signedUrl: publicUrl },
          error: null,
        }),
      }),
    },
  };
  const badSignedRes = await resolvePrivateMediaUrl(badSignedClient, 'prov-1/photo.jpg');
  assert.equal(badSignedRes.url, null);
  assert.equal(badSignedRes.isUnavailable, true);
  assert.equal(badSignedRes.reason, 'public_url_forbidden');

  // 6. Signature valide -> URL signée retournée
  const signedUrl = `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/sign/${PRIVATE_PROVIDER_MEDIA_BUCKET}/prov-1/photo.jpg?token=abc`;
  const okClient: ProviderQueryClient = {
    from: () => ({}),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({
          data: { signedUrl },
          error: null,
        }),
      }),
    },
  };
  const okRes = await resolvePrivateMediaUrl(okClient, 'prov-1/photo.jpg');
  assert.equal(okRes.url, signedUrl);
  assert.equal(okRes.isUnavailable, false);
});

test('fetchActiveProvidersWithClient filtre strictement statuts, médias approuvés, avis publiés et n’invente aucune valeur', async () => {
  assert.equal(isEligiblePublicProvider({ account_status: 'approved', is_visible: true }), true);
  assert.equal(isEligiblePublicProvider({ account_status: 'active', is_visible: true }), true);
  assert.equal(isEligiblePublicProvider({ account_status: 'pending', is_visible: true }), false);
  assert.equal(isEligiblePublicProvider({ account_status: 'suspended', is_visible: true }), false);
  assert.equal(isEligiblePublicProvider({ account_status: 'approved', is_visible: false }), false);

  const queriedTables: string[] = [];

  const mockClient: ProviderQueryClient = {
    from: (table: string) => {
      queriedTables.push(table);
      if (table === 'provider_profiles') {
        return {
          select: () => ({
            in: (_col: string, vals: readonly string[]) => {
              assert.deepEqual([...vals], ['approved', 'active']);
              return {
                eq: async (_c: string, v: boolean) => {
                  assert.equal(v, true);
                  return {
                    error: null,
                    data: [
                      {
                        user_id: 'prov-no-reviews',
                        display_name: 'Atelier Sans Avis',
                        main_profession: 'Électricien',
                        commune: 'Ngaliema',
                        neighborhood: 'Binza',
                        account_status: 'approved',
                        is_visible: true,
                        verification_badge_status: 'unverified',
                        // Intentionnellement absents : min_price, years_experience, bio, category_id, avatar_path
                      },
                      {
                        user_id: 'prov-pending',
                        display_name: 'Compte Non Approuvé',
                        account_status: 'pending',
                        is_visible: true,
                      },
                      {
                        user_id: 'prov-with-review',
                        display_name: 'Atelier Avec Avis',
                        main_profession: 'Menuisier',
                        commune: 'Limete',
                        account_status: 'active',
                        is_visible: true,
                        verification_badge_status: 'verified',
                        min_price: 35000,
                        currency: 'CDF',
                        years_experience: 6,
                      },
                    ],
                  };
                },
              };
            },
          }),
        };
      }
      if (table === 'provider_services') {
        return {
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
        };
      }
      if (table === 'provider_media') {
        return {
          select: () => ({
            eq: async (_c: string, id: string) => ({
              error: null,
              data:
                id === 'prov-no-reviews'
                  ? [
                      { id: 'm-ok', object_path: 'prov-no-reviews/fail.jpg', media_url: 'prov-no-reviews/fail.jpg', is_visible: true, is_approved: true, caption: 'Chantier', title: 'Chantier' },
                      { id: 'm-undef', object_path: 'prov-no-reviews/unreviewed.jpg', media_url: 'prov-no-reviews/unreviewed.jpg', is_visible: false, title: 'Non approuvé' },
                      { id: 'm-false', object_path: 'prov-no-reviews/rejected.jpg', media_url: 'prov-no-reviews/rejected.jpg', is_visible: false, is_approved: false, title: 'Rejeté' },
                    ]
                  : [],
            }),
          }),
        };
      }
      if (table === 'reviews') {
        return {
          select: () => ({
            eq: (_c: string, id: string) => ({
              eq: async (_c2: string, status: string) => {
                assert.equal(status, 'published');
                return {
                  error: null,
                  data:
                    id === 'prov-with-review'
                      ? [
                          { id: 'r-pub', status: 'published', rating: 4, comment: 'Travail propre.' },
                          { id: 'r-pend', status: 'pending', rating: 1, comment: 'En attente' },
                        ]
                      : [],
                };
              },
            }),
          }),
        };
      }
      if (table === 'public_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: null,
                error: { message: 'view not migrated' },
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table queried: ${table}`);
    },
    storage: {
      from: () => ({
        createSignedUrl: async () => ({
          data: null,
          error: { message: 'forbidden' },
        }),
      }),
    },
  };

  const result = await fetchActiveProvidersWithClient(mockClient);
  assert.equal(result.isConfigured, true);
  assert.equal(result.error, undefined);
  // Jamais de lecture directe de la table privée public.profiles
  assert.equal(queriedTables.includes('profiles'), false);
  // Le prestataire pending est exclu
  assert.equal(result.providers.length, 2);

  const pNoRev = result.providers[0];
  assert.equal(pNoRev.id, 'prov-no-reviews');
  assert.equal(pNoRev.isDemo, false);
  // Aucune valeur métier fabriquée
  assert.equal(pNoRev.rating, 0);
  assert.equal(pNoRev.hasRating, false);
  assert.equal(pNoRev.reviewCount, 0);
  assert.equal(pNoRev.isAvailableNow, false);
  assert.equal(pNoRev.availabilityKnown, false);
  assert.equal(pNoRev.isRecommended, false);
  assert.equal(pNoRev.hasBasePrice, false);
  assert.equal(pNoRev.basePriceFc, 0);
  assert.equal(pNoRev.yearsExperienceKnown, false);
  assert.equal(pNoRev.yearsExperience, 0);
  assert.equal(pNoRev.categoryKnown, false);
  assert.notEqual(pNoRev.categoryId, 'plomberie');
  assert.equal(pNoRev.bio, '');
  assert.equal(pNoRev.availabilitySchedule, '');
  assert.equal(pNoRev.avatarMediaUrl, '');
  // Seul le média strictement approuvé est conservé, et son échec de signature retourne isUnavailable: true sans URL publique
  assert.equal(pNoRev.realisationGallery.length, 1);
  assert.equal(pNoRev.realisationGallery[0].isUnavailable, true);
  assert.equal(pNoRev.realisationGallery[0].mediaUrl, '');
  assert.equal(pNoRev.portfolioPlaceholders.length, 0);

  const pWithRev = result.providers[1];
  assert.equal(pWithRev.rating, 4);
  assert.equal(pWithRev.hasRating, true);
  assert.equal(pWithRev.reviewCount, 1);
  // Aucun auteur / commune / date inventé
  assert.equal(pWithRev.demoReviews[0].author, '');
  assert.equal(pWithRev.demoReviews[0].commune, '');
  assert.equal(pWithRev.demoReviews[0].dateLabel, '');
  assert.equal(pWithRev.hasBasePrice, true);
  assert.equal(pWithRev.basePriceFc, 35000);
  assert.equal(pWithRev.yearsExperienceKnown, true);
  assert.equal(pWithRev.yearsExperience, 6);
  // Des avertissements honnêtes sont remontés
  assert.ok(result.warnings.length >= 2);
});

test('saveAbsenceSettingsWithClient respecte strictement les colonnes du schéma Supabase distant', async () => {
  let capturedTable = '';
  const capturedPayloads: Record<string, unknown>[] = [];
  let capturedSelectCols = '';
  let capturedConflict = '';

  const okClient: S1AbsenceUpsertClient = {
    from: (table: string) => {
      capturedTable = table;
      return {
        upsert: (values, options) => {
          capturedPayloads.push(values);
          capturedConflict = options.onConflict;
          return {
            select: (cols?: string) => {
              capturedSelectCols = cols ?? '';
              return {
                single: async () => ({
                  error: null,
                  data: {
                    user_id: 'uid-1',
                    enabled: true,
                    message: 'Indisponible cette semaine',
                    schedule_start: '2026-12-23',
                    schedule_end: '2026-12-30',
                    updated_at: '2026-12-22T12:00:00.000Z',
                  },
                }),
              };
            },
          };
        },
      };
    },
  };

  const res = await saveAbsenceSettingsWithClient(okClient, 'uid-1', {
    enabled: true,
    message: '  Indisponible cette semaine  ',
    scheduleStart: '2026-12-23',
    scheduleEnd: '2026-12-30',
  });

  const capturedPayload = capturedPayloads[0];
  assert.ok(capturedPayload);
  assert.equal(capturedTable, 's1_absence_settings');
  assert.equal(capturedConflict, 'user_id');
  assert.equal(capturedSelectCols.includes('is_active'), false);
  assert.equal(capturedSelectCols.includes('enabled'), true);
  assert.equal(capturedSelectCols.includes('schedule_start'), true);
  assert.equal(capturedSelectCols.includes('schedule_end'), true);
  assert.equal(capturedPayload.user_id, 'uid-1');
  assert.equal(capturedPayload.enabled, true);
  assert.equal(capturedPayload.message, 'Indisponible cette semaine');
  assert.equal(capturedPayload.schedule_start, '2026-12-23');
  assert.equal(capturedPayload.schedule_end, '2026-12-30');
  // Interdiction d'envoyer des colonnes absentes du schéma Supabase distant
  assert.equal('provider_id' in capturedPayload, false);
  assert.equal('is_active' in capturedPayload, false);
  assert.equal('available_from' in capturedPayload, false);
  assert.equal('available_until' in capturedPayload, false);

  assert.equal(res.success, true);
  assert.equal(res.settings?.enabled, true);
  assert.equal(res.settings?.scheduleStart, '2026-12-23');
  assert.equal(res.settings?.scheduleEnd, '2026-12-30');
  assert.equal(res.settings?.availableFrom, '2026-12-23');
  assert.equal(res.settings?.availableUntil, '2026-12-30');
  assert.equal(res.warningMessage, undefined);

  // Erreur serveur remontée honnêtement
  const errClient: S1AbsenceUpsertClient = {
    from: () => ({
      upsert: () => ({
        select: () => ({
          single: async () => ({
            data: null,
            error: { message: 'permission denied for table s1_absence_settings' },
          }),
        }),
      }),
    }),
  };
  const errRes = await saveAbsenceSettingsWithClient(errClient, 'uid-1', {
    enabled: false,
    message: '',
  });
  assert.equal(errRes.success, false);
  assert.match(errRes.errorMessage ?? '', /permission denied/);
});

test('finalizeSungaRegistration n envoie pas email sur INSERT profiles et enregistre la catégorie dans provider_services sans main_profession', async () => {
  const insertedProfiles: Record<string, unknown>[] = [];
  const updatedProfiles: Record<string, unknown>[] = [];
  const insertedProviders: Record<string, unknown>[] = [];
  const insertedServices: Record<string, unknown>[] = [];

  const adapter: RegistrationBackendAdapter = {
    getSessionUserId: async () => ({ userId: 'uid-reg-1', email: 'session@sunga.cd' }),
    uploadAvatar: async () => ({ path: null }),
    getAvatarPublicUrl: () => null,
    findProfileById: async () => ({ exists: false }),
    insertProfile: async (payload) => {
      insertedProfiles.push(payload);
      return {};
    },
    updateProfile: async (_id, payload) => {
      updatedProfiles.push(payload);
      return {};
    },
    findProviderProfileByUserId: async () => ({ exists: false }),
    insertProviderProfile: async (payload) => {
      insertedProviders.push(payload);
      return {};
    },
    updateProviderProfile: async () => ({}),
    findProviderService: async () => ({ exists: false }),
    insertProviderService: async (payload) => {
      insertedServices.push(payload);
      return {};
    },
    listServiceAreas: async () => ({ communes: [] }),
    insertServiceArea: async () => ({}),
  };

  const res = await finalizeSungaRegistration(
    {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Jean',
      lastName: 'Mukendi',
      email: 'Jean@Sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
      category: { id: 'cat-1', name: 'Plomberie' },
    },
    adapter,
  );

  assert.equal(res.success, true);
  assert.equal(insertedProfiles.length, 1);
  assert.equal('email' in insertedProfiles[0], false);
  assert.equal(insertedProfiles[0].city, 'Kinshasa');
  assert.equal(insertedProfiles[0].neighborhood, 'Socimat');
  assert.equal(updatedProfiles.length, 0);
  assert.equal(insertedProviders.length, 1);
  assert.equal('main_profession' in insertedProviders[0], false);
  assert.equal(insertedProviders[0].city, 'Kinshasa');
  assert.equal(insertedProviders[0].neighborhood, 'Socimat');
  assert.equal(insertedProviders[0].account_status, 'pending');
  assert.equal(insertedProviders[0].is_visible, false);
  assert.equal(insertedServices.length, 1);
  assert.equal(insertedServices[0].title, 'Plomberie');
  assert.equal(insertedServices[0].category_id, 'cat-1');
  assert.equal('min_price' in insertedServices[0], false);
  assert.equal('max_price' in insertedServices[0], false);
  assert.equal('price_from' in insertedServices[0], true);
  assert.equal('price_to' in insertedServices[0], true);
  assert.equal(insertedServices[0].currency, 'CDF');
  assert.equal(insertedServices[0].is_active, true);
});

test('Les données de démonstration restent intactes pour les tests existants', () => {
  assert.ok(DEMO_PROVIDERS.length >= 6);
  assert.ok(DEMO_PROVIDERS.every((p) => p.isDemo !== false));
});
