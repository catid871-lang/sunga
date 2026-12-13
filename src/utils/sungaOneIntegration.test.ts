import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessSungaOneProviderFeatures,
  canConfigureAbsenceMessage,
  canCreatePromotionCampaign,
  canSubmitVerificationRequest,
  getZralalaSummary,
  hasActiveZralalaEntitlement,
  S1_FIXED_USD_TO_FC_RATE,
  S1_ORDER_STATUS_LABELS,
  S1_PAYMENT_NOT_CONFIGURED_MESSAGE,
  S1_PAYMENT_PROVIDERS,
  S1_REFERENCE_CATALOG,
  S1_VERIFICATION_STATUS_LABELS,
  S1EntitlementRecord,
  S1OrderRecord,
  shouldShowBlueVerifiedBadge,
  shouldShowS1Badge,
} from './sungaOneRules';
import {
  createSungaOneOrder,
  fetchSungaOneSnapshot,
  saveAbsenceSettings,
  submitVerificationDossier,
} from '../services/sungaOneService';
import { isSupabaseConfigured } from '../services/supabaseClient';

const NOW = new Date('2026-12-13T12:00:00.000Z');
const FUTURE = '2026-12-20T12:00:00.000Z';
const PAST = '2026-12-05T12:00:00.000Z';

test('Catalogue officiel & taux de change fixe 1 USD = 3 000 FC', () => {
  assert.equal(S1_FIXED_USD_TO_FC_RATE, 3000);
  assert.equal(S1_REFERENCE_CATALOG.length, 3);

  const [oneProduct, oneVerified, oneZralala] = S1_REFERENCE_CATALOG;
  assert.equal(oneProduct.code, 'one_product');
  assert.equal(oneProduct.priceUsd, 1);
  assert.equal(oneProduct.priceFc, 3000);
  assert.equal(oneProduct.durationHours, 24);

  assert.equal(oneVerified.code, 'one_verified');
  assert.equal(oneVerified.priceUsd, 5);
  assert.equal(oneVerified.priceFc, 15000);
  assert.equal(oneVerified.durationHours, 24 * 30);

  assert.equal(oneZralala.code, 'one_zralala');
  assert.equal(oneZralala.priceUsd, 20);
  assert.equal(oneZralala.priceFc, 60000);
  assert.equal(oneZralala.durationHours, 24 * 30);

  // 7 statuts officiels de commande et 5 statuts de vérification
  assert.equal(Object.keys(S1_ORDER_STATUS_LABELS).length, 7);
  assert.equal(Object.keys(S1_VERIFICATION_STATUS_LABELS).length, 5);
});

test('Scénario 1 : Prestataire sans abonnement', () => {
  const entitlements: S1EntitlementRecord[] = [];
  const orders: S1OrderRecord[] = [];

  assert.equal(canAccessSungaOneProviderFeatures('provider'), true);
  assert.equal(shouldShowS1Badge(entitlements, NOW), false);
  assert.equal(shouldShowBlueVerifiedBadge('not_submitted', entitlements, NOW), false);
  assert.equal(hasActiveZralalaEntitlement(entitlements, NOW), false);
  assert.equal(canConfigureAbsenceMessage('provider', entitlements, NOW).allowed, false);
  assert.equal(canSubmitVerificationRequest('provider', entitlements, NOW).allowed, false);
  assert.equal(canCreatePromotionCampaign('provider', entitlements, orders, NOW).allowed, true);
});

test('Scénario 2 : Prestataire avec ONE PRODUCT actif', () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-promo-1',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      entitlementType: 'promotion',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
      targetContentId: 'profile-main-card',
    },
  ];

  assert.equal(shouldShowS1Badge(entitlements, NOW), true);
  assert.equal(shouldShowBlueVerifiedBadge('not_submitted', entitlements, NOW), false);
  assert.equal(canConfigureAbsenceMessage('provider', entitlements, NOW).allowed, false);
});

test('Scénario 3 : Prestataire avec ONE VERIFIED payé mais en attente de validation', () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-verif-1',
      offerCode: 'one_verified',
      offerName: 'ONE VERIFIED',
      entitlementType: 'verification',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  // Le paiement n'attribue JAMAIS automatiquement le badge bleu VERIFIED
  assert.equal(canSubmitVerificationRequest('provider', entitlements, NOW).allowed, true);
  assert.equal(shouldShowBlueVerifiedBadge('pending_review', entitlements, NOW), false);
  assert.equal(shouldShowBlueVerifiedBadge('rejected', entitlements, NOW), false);
  assert.equal(shouldShowS1Badge(entitlements, NOW), false);
});

test('Scénario 4 : Prestataire avec ONE VERIFIED approuvé et actif', () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-verif-1',
      offerCode: 'one_verified',
      offerName: 'ONE VERIFIED',
      entitlementType: 'verification',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  assert.equal(shouldShowBlueVerifiedBadge('approved', entitlements, NOW), true);
});

test('Scénario 5 : Prestataire avec ONE ZRALALA actif', async () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-zra-1',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      entitlementType: 'zralala',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  const summary = getZralalaSummary(entitlements, NOW);
  assert.equal(summary.isActive, true);
  assert.equal(summary.isExpired, false);
  assert.equal(hasActiveZralalaEntitlement(entitlements, NOW), true);
  assert.equal(canConfigureAbsenceMessage('provider', entitlements, NOW).allowed, true);
  assert.equal(canSubmitVerificationRequest('provider', entitlements, NOW).allowed, true);
  assert.equal(canCreatePromotionCampaign('provider', entitlements, [], NOW).allowed, true);

  // Le message d'absence n'est jamais activé automatiquement par défaut
  const snapshot = await fetchSungaOneSnapshot();
  assert.equal(snapshot.absenceSettings.enabled, false);
});

test('Scénario 6 : Abonnement expiré (disparition badges & renouvellement manuel)', () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-promo-old',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      entitlementType: 'promotion',
      status: 'active',
      startsAt: '2026-12-01T12:00:00.000Z',
      expiresAt: PAST,
    },
    {
      id: 'ent-zra-old',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      entitlementType: 'zralala',
      status: 'expired',
      startsAt: '2026-11-01T12:00:00.000Z',
      expiresAt: PAST,
    },
  ];

  assert.equal(shouldShowS1Badge(entitlements, NOW), false);
  assert.equal(shouldShowBlueVerifiedBadge('approved', entitlements, NOW), false);
  assert.equal(hasActiveZralalaEntitlement(entitlements, NOW), false);
  assert.equal(canConfigureAbsenceMessage('provider', entitlements, NOW).allowed, false);

  const summary = getZralalaSummary(entitlements, NOW);
  assert.equal(summary.isActive, false);
  assert.equal(summary.isExpired, true);
});

test('Scénario 7 : Commande non payée (pending_payment) sans activation ni simulation', () => {
  const orders: S1OrderRecord[] = [
    {
      id: 'ord-1',
      orderReference: 'S1-ORD-001',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      amountUsd: 1,
      amountFc: 3000,
      currency: 'FC',
      appliedExchangeRate: 3000,
      durationLabel: '24 heures',
      status: 'pending_payment',
      createdAt: NOW.toISOString(),
    },
  ];
  const entitlements: S1EntitlementRecord[] = [];

  assert.equal(shouldShowS1Badge(entitlements, NOW), false);
  assert.equal(S1_PAYMENT_PROVIDERS.length, 4);
  assert.ok(S1_PAYMENT_PROVIDERS.every((p) => p.isConfigured === false));
  assert.equal(
    S1_PAYMENT_NOT_CONFIGURED_MESSAGE,
    "Le paiement en ligne sera bientôt disponible. Votre commande ne sera activée qu'après confirmation du paiement.",
  );
  // Une commande en attente bloque aussi la création d'une deuxième campagne
  assert.equal(canCreatePromotionCampaign('provider', entitlements, orders, NOW).allowed, false);
});

test('Scénario 8 : Paiement refusé ou échoué (aucun droit activé)', () => {
  const orders: S1OrderRecord[] = [
    {
      id: 'ord-fail',
      orderReference: 'S1-ORD-FAIL',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      amountUsd: 1,
      amountFc: 3000,
      currency: 'USD',
      appliedExchangeRate: 3000,
      durationLabel: '24 heures',
      status: 'failed',
      createdAt: NOW.toISOString(),
    },
    {
      id: 'ord-cancel',
      orderReference: 'S1-ORD-CANCEL',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      amountUsd: 20,
      amountFc: 60000,
      currency: 'FC',
      appliedExchangeRate: 3000,
      durationLabel: '30 jours',
      status: 'cancelled',
      createdAt: NOW.toISOString(),
    },
  ];

  assert.equal(shouldShowS1Badge([], NOW), false);
  assert.equal(hasActiveZralalaEntitlement([], NOW), false);
  // Après un échec, une nouvelle commande ONE PRODUCT peut être tentée
  assert.equal(canCreatePromotionCampaign('provider', [], orders, NOW).allowed, true);
});

test('Scénario 9 : Confirmation serveur vs tentative locale non confirmée', () => {
  const pendingEntitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-unconfirmed',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      entitlementType: 'promotion',
      status: 'pending',
      startsAt: NOW.toISOString(),
      expiresAt: FUTURE,
    },
    {
      id: 'ent-revoked',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      entitlementType: 'zralala',
      status: 'revoked',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  assert.equal(shouldShowS1Badge(pendingEntitlements, NOW), false);
  assert.equal(hasActiveZralalaEntitlement(pendingEntitlements, NOW), false);
  assert.equal(canConfigureAbsenceMessage('provider', pendingEntitlements, NOW).allowed, false);
});

test('Scénario 10 : Campagne de promotion expirée permet une nouvelle campagne successive', () => {
  const entitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-promo-exp',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      entitlementType: 'promotion',
      status: 'expired',
      startsAt: '2026-12-10T10:00:00.000Z',
      expiresAt: PAST,
    },
  ];

  assert.equal(shouldShowS1Badge(entitlements, NOW), false);
  assert.equal(canCreatePromotionCampaign('provider', entitlements, [], NOW).allowed, true);
});

test('Scénario 11 : Interdiction de lancer une deuxième promotion simultanée (active ou en attente)', () => {
  const activeEntitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-promo-active',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      entitlementType: 'promotion',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];
  const blockActive = canCreatePromotionCampaign('provider', activeEntitlements, [], NOW);
  assert.equal(blockActive.allowed, false);
  assert.ok(blockActive.reason);

  const pendingOrders: S1OrderRecord[] = [
    {
      id: 'ord-activating',
      orderReference: 'S1-ORD-ACT',
      offerCode: 'one_product',
      offerName: 'ONE PRODUCT',
      amountUsd: 1,
      amountFc: 3000,
      currency: 'FC',
      appliedExchangeRate: 3000,
      durationLabel: '24 heures',
      status: 'activating',
      createdAt: NOW.toISOString(),
    },
  ];
  const blockPending = canCreatePromotionCampaign('provider', [], pendingOrders, NOW);
  assert.equal(blockPending.allowed, false);
  assert.ok(blockPending.reason);
});

test("Scénario 12 : Accès au message d'absence refusé sans droit ONE ZRALALA", () => {
  const withoutZralala: S1EntitlementRecord[] = [
    {
      id: 'ent-only-verified',
      offerCode: 'one_verified',
      offerName: 'ONE VERIFIED',
      entitlementType: 'verification',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  const guard = canConfigureAbsenceMessage('provider', withoutZralala, NOW);
  assert.equal(guard.allowed, false);
  assert.match(guard.reason || '', /ONE ZRALALA/);
});

test("Scénario 13 : Accès au message d'absence autorisé avec ONE ZRALALA actif", () => {
  const withZralala: S1EntitlementRecord[] = [
    {
      id: 'ent-zralala-ok',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      entitlementType: 'zralala',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  const guard = canConfigureAbsenceMessage('provider', withZralala, NOW);
  assert.equal(guard.allowed, true);
});

test('Scénario 14 : Compte client bloqué des fonctions prestataires SUNGA ONE', () => {
  const fakeEntitlements: S1EntitlementRecord[] = [
    {
      id: 'ent-1',
      offerCode: 'one_zralala',
      offerName: 'ONE ZRALALA',
      entitlementType: 'zralala',
      status: 'active',
      startsAt: PAST,
      expiresAt: FUTURE,
    },
  ];

  assert.equal(canAccessSungaOneProviderFeatures('client'), false);
  assert.equal(canCreatePromotionCampaign('client', fakeEntitlements, [], NOW).allowed, false);
  assert.equal(canSubmitVerificationRequest('client', fakeEntitlements, NOW).allowed, false);
  assert.equal(canConfigureAbsenceMessage('client', fakeEntitlements, NOW).allowed, false);
});

test('Scénario 15 : Gestion propre des erreurs réseau / configuration Supabase absente (aucun faux succès)', async () => {
  // Sans VITE_SUPABASE_ANON_KEY dans l'environnement de test local,
  // aucune écriture ou confirmation de commande n'est simulée.
  if (!isSupabaseConfigured()) {
    const orderRes = await createSungaOneOrder({
      offerCode: 'one_product',
      currency: 'FC',
      idempotencyKey: 'test-key-1',
    });
    assert.equal(orderRes.success, false);
    assert.equal(orderRes.requiresConfiguration, true);
    assert.equal(orderRes.order, undefined);
    assert.ok(orderRes.errorMessage && orderRes.errorMessage.length > 10);

    const absenceRes = await saveAbsenceSettings({
      enabled: true,
      message: 'En intervention',
    });
    assert.equal(absenceRes.success, false);
    assert.ok(absenceRes.errorMessage && absenceRes.errorMessage.length > 10);

    const verifRes = await submitVerificationDossier({
      professionalName: 'Test Pro',
      mainActivity: 'Électricien',
      description: 'Test complet de dossier de vérification.',
    });
    assert.equal(verifRes.success, false);
    assert.ok(verifRes.errorMessage && verifRes.errorMessage.length > 10);
  }
});
