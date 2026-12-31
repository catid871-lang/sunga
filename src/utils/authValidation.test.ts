import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, User } from '@supabase/supabase-js';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import { DEFAULT_DEMO_PROFILE } from '../data/sungaMockData';
import {
  confirmEmailFromCallback,
  getAuthCallbackRedirectUrl,
  isSupabaseConfigured,
  resendSignupConfirmationEmail,
  resetAuthCallbackDeduplicationForTests,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  SUPABASE_AUTH_FLOW_TYPE,
  SupabaseAuthAdapter,
} from '../services/supabaseClient';
import {
  formatPhoneDisplay,
  isRegisterFormSubmittable,
  isValidEmail,
  maskEmailAddress,
  parseAuthCallbackParams,
  PASSWORD_MIN_LENGTH,
  RegisterFormInput,
  sanitizePhoneDigits,
  validateEmailInput,
  validatePasswordConfirmation,
  validatePasswordInput,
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

function makeFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-2222-3333-4444-555555555555',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { account_type: 'client', preferred_language: 'fr' },
    aud: 'authenticated',
    created_at: '2026-12-13T00:00:00Z',
    email: 'user@sunga.cd',
    email_confirmed_at: '2026-12-13T00:05:00Z',
    identities: [{ id: 'id-1', user_id: '11111111-2222-3333-4444-555555555555', identity_data: {}, provider: 'email', last_sign_in_at: '', created_at: '', updated_at: '' }],
    ...overrides,
  } as User;
}

function makeFakeSession(user: User): Session {
  return {
    access_token: 'fake-jwt-access-token',
    refresh_token: 'fake-jwt-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  } as Session;
}

function createAuthAdapterMock(
  overrides: Partial<SupabaseAuthAdapter> = {},
): SupabaseAuthAdapter {
  const confirmedUser = makeFakeUser();
  const confirmedSession = makeFakeSession(confirmedUser);

  return {
    signUp: async () => ({
      data: {
        user: makeFakeUser({ email_confirmed_at: undefined }),
        session: null,
      },
      error: null,
    }),
    signInWithPassword: async () => ({
      data: { user: confirmedUser, session: confirmedSession },
      error: null,
    }),
    resend: async () => ({ error: null }),
    exchangeCodeForSession: async () => ({
      data: { user: confirmedUser, session: confirmedSession },
      error: null,
    }),
    verifyOtp: async () => ({
      data: { user: confirmedUser, session: confirmedSession },
      error: null,
    }),
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: null }, error: null }),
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

test('Password & confirmation validation enforce minimum length and match', () => {
  assert.equal(validatePasswordInput('').isValid, false);
  assert.equal(validatePasswordInput('1234567').isValid, false);
  assert.equal(validatePasswordInput('Sunga2026!').isValid, true);
  assert.equal(PASSWORD_MIN_LENGTH, 8);

  assert.equal(validatePasswordConfirmation('Sunga2026!', '').isValid, false);
  assert.equal(
    validatePasswordConfirmation('Sunga2026!', 'Different1!').isValid,
    false,
  );
  assert.equal(
    validatePasswordConfirmation('Sunga2026!', 'Sunga2026!').isValid,
    true,
  );
});

test('parseAuthCallbackParams extracts PKCE code, token_hash, and error params cleanly', () => {
  const pkce = parseAuthCallbackParams('?code=abc-123-pkce');
  assert.equal(pkce.code, 'abc-123-pkce');
  assert.equal(pkce.hasAnyAuthParams, true);

  const tokenHash = parseAuthCallbackParams('?token_hash=th_xyz&type=signup');
  assert.equal(tokenHash.tokenHash, 'th_xyz');
  assert.equal(tokenHash.type, 'signup');
  assert.equal(tokenHash.hasAnyAuthParams, true);

  const errParams = parseAuthCallbackParams(
    '?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
  );
  assert.equal(errParams.error, 'access_denied');
  assert.equal(errParams.errorCode, 'otp_expired');
  assert.equal(errParams.hasAnyAuthParams, true);

  const empty = parseAuthCallbackParams('', '');
  assert.equal(empty.hasAnyAuthParams, false);
});

test('Scenario 1 & 2: New Client and Provider signUp send emailRedirectTo=/auth/callback and require confirmation', async () => {
  const calls: Array<{ email: string; redirectTo?: string; role?: string }> = [];
  const adapter = createAuthAdapterMock({
    signUp: async ({ email, options }) => {
      calls.push({
        email,
        redirectTo: options?.emailRedirectTo,
        role: options?.data?.account_type,
      });
      return {
        data: {
          user: makeFakeUser({
            email,
            email_confirmed_at: undefined,
            user_metadata: options?.data ?? {},
          }),
          session: null,
        },
        error: null,
      };
    },
  });

  const clientRes = await signUpWithEmailPassword(
    {
      email: 'Grace.Kabila@Sunga.cd',
      password: 'Password123!',
      metadata: { account_type: 'client', preferred_language: 'fr' },
      emailRedirectTo: getAuthCallbackRedirectUrl('https://sunga.app'),
    },
    adapter,
  );
  assert.equal(clientRes.success, true);
  assert.equal(clientRes.requiresEmailConfirmation, true);
  assert.equal(clientRes.session, null);

  const providerRes = await signUpWithEmailPassword(
    {
      email: 'Patrick.Nzuzi@Sunga.cd',
      password: 'Password123!',
      metadata: { account_type: 'provider', preferred_language: 'ln' },
      emailRedirectTo: getAuthCallbackRedirectUrl('https://sunga.app'),
    },
    adapter,
  );
  assert.equal(providerRes.success, true);
  assert.equal(providerRes.requiresEmailConfirmation, true);
  assert.equal(providerRes.session, null);

  assert.deepEqual(calls, [
    {
      email: 'grace.kabila@sunga.cd',
      redirectTo: 'https://sunga.app/auth/callback',
      role: 'client',
    },
    {
      email: 'patrick.nzuzi@sunga.cd',
      redirectTo: 'https://sunga.app/auth/callback',
      role: 'provider',
    },
  ]);
});

test('Scenario 3: PKCE /auth/callback calls exchangeCodeForSession strictly ONCE and checks code_verifier', async () => {
  resetAuthCallbackDeduplicationForTests();
  assert.equal(SUPABASE_AUTH_FLOW_TYPE, 'pkce');

  const pkceUser = makeFakeUser({
    email: 'client@sunga.cd',
    user_metadata: { account_type: 'client' },
  });
  let exchangeCallCount = 0;
  const pkceAdapter = createAuthAdapterMock({
    exchangeCodeForSession: async (code) => {
      exchangeCallCount += 1;
      assert.equal(code, 'pkce-code-999');
      return {
        data: { user: pkceUser, session: makeFakeSession(pkceUser) },
        error: null,
      };
    },
  });

  // Deux appels simultanés pour le même code ne doivent déclencher QU'UN seul échange PKCE
  const [res1, res2] = await Promise.all([
    confirmEmailFromCallback(
      { search: '?code=pkce-code-999&sb_flow_id=flow12345678', hasCodeVerifier: () => true },
      pkceAdapter,
    ),
    confirmEmailFromCallback(
      { search: '?code=pkce-code-999&sb_flow_id=flow12345678', hasCodeVerifier: () => true },
      pkceAdapter,
    ),
  ]);
  assert.equal(exchangeCallCount, 1);
  assert.equal(res1.success, true);
  assert.equal(res1.status, 'confirmed');
  assert.equal(res2.success, true);
  assert.equal(res1.user?.email, 'client@sunga.cd');
  assert.ok(res1.session);

  // Si le navigateur ne possède pas le code_verifier correspondant, ne pas appeler exchangeCodeForSession
  let missingVerifierCalls = 0;
  const missingAdapter = createAuthAdapterMock({
    exchangeCodeForSession: async () => {
      missingVerifierCalls += 1;
      return { data: { user: null, session: null }, error: null };
    },
  });
  const missingRes = await confirmEmailFromCallback(
    { search: '?code=other-code-111&sb_flow_id=flow99999999', hasCodeVerifier: () => false },
    missingAdapter,
  );
  assert.equal(missingVerifierCalls, 0);
  assert.equal(missingRes.success, false);
  assert.equal(missingRes.errorCode, 'missing_code_verifier');
});

test('Implicit flow mode verifies fragment session without ever calling exchangeCodeForSession', async () => {
  const implicitUser = makeFakeUser({
    email: 'implicit@sunga.cd',
    user_metadata: { account_type: 'provider' },
  });
  let exchangeCalls = 0;
  const implicitAdapter = createAuthAdapterMock({
    exchangeCodeForSession: async () => {
      exchangeCalls += 1;
      throw new Error('exchangeCodeForSession must never be called in implicit mode');
    },
    getSession: async () => ({
      data: { session: makeFakeSession(implicitUser) },
      error: null,
    }),
    getUser: async () => ({
      data: { user: implicitUser },
      error: null,
    }),
  });

  const ok = await confirmEmailFromCallback(
    {
      flowType: 'implicit',
      hash: '#access_token=jwt-token&refresh_token=ref-token&type=signup',
    },
    implicitAdapter,
  );
  assert.equal(exchangeCalls, 0);
  assert.equal(ok.success, true);
  assert.equal(ok.status, 'confirmed');
  assert.equal(ok.user?.email, 'implicit@sunga.cd');

  // Rejeter un code PKCE lorsque le client est en flux Implicit (ne jamais mélanger)
  const mismatch = await confirmEmailFromCallback(
    { flowType: 'implicit', search: '?code=pkce-code-only' },
    implicitAdapter,
  );
  assert.equal(exchangeCalls, 0);
  assert.equal(mismatch.success, false);
  assert.equal(mismatch.status, 'invalid');

  // En mode PKCE, rejeter un fragment implicit seul (ne jamais mélanger)
  const pkceRejectsImplicit = await confirmEmailFromCallback(
    { flowType: 'pkce', hash: '#access_token=jwt-only&type=signup' },
    implicitAdapter,
  );
  assert.equal(pkceRejectsImplicit.success, false);
  assert.equal(pkceRejectsImplicit.status, 'invalid');
});

test('Scenario 6: /auth/callback handles otp_expired, access_denied, flow_state_expired, flow_state_not_found, and unconfirmed sessions', async () => {
  const adapter = createAuthAdapterMock({
    exchangeCodeForSession: async () => ({
      data: { user: null, session: null },
      error: { message: 'Email link is invalid or has expired' },
    }),
  });

  const otpExpired = await confirmEmailFromCallback(
    { hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired' },
    adapter,
  );
  assert.equal(otpExpired.success, false);
  assert.equal(otpExpired.status, 'expired');
  assert.equal(otpExpired.errorCode, 'otp_expired');
  assert.equal(otpExpired.session, null);

  const flowExpired = await confirmEmailFromCallback(
    { search: '?error=access_denied&error_code=flow_state_expired' },
    adapter,
  );
  assert.equal(flowExpired.success, false);
  assert.equal(flowExpired.status, 'expired');
  assert.equal(flowExpired.errorCode, 'flow_state_expired');

  const flowNotFound = await confirmEmailFromCallback(
    { search: '?error=access_denied&error_code=flow_state_not_found' },
    adapter,
  );
  assert.equal(flowNotFound.success, false);
  assert.equal(flowNotFound.status, 'invalid');
  assert.equal(flowNotFound.errorCode, 'flow_state_not_found');

  const accessDenied = await confirmEmailFromCallback(
    { search: '?error=access_denied' },
    adapter,
  );
  assert.equal(accessDenied.success, false);
  assert.equal(accessDenied.status, 'invalid');
  assert.equal(accessDenied.errorCode, 'access_denied');

  const invalidCode = await confirmEmailFromCallback(
    { search: '?code=bad-code', hasCodeVerifier: () => true },
    adapter,
  );
  assert.equal(invalidCode.success, false);
  assert.equal(invalidCode.status, 'expired');

  // Jamais de confirmation si email_confirmed_at est absent sur la session renvoyée
  const unconfirmedUser = makeFakeUser({ email_confirmed_at: undefined });
  const unconfirmedAdapter = createAuthAdapterMock({
    exchangeCodeForSession: async () => ({
      data: { user: unconfirmedUser, session: makeFakeSession(unconfirmedUser) },
      error: null,
    }),
  });
  const blockedUnconfirmed = await confirmEmailFromCallback(
    { search: '?code=unconfirmed-code', hasCodeVerifier: () => true },
    unconfirmedAdapter,
  );
  assert.equal(blockedUnconfirmed.success, false);
  assert.equal(blockedUnconfirmed.session, null);

  // Ouverture directe de /auth/callback sans jeton ni session confirmée -> jamais validé
  const bareCallback = await confirmEmailFromCallback({ search: '', hash: '' }, adapter);
  assert.equal(bareCallback.success, false);
  assert.equal(bareCallback.status, 'invalid');
  assert.equal(bareCallback.session, null);
});

test('Scenario 7: Resending confirmation email link uses Supabase auth.resend(type: signup)', async () => {
  let captured: { email: string; type: string; redirectTo?: string } | null = null;
  const adapter = createAuthAdapterMock({
    resend: async (params) => {
      captured = {
        email: params.email,
        type: params.type,
        redirectTo: params.options?.emailRedirectTo,
      };
      return { error: null };
    },
  });

  const res = await resendSignupConfirmationEmail(
    {
      email: '  Grace.Kabila@Sunga.cd ',
      emailRedirectTo: 'https://sunga.app/auth/callback',
    },
    adapter,
  );
  assert.equal(res.success, true);
  assert.deepEqual(captured, {
    email: 'grace.kabila@sunga.cd',
    type: 'signup',
    redirectTo: 'https://sunga.app/auth/callback',
  });
});

test('Scenario 8 & 9: Confirmed signIn succeeds while unconfirmed account is strictly blocked', async () => {
  const confirmedUser = makeFakeUser({
    email: 'verified@sunga.cd',
    email_confirmed_at: '2026-12-13T00:05:00Z',
  });
  const okAdapter = createAuthAdapterMock({
    signInWithPassword: async () => ({
      data: { user: confirmedUser, session: makeFakeSession(confirmedUser) },
      error: null,
    }),
  });

  const okRes = await signInWithEmailPassword(
    { email: 'verified@sunga.cd', password: 'Password123!' },
    okAdapter,
  );
  assert.equal(okRes.success, true);
  assert.ok(okRes.session);
  assert.equal(okRes.user?.email, 'verified@sunga.cd');

  // Cas 9A: erreur Supabase Auth "Email not confirmed"
  const unconfirmedErrAdapter = createAuthAdapterMock({
    signInWithPassword: async () => ({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed' },
    }),
  });
  const blockedA = await signInWithEmailPassword(
    { email: 'pending@sunga.cd', password: 'Password123!' },
    unconfirmedErrAdapter,
  );
  assert.equal(blockedA.success, false);
  assert.equal(blockedA.emailNotConfirmed, true);
  assert.equal(blockedA.session, null);

  // Cas 9B: garde supplémentaire si email_confirmed_at est absent
  const unconfirmedNullUser = makeFakeUser({
    email: 'pending2@sunga.cd',
    email_confirmed_at: undefined,
  });
  const unconfirmedNullAdapter = createAuthAdapterMock({
    signInWithPassword: async () => ({
      data: {
        user: unconfirmedNullUser,
        session: makeFakeSession(unconfirmedNullUser),
      },
      error: null,
    }),
  });
  const blockedB = await signInWithEmailPassword(
    { email: 'pending2@sunga.cd', password: 'Password123!' },
    unconfirmedNullAdapter,
  );
  assert.equal(blockedB.success, false);
  assert.equal(blockedB.emailNotConfirmed, true);
  assert.equal(blockedB.session, null);
});

test('Registration validation requires email and does NOT require phone number', () => {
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
});

test('Phone helpers remain safe for optional profile phone numbers', () => {
  assert.equal(sanitizePhoneDigits('812 345-678'), '812345678');
  assert.equal(formatPhoneDisplay('812345678', 9), '812 345 678');
  assert.equal(maskPhoneNumber('+243', ''), 'Non renseigné');

  const emailOnlyProfile = {
    ...DEFAULT_DEMO_PROFILE,
    firstName: 'Jean',
    lastName: 'Kabila',
    commune: 'Gombe',
    quartier: 'Socimat',
    email: 'client@sunga.cd',
    phoneDigits: '',
  };
  assert.equal(validateProfileEdit(emailOnlyProfile).isValid, true);
});

test('Supabase Auth refuses placeholder keys and never simulates auth when unconfigured', async () => {
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_ANON_KEY = 'À_CONFIGURER_AVEC_LA_CLÉ_PUBLIQUE';

  try {
    assert.equal(isSupabaseConfigured(), false);

    const signUpOutcome = await signUpWithEmailPassword({
      email: 'test@sunga.cd',
      password: 'Password123!',
    });
    assert.equal(signUpOutcome.success, false);
    assert.equal(signUpOutcome.requiresConfiguration, true);

    const signInOutcome = await signInWithEmailPassword({
      email: 'test@sunga.cd',
      password: 'Password123!',
    });
    assert.equal(signInOutcome.success, false);
    assert.equal(signInOutcome.requiresConfiguration, true);
    assert.equal(signInOutcome.session, null);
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
