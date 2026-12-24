import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifySupabaseBackendError,
  CONFIRMED_PROFILES_COLUMNS,
  fetchSignedInProfileSnapshot,
  finalizeSungaRegistration,
  isMissingAvatarPathColumnError,
  isProfileFinalizationInFlight,
  PendingRegistrationDraft,
  PROFILE_SELF_SELECT_COLUMNS,
  ProfileSnapshotReader,
  PROVIDER_PROFILE_SELF_SELECT_COLUMNS,
  RegistrationBackendAdapter,
  resolveAuthenticatedAccountRegistration,
} from '../services/registrationService';
import { PUBLIC_PROFILE_SELECT_COLUMNS } from '../services/providerService';

interface InMemorySupabaseDb {
  profiles: Map<string, Record<string, unknown>>;
  providerProfiles: Map<string, Record<string, unknown>>;
  providerServices: Array<Record<string, unknown>>;
  serviceAreas: Array<Record<string, unknown>>;
  profileReads: number;
  profileInserts: Record<string, unknown>[];
  profileUpdates: Record<string, unknown>[];
  providerInserts: Record<string, unknown>[];
  providerUpdates: Record<string, unknown>[];
  simulateProfileReadError?: { message: string; code?: string } | null;
  simulateProviderReadError?: { message: string; code?: string } | null;
  simulateProfileInsertErrorOnce?: { message: string; code?: string; triggerRow?: Record<string, unknown> } | null;
  simulateProviderInsertErrorOnce?: { message: string; code?: string; triggerRow?: Record<string, unknown> } | null;
  simulateProfileUpdateError?: { message: string; code?: string } | null;
  simulateProviderInsertError?: { message: string; code?: string } | null;
  simulateServiceInsert23505Once?: boolean;
  simulateAreaInsert23505Once?: boolean;
  onInsertProfileHook?: () => Promise<void> | void;
}

function createRecoveryHarness(
  userId: string,
  email: string,
  overrides: Partial<InMemorySupabaseDb> = {},
): {
  db: InMemorySupabaseDb;
  reader: ProfileSnapshotReader;
  adapter: RegistrationBackendAdapter;
} {
  const db: InMemorySupabaseDb = {
    profiles: new Map(),
    providerProfiles: new Map(),
    providerServices: [],
    serviceAreas: [],
    profileReads: 0,
    profileInserts: [],
    profileUpdates: [],
    providerInserts: [],
    providerUpdates: [],
    ...overrides,
  };

  let service23505Consumed = false;
  let area23505Consumed = false;

  const reader: ProfileSnapshotReader = {
    readProfile: async (id) => {
      db.profileReads += 1;
      if (db.simulateProfileReadError) {
        return { data: null, error: db.simulateProfileReadError };
      }
      return { data: db.profiles.get(id) ?? null, error: null };
    },
    readProviderProfile: async (id) => {
      if (db.simulateProviderReadError) {
        return { data: null, error: db.simulateProviderReadError };
      }
      return { data: db.providerProfiles.get(id) ?? null, error: null };
    },
  };

  const adapter: RegistrationBackendAdapter = {
    getSessionUserId: async () => ({ userId, email }),
    uploadAvatar: async (_uid, storagePath) => ({ path: storagePath }),
    getAvatarPublicUrl: (path) => `https://cdn.sunga.test/sunga-avatars/${path}`,
    findProfileById: async (id) => {
      if (db.simulateProfileReadError) {
        return {
          exists: false,
          error: db.simulateProfileReadError.message,
          code: db.simulateProfileReadError.code,
        };
      }
      const row = db.profiles.get(id) ?? null;
      return { exists: Boolean(row), profile: row };
    },
    insertProfile: async (payload) => {
      if (db.onInsertProfileHook) {
        await db.onInsertProfileHook();
      }
      db.profileInserts.push({ ...payload });
      if (db.simulateProfileInsertErrorOnce) {
        const err = db.simulateProfileInsertErrorOnce;
        db.simulateProfileInsertErrorOnce = null;
        if (err.triggerRow) {
          db.profiles.set(String(payload.id), { ...err.triggerRow });
        }
        return { error: err.message, code: err.code };
      }
      db.profiles.set(String(payload.id), { ...payload });
      return {};
    },
    updateProfile: async (id, payload) => {
      db.profileUpdates.push({ ...payload });
      if (db.simulateProfileUpdateError) {
        return {
          error: db.simulateProfileUpdateError.message,
          code: db.simulateProfileUpdateError.code,
        };
      }
      const prev = db.profiles.get(id) ?? {};
      db.profiles.set(id, { ...prev, ...payload });
      return {};
    },
    findProviderProfileByUserId: async (id) => {
      if (db.simulateProviderReadError) {
        return {
          exists: false,
          error: db.simulateProviderReadError.message,
          code: db.simulateProviderReadError.code,
        };
      }
      const row = db.providerProfiles.get(id) ?? null;
      return { exists: Boolean(row), providerProfile: row };
    },
    insertProviderProfile: async (payload) => {
      db.providerInserts.push({ ...payload });
      if (db.simulateProviderInsertErrorOnce) {
        const err = db.simulateProviderInsertErrorOnce;
        db.simulateProviderInsertErrorOnce = null;
        if (err.triggerRow) {
          db.providerProfiles.set(String(payload.user_id), { ...err.triggerRow });
        }
        return { error: err.message, code: err.code };
      }
      if (db.simulateProviderInsertError) {
        return {
          error: db.simulateProviderInsertError.message,
          code: db.simulateProviderInsertError.code,
        };
      }
      db.providerProfiles.set(String(payload.user_id), { ...payload });
      return {};
    },
    updateProviderProfile: async (id, payload) => {
      db.providerUpdates.push({ ...payload });
      const prev = db.providerProfiles.get(id) ?? {};
      db.providerProfiles.set(id, { ...prev, ...payload });
      return {};
    },
    findProviderService: async (providerId, categoryId) => ({
      exists: db.providerServices.some(
        (s) => s.provider_id === providerId && s.category_id === categoryId,
      ),
    }),
    insertProviderService: async (payload) => {
      if (db.simulateServiceInsert23505Once && !service23505Consumed) {
        service23505Consumed = true;
        return {
          code: '23505',
          error: 'duplicate key value violates unique constraint "provider_services_pkey"',
        };
      }
      db.providerServices.push({ ...payload });
      return {};
    },
    listServiceAreas: async (providerId) => ({
      communes: db.serviceAreas
        .filter((a) => a.provider_id === providerId)
        .map((a) => String(a.commune)),
    }),
    insertServiceArea: async (payload) => {
      if (db.simulateAreaInsert23505Once && !area23505Consumed) {
        area23505Consumed = true;
        return {
          code: '23505',
          error: 'duplicate key value violates unique constraint "service_areas_unique"',
        };
      }
      db.serviceAreas.push({ ...payload });
      return {};
    },
  };

  return { db, reader, adapter };
}

test('Scénario 1 : Client avec profil existant résolu directement depuis la DB sans recréation', async () => {
  const userId = 'client-existing-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'marie@sunga.cd');
  db.profiles.set(userId, {
    id: userId,
    email: 'marie@sunga.cd',
    account_type: 'client',
    first_name: 'Marie',
    last_name: 'Ilunga',
    city: 'Kinshasa',
    commune: 'Ngaliema',
    neighborhood: 'Ma Campagne',
    preferred_language: 'fr',
  });

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'marie@sunga.cd',
    // Même si user_metadata ment sur le rôle, la DB fait foi !
    userMetadata: { account_type: 'provider', first_name: 'Faux' },
    draft: null,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.wasNewlyFinalized, false);
  assert.equal(res.snapshot?.accountType, 'client');
  assert.equal(res.snapshot?.firstName, 'Marie');
  assert.equal(res.snapshot?.commune, 'Ngaliema');
  assert.equal(db.profileInserts.length, 0);
  assert.equal(db.providerInserts.length, 0);
});

test('Scénario 2 : Client sans profil récupéré proprement via finalizeSungaRegistration, et refus sans rôle explicite', async () => {
  const userId = 'client-missing-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'paul@sunga.cd');

  let draftCleared = false;
  const draft: PendingRegistrationDraft = {
    preferredLanguage: 'ln',
    accountType: 'client',
    firstName: 'Paul',
    lastName: 'Kanku',
    email: 'paul@sunga.cd',
    commune: 'Limete',
    quartier: 'Résidentiel',
    savedAtIso: new Date().toISOString(),
  };

  const recovered = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'paul@sunga.cd',
    userMetadata: { account_type: 'client' },
    draft,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
    clearDraftOnSuccess: () => {
      draftCleared = true;
    },
  });

  assert.equal(recovered.status, 'ready');
  assert.equal(recovered.wasNewlyFinalized, true);
  assert.equal(draftCleared, true);
  assert.equal(recovered.snapshot?.accountType, 'client');
  assert.equal(db.profiles.size, 1);
  assert.equal(db.profiles.get(userId)?.city, 'Kinshasa');
  assert.equal(db.profiles.get(userId)?.neighborhood, 'Résidentiel');
  assert.equal(db.providerProfiles.size, 0);

  // Cas critique : aucune fiche `profiles` ET aucune info de rôle -> pas de fallback silencieux vers 'client'
  const orphanHarness = createRecoveryHarness('orphan-user', 'orphan@sunga.cd');
  const blocked = await resolveAuthenticatedAccountRegistration({
    userId: 'orphan-user',
    email: 'orphan@sunga.cd',
    userMetadata: {},
    draft: null,
    snapshotReaderOverride: orphanHarness.reader,
    adapterOverride: orphanHarness.adapter,
  });

  assert.equal(blocked.status, 'error');
  assert.equal(blocked.errorCategory, 'missing_profile');
  assert.equal(orphanHarness.db.profileInserts.length, 0);
});

test('Scénario 3 : Prestataire avec profiles créé (ex: trigger auth.users) mais sans provider_profiles complète son espace pro', async () => {
  const userId = 'prov-partial-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'atelier@sunga.cd');

  // Trigger a déjà créé `public.profiles` mais pas encore `public.provider_profiles`
  db.profiles.set(userId, {
    id: userId,
    email: 'atelier@sunga.cd',
    account_type: 'provider',
    first_name: 'Joel',
    last_name: 'Tshisekedi',
    city: 'Kinshasa',
    commune: 'Bandalungwa',
    neighborhood: 'Makelele',
    preferred_language: 'fr',
  });

  const draft: PendingRegistrationDraft = {
    preferredLanguage: 'fr',
    accountType: 'provider',
    firstName: 'Joel',
    lastName: 'Tshisekedi',
    displayName: 'Joel Électricité Pro',
    email: 'atelier@sunga.cd',
    commune: 'Bandalungwa',
    quartier: 'Makelele',
    category: { id: 'cat-elec', name: 'Électricité' },
    yearsExperience: 5,
    minPrice: 15000,
    maxPrice: 50000,
    serviceAreas: ['Bandalungwa', 'Kintambo'],
    savedAtIso: new Date().toISOString(),
  };

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'atelier@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.wasNewlyFinalized, true);
  assert.equal(res.snapshot?.accountType, 'provider');
  assert.ok(res.snapshot?.providerProfile);
  assert.equal(res.snapshot?.providerProfile?.displayName, 'Joel Électricité Pro');
  assert.equal(db.profileInserts.length, 0);
  // Vérifier que l'UPDATE sur profiles ne touche jamais à account_type
  assert.equal(db.profileUpdates.length, 1);
  assert.equal('account_type' in db.profileUpdates[0], false);
  // Vérifier que provider_profiles n'envoie jamais main_profession mais envoie city & neighborhood
  assert.equal(db.providerInserts.length, 1);
  assert.equal('main_profession' in db.providerInserts[0], false);
  assert.equal(db.providerInserts[0].city, 'Kinshasa');
  assert.equal(db.providerInserts[0].neighborhood, 'Makelele');
  assert.equal(db.providerServices.length, 1);
  assert.equal(db.providerServices[0].title, 'Électricité');
  assert.equal(db.serviceAreas.length, 2);
});

test('Scénario 4 : Prestataire sans profil crée profiles, provider_profiles (sans main_profession), service et zones', async () => {
  const userId = 'prov-missing-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'plombier@sunga.cd');

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'plombier@sunga.cd',
    userMetadata: {
      account_type: 'provider',
      preferred_language: 'fr',
      first_name: 'Serge',
      last_name: 'Lumba',
      display_name: 'Lumba Plomberie',
      city: 'Kinshasa',
      commune: 'Gombe',
      neighborhood: 'Socimat',
    },
    draft: {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Serge',
      lastName: 'Lumba',
      displayName: 'Lumba Plomberie',
      email: 'plombier@sunga.cd',
      commune: 'Gombe',
      quartier: 'Socimat',
      category: { id: 'cat-plomb', name: 'Plomberie' },
      serviceAreas: ['Gombe'],
      savedAtIso: new Date().toISOString(),
    },
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.snapshot?.accountType, 'provider');
  assert.equal(res.snapshot?.providerProfile?.displayName, 'Lumba Plomberie');
  assert.equal('main_profession' in db.providerInserts[0], false);
  assert.equal(db.providerInserts[0].city, 'Kinshasa');
  assert.equal(db.providerInserts[0].neighborhood, 'Socimat');
  assert.equal(db.providerServices.length, 1);
  assert.equal(db.serviceAreas.length, 1);
});

test('Scénario 5 : Concurrence trigger auth.users / frontend (23505) bascule en UPDATE sûr sans écraser les données existantes', async () => {
  const userId = 'race-trigger-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'nadia@sunga.cd', {
    simulateProfileInsertErrorOnce: {
      code: '23505',
      message: 'duplicate key value violates unique constraint "profiles_pkey"',
      triggerRow: {
        id: userId,
        email: 'nadia@sunga.cd',
        account_type: 'provider',
        first_name: 'Nadia',
        last_name: 'Mbuyi',
        city: 'Kinshasa',
        commune: 'Kalamu',
        neighborhood: 'Matonge',
        preferred_language: 'ln',
      },
    },
    simulateProviderInsertErrorOnce: {
      code: '23505',
      message: 'duplicate key value violates unique constraint "provider_profiles_pkey"',
      triggerRow: {
        user_id: userId,
        display_name: 'Salon Nadia',
        bio: 'Coiffure professionnelle',
        city: 'Kinshasa',
        commune: 'Kalamu',
        neighborhood: 'Matonge',
        account_status: 'pending',
        is_visible: false,
        verification_badge_status: 'unverified',
      },
    },
  });

  // Simulation d'un login sans brouillon où user_metadata est pauvre (isFallbackIdentity = true)
  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'nadia@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: null,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.snapshot?.firstName, 'Nadia');
  assert.equal(res.snapshot?.lastName, 'Mbuyi');
  assert.equal(res.snapshot?.commune, 'Kalamu');
  assert.equal(res.snapshot?.preferredLanguage, 'ln');
  assert.equal(res.snapshot?.providerProfile?.displayName, 'Salon Nadia');
  assert.equal(res.snapshot?.providerProfile?.bio, 'Coiffure professionnelle');
  // Ne jamais modifier account_type ni écraser avec des fallbacks vides/génériques
  for (const upd of db.profileUpdates) {
    assert.equal('account_type' in upd, false);
    assert.notEqual(upd.first_name, 'Utilisateur');
    assert.notEqual(upd.first_name, '');
  }
  for (const upd of db.providerUpdates) {
    assert.notEqual(upd.display_name, '');
    assert.notEqual(upd.bio, null);
  }
});

test('Scénario 6 : Erreur SQL PGRST204 hors avatar_path n est jamais masquée ni confondue avec avatar_path', async () => {
  assert.equal(
    isMissingAvatarPathColumnError(
      "Could not find the 'avatar_path' column of 'profiles' in the schema cache",
      'PGRST204',
    ),
    true,
  );
  assert.equal(
    isMissingAvatarPathColumnError(
      "Could not find the 'main_profession' column of 'provider_profiles' in the schema cache",
      'PGRST204',
    ),
    false,
  );

  const userId = 'sql-err-1';
  const { reader, adapter } = createRecoveryHarness(userId, 'sql@sunga.cd', {
    simulateProviderInsertError: {
      code: 'PGRST204',
      message:
        "Could not find the 'some_unexpected_col' column of 'provider_profiles' in the schema cache",
    },
  });

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'sql@sunga.cd',
    userMetadata: { account_type: 'provider', first_name: 'Marc', last_name: 'Bola' },
    draft: null,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'finalization_failed');
  assert.equal(res.failure?.stage, 'provider_profile');
  assert.equal(res.failure?.code, 'PGRST204');
  assert.equal(res.failure?.category, 'sql_schema');
  assert.match(res.errorMessage ?? '', /PGRST204|SQL|column/i);
});

test('Scénario 7 : Erreur RLS 42501 remonte explicitement sans masque ni fallback user_metadata', async () => {
  const userId = 'rls-blocked-1';
  const readDeniedHarness = createRecoveryHarness(userId, 'rls@sunga.cd', {
    simulateProfileReadError: {
      code: '42501',
      message: 'new row violates row-level security policy for table "profiles"',
    },
  });

  const snap = await fetchSignedInProfileSnapshot(
    userId,
    'rls@sunga.cd',
    readDeniedHarness.reader,
  );
  assert.ok(snap);
  assert.equal(snap.found, false);
  assert.equal(snap.errorCategory, 'rls_denied');
  assert.equal(snap.errorCode, '42501');

  const resReadErr = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'rls@sunga.cd',
    userMetadata: { account_type: 'provider', first_name: 'Ignoré' },
    draft: null,
    snapshotReaderOverride: readDeniedHarness.reader,
    adapterOverride: readDeniedHarness.adapter,
  });

  assert.equal(resReadErr.status, 'error');
  assert.equal(resReadErr.errorCategory, 'rls_denied');
  assert.equal(resReadErr.errorCode, '42501');
  assert.equal(resReadErr.snapshot?.found, false);

  // Cas écriture bloquée par RLS 42501 lors de insertProviderProfile
  const writeDeniedHarness = createRecoveryHarness(userId, 'rls-write@sunga.cd', {
    simulateProviderInsertError: {
      code: '42501',
      message: 'permission denied for table provider_profiles (42501)',
    },
  });

  const resWriteErr = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'rls-write@sunga.cd',
    userMetadata: { account_type: 'provider', first_name: 'Luc', last_name: 'Mbala' },
    draft: null,
    snapshotReaderOverride: writeDeniedHarness.reader,
    adapterOverride: writeDeniedHarness.adapter,
  });

  assert.equal(resWriteErr.status, 'finalization_failed');
  assert.equal(resWriteErr.errorCategory, 'rls_denied');
  assert.equal(resWriteErr.failure?.code, '42501');
  assert.match(resWriteErr.errorMessage ?? '', /RLS|autorisation/i);
});

test('Scénario 8 : Doublon 23505 sur services/zones + verrou isProfileFinalizationInFlight pendant exécution asynchrone', async () => {
  const userId = 'inflight-user-1';
  let observedInFlightDuringInsert = false;

  const { db, reader, adapter } = createRecoveryHarness(userId, 'lock@sunga.cd', {
    simulateServiceInsert23505Once: true,
    simulateAreaInsert23505Once: true,
    onInsertProfileHook: async () => {
      observedInFlightDuringInsert = isProfileFinalizationInFlight();
      await new Promise((resolve) => setTimeout(resolve, 10));
    },
  });

  assert.equal(isProfileFinalizationInFlight(), false);

  const pendingPromise = resolveAuthenticatedAccountRegistration({
    userId,
    email: 'lock@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Alain',
      lastName: 'Kibamba',
      displayName: 'Kibamba Services',
      email: 'lock@sunga.cd',
      commune: 'Matete',
      quartier: 'De Bonhomme',
      category: { id: 'cat-macon', name: 'Maçonnerie' },
      serviceAreas: ['Matete', 'Lemba'],
      savedAtIso: new Date().toISOString(),
    },
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(isProfileFinalizationInFlight(), true);
  const res = await pendingPromise;
  assert.equal(isProfileFinalizationInFlight(), false);
  assert.equal(observedInFlightDuringInsert, true);
  assert.equal(res.status, 'ready');
  assert.equal(db.profiles.size, 1);
  assert.equal(db.providerProfiles.size, 1);

  // Vérifier que le verrou se relâche même en cas d'exception inattendue
  const throwingAdapter: RegistrationBackendAdapter = {
    ...adapter,
    findProfileById: async () => {
      assert.equal(isProfileFinalizationInFlight(), true);
      throw new Error('Unexpected adapter failure');
    },
  };

  await assert.rejects(() =>
    finalizeSungaRegistration(
      {
        preferredLanguage: 'fr',
        accountType: 'client',
        firstName: 'Err',
        lastName: 'Test',
        email: 'err@sunga.cd',
        commune: 'Gombe',
        quartier: '',
      },
      throwingAdapter,
    ),
  );
  assert.equal(isProfileFinalizationInFlight(), false);
});

test('Scénario 9 : Aucune requête public.profiles ne sélectionne email et email vient exclusivement de la session Auth', async () => {
  const cols = PROFILE_SELF_SELECT_COLUMNS.split(',').map((c) => c.trim());
  assert.equal(cols.includes('email'), false);
  assert.equal(cols.includes('account_type'), true);

  // Vérification statique sur src/services/registrationService.ts
  const regServicePath = path.resolve(process.cwd(), 'src/services/registrationService.ts');
  const regSource = fs.readFileSync(regServicePath, 'utf8');
  const profileSelectMatches = regSource.match(
    /\.from\(\s*['"]profiles['"]\s*\)\s*\.select\(\s*([^)]+)\s*\)/g,
  );
  assert.ok(profileSelectMatches && profileSelectMatches.length >= 2);
  for (const snippet of profileSelectMatches) {
    assert.equal(
      /\bemail\b/i.test(snippet),
      false,
      `Requête profiles ne doit jamais demander email : ${snippet}`,
    );
  }

  // Vérification globale sur tous les fichiers TypeScript de src/
  const collectTsFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectTsFiles(full));
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.test.ts')
      ) {
        out.push(full);
      }
    }
    return out;
  };
  for (const file of collectTsFiles(path.resolve(process.cwd(), 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    const matches = content.match(
      /\.from\(\s*['"]profiles['"]\s*\)\s*\.select\(\s*([^)]+)\s*\)/g,
    );
    if (matches) {
      for (const m of matches) {
        assert.equal(
          /\bemail\b/i.test(m),
          false,
          `Fichier ${file} demande email sur public.profiles : ${m}`,
        );
      }
    }
  }

  // Vérification stricte de la liste des colonnes de public.profiles
  const confirmedSet = new Set<string>(CONFIRMED_PROFILES_COLUMNS);
  assert.equal(cols.includes('avatar_path'), false);
  for (const col of cols) {
    assert.equal(
      confirmedSet.has(col),
      true,
      `Colonne non confirmée dans PROFILE_SELF_SELECT_COLUMNS : ${col}`,
    );
  }

  // Lecture d'une fiche Client existante SANS colonne email ni avatar_path
  const clientHarness = createRecoveryHarness('client-no-email-1', 'session-client@sunga.cd');
  clientHarness.db.profiles.set('client-no-email-1', {
    id: 'client-no-email-1',
    account_type: 'client',
    preferred_language: 'fr',
    first_name: 'Claire',
    last_name: 'Mwamba',
    phone_e164: '+243810000001',
    city: 'Kinshasa',
    commune: 'Gombe',
    neighborhood: 'Kalina',
  });

  const clientSnap = await fetchSignedInProfileSnapshot(
    'client-no-email-1',
    'session-client@sunga.cd',
    clientHarness.reader,
  );
  assert.ok(clientSnap);
  assert.equal(clientSnap.found, true);
  assert.equal(clientSnap.accountType, 'client');
  assert.equal(clientSnap.email, 'session-client@sunga.cd');
  assert.equal(clientSnap.firstName, 'Claire');

  // Même si un adaptateur retournait une propriété email résiduelle, seule la session Auth fait foi
  const staleRowHarness = createRecoveryHarness('client-stale-email', 'auth@sunga.cd');
  staleRowHarness.db.profiles.set('client-stale-email', {
    id: 'client-stale-email',
    email: 'wrong-db@sunga.cd',
    account_type: 'client',
    preferred_language: 'fr',
    first_name: 'Test',
    last_name: 'Auth',
    commune: 'Limete',
    neighborhood: null,
  });
  const emptySessionSnap = await fetchSignedInProfileSnapshot(
    'client-stale-email',
    '',
    staleRowHarness.reader,
  );
  assert.equal(emptySessionSnap?.email, '');
});

test('Scénario 10 : Connexion Prestataire existant sans colonne email sur profiles', async () => {
  const userId = 'provider-no-email-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'pro@sunga.cd');
  db.profiles.set(userId, {
    id: userId,
    account_type: 'provider',
    preferred_language: 'fr',
    first_name: 'Patrick',
    last_name: 'Kasongo',
    city: 'Kinshasa',
    commune: 'Ngaliema',
    neighborhood: 'Binza',
    avatar_path: null,
  });
  db.providerProfiles.set(userId, {
    user_id: userId,
    display_name: 'Atelier Kasongo',
    bio: 'Menuiserie sur mesure',
    years_experience: 8,
    min_price: 20000,
    max_price: 150000,
    currency: 'CDF',
    city: 'Kinshasa',
    commune: 'Ngaliema',
    neighborhood: 'Binza',
    is_visible: true,
    account_status: 'active',
    verification_badge_status: 'verified',
  });

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'pro@sunga.cd',
    // Même si user_metadata indique 'client', public.profiles.account_type reste autoritaire
    userMetadata: { account_type: 'client' },
    draft: null,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.wasNewlyFinalized, false);
  assert.equal(res.snapshot?.accountType, 'provider');
  assert.equal(res.snapshot?.email, 'pro@sunga.cd');
  assert.equal(res.snapshot?.providerProfile?.displayName, 'Atelier Kasongo');
  assert.equal(db.profileInserts.length, 0);
  assert.equal(db.providerInserts.length, 0);
});

test('Scénario 11 : Erreur SQL 42703 / PGRST204 / 42501 sur profiles reste distincte et n est jamais transformée en missing_profile', async () => {
  assert.equal(
    classifySupabaseBackendError('column profiles.email does not exist', '42703'),
    'sql_schema',
  );
  assert.equal(
    classifySupabaseBackendError("Could not find the 'email' column of 'profiles' in the schema cache", 'PGRST204'),
    'sql_schema',
  );
  assert.equal(
    classifySupabaseBackendError('permission denied for table profiles', '42501'),
    'rls_denied',
  );

  // 42703 sur lecture public.profiles
  const err42703Harness = createRecoveryHarness('sql-42703-1', 'user@sunga.cd', {
    simulateProfileReadError: {
      code: '42703',
      message: 'column profiles.email does not exist',
    },
  });
  const snap42703 = await fetchSignedInProfileSnapshot(
    'sql-42703-1',
    'user@sunga.cd',
    err42703Harness.reader,
  );
  assert.equal(snap42703?.found, false);
  assert.equal(snap42703?.errorCategory, 'sql_schema');
  assert.equal(snap42703?.errorCode, '42703');
  assert.match(snap42703?.errorMessage ?? '', /42703/);

  const res42703 = await resolveAuthenticatedAccountRegistration({
    userId: 'sql-42703-1',
    email: 'user@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: null,
    snapshotReaderOverride: err42703Harness.reader,
    adapterOverride: err42703Harness.adapter,
  });
  assert.equal(res42703.status, 'error');
  assert.equal(res42703.errorCategory, 'sql_schema');
  assert.equal(res42703.errorCode, '42703');
  assert.notEqual(res42703.errorCategory, 'missing_profile');
  assert.equal(err42703Harness.db.profileInserts.length, 0);

  // PGRST204 sur lecture public.profiles
  const errPgrst204Harness = createRecoveryHarness('sql-pgrst204-1', 'user@sunga.cd', {
    simulateProfileReadError: {
      code: 'PGRST204',
      message: "Could not find the 'unknown_col' column of 'profiles' in the schema cache",
    },
  });
  const resPgrst204 = await resolveAuthenticatedAccountRegistration({
    userId: 'sql-pgrst204-1',
    email: 'user@sunga.cd',
    userMetadata: { account_type: 'client' },
    draft: null,
    snapshotReaderOverride: errPgrst204Harness.reader,
    adapterOverride: errPgrst204Harness.adapter,
  });
  assert.equal(resPgrst204.status, 'error');
  assert.equal(resPgrst204.errorCategory, 'sql_schema');
  assert.equal(resPgrst204.errorCode, 'PGRST204');
  assert.match(resPgrst204.errorMessage ?? '', /PGRST204/);

  // 42501 sur lecture public.profiles
  const err42501Harness = createRecoveryHarness('rls-42501-1', 'user@sunga.cd', {
    simulateProfileReadError: {
      code: '42501',
      message: 'permission denied for table profiles',
    },
  });
  const res42501 = await resolveAuthenticatedAccountRegistration({
    userId: 'rls-42501-1',
    email: 'user@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: null,
    snapshotReaderOverride: err42501Harness.reader,
    adapterOverride: err42501Harness.adapter,
  });
  assert.equal(res42501.status, 'error');
  assert.equal(res42501.errorCategory, 'rls_denied');
  assert.equal(res42501.errorCode, '42501');
  assert.match(res42501.errorMessage ?? '', /42501/);
});

test('Scénario 12 : Finalisation d une fiche Prestataire manquante sans email ni main_profession', async () => {
  const userId = 'prov-finalize-clean-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'newpro@sunga.cd');

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'newpro@sunga.cd',
    userMetadata: {
      account_type: 'provider',
      first_name: 'Dieudonné',
      last_name: 'Kiala',
      commune: 'Kintambo',
      neighborhood: 'Magasin',
    },
    draft: {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Dieudonné',
      lastName: 'Kiala',
      displayName: 'Kiala Froid & Clim',
      email: 'newpro@sunga.cd',
      commune: 'Kintambo',
      quartier: 'Magasin',
      category: { id: 'cat-clim', name: 'Climatisation' },
      serviceAreas: ['Kintambo', 'Gombe'],
      savedAtIso: new Date().toISOString(),
    },
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.wasNewlyFinalized, true);
  assert.equal(res.snapshot?.accountType, 'provider');
  assert.equal(res.snapshot?.email, 'newpro@sunga.cd');
  assert.equal(db.profileInserts.length, 1);
  assert.equal('email' in db.profileInserts[0], false);
  assert.equal(db.providerInserts.length, 1);
  assert.equal('main_profession' in db.providerInserts[0], false);
  assert.equal('email' in db.providerInserts[0], false);
  assert.equal(db.providerServices.length, 1);
  assert.equal(db.serviceAreas.length, 2);
});

test('Scénario 13 : Avatar lu exclusivement depuis provider_profiles et jamais depuis public.profiles', async () => {
  const providerCols = PROVIDER_PROFILE_SELF_SELECT_COLUMNS.split(',').map((c) => c.trim());
  assert.equal(providerCols.includes('avatar_path'), true);
  assert.equal(providerCols.includes('main_profession'), false);

  const userId = 'prov-avatar-1';
  const { db, reader, adapter } = createRecoveryHarness(userId, 'avatar-pro@sunga.cd');
  db.profiles.set(userId, {
    id: userId,
    account_type: 'provider',
    preferred_language: 'fr',
    first_name: 'Sarah',
    last_name: 'Mbombo',
    phone_e164: null,
    city: 'Kinshasa',
    commune: 'Gombe',
    neighborhood: 'Socimat',
    // Même si une ligne fictive contenait avatar_path, il doit être ignoré au profit de provider_profiles
    avatar_path: 'should-be-ignored/from-profiles.png',
  });
  db.providerProfiles.set(userId, {
    user_id: userId,
    display_name: 'Salon Sarah',
    bio: 'Esthétique',
    years_experience: 4,
    avatar_path: 'prov-avatar-1/real-avatar.webp',
    min_price: 10000,
    max_price: 40000,
    currency: 'CDF',
    city: 'Kinshasa',
    commune: 'Gombe',
    neighborhood: 'Socimat',
    is_visible: true,
    account_status: 'active',
    verification_badge_status: 'unverified',
  });

  const res = await resolveAuthenticatedAccountRegistration({
    userId,
    email: 'avatar-pro@sunga.cd',
    userMetadata: { account_type: 'client' },
    draft: null,
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(res.status, 'ready');
  assert.equal(res.snapshot?.accountType, 'provider');
  assert.equal(res.snapshot?.avatarPath, 'prov-avatar-1/real-avatar.webp');

  // Vérifier qu'un Client sans avatar_path sur profiles retourne null proprement
  const clientHarness = createRecoveryHarness('client-avatar-none', 'c@sunga.cd');
  clientHarness.db.profiles.set('client-avatar-none', {
    id: 'client-avatar-none',
    account_type: 'client',
    preferred_language: 'fr',
    first_name: 'Didier',
    last_name: 'Kanza',
    phone_e164: null,
    city: 'Kinshasa',
    commune: 'Limete',
    neighborhood: null,
    avatar_path: 'should-be-ignored/client.png',
  });
  const clientSnap = await fetchSignedInProfileSnapshot(
    'client-avatar-none',
    'c@sunga.cd',
    clientHarness.reader,
  );
  assert.equal(clientSnap?.found, true);
  assert.equal(clientSnap?.avatarPath, null);
});

test('Scénario 14 : Audit statique complet public.profiles (sans email ni avatar_path) vs vue public_profiles + erreur 42703 avatar_path non masquée', async () => {
  const confirmedSet = new Set<string>(CONFIRMED_PROFILES_COLUMNS);

  const collectTsFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectTsFiles(full));
      } else if (
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
        !entry.name.endsWith('.test.ts')
      ) {
        out.push(full);
      }
    }
    return out;
  };

  for (const file of collectTsFiles(path.resolve(process.cwd(), 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    // Toute lecture .from('profiles').select(...) doit utiliser PROFILE_SELF_SELECT_COLUMNS
    const profileSelectMatches = content.match(
      /\.from\(\s*['"]profiles['"]\s*\)\s*\.select\(\s*([^)]+)\s*\)/g,
    );
    if (profileSelectMatches) {
      for (const m of profileSelectMatches) {
        assert.equal(
          /\b(email|avatar_path)\b/i.test(m),
          false,
          `Requête public.profiles interdite dans ${file} : ${m}`,
        );
        assert.equal(
          m.includes('PROFILE_SELF_SELECT_COLUMNS'),
          true,
          `Sélection public.profiles non centralisée dans ${file} : ${m}`,
        );
      }
    }

    // Toute lecture .from('public_profiles').select(...) doit utiliser PUBLIC_PROFILE_SELECT_COLUMNS
    const pubViewSelectMatches = content.match(
      /\.from\(\s*['"]public_profiles['"]\s*\)[\s\S]{0,240}?\.select\(\s*([^)]+)\s*\)/g,
    );
    if (pubViewSelectMatches) {
      for (const m of pubViewSelectMatches) {
        assert.equal(
          m.includes('PUBLIC_PROFILE_SELECT_COLUMNS'),
          true,
          `Sélection public_profiles non centralisée dans ${file} : ${m}`,
        );
      }
    }
  }

  // Vérifier que les clés écrites sur INSERT/UPDATE public.profiles sont strictement dans CONFIRMED_PROFILES_COLUMNS
  const { db, reader, adapter } = createRecoveryHarness('prov-schema-check', 'schema@sunga.cd');
  const finRes = await resolveAuthenticatedAccountRegistration({
    userId: 'prov-schema-check',
    email: 'schema@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: {
      preferredLanguage: 'fr',
      accountType: 'provider',
      firstName: 'Béatrice',
      lastName: 'Lelo',
      displayName: 'Lelo Services',
      email: 'schema@sunga.cd',
      commune: 'Bandalungwa',
      quartier: 'Bisengo',
      avatarDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      avatarMimeType: 'image/jpeg',
      avatarSizeBytes: 128,
      category: { id: 'cat-1', name: 'Ménage' },
      serviceAreas: ['Bandalungwa'],
      savedAtIso: new Date().toISOString(),
    },
    snapshotReaderOverride: reader,
    adapterOverride: adapter,
  });

  assert.equal(finRes.status, 'ready');
  assert.equal(db.profileInserts.length, 1);
  for (const key of Object.keys(db.profileInserts[0])) {
    assert.equal(
      confirmedSet.has(key),
      true,
      `Colonne INSERT public.profiles non confirmée : ${key}`,
    );
  }
  assert.equal('avatar_path' in db.profileInserts[0], false);
  assert.equal('email' in db.profileInserts[0], false);
  assert.equal(db.providerInserts.length, 1);
  assert.ok(String(db.providerInserts[0].avatar_path ?? '').includes('prov-schema-check/avatar-'));

  // Erreur 42703 column profiles.avatar_path does not exist non masquée
  const err42703 = createRecoveryHarness('avatar-42703', 'err@sunga.cd', {
    simulateProfileReadError: {
      code: '42703',
      message: 'column profiles.avatar_path does not exist',
    },
  });
  const resErr = await resolveAuthenticatedAccountRegistration({
    userId: 'avatar-42703',
    email: 'err@sunga.cd',
    userMetadata: { account_type: 'provider' },
    draft: null,
    snapshotReaderOverride: err42703.reader,
    adapterOverride: err42703.adapter,
  });
  assert.equal(resErr.status, 'error');
  assert.equal(resErr.errorCategory, 'sql_schema');
  assert.equal(resErr.errorCode, '42703');
  assert.match(resErr.errorMessage ?? '', /42703/);
  assert.equal(err42703.db.profileInserts.length, 0);

  // Sanity check : la vue public_profiles conserve avatar_path car distincte de la table profiles
  assert.equal(PUBLIC_PROFILE_SELECT_COLUMNS.includes('avatar_path'), true);
});
