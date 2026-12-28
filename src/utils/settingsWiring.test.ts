import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPhoneE164,
  formatLanguageSyncFeedback,
  saveAccountPersonalInfoToSupabase,
  SETTINGS_BACKEND_LIMITATIONS,
  SupabaseProfileUpdateClient,
  validatePersonalInfoInput,
} from './settingsWiring';

const VALID_UUID = '11111111-2222-4333-8444-555555555555';

test('buildPhoneE164 formats local digits with country dial code', () => {
  assert.equal(buildPhoneE164('+243', '812 345 678'), '+243812345678');
  assert.equal(buildPhoneE164('243', '999000111'), '+243999000111');
  assert.equal(buildPhoneE164('+243', '   '), null);
});

test('validatePersonalInfoInput rejects short names or missing commune', () => {
  assert.ok(validatePersonalInfoInput({ firstName: 'A', lastName: 'Kamba', commune: 'Gombe' }));
  assert.ok(validatePersonalInfoInput({ firstName: 'Cayo', lastName: 'K', commune: 'Gombe' }));
  assert.ok(validatePersonalInfoInput({ firstName: 'Cayo', lastName: 'Kamba', commune: '' }));
  assert.equal(validatePersonalInfoInput({ firstName: 'Cayo', lastName: 'Kamba', commune: 'Gombe' }), null);
});

test('saveAccountPersonalInfoToSupabase never returns Enregistré unless Supabase confirms row update', async () => {
  const unauth = await saveAccountPersonalInfoToSupabase({
    userId: 'demo-user-id',
    isVisitor: true,
    firstName: 'Cayo',
    lastName: 'Kamba',
    dialCode: '+243',
    phoneDigits: '812345678',
    commune: 'Gombe',
    quartier: 'Centre',
  });
  assert.equal(unauth.syncedToServer, false);
  assert.equal(unauth.reason, 'unauthenticated');
  assert.doesNotMatch(unauth.feedbackMessage, /^Enregistré$/);

  const errorClient: SupabaseProfileUpdateClient = {
    from: () => ({
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => ({ data: null, error: { message: 'RLS denied' } }),
          }),
        }),
      }),
    }),
  };
  const errOutcome = await saveAccountPersonalInfoToSupabase(
    {
      userId: VALID_UUID,
      isVisitor: false,
      firstName: 'Cayo',
      lastName: 'Kamba',
      dialCode: '+243',
      phoneDigits: '812345678',
      commune: 'Gombe',
      quartier: 'Centre',
    },
    { isConfigured: true, client: errorClient },
  );
  assert.equal(errOutcome.syncedToServer, false);
  assert.equal(errOutcome.reason, 'server_error');
  assert.match(errOutcome.feedbackMessage, /RLS denied/);

  let capturedPayload: Record<string, unknown> = {};
  const okClient: SupabaseProfileUpdateClient = {
    from: () => ({
      update: (values) => {
        capturedPayload = values;
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: VALID_UUID }, error: null }),
            }),
          }),
        };
      },
    }),
  };
  const okOutcome = await saveAccountPersonalInfoToSupabase(
    {
      userId: VALID_UUID,
      isVisitor: false,
      firstName: 'Cayo',
      middleName: 'Katanga',
      lastName: 'Kamba',
      dialCode: '+243',
      phoneDigits: '812 345 678',
      commune: 'Gombe',
      quartier: 'Centre-ville',
      preferredLanguage: 'ln',
    },
    { isConfigured: true, client: okClient },
  );
  assert.equal(okOutcome.syncedToServer, true);
  assert.equal(okOutcome.reason, 'confirmed');
  assert.equal(okOutcome.feedbackMessage, 'Enregistré');
  assert.equal(capturedPayload.first_name, 'Cayo');
  assert.equal(capturedPayload.last_name, 'Kamba');
  assert.equal(capturedPayload.phone_e164, '+243812345678');
  assert.equal(capturedPayload.commune, 'Gombe');
  assert.equal(capturedPayload.neighborhood, 'Centre-ville');
  assert.equal(capturedPayload.preferred_language, 'ln');
});

test('formatLanguageSyncFeedback only shows Enregistré when syncedToServer is true', () => {
  assert.equal(
    formatLanguageSyncFeedback({ savedLocally: true, syncedToServer: true }),
    'Enregistré',
  );
  const localMsg = formatLanguageSyncFeedback({
    savedLocally: true,
    syncedToServer: false,
    error: 'non_authenticated',
  });
  assert.doesNotMatch(localMsg, /^Enregistré$/);
  const errMsg = formatLanguageSyncFeedback({
    savedLocally: true,
    syncedToServer: false,
    error: 'network failure',
  });
  assert.match(errMsg, /échec/i);
});

test('WebSettingsScreen wires all expected rubrics, design tokens, and honest limitations', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebSettingsScreen.tsx'),
    'utf8',
  );
  assert.match(src, /Votre SUNGA, à votre façon\./);
  assert.match(src, /Informations personnelles/);
  assert.match(src, /Paiements/);
  assert.match(src, /Historique utile/);
  assert.match(src, /SUNGA ONE/);
  assert.match(src, /ClientPaymentsSubPage/);
  assert.match(src, /ClientHistorySubPage/);
  assert.match(src, /WebS1CenterScreen/);
  assert.match(src, /AppearanceSettings/);
  assert.match(src, /LanguageSettings/);
  assert.match(src, /CustomerServiceSettings/);
  assert.match(src, /ReportProblemSettings/);
  assert.match(src, /AboutSettings/);
  assert.match(src, /await onBackToLogin\(\)/);
  assert.equal(SETTINGS_BACKEND_LIMITATIONS.themeServerSync, false);
  assert.equal(SETTINGS_BACKEND_LIMITATIONS.notificationsServerSync, false);
  assert.equal(SETTINGS_BACKEND_LIMITATIONS.supportTicketServerSync, false);
  assert.equal(SETTINGS_BACKEND_LIMITATIONS.problemReportServerSync, false);
});
