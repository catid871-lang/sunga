import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SUNGA_LANGUAGES,
  SUNGA_TRANSLATION_RESOURCES,
  setActiveSungaLanguage,
  getActiveSungaLanguage,
  translateSungaPlural,
  hasSungaTranslationKey,
  UI_CHROME_I18N,
  CAYO_AI_I18N,
  CAYO_AI_CENTER_EXTRA,
  CHAT_SCREEN_EXTRA,
  SEARCH_SCREEN_EXTRA,
  PROFILE_SCREEN_EXTRA,
  SungaI18nProvider,
} from './index';
import {
  SUNGA_PULSE_I18N_MAP,
  NOTIFICATION_I18N_MAP,
  getSungaPulseCopy,
  getNotificationCenterCopy,
} from './locales/pulseNotif25';
import {
  SYSTEM_STATES_I18N,
  getSystemStateLocalePack,
} from './locales/systemStates25';
import { normalizeUserFacingError } from './errorNormalizer';
import { REGISTER_FLOW_LOCALES, REGISTER_FLOW_ALL_25 } from './registerLocales';
import {
  getNotificationCategoryLabel,
  getNotificationPreferenceLabels,
  NotificationCategory,
} from '../notifications/notificationTypes';
import {
  getSungaPulseLabel,
  SungaPulseHeaderStatus,
  SungaPulseActivityZone,
  SungaPulseListPreview,
} from '../components/chat/SungaPulseIndicator';
import { SYSTEM_STATE_IDS } from '../systemStates/systemStateCatalog';

const EXPECTED_25_CODES = SUNGA_LANGUAGES.map((l) => l.code);
const NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  'messages',
  'missions',
  'quotes',
  'payments',
  'comments',
  'likes',
  'follows',
  'verification',
  'live',
  'general',
];

function collectLeafStrings(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[path] = v;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, collectLeafStrings(v, path));
    }
  }
  return out;
}

test('25 languages: SUNGA_TRANSLATION_RESOURCES has exact key parity and zero empty values', () => {
  const frLeaves = collectLeafStrings(SUNGA_TRANSLATION_RESOURCES.fr);
  const frKeys = Object.keys(frLeaves).sort();
  assert.ok(frKeys.length >= 350, `Expected >=350 keys, got ${frKeys.length}`);

  for (const code of EXPECTED_25_CODES) {
    const pack = SUNGA_TRANSLATION_RESOURCES[code];
    assert.ok(pack, `Missing resource pack for ${code}`);
    const leaves = collectLeafStrings(pack);
    const missing = frKeys.filter((k) => leaves[k] === undefined);
    const empty = frKeys.filter((k) => !leaves[k] || leaves[k].trim().length === 0);
    assert.deepEqual(missing, [], `Missing keys for ${code}: ${missing.join(', ')}`);
    assert.deepEqual(empty, [], `Empty keys for ${code}: ${empty.join(', ')}`);
  }
});

test('25 languages: zero silent fallback to fr/en in extra domains and system states', () => {
  const frPack = SYSTEM_STATES_I18N.fr;
  const enPack = SYSTEM_STATES_I18N.en;

  for (const code of EXPECTED_25_CODES) {
    // System states
    const sys = SYSTEM_STATES_I18N[code];
    assert.ok(sys, `Missing system states pack for ${code}`);
    assert.ok(sys.secondaryBack.trim().length > 0);
    assert.ok(sys.cooldownWait.includes('{seconds}'), `Missing {seconds} token in ${code}`);
    assert.ok(sys.schemaErrorSafeTitle.trim().length > 0);
    assert.ok(sys.schemaErrorSafeMessage.trim().length > 0);

    let sameFr = 0;
    let sameEn = 0;
    for (const id of SYSTEM_STATE_IDS) {
      const entry = sys.states[id];
      assert.ok(entry, `Missing state ${id} in ${code}`);
      assert.ok(entry.title.trim().length > 0, `Empty title for ${id} in ${code}`);
      assert.ok(entry.message.trim().length > 0, `Empty message for ${id} in ${code}`);
      assert.ok(entry.primaryLabel.trim().length > 0, `Empty primaryLabel for ${id} in ${code}`);
      if (code !== 'fr' && entry.title === frPack.states[id].title) sameFr += 1;
      if (code !== 'en' && entry.title === enPack.states[id].title) sameEn += 1;
    }
    assert.ok(sameFr < 4, `${code} shares too many system state titles with fr (${sameFr})`);
    assert.ok(sameEn < 4, `${code} shares too many system state titles with en (${sameEn})`);

    // SUNGA Pulse
    const pulse = SUNGA_PULSE_I18N_MAP[code];
    assert.ok(pulse, `Missing pulse pack for ${code}`);
    assert.ok(pulse.typing.trim().length > 0);
    assert.ok(pulse.preparing.trim().length > 0);
    if (code !== 'fr') {
      assert.notEqual(pulse.typing, SUNGA_PULSE_I18N_MAP.fr.typing, `${code} pulse typing fell back to fr`);
    }
    if (code !== 'en') {
      assert.notEqual(pulse.typing, SUNGA_PULSE_I18N_MAP.en.typing, `${code} pulse typing fell back to en`);
    }

    // Notifications
    const notif = NOTIFICATION_I18N_MAP[code];
    assert.ok(notif, `Missing notifications pack for ${code}`);
    assert.ok(notif.unreadLabelOne.includes('{count}'), `Missing {count} in ${code} unreadLabelOne`);
    assert.ok(notif.unreadLabelMany.includes('{count}'), `Missing {count} in ${code} unreadLabelMany`);
    for (const cat of NOTIFICATION_CATEGORIES) {
      assert.ok(notif.categories[cat]?.trim().length > 0, `Missing category ${cat} in ${code}`);
    }
    for (const prefKey of ['social', 'payments', 'live'] as const) {
      assert.ok(notif.preferences[prefKey].title.trim().length > 0);
      assert.ok(notif.preferences[prefKey].description.trim().length > 0);
    }
  }
});

test('Register flow RDC locales have no French leftovers', () => {
  const fr = REGISTER_FLOW_LOCALES.fr;
  for (const code of ['ln', 'sw', 'kg', 'lua', 'en'] as const) {
    const copy = REGISTER_FLOW_LOCALES[code];
    assert.notEqual(copy.callbackLoadingTitle, fr.callbackLoadingTitle, `${code} callbackLoadingTitle is FR`);
    assert.notEqual(copy.callbackLoadingSubtitle, fr.callbackLoadingSubtitle, `${code} callbackLoadingSubtitle is FR`);
    assert.notEqual(copy.callbackExpiredTitle, fr.callbackExpiredTitle, `${code} callbackExpiredTitle is FR`);
    assert.notEqual(copy.otpVerifyButton, fr.otpVerifyButton, `${code} otpVerifyButton is FR`);
    assert.notEqual(copy.providerVerificationReassurance, fr.providerVerificationReassurance, `${code} reassurance is FR`);
    assert.notEqual(copy.finalizingTitle, fr.finalizingTitle, `${code} finalizingTitle is FR`);
    assert.notEqual(copy.clientCardDesc, fr.clientCardDesc, `${code} clientCardDesc is FR`);
    assert.notEqual(copy.providerCardDesc, fr.providerCardDesc, `${code} providerCardDesc is FR`);
    assert.equal(copy.clientBenefits.length, 5);
    assert.equal(copy.providerBenefits.length, 5);
  }
});

test('errorNormalizer masks raw SQL/PostgREST errors and logs details only to dev callback', () => {
  const logged: Array<{ rawCode?: string; rawMessage?: string; stateId: string }> = [];
  const rawErrors = [
    { code: 'PGRST204', message: "Could not find the 'assistant_name' column of 'cayo_ai_profiles' in the schema cache" },
    { code: '42703', message: 'column profiles.secret_internal_col does not exist' },
    { code: '42P01', message: 'relation "private_audit_logs" does not exist' },
  ];

  for (const lang of ['fr', 'en', 'ln', 'sw', 'ar', 'zh-Hans']) {
    for (const err of rawErrors) {
      const result = normalizeUserFacingError(err, {
        language: lang,
        onDevLog: (detail) => logged.push(detail),
      });
      const pack = getSystemStateLocalePack(lang);
      assert.equal(result.title, pack.schemaErrorSafeTitle);
      assert.equal(result.message, pack.schemaErrorSafeMessage);
      assert.ok(!result.message.includes('PGRST204'));
      assert.ok(!result.message.includes('assistant_name'));
      assert.ok(!result.message.includes('secret_internal_col'));
      assert.ok(!result.message.includes('private_audit_logs'));
      assert.ok(!result.message.includes('schema cache'));
      assert.ok(!result.title.includes('SQL'));
    }
  }

  assert.equal(logged.length, rawErrors.length * 6);
  assert.equal(logged[0].stateId, 'schema_error_masked');
  assert.equal(logged[0].rawCode, 'PGRST204');
});

test('errorNormalizer localizes auth, RLS, rate limit, payment, upload, timeout and unknown errors', () => {
  const enAuth = normalizeUserFacingError({ code: 'invalid_credentials' }, { language: 'en', onDevLog: () => {} });
  assert.equal(enAuth.stateId, 'invalid_credentials');
  assert.equal(enAuth.isRetryable, false);
  assert.equal(enAuth.title, SYSTEM_STATES_I18N.en.states.invalid_credentials.title);

  const lnRls = normalizeUserFacingError({ code: '42501', message: 'new row violates row-level security policy' }, { language: 'ln', onDevLog: () => {} });
  assert.equal(lnRls.stateId, 'access_denied');
  assert.ok(!lnRls.message.toLowerCase().includes('row-level security'));
  assert.equal(lnRls.title, SYSTEM_STATES_I18N.ln.states.access_denied.title);

  const arRate = normalizeUserFacingError({ status: 429, retryAfterSeconds: 45 }, { language: 'ar', onDevLog: () => {} });
  assert.equal(arRate.stateId, 'rate_limited');
  assert.equal(arRate.retryAfterSeconds, 45);
  assert.ok(arRate.message.includes('45'), `Expected interpolated seconds in AR rate limit message: ${arRate.message}`);

  const swPay = normalizeUserFacingError({ message: 'payment_failed' }, { context: { scope: 'payment' }, language: 'sw', onDevLog: () => {} });
  assert.equal(swPay.stateId, 'payment_failed');
  assert.equal(swPay.isRetryable, false);

  const unknown = normalizeUserFacingError(new Error('Boom stack trace at Object.foo'), { language: 'en', onDevLog: () => {} });
  assert.equal(unknown.stateId, 'unexpected_error');
  assert.ok(!unknown.message.includes('Boom'));
  assert.ok(!unknown.message.includes('stack trace'));
});

test('live language switch, plural helper, notification helpers, and SungaPulseIndicator localization', () => {
  const initial = getActiveSungaLanguage();
  try {
    assert.equal(setActiveSungaLanguage('sw'), 'sw');
    assert.equal(getActiveSungaLanguage(), 'sw');
    assert.equal(hasSungaTranslationKey('common.save', 'sw'), true);

    assert.equal(setActiveSungaLanguage('ar'), 'ar');
    assert.equal(getActiveSungaLanguage(), 'ar');

    assert.equal(
      translateSungaPlural('{count} unread', '{count} unread messages', 1),
      '1 unread',
    );
    assert.equal(
      translateSungaPlural('{count} unread', '{count} unread messages', 5),
      '5 unread messages',
    );

    assert.notEqual(
      getNotificationPreferenceLabels('en').payments.title,
      getNotificationPreferenceLabels('fr').payments.title,
    );
    assert.equal(
      getNotificationCategoryLabel('messages', 'ar'),
      getNotificationCenterCopy('ar').categories.messages,
    );

    assert.equal(getSungaPulseLabel('typing'), 'écrit…');
    assert.equal(getSungaPulseLabel('preparing'), 'prépare une réponse…');
    assert.equal(getSungaPulseLabel('typing', 'ln'), getSungaPulseCopy('ln').typing);
    assert.equal(getSungaPulseLabel('preparing', 'ar'), getSungaPulseCopy('ar').preparing);

    const headerHtml = renderToStaticMarkup(React.createElement(SungaPulseHeaderStatus, { activity: 'typing' }));
    const zoneHtml = renderToStaticMarkup(React.createElement(SungaPulseActivityZone, { activity: 'preparing', participantName: 'Grace' }));
    const listHtml = renderToStaticMarkup(React.createElement(SungaPulseListPreview, { activity: 'typing' }));
    assert.ok(headerHtml.includes('écrit…'));
    assert.ok(zoneHtml.includes('prépare une réponse…'));
    assert.ok(listHtml.includes('écrit…'));

    // Multi-locale SSR sanity through real SungaI18nProvider (ln, ar)
    setActiveSungaLanguage('ar');
    const arHtml = renderToStaticMarkup(
      React.createElement(SungaI18nProvider, null, React.createElement(SungaPulseHeaderStatus, { activity: 'typing' })),
    );
    assert.ok(arHtml.includes(getSungaPulseCopy('ar').typing));
    setActiveSungaLanguage('ln');
    const lnHtml = renderToStaticMarkup(
      React.createElement(
        SungaI18nProvider,
        null,
        React.createElement(SungaPulseActivityZone, { activity: 'preparing', participantName: 'Grace' }),
      ),
    );
    assert.ok(lnHtml.includes(getSungaPulseCopy('ln').preparing));
  } finally {
    setActiveSungaLanguage(initial);
  }
});

test('25 languages: REGISTER_FLOW_ALL_25 covers all 25 official languages without empty values or FR fallback', () => {
  const fr = REGISTER_FLOW_ALL_25.fr;
  for (const code of EXPECTED_25_CODES) {
    const copy = REGISTER_FLOW_ALL_25[code];
    assert.ok(copy, `Missing REGISTER_FLOW_ALL_25 pack for ${code}`);
    assert.ok(copy.stepIndicator(2, 5).includes('2') && copy.stepIndicator(2, 5).includes('5'), `Bad stepIndicator in ${code}`);
    assert.equal(copy.clientBenefits.length, 5, `clientBenefits length mismatch in ${code}`);
    assert.equal(copy.providerBenefits.length, 5, `providerBenefits length mismatch in ${code}`);
    for (const field of [
      'backLabel', 'continueLabel', 'loginPrompt', 'loginAction', 'languageTitle',
      'accountTypeTitle', 'clientCardTitle', 'clientCardDesc', 'providerCardTitle',
      'providerCardDesc', 'clientFormTitle', 'providerFormTitle', 'verifyEmailTitle',
      'callbackLoadingTitle', 'callbackExpiredTitle', 'otpVerifyButton', 'finalizingTitle',
    ] as const) {
      assert.ok(copy[field].trim().length > 0, `Empty ${field} in ${code}`);
    }
    if (code !== 'fr') {
      assert.notEqual(copy.accountTypeTitle, fr.accountTypeTitle, `${code} accountTypeTitle fell back to FR`);
      assert.notEqual(copy.finalizingTitle, fr.finalizingTitle, `${code} finalizingTitle fell back to FR`);
    }
  }
});

test('25 languages: uiChrome25, cayoAi25, cayoAiCenter25, chatSearchProfile25 have full key parity, tokens, and zero SQL leaks', () => {
  const packs: ReadonlyArray<{
    name: string;
    map: Readonly<Record<string, Record<string, string>>>;
    tokens?: Readonly<Record<string, readonly string[]>>;
    distinctKeys: readonly string[];
  }> = [
    {
      name: 'UI_CHROME_I18N',
      map: UI_CHROME_I18N as unknown as Readonly<Record<string, Record<string, string>>>,
      tokens: { resendEmailCooldown: ['{seconds}'] },
      distinctKeys: ['demoProviderBtn', 'offlineCached', 'tryResume'],
    },
    {
      name: 'CAYO_AI_I18N',
      map: CAYO_AI_I18N as unknown as Readonly<Record<string, Record<string, string>>>,
      distinctKeys: ['defaultNewConvsTitle', 'feedbackTitle', 'toneProfessionalFriendly'],
    },
    {
      name: 'CAYO_AI_CENTER_EXTRA',
      map: CAYO_AI_CENTER_EXTRA as unknown as Readonly<Record<string, Record<string, string>>>,
      tokens: {
        allCountTpl: ['{count}'],
        confirmCountTpl: ['{count}'],
        handoffPendingOneTpl: ['{count}'],
        handoffPendingManyTpl: ['{count}'],
        assignToGroupTpl: ['{name}'],
      },
      distinctKeys: ['groupsTitle', 'statsEmptyTitle', 'handoffsTitle'],
    },
    {
      name: 'CHAT_SCREEN_EXTRA',
      map: CHAT_SCREEN_EXTRA as unknown as Readonly<Record<string, Record<string, string>>>,
      tokens: {
        handoffOneTpl: ['{count}'],
        handoffManyTpl: ['{count}'],
        archivedTitleCountTpl: ['{count}'],
        emptySearchTpl: ['{q}'],
        optionsForTpl: ['{name}'],
        replyToTpl: ['{name}'],
        viewPublicProfileTpl: ['{name}'],
        conversationWithTpl: ['{name}'],
      },
      distinctKeys: ['emptyUnreadTitle', 'emptyArchivedTitle', 'noMessagesYet'],
    },
    {
      name: 'SEARCH_SCREEN_EXTRA',
      map: SEARCH_SCREEN_EXTRA as unknown as Readonly<Record<string, Record<string, string>>>,
      tokens: { shownCountTpl: ['{shown}', '{total}'] },
      distinctKeys: ['noResultsTitle', 'directoryTitle', 'loadProvidersError'],
    },
    {
      name: 'PROFILE_SCREEN_EXTRA',
      map: PROFILE_SCREEN_EXTRA as unknown as Readonly<Record<string, Record<string, string>>>,
      tokens: {},
      distinctKeys: ['visitorDesc', 'signOutTitle', 'editProfileTitle'],
    },
  ];

  const sqlLeakRe = /\bpublic\.cayo_ai_|\bPGRST\d{3}\b|\bSELECT\s+\*\s+FROM\b/i;

  for (const spec of packs) {
    const frPack = spec.map.fr;
    const enPack = spec.map.en;
    assert.ok(frPack, `${spec.name}: missing fr`);
    assert.ok(enPack, `${spec.name}: missing en`);
    const frKeys = Object.keys(frPack).sort();

    for (const code of EXPECTED_25_CODES) {
      const pack = spec.map[code];
      assert.ok(pack, `${spec.name}: missing language ${code}`);
      const missing = frKeys.filter((k) => pack[k] === undefined);
      const empty = frKeys.filter((k) => typeof pack[k] !== 'string' || pack[k].trim().length === 0);
      assert.deepEqual(missing, [], `${spec.name}/${code} missing keys: ${missing.join(', ')}`);
      assert.deepEqual(empty, [], `${spec.name}/${code} empty keys: ${empty.join(', ')}`);

      for (const k of frKeys) {
        assert.ok(!sqlLeakRe.test(pack[k]), `${spec.name}/${code}.${k} leaks internal SQL identifier: ${pack[k]}`);
      }

      if (spec.tokens) {
        for (const [k, reqTokens] of Object.entries(spec.tokens)) {
          for (const tok of reqTokens) {
            assert.ok(pack[k].includes(tok), `${spec.name}/${code}.${k} missing token ${tok}: ${pack[k]}`);
          }
        }
      }

      if (code !== 'fr') {
        const allSameFr = spec.distinctKeys.every((k) => pack[k] === frPack[k]);
        assert.equal(allSameFr, false, `${spec.name}/${code} appears to silently fall back to FR`);
      }
      if (code !== 'en') {
        const allSameEn = spec.distinctKeys.every((k) => pack[k] === enPack[k]);
        assert.equal(allSameEn, false, `${spec.name}/${code} appears to silently fall back to EN`);
      }
    }
  }
});

