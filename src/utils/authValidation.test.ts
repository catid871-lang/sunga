import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COUNTRY_CODE,
  findCountryByIso,
} from '../data/countryCodes';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import {
  executeIsolatedLogin,
  executeIsolatedRegister,
  formatPhoneDisplay,
  isLoginFormSubmittable,
  isRegisterFormSubmittable,
  RegisterFormInput,
  sanitizePhoneDigits,
  validateLoginFields,
  validateRegisterFields,
} from './authValidation';

function makeValidRegisterInput(overrides: Partial<RegisterFormInput> = {}): RegisterFormInput {
  return {
    accountType: 'client',
    lastName: 'Kabila',
    middleName: '',
    firstName: 'Grace',
    phone: '812 345 678',
    password: 'Sunga2026!',
    confirmPassword: 'Sunga2026!',
    commune: 'Gombe',
    quartier: 'Socimat',
    ...overrides,
  };
}

test('sanitizePhoneDigits strips spaces and non-numeric characters', () => {
  assert.equal(sanitizePhoneDigits('812 345-678'), '812345678');
  assert.equal(sanitizePhoneDigits('abc'), '');
});

test('formatPhoneDisplay groups DRC phone digits cleanly and caps length', () => {
  assert.equal(formatPhoneDisplay('812345678', 9), '812 345 678');
  assert.equal(formatPhoneDisplay('812345678999', 9), '812 345 678');
  assert.equal(formatPhoneDisplay('81', 9), '81');
});

test('isLoginFormSubmittable disables submit when required fields are empty', () => {
  assert.equal(isLoginFormSubmittable('', ''), false);
  assert.equal(isLoginFormSubmittable('812345678', ''), false);
  assert.equal(isLoginFormSubmittable('', 'secret12'), false);
  assert.equal(isLoginFormSubmittable('   ', '   '), false);
  assert.equal(isLoginFormSubmittable('812 345 678', 'secret12'), true);
});

test('validateLoginFields returns clear French errors for invalid inputs', () => {
  const emptyResult = validateLoginFields('', '', DEFAULT_COUNTRY_CODE);
  assert.equal(emptyResult.isValid, false);
  assert.ok(emptyResult.errors.phone);
  assert.ok(emptyResult.errors.password);

  const shortResult = validateLoginFields('81234', '123', DEFAULT_COUNTRY_CODE);
  assert.equal(shortResult.isValid, false);
  assert.match(shortResult.errors.phone ?? '', /9 chiffres/);
  assert.match(shortResult.errors.password ?? '', /6 caractères/);
});

test('validateLoginFields passes with valid DRC phone and password', () => {
  const result = validateLoginFields('812 345 678', 'Sunga2026', DEFAULT_COUNTRY_CODE);
  assert.equal(result.isValid, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.sanitizedDigits, '812345678');
});

test('executeIsolatedLogin never leaks raw phone or fakes real auth', async () => {
  const outcome = await executeIsolatedLogin({
    phoneInput: '812 345 678',
    passwordInput: 'Sunga2026',
    country: findCountryByIso('CD'),
    delayMs: 0,
  });
  assert.equal(outcome.status, 'demo_only');
  assert.match(outcome.message, /démonstration/i);
  assert.equal(outcome.message.includes('812345678'), false);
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

test('isRegisterFormSubmittable enforces all mandatory fields and allows optional middleName', () => {
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput()), true);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ accountType: null })), false);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ lastName: '' })), false);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ firstName: '' })), false);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ commune: '' })), false);
  assert.equal(isRegisterFormSubmittable(makeValidRegisterInput({ quartier: '' })), false);
});

test('validateRegisterFields detects missing accountType and password mismatch', () => {
  const result = validateRegisterFields(
    makeValidRegisterInput({
      accountType: null,
      confirmPassword: 'DifferentPassword',
      commune: '',
      quartier: '',
    }),
    DEFAULT_COUNTRY_CODE,
  );
  assert.equal(result.isValid, false);
  assert.ok(result.errors.accountType);
  assert.match(result.errors.confirmPassword ?? '', /ne correspondent pas/);
  assert.ok(result.errors.commune);
  assert.ok(result.errors.quartier);
});

test('executeIsolatedRegister validates cleanly and returns honest demo message', async () => {
  const outcome = await executeIsolatedRegister({
    input: makeValidRegisterInput({ accountType: 'provider', middleName: 'Mutombo' }),
    country: DEFAULT_COUNTRY_CODE,
    delayMs: 0,
  });
  assert.equal(outcome.status, 'demo_only');
  assert.match(outcome.message, /Formulaire valide/i);
  assert.match(outcome.message, /démonstration/i);
});
