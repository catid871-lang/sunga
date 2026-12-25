import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSupportedLanguageCode,
  normalizeLanguageCode,
  SUNGA_LANGUAGES,
} from '../i18n/languages';
import { SUNGA_TRANSLATION_RESOURCES } from '../i18n';
import {
  formatCurrencyCDF,
  formatDateLocale,
  formatNumberLocale,
} from '../i18n/formatters';
import {
  formatHumanSuspensionDuration,
  getGuardCopy,
} from '../chat/sungaGuardCopy';
import { getSpaceUiLabels } from '../spaces/shared/spaceI18n';
import {
  loadSavedLanguage,
  loadSavedLanguageRaw,
  saveLanguage,
} from './settingsPreferences';

function flattenLeaves(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof obj !== 'object' || obj === null) return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[key] = v;
    } else {
      Object.assign(out, flattenLeaves(v, key));
    }
  }
  return out;
}

test('Audit 25 langues : exactitude de la liste, métadonnées RDC et RTL', () => {
  assert.equal(SUNGA_LANGUAGES.length, 25, 'SUNGA doit exposer exactement 25 langues.');

  const codes = SUNGA_LANGUAGES.map((l) => l.code);
  const expected = [
    'fr', 'ln', 'kg', 'sw', 'lua',
    'en', 'es', 'de', 'pt', 'it', 'nl',
    'zh-Hans', 'ja', 'ko', 'hi', 'bn',
    'ur', 'ar', 'tr', 'ru', 'id', 'fil', 'ro', 'pl', 'el',
  ];
  assert.deepEqual(new Set(codes), new Set(expected));

  const congolese = SUNGA_LANGUAGES.filter((l) => l.isCongolese).map((l) => l.code);
  assert.deepEqual(new Set(congolese), new Set(['fr', 'ln', 'kg', 'sw', 'lua']));

  const rtl = SUNGA_LANGUAGES.filter((l) => l.isRTL).map((l) => l.code);
  assert.deepEqual(new Set(rtl), new Set(['ar', 'ur']));
});

test('Audit 25 langues : parité 100 % des clés et aucune valeur vide', () => {
  const frFlat = flattenLeaves(SUNGA_TRANSLATION_RESOURCES.fr);
  const frKeys = Object.keys(frFlat).sort();
  assert.ok(frKeys.length >= 250, `Attendu >= 250 clés, reçu ${frKeys.length}`);

  const stats: string[] = [];
  for (const meta of SUNGA_LANGUAGES) {
    const pack = SUNGA_TRANSLATION_RESOURCES[meta.code];
    assert.ok(pack, `Pack manquant pour ${meta.code}`);
    const flat = flattenLeaves(pack);
    const keys = Object.keys(flat).sort();
    const missing = frKeys.filter((k) => !(k in flat));
    const extra = keys.filter((k) => !(k in frFlat));
    const empty = keys.filter((k) => flat[k].trim().length === 0);

    assert.deepEqual(missing, [], `Clés manquantes pour ${meta.code}: ${missing.join(', ')}`);
    assert.deepEqual(extra, [], `Clés supplémentaires pour ${meta.code}: ${extra.join(', ')}`);
    assert.deepEqual(empty, [], `Valeurs vides pour ${meta.code}: ${empty.join(', ')}`);

    stats.push(`${meta.code}:${keys.length}/0`);
  }
  console.log(`[I18N_KEY_STATS] total=${frKeys.length} :: ${stats.join(' ')}`);
});

test('Audit 25 langues : absence de repli silencieux vers l’anglais ou le français', () => {
  const frFlat = flattenLeaves(SUNGA_TRANSLATION_RESOURCES.fr);
  const enFlat = flattenLeaves(SUNGA_TRANSLATION_RESOURCES.en);

  for (const meta of SUNGA_LANGUAGES) {
    if (meta.code === 'fr' || meta.code === 'en') continue;
    const flat = flattenLeaves(SUNGA_TRANSLATION_RESOURCES[meta.code]);
    const keys = Object.keys(flat);
    const identicalToEn = keys.filter((k) => flat[k] === enFlat[k]);
    const identicalToFr = keys.filter((k) => flat[k] === frFlat[k]);

    // Quelques noms de marque / sigles / emprunts internationaux légitimes peuvent coïncider (SUNGA ONE, S1, FAQ, Email, Chat, Bug, etc.)
    assert.ok(
      identicalToEn.length / keys.length < 0.15,
      `Trop de chaînes identiques à l'anglais pour ${meta.code}: ${identicalToEn.length}/${keys.length}`,
    );
    assert.ok(
      identicalToFr.length / keys.length < 0.15,
      `Trop de chaînes identiques au français pour ${meta.code}: ${identicalToFr.length}/${keys.length}`,
    );
  }
});

test('Audit 25 langues : normalisation des codes navigateur', () => {
  assert.equal(normalizeLanguageCode('zh-CN'), 'zh-Hans');
  assert.equal(normalizeLanguageCode('zh-SG'), 'zh-Hans');
  assert.equal(normalizeLanguageCode('tl'), 'fil');
  assert.equal(normalizeLanguageCode('ar-SA'), 'ar');
  assert.equal(normalizeLanguageCode('ur-PK'), 'ur');
  assert.equal(normalizeLanguageCode('fr-CD'), 'fr');
  assert.equal(isSupportedLanguageCode('ar'), true);
  assert.equal(isSupportedLanguageCode('zh-Hans'), true);
  assert.equal(isSupportedLanguageCode('xx-NOPE'), false);
});

test('Audit 25 langues : formatage dates, nombres et devises sans erreur', () => {
  const sampleDate = new Date('2026-12-25T14:30:00Z');
  for (const meta of SUNGA_LANGUAGES) {
    assert.ok(formatDateLocale(sampleDate, meta.code).length > 0);
    assert.ok(formatNumberLocale(125000, meta.code).length > 0);
    assert.ok(formatCurrencyCDF(45000, meta.code).length > 0);
  }
});

test('Audit 25 langues : messages SUNGA GUARD sans fuite technique dans les 25 langues', () => {
  const forbidden = [
    /external_contact_sharing_not_allowed/i,
    /blocked_by_guard/i,
    /rule_codes/i,
    /violations_30d/i,
    /\bGUARD\b/,
    /infraction/i,
    /strike/i,
  ];
  for (const meta of SUNGA_LANGUAGES) {
    const copy = getGuardCopy(meta.code);
    const space = getSpaceUiLabels(meta.code);
    assert.ok(space.roleLoadingTitle.length > 0);
    const allTexts = Object.values(copy).join(' | ');
    for (const pat of forbidden) {
      assert.ok(
        !pat.test(allTexts),
        `Terme technique interdit (${pat}) trouvé dans GUARD copy pour ${meta.code}`,
      );
    }
    const dur = formatHumanSuspensionDuration(
      new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
      meta.code,
      Date.now(),
    );
    assert.ok(dur && dur.length > 0, `Durée vide pour ${meta.code}`);
  }
});

test('Audit 25 langues : persistance locale saveLanguage / loadSavedLanguageRaw', async () => {
  await saveLanguage('ar');
  assert.equal(await loadSavedLanguageRaw(), 'ar');
  assert.equal(await loadSavedLanguage(), 'ar');
  await saveLanguage('fr');
  assert.equal(await loadSavedLanguageRaw(), 'fr');
});
