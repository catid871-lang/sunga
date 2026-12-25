import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getLanguageMeta,
  SUNGA_LANGUAGES,
  SUNGA_TRANSLATION_RESOURCES,
} from '../i18n';
import { fr } from '../i18n/locales/fr';
import { AsyncStorage } from './asyncStorage';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadSavedLanguage,
  loadSavedNotificationPreferences,
  loadSavedProblemReports,
  loadSavedSupportTickets,
  loadSavedTheme,
  ProblemReportItem,
  saveLanguage,
  saveNotificationPreferences,
  saveProblemReport,
  saveSupportTicket,
  saveTheme,
  SupportTicketItem,
} from './settingsPreferences';

function collectKeysAndValues(obj: Record<string, unknown>, prefix = ''): [string, string][] {
  const entries: [string, string][] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      entries.push(...collectKeysAndValues(v as Record<string, unknown>, path));
    } else {
      entries.push([path, String(v ?? '')]);
    }
  }
  return entries;
}

test('includes at least the 25 required languages with Congolese and RTL metadata', () => {
  assert.ok(SUNGA_LANGUAGES.length >= 25);

  const expectedCodes = [
    'fr', 'ln', 'kg', 'sw', 'lua',
    'en', 'es', 'de', 'pt', 'it', 'nl',
    'zh-Hans', 'ja', 'ko', 'hi', 'bn',
    'ur', 'ar', 'tr', 'ru', 'id', 'fil',
    'ro', 'pl', 'el',
  ];

  for (const code of expectedCodes) {
    const found = SUNGA_LANGUAGES.find((l) => l.code === code);
    assert.ok(found, `Missing language metadata for ${code}`);
    assert.ok(found.nativeName.trim().length > 0);
    assert.ok(found.frenchName.trim().length > 0);
  }

  const congolese = SUNGA_LANGUAGES.filter((l) => l.isCongolese).map((l) => l.code);
  assert.deepEqual(congolese, ['fr', 'ln', 'kg', 'sw', 'lua']);

  assert.equal(getLanguageMeta('ar').isRTL, true);
  assert.equal(getLanguageMeta('ur').isRTL, true);
  assert.equal(getLanguageMeta('fr').isRTL, false);
});

test('guarantees 100% translation key parity and non-empty strings across all 25 locales', () => {
  const referenceEntries = collectKeysAndValues(
    SUNGA_TRANSLATION_RESOURCES.fr as unknown as Record<string, unknown>,
  );
  const referenceKeys = referenceEntries.map(([k]) => k).sort();

  for (const lang of SUNGA_LANGUAGES) {
    const dict = SUNGA_TRANSLATION_RESOURCES[lang.code];
    assert.ok(dict, `Missing translation dictionary for ${lang.code}`);

    const langEntries = collectKeysAndValues(dict as unknown as Record<string, unknown>);
    const langKeys = langEntries.map(([k]) => k).sort();

    assert.deepEqual(
      langKeys,
      referenceKeys,
      `Locale ${lang.code} keys do not match reference locale fr`,
    );

    for (const [keyPath, value] of langEntries) {
      assert.ok(
        value.trim().length > 0,
        `Empty translation value for ${lang.code}.${keyPath}`,
      );
    }
  }
});

test('persists language, theme, notification preferences, problem reports, and support tickets via AsyncStorage', async () => {
  await AsyncStorage.clear();

  // Default values
  assert.equal(await loadSavedLanguage(), 'fr');
  assert.equal(await loadSavedTheme(), 'system');
  assert.deepEqual(
    await loadSavedNotificationPreferences(),
    DEFAULT_NOTIFICATION_PREFERENCES,
  );

  // Save and reload language
  await saveLanguage('ln');
  assert.equal(await loadSavedLanguage(), 'ln');

  // Save and reload theme
  await saveTheme('dark');
  assert.equal(await loadSavedTheme(), 'dark');

  // Save and reload notifications
  const updatedNotif = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    messageSounds: false,
    s1Deals: false,
  };
  await saveNotificationPreferences(updatedNotif);
  assert.deepEqual(await loadSavedNotificationPreferences(), updatedNotif);

  // Save and reload problem report
  const report: ProblemReportItem = {
    id: 'rep-test-1',
    category: 'bug_technique',
    categoryLabel: 'Bug technique ou affichage',
    title: 'Erreur affichage profil',
    description: 'Description détaillée pour test local AsyncStorage.',
    createdAt: '13 déc. 2026',
    status: 'local_recorded',
  };
  await saveProblemReport(report);
  const reports = await loadSavedProblemReports();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].id, 'rep-test-1');

  // Save and reload support ticket
  const ticket: SupportTicketItem = {
    id: 'tk-test-1',
    subject: 'Question S1',
    description: 'Comment renouveler ma mise en avant ?',
    category: 'Général',
    createdAt: '13 déc. 2026',
    status: 'local_recorded',
  };
  await saveSupportTicket(ticket);
  const tickets = await loadSavedSupportTickets();
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].id, 'tk-test-1');
});
