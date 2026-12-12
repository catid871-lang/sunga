import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_S1_SERVICES,
  INITIAL_S1_TRANSACTIONS,
} from '../data/sungaOneData';
import { DEMO_PROVIDERS, DEMO_PROMOTIONS } from '../data/sungaMockData';
import { isPromotionActive } from './sungaLogic';

test('defines the core S1 services with valid demo pricing and categories', () => {
  assert.ok(INITIAL_S1_SERVICES.length >= 4);
  const promoSvc = INITIAL_S1_SERVICES.find((s) => s.category === 'promotion');
  const verifySvc = INITIAL_S1_SERVICES.find((s) => s.category === 'verification');
  const autoReplySvc = INITIAL_S1_SERVICES.find((s) => s.category === 'autoreply');

  assert.ok(promoSvc);
  assert.ok(promoSvc?.name.includes('Mise en avant'));
  assert.equal(promoSvc?.demoPriceFc, 15000);

  assert.ok(verifySvc);
  assert.ok(verifySvc?.name.includes('Vérification'));

  assert.ok(autoReplySvc);
  assert.ok(autoReplySvc?.name.includes('Réponse Automatique'));
});

test('defines realistic demonstration transactions for Mes paiements S1', () => {
  assert.ok(INITIAL_S1_TRANSACTIONS.length >= 3);
  for (const tx of INITIAL_S1_TRANSACTIONS) {
    assert.match(tx.reference, /^S1-DEMO-/);
    assert.ok(tx.amountFc > 0);
    assert.ok(['successful', 'pending', 'failed', 'refunded'].includes(tx.status));
  }
});

test('verifies that paying for promotion never grants automatic verification badge', () => {
  const activePromotedUnverified = DEMO_PROVIDERS.filter((provider) => {
    const promo = DEMO_PROMOTIONS.find((p) => p.providerId === provider.id);
    return promo && isPromotionActive(promo) && !provider.isVerified;
  });

  assert.ok(activePromotedUnverified.length > 0);
  assert.ok(activePromotedUnverified.some((p) => p.id === 'prov-10' || p.id === 'prov-11'));
});
