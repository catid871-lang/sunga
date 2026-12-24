import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIRMED_PROVIDER_SERVICES_COLUMNS,
  formatProviderServicePrice,
  PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS,
} from '../services/providerService';
import {
  CONFIRMED_S1_ABSENCE_SETTINGS_COLUMNS,
  mapS1AbsenceSettingsRow,
  S1_ABSENCE_SETTINGS_SELECT_COLUMNS,
  S1AbsenceUpsertClient,
  saveAbsenceSettingsWithClient,
} from '../services/sungaOneService';
import {
  createProviderServiceItemWithClient,
  fetchProviderWorkspaceDataWithClient,
  setProviderServiceActiveWithClient,
  updateProviderServiceItemWithClient,
} from '../spaces/provider/ProviderServices';

const CONFIRMED_SVC_SET = new Set<string>(CONFIRMED_PROVIDER_SERVICES_COLUMNS);
const CONFIRMED_ABS_SET = new Set<string>(CONFIRMED_S1_ABSENCE_SETTINGS_COLUMNS);

function parseColList(cols: string): string[] {
  return cols
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

test('Phase 2.5 — formatProviderServicePrice gère prix fixe, fourchette, bornes simples, devise et prix non renseigné', () => {
  const fixedCdf = formatProviderServicePrice(30000, 30000, 'CDF');
  assert.match(fixedCdf, /30[\s\u00a0\u202f]000 CDF/);
  assert.equal(fixedCdf.includes('–'), false);

  const fixedUsd = formatProviderServicePrice('45', '45.00', 'usd');
  assert.equal(fixedUsd, '45 USD');

  const rangeCdf = formatProviderServicePrice(25000, 50000, 'CDF');
  assert.match(rangeCdf, /25[\s\u00a0\u202f]000 – 50[\s\u00a0\u202f]000 CDF/);

  const rangeReversed = formatProviderServicePrice(60000, 20000, 'CDF');
  assert.match(rangeReversed, /20[\s\u00a0\u202f]000 – 60[\s\u00a0\u202f]000 CDF/);

  const fromOnly = formatProviderServicePrice(15000, null, 'CDF');
  assert.match(fromOnly, /^À partir de 15[\s\u00a0\u202f]000 CDF$/);

  const toOnly = formatProviderServicePrice(null, 80000, 'CDF');
  assert.match(toOnly, /^Jusqu’à 80[\s\u00a0\u202f]000 CDF$/);

  assert.equal(formatProviderServicePrice(null, null, 'CDF'), 'Prix non renseigné');
  assert.equal(formatProviderServicePrice('', undefined, 'USD'), 'Prix non renseigné');
});

test('Phase 2.5 — Les constantes SELECT respectent strictement le schéma Supabase distant', () => {
  const svcCols = parseColList(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS);
  assert.equal(svcCols.includes('price_label'), false);
  assert.equal(svcCols.includes('min_price'), false);
  assert.equal(svcCols.includes('max_price'), false);
  for (const col of svcCols) {
    assert.equal(CONFIRMED_SVC_SET.has(col), true, `Colonne provider_services invalide : ${col}`);
  }

  const absCols = parseColList(S1_ABSENCE_SETTINGS_SELECT_COLUMNS);
  assert.equal(absCols.includes('is_active'), false);
  assert.equal(absCols.includes('available_from'), false);
  assert.equal(absCols.includes('available_until'), false);
  for (const col of absCols) {
    assert.equal(CONFIRMED_ABS_SET.has(col), true, `Colonne s1_absence_settings invalide : ${col}`);
  }
});

test('Phase 2.5 — fetchProviderWorkspaceDataWithClient affiche services (fixe, fourchette, sans prix) et absence (enabled, schedule_start/end)', async () => {
  const selectedByTable: Record<string, string> = {};

  const mockClient = {
    from: (table: string) => ({
      select: (cols: string) => {
        selectedByTable[table] = cols;
        return {
          eq: (_col: string, _val: string) => ({
            order: async () => {
              if (table === 'provider_services') {
                return {
                  error: null,
                  data: [
                    {
                      id: 'svc-fixed',
                      provider_id: 'prov-1',
                      category_id: 'cat-1',
                      title: 'Diagnostic électrique',
                      description: 'Contrôle complet',
                      price_from: 30000,
                      price_to: 30000,
                      currency: 'CDF',
                      is_active: true,
                      created_at: '2026-12-20T10:00:00Z',
                    },
                    {
                      id: 'svc-range',
                      provider_id: 'prov-1',
                      category_id: 'cat-1',
                      title: 'Installation solaire',
                      description: 'Panneaux et onduleur',
                      price_from: 100,
                      price_to: 250,
                      currency: 'USD',
                      is_active: false,
                      created_at: '2026-12-19T10:00:00Z',
                    },
                    {
                      id: 'svc-none',
                      provider_id: 'prov-1',
                      category_id: 'cat-1',
                      title: 'Travaux sur mesure',
                      description: null,
                      price_from: null,
                      price_to: null,
                      currency: 'CDF',
                      is_active: true,
                      created_at: '2026-12-18T10:00:00Z',
                    },
                  ],
                };
              }
              return {
                error: null,
                data: [{ id: 'area-1', commune: 'Gombe' }],
              };
            },
            maybeSingle: async () => ({
              error: null,
              data: {
                user_id: 'prov-1',
                enabled: true,
                // Champ obsolète simulé : doit être ignoré au profit de `enabled`
                is_active: false,
                message: 'En déplacement à Lubumbashi',
                schedule_start: '2026-12-25 08:00',
                schedule_end: '2026-12-30 18:00',
                updated_at: '2026-12-24T08:00:00Z',
              },
            }),
          }),
        };
      },
    }),
  };

  const data = await fetchProviderWorkspaceDataWithClient({
    client: mockClient,
    role: 'provider',
    userId: 'prov-1',
    categories: [{ id: 'cat-1', name: 'Électricité', slug: 'electricite', isActive: true }],
  });

  assert.equal(selectedByTable.provider_services, PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS);
  assert.equal(selectedByTable.s1_absence_settings, S1_ABSENCE_SETTINGS_SELECT_COLUMNS);
  assert.equal(data.warnings.length, 0);
  assert.equal(data.services.length, 3);

  assert.match(data.services[0].priceLabel, /30[\s\u00a0\u202f]000 CDF/);
  assert.equal(data.services[0].isActive, true);
  assert.equal(data.services[1].priceLabel, '100 – 250 USD');
  assert.equal(data.services[1].isActive, false);
  assert.equal(data.services[2].priceLabel, 'Prix non renseigné');

  assert.equal(data.absenceSettings.enabled, true);
  assert.equal(data.absenceSettings.message, 'En déplacement à Lubumbashi');
  assert.equal(data.absenceSettings.scheduleStart, '2026-12-25 08:00');
  assert.equal(data.absenceSettings.scheduleEnd, '2026-12-30 18:00');
  assert.equal(data.absenceSettings.availableFrom, '2026-12-25 08:00');
  assert.equal(data.absenceSettings.availableUntil, '2026-12-30 18:00');

  // Vérification directe du mapper sur un enregistrement désactivé
  const disabled = mapS1AbsenceSettingsRow({
    user_id: 'prov-1',
    enabled: false,
    is_active: true,
    message: '',
    schedule_start: null,
    schedule_end: null,
    updated_at: '2026-12-24T09:00:00Z',
  });
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.scheduleStart, null);
  assert.equal(disabled.scheduleEnd, null);
});

test('Phase 2.5 — Création, modification et activation/désactivation d un service utilisent strictement les colonnes confirmées', async () => {
  const insertedPayloads: Record<string, unknown>[] = [];
  const updatedPayloads: Record<string, unknown>[] = [];
  const selectColsSeen: string[] = [];

  const dbRow: Record<string, unknown> = {
    id: 'svc-new-1',
    provider_id: 'prov-1',
    category_id: 'cat-1',
    title: 'Réparation tableau',
    description: 'Remplacement disjoncteurs',
    price_from: 40000,
    price_to: 80000,
    currency: 'CDF',
    is_active: true,
    created_at: '2026-12-24T10:00:00Z',
  };

  const mockClient = {
    from: (table: string) => {
      assert.equal(table, 'provider_services');
      return {
        insert: (payload: Record<string, unknown>) => {
          insertedPayloads.push(payload);
          Object.assign(dbRow, payload);
          return {
            select: (cols: string) => {
              selectColsSeen.push(cols);
              return { single: async () => ({ data: { ...dbRow }, error: null }) };
            },
          };
        },
        update: (payload: Record<string, unknown>) => {
          updatedPayloads.push(payload);
          Object.assign(dbRow, payload);
          return {
            eq: () => ({
              eq: () => ({
                select: (cols: string) => {
                  selectColsSeen.push(cols);
                  return { single: async () => ({ data: { ...dbRow }, error: null }) };
                },
              }),
            }),
          };
        },
      };
    },
  };

  // Validation bornes inversées
  const invalidRes = await createProviderServiceItemWithClient({
    client: mockClient,
    role: 'provider',
    providerId: 'prov-1',
    categoryId: 'cat-1',
    categoryName: 'Électricité',
    title: 'Tableau électrique',
    description: '',
    priceFrom: 90000,
    priceTo: 20000,
    currency: 'CDF',
  });
  assert.equal(invalidRes.success, false);
  assert.equal(insertedPayloads.length, 0);

  // Refus pour compte client
  const forbiddenRes = await createProviderServiceItemWithClient({
    client: mockClient,
    role: 'client',
    providerId: 'client-1',
    categoryId: 'cat-1',
    categoryName: 'Électricité',
    title: 'Test',
    description: '',
    priceFrom: 10000,
    priceTo: 10000,
    currency: 'CDF',
  });
  assert.equal(forbiddenRes.success, false);

  // Création
  const createRes = await createProviderServiceItemWithClient({
    client: mockClient,
    role: 'provider',
    providerId: 'prov-1',
    categoryId: 'cat-1',
    categoryName: 'Électricité',
    title: 'Réparation tableau',
    description: 'Remplacement disjoncteurs',
    priceFrom: 40000,
    priceTo: 80000,
    currency: 'CDF',
    isActive: true,
  });
  assert.equal(createRes.success, true);
  assert.equal('price_label' in insertedPayloads[0], false);
  for (const key of Object.keys(insertedPayloads[0])) {
    assert.equal(CONFIRMED_SVC_SET.has(key), true, `INSERT provider_services colonne invalide : ${key}`);
  }
  assert.match(createRes.service?.priceLabel ?? '', /40[\s\u00a0\u202f]000 – 80[\s\u00a0\u202f]000 CDF/);

  // Modification en prix fixe USD
  const updateRes = await updateProviderServiceItemWithClient({
    client: mockClient,
    role: 'provider',
    providerId: 'prov-1',
    serviceId: 'svc-new-1',
    categoryId: 'cat-1',
    categoryName: 'Électricité',
    title: 'Réparation tableau complète',
    description: 'Garantie 3 mois',
    priceFrom: 50,
    priceTo: 50,
    currency: 'USD',
    isActive: true,
  });
  assert.equal(updateRes.success, true);
  assert.equal('price_label' in updatedPayloads[0], false);
  for (const key of Object.keys(updatedPayloads[0])) {
    assert.equal(CONFIRMED_SVC_SET.has(key), true, `UPDATE provider_services colonne invalide : ${key}`);
  }
  assert.equal(updateRes.service?.priceLabel, '50 USD');

  // Désactivation puis réactivation catalogue (is_active)
  const deactivateRes = await setProviderServiceActiveWithClient({
    client: mockClient,
    role: 'provider',
    providerId: 'prov-1',
    serviceId: 'svc-new-1',
    categoryName: 'Électricité',
    isActive: false,
  });
  assert.equal(deactivateRes.success, true);
  assert.deepEqual(updatedPayloads[1], { is_active: false });
  assert.equal(deactivateRes.service?.isActive, false);

  const reactivateRes = await setProviderServiceActiveWithClient({
    client: mockClient,
    role: 'provider',
    providerId: 'prov-1',
    serviceId: 'svc-new-1',
    categoryName: 'Électricité',
    isActive: true,
  });
  assert.equal(reactivateRes.success, true);
  assert.deepEqual(updatedPayloads[2], { is_active: true });
  assert.equal(reactivateRes.service?.isActive, true);

  for (const cols of selectColsSeen) {
    assert.equal(cols, PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS);
  }
});

test('Phase 2.5 — Activation et désactivation du mode absence avec horaires (schedule_start / schedule_end)', async () => {
  const payloads: Record<string, unknown>[] = [];
  const client: S1AbsenceUpsertClient = {
    from: (table) => {
      assert.equal(table, 's1_absence_settings');
      return {
        upsert: (values) => {
          payloads.push(values);
          return {
            select: (cols) => {
              assert.equal(cols, S1_ABSENCE_SETTINGS_SELECT_COLUMNS);
              return {
                single: async () => ({
                  error: null,
                  data: { ...values },
                }),
              };
            },
          };
        },
      };
    },
  };

  const onRes = await saveAbsenceSettingsWithClient(client, 'prov-1', {
    enabled: true,
    message: 'Absent ce week-end',
    scheduleStart: '2026-12-26 08:00',
    scheduleEnd: '2026-12-28 18:00',
  });
  assert.equal(onRes.success, true);
  assert.equal(onRes.settings?.enabled, true);
  assert.equal(onRes.settings?.scheduleStart, '2026-12-26 08:00');
  assert.equal(onRes.settings?.scheduleEnd, '2026-12-28 18:00');
  for (const key of Object.keys(payloads[0])) {
    assert.equal(CONFIRMED_ABS_SET.has(key), true, `UPSERT s1_absence_settings colonne invalide : ${key}`);
  }

  const offRes = await saveAbsenceSettingsWithClient(client, 'prov-1', {
    enabled: false,
    message: '',
    scheduleStart: null,
    scheduleEnd: null,
  });
  assert.equal(offRes.success, true);
  assert.equal(offRes.settings?.enabled, false);
  assert.equal(offRes.settings?.scheduleStart, null);
  assert.equal(offRes.settings?.scheduleEnd, null);
  assert.equal('is_active' in payloads[1], false);
});

test('Phase 2.5 — Audit statique : aucune requête src/ ne sélectionne ou écrit price_label ou s1_absence_settings.is_active', () => {
  const collectFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectFiles(full));
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.test.ts')
      ) {
        out.push(full);
      }
    }
    return out;
  };

  for (const file of collectFiles(path.resolve(process.cwd(), 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('price_label'),
      false,
      `Colonne inexistante price_label détectée dans ${file}`,
    );

    const svcMatches = content.match(/\.from\(\s*['"]provider_services['"]\s*\)[\s\S]*?(?=\.from\(|;|\n\s*\])/g) ?? [];
    for (const snippet of svcMatches) {
      assert.equal(
        /min_price|max_price/.test(snippet),
        false,
        `Colonne min_price/max_price détectée dans une requête provider_services (${file})`,
      );
      assert.equal(
        /\.select\(\s*['"`]\*['"`]\s*\)/.test(snippet),
        false,
        `SELECT * interdit sur provider_services (${file})`,
      );
    }

    const absMatches = content.match(/\.from\(\s*['"]s1_absence_settings['"]\s*\)[\s\S]*?(?=\.from\(|;|\n\s*\])/g) ?? [];
    for (const snippet of absMatches) {
      assert.equal(
        /\bis_active\b/.test(snippet),
        false,
        `Colonne inexistante is_active détectée dans une requête s1_absence_settings (${file})`,
      );
      assert.equal(
        /\.select\(\s*['"`]\*['"`]\s*\)/.test(snippet),
        false,
        `SELECT * interdit sur s1_absence_settings (${file})`,
      );
    }
  }
});
