import test from 'node:test';
import assert from 'node:assert/strict';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import { DEFAULT_DEMO_PROFILE } from '../data/sungaMockData';
import {
  isSupabaseConfigured,
  requestEmailOtp,
  verifyEmailOtp,
} from '../services/supabaseClient';
import {
  canRequestOtpResend,
  canVerifyOtpAttempt,
  createInitialOtpThrottleState,
  formatOtpCountdown,
  formatPhoneDisplay,
  getOtpRemainingSeconds,
  getOtpResendCooldownSeconds,
  isOtpCodeValid,
  isRegisterFormSubmittable,
  isValidEmail,
  maskEmailAddress,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  recordOtpVerificationFailure,
  RegisterFormInput,
  sanitizeOtpDigits,
  sanitizePhoneDigits,
  validateEmailInput,
  validateOtpInput,
  validateRegisterFields,
} from './authValidation';
import { maskPhoneNumber, validateProfileEdit } from './sungaLogic';

function makeValidRegisterInput(
  overrides: Partial<RegisterFormInput> = {},
): RegisterFormInput {
  return {
    accountType: 'client',
    lastName: 'Kabila',
    middleName: '',
    firstName: 'Grace',
    email: 'grace.kabila@sunga.cd',
    commune: 'Gombe',
    quartier: 'Socimat',
    ...overrides,
  };
}

test('validateEmailInput normalizes email and rejects invalid formats', () => {
  const empty = validateEmailInput('   ');
  assert.equal(empty.isValid, false);
  assert.ok(empty.error);

  const bad = validateEmailInput('pas-un-email');
  assert.equal(bad.isValid, false);
  assert.ok(bad.error);

  const good = validateEmailInput('  User.Test@Sunga.CD ');
  assert.equal(good.isValid, true);
  assert.equal(good.normalizedEmail, 'user.test@sunga.cd');
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(maskEmailAddress('cayodlanezo@gmail.com'), 'ca***o@gmail.com');
});

test('6-digit OTP validation accepts strictly 6 numeric digits', () => {
  assert.equal(sanitizeOtpDigits('12a34-5678'), '123456');
  assert.equal(isOtpCodeValid('123456'), true);
  assert.equal(isOtpCodeValid('1234'), false);

  const emptyOtp = validateOtpInput('');
  assert.equal(emptyOtp.isValid, false);

  const shortOtp = validateOtpInput('12345');
  assert.equal(shortOtp.isValid, false);
  assert.match(shortOtp.error ?? '', /6 chiffres/);

  const validOtp = validateOtpInput(' 987 654 ');
  assert.equal(validOtp.isValid, true);
  assert.equal(validOtp.sanitizedCode, '987654');
});

test('OTP throttling enforces expiration, max attempts, and controlled resend cooldown', () => {
  const t0 = 1_700_000_000_000;
  let state = createInitialOtpThrottleState(t0, 0);

  assert.equal(getOtpRemainingSeconds(state, t0), OTP_EXPIRY_SECONDS);
  assert.equal(formatOtpCountdown(125), '2:05');
  assert.equal(getOtpResendCooldownSeconds(state, t0), OTP_RESEND_COOLDOWN_SECONDS);
  assert.equal(canRequestOtpResend(state, t0 + 10_000).allowed, false);
  assert.equal(
    canRequestOtpResend(state, t0 + OTP_RESEND_COOLDOWN_SECONDS * 1000).allowed,
    true,
  );

  // Expiration bloque la vérification
  assert.equal(
    canVerifyOtpAttempt(state, t0 + OTP_EXPIRY_SECONDS * 1000).allowed,
    false,
  );

  // 5 échecs bloquent les tentatives suivantes
  for (let i = 0; i < OTP_MAX_VERIFY_ATTEMPTS; i++) {
    state = recordOtpVerificationFailure(state);
  }
  const locked = canVerifyOtpAttempt(state, t0 + 5_000);
  assert.equal(locked.allowed, false);
  assert.match(locked.reason ?? '', /tentatives/);
});

test('Registration validation requires email and does NOT require phone or password', () => {
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput()), true);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ email: '' })), false);
  assert.equal(
    isRegisterFormSubmittable(makeValidRegisterInput({ accountType: null })),
    false,
  );

  const validRes = validateRegisterFields(
    makeValidRegisterInput({ accountType: 'provider', middleName: 'Mutombo' }),
  );
  assert.equal(validRes.isValid, true);
  assert.deepEqual(validRes.errors, {});
  assert.equal(validRes.normalizedEmail, 'grace.kabila@sunga.cd');

  const invalidRes = validateRegisterFields(
    makeValidRegisterInput({ accountType: null, email: 'invalid', commune: '' }),
  );
  assert.equal(invalidRes.isValid, false);
  assert.ok(invalidRes.errors.accountType);
  assert.ok(invalidRes.errors.email);
  assert.ok(invalidRes.errors.commune);
});

test('Phone helpers remain safe for optional profile phone numbers', () => {
  assert.equal(sanitizePhoneDigits('812 345-678'), '812345678');
  assert.equal(formatPhoneDisplay('812345678', 9), '812 345 678');
  assert.equal(maskPhoneNumber('+243', ''), 'Non renseigné');

  const emailOnlyProfile = {
    ...DEFAULT_DEMO_PROFILE,
    email: 'client@sunga.cd',
    phoneDigits: '',
  };
  assert.equal(validateProfileEdit(emailOnlyProfile).isValid, true);
});

test('Supabase Auth OTP refuses placeholder keys and never simulates custom OTP', async () => {
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_ANON_KEY = 'À_CONFIGURER_AVEC_LA_CLÉ_PUBLIQUE';

  try {
    assert.equal(isSupabaseConfigured(), false);

    const reqOutcome = await requestEmailOtp({
      email: 'test@sunga.cd',
      shouldCreateUser: false,
    });
    assert.equal(reqOutcome.success, false);
    assert.equal(reqOutcome.requiresConfiguration, true);

    const verOutcome = await verifyEmailOtp({
      email: 'test@sunga.cd',
      token: '123456',
    });
    assert.equal(verOutcome.success, false);
    assert.equal(verOutcome.requiresConfiguration, true);
    assert.equal(verOutcome.session, null);
  } finally {
    if (prevKey === undefined) {
      delete process.env.VITE_SUPABASE_ANON_KEY;
    } else {
      process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    }
  }
});

test('KINSHASA_COMMUNES includes all 22 requested Kinshasa communes', () => {
  const expected = [
    'Gombe',
    'Lingwala',
    'Barumbu',
    'Kinshasa',
    'Kasa-Vubu',
    'Kalamu',
    'Ngiri-Ngiri',
    'Bandalungwa',
    'Kintambo',
    'Ngaliema',
    'Mont-Ngafula',
    'Lemba',
    'Matete',
    'Limete',
    'Masina',
    'Ndjili',
    'Kimbanseke',
    'Nsele',
    'Maluku',
    'Kisenso',
    'Makala',
    'Selembao',
  ];
  const names = new Set(KINSHASA_COMMUNES.map((c) => c.name));
  for (const name of expected) {
    assert.ok(names.has(name), `Missing commune: ${name}`);
  }
});
