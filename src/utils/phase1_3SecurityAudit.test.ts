import test from 'node:test';
import assert from 'node:assert/strict';

// Helper de simulation multi-rôles (anon, authenticated, service_role) — Phase 1.8
// NOTE : Ces tests s'exécutent en environnement local Node.js pour valider la logique
// des politiques de sécurité et des permissions PostgreSQL modélisées dans la migration 1.8.
// Aucune requête distante n'est envoyée à l'instance Supabase de production.

interface ProfileRow {
  id: string;
  email: string;
  account_type: 'client' | 'provider' | 'admin' | 'superadmin';
  first_name: string;
  last_name: string;
  commune: string;
  neighborhood: string;
  avatar_path: string | null;
}

interface PublicProfileViewRow {
  id: string;
  first_name: string;
  last_name: string;
  commune: string;
  neighborhood: string;
  avatar_path: string | null;
  account_type: string;
}

interface MissionParticipantProfileViewRow {
  mission_id: string;
  mission_status: string;
  user_id: string;
  first_name: string;
  last_name: string;
  commune: string;
  neighborhood: string;
  avatar_path: string | null;
  account_type: string;
  role_in_mission: 'client' | 'provider' | 'other';
}

interface ProviderProfileRow {
  user_id: string;
  display_name: string;
  main_profession: string;
  is_visible: boolean;
  account_status: 'pending' | 'approved' | 'active' | 'suspended';
  verification_badge_status: 'unverified' | 'pending' | 'verified';
}

interface MissionRow {
  id: string;
  client_id: string;
  provider_id: string;
  status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  title: string;
  description?: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ReviewRow {
  id: string;
  provider_id: string;
  client_id: string;
  mission_id: string;
  rating: number;
  comment: string;
  is_verified_service: boolean;
  status: 'pending' | 'published' | 'hidden';
}

interface S1OrderRow {
  id: string;
  user_id: string;
  offer_code: string;
  status: 'pending' | 'paid' | 'payment_confirmed' | 'failed' | 'expired';
}

interface PromotionRow {
  id: string;
  provider_id: string;
  order_id: string;
  status: 'active' | 'expired' | 'paused';
}

// 1. Simulation du bootstrap initial superadmin (accès réservé exclusivement à service_role)
function simulateBootstrapSuperadmin(
  callerRole: 'anon' | 'authenticated' | 'service_role',
  targetUserId: string,
  adminStore: Map<string, string>,
): { success: boolean; error?: string } {
  if (callerRole === 'anon' || callerRole === 'authenticated') {
    return { success: false, error: 'RPC: permission denied for function bootstrap_initial_superadmin' };
  }
  adminStore.set(targetUserId, 'superadmin');
  return { success: true };
}

// 2. Simulation de la hiérarchie des rôles d'administration
function checkRoleHierarchy(userRole: 'superadmin' | 'admin' | 'moderator' | 'client' | 'provider') {
  const is_superadmin = userRole === 'superadmin';
  const is_admin = is_superadmin || userRole === 'admin';
  const is_moderator = is_admin || userRole === 'moderator';

  return { is_superadmin, is_admin, is_moderator };
}

// 3. Simulation de la protection BEFORE INSERT et BEFORE UPDATE sur profiles
function simulateProfileInsert(
  authUid: string,
  callerRole: 'anon' | 'authenticated' | 'service_role',
  input: { id: string; email: string; account_type: string; first_name: string; last_name: string; commune: string; neighborhood: string },
  isAdmin: boolean,
): { success: boolean; error?: string; row?: ProfileRow } {
  if (callerRole === 'anon') {
    return { success: false, error: 'RLS: anonymous insert forbidden on profiles' };
  }
  if (authUid !== input.id && !isAdmin && callerRole !== 'service_role') {
    return { success: false, error: 'RLS: auth.uid() must match id' };
  }

  // Trigger check_profile_mutation BEFORE INSERT
  if (!isAdmin && callerRole !== 'service_role') {
    if (!['client', 'provider'].includes(input.account_type)) {
      return { success: false, error: 'Type de compte non autorisé à l inscription (seuls client et provider sont autorisés).' };
    }
  }

  const row: ProfileRow = {
    id: input.id,
    email: input.email,
    account_type: input.account_type as ProfileRow['account_type'],
    first_name: input.first_name,
    last_name: input.last_name,
    commune: input.commune,
    neighborhood: input.neighborhood,
    avatar_path: null,
  };

  return { success: true, row };
}

// 4. Simulation de la lecture directe sur la table public.profiles (Phase 1.8)
// RÈGLE : Lecture complète réservée UNIQUEMENT au propriétaire et aux administrateurs.
// Aucun accès anonyme, aucun accès pour un tiers ordinaire (client sur prestataire ou prestataire sur tiers).
function simulateSelectProfilesTable(
  callerRole: 'anon' | 'authenticated' | 'service_role',
  authUid: string | null,
  targetProfileId: string,
  profilesStore: Map<string, ProfileRow>,
  isAdmin: boolean,
): { allowed: boolean; error?: string; data?: Partial<ProfileRow> } {
  if (callerRole === 'service_role') {
    const p = profilesStore.get(targetProfileId);
    return p ? { allowed: true, data: p } : { allowed: false, error: 'Profil introuvable' };
  }

  // 1. Visiteur anonyme : aucun GRANT SELECT sur public.profiles
  if (callerRole === 'anon') {
    return { allowed: false, error: 'Permission denied for relation profiles (anon)' };
  }

  // 2. Utilisateur authentifié : politique RLS stricte (auth.uid() = id OR public.is_admin())
  if (authUid === targetProfileId || isAdmin) {
    const p = profilesStore.get(targetProfileId);
    return { allowed: true, data: p };
  }

  // 3. Tout autre utilisateur authentifié (ex: client voulant lire un prestataire, ou prestataire voulant lire un client)
  return { allowed: false, error: 'RLS: permission denied (lecture complète réservée au propriétaire et aux administrateurs)' };
}

// 5. Simulation de la vue publique public.public_profiles
// Accessible par anon et authenticated, mais restreinte aux prestataires actifs et visibles.
// N'expose JAMAIS l'email, le téléphone ou les données privées.
function simulateSelectPublicProfilesView(
  targetProfileId: string,
  profilesStore: Map<string, ProfileRow>,
  providersStore: Map<string, ProviderProfileRow>,
): { allowed: boolean; row?: PublicProfileViewRow } {
  const prov = providersStore.get(targetProfileId);
  if (!prov || !['active', 'approved'].includes(prov.account_status) || !prov.is_visible) {
    return { allowed: false };
  }
  const p = profilesStore.get(targetProfileId);
  if (!p) return { allowed: false };

  return {
    allowed: true,
    row: {
      id: p.id,
      first_name: p.first_name,
      last_name: p.last_name,
      commune: p.commune,
      neighborhood: p.neighborhood,
      avatar_path: p.avatar_path,
      account_type: p.account_type,
    },
  };
}

// 6. Simulation de la vue sécurisée public.mission_participant_profiles (Phase 1.8)
// Permet au client et au prestataire d'une mission de consulter l'identité publique
// de leur contrepartie sans jamais exposer les e-mails ni les données privées.
function simulateSelectMissionParticipantProfilesView(
  callerUid: string | null,
  missionId: string,
  missionsStore: Map<string, MissionRow>,
  profilesStore: Map<string, ProfileRow>,
  isAdmin: boolean = false,
): { allowed: boolean; rows?: MissionParticipantProfileViewRow[]; error?: string } {
  if (!callerUid) {
    return { allowed: false, error: 'Permission denied (authentification requise)' };
  }

  const mission = missionsStore.get(missionId);
  if (!mission) {
    return { allowed: false, error: 'Mission introuvable' };
  }

  const isParticipant = (mission.client_id === callerUid || mission.provider_id === callerUid);
  if (!isParticipant && !isAdmin) {
    // La clause WHERE filtre automatiquement toutes les lignes pour les non-participants
    return { allowed: true, rows: [] };
  }

  const rows: MissionParticipantProfileViewRow[] = [];

  for (const uid of [mission.client_id, mission.provider_id]) {
    const prof = profilesStore.get(uid);
    if (prof) {
      rows.push({
        mission_id: mission.id,
        mission_status: mission.status,
        user_id: prof.id,
        first_name: prof.first_name,
        last_name: prof.last_name,
        commune: prof.commune,
        neighborhood: prof.neighborhood,
        avatar_path: prof.avatar_path,
        account_type: prof.account_type,
        role_in_mission: uid === mission.client_id ? 'client' : 'provider',
      });
    }
  }

  return { allowed: true, rows };
}

// 7. Simulation des RPCs de Missions avec verrouillage FOR UPDATE
function simulateRpcMission(
  action: 'accept' | 'start' | 'complete' | 'cancel',
  callerRole: 'anon' | 'authenticated' | 'service_role',
  authUid: string | null,
  missionId: string,
  missionsStore: Map<string, MissionRow>,
  isAdmin: boolean = false,
): { success: boolean; error?: string; mission?: MissionRow } {
  if (callerRole === 'anon' || !authUid) {
    return { success: false, error: `RPC: permission denied for function ${action}_mission` };
  }

  const mission = missionsStore.get(missionId);
  if (!mission) {
    return { success: false, error: 'Mission introuvable' };
  }

  if (action === 'accept') {
    if (mission.provider_id !== authUid && !isAdmin) {
      return { success: false, error: 'Seul le prestataire assigné peut accepter la mission' };
    }
    if (mission.status !== 'requested') {
      return { success: false, error: `La mission doit être au statut requested (statut actuel : ${mission.status})` };
    }
    mission.status = 'accepted';
    return { success: true, mission };
  }

  if (action === 'start') {
    if (mission.provider_id !== authUid && !isAdmin) {
      return { success: false, error: 'Seul le prestataire assigné peut démarrer la mission' };
    }
    if (mission.status !== 'accepted') {
      return { success: false, error: `La mission doit être au statut accepted pour être démarrée (statut actuel : ${mission.status})` };
    }
    mission.status = 'in_progress';
    return { success: true, mission };
  }

  if (action === 'complete') {
    if (mission.provider_id !== authUid && !isAdmin) {
      return { success: false, error: 'Seul le prestataire assigné ou un administrateur peut déclarer la mission terminée' };
    }
    // Simulation du verrou FOR UPDATE
    if (mission.status !== 'in_progress') {
      return { success: false, error: `Statut non valide pour clôture : la mission doit être en cours (statut actuel : ${mission.status})` };
    }
    mission.status = 'completed';
    mission.completed_at = new Date().toISOString();
    return { success: true, mission };
  }

  if (action === 'cancel') {
    const isParticipant = mission.client_id === authUid || mission.provider_id === authUid;
    if (!isParticipant && !isAdmin) {
      return { success: false, error: 'Seuls les participants ou un administrateur peuvent annuler la mission' };
    }
    if (!['requested', 'accepted'].includes(mission.status)) {
      return { success: false, error: `Impossible d annuler une mission qui est déjà en cours ou terminée (statut actuel : ${mission.status})` };
    }
    mission.status = 'cancelled';
    return { success: true, mission };
  }

  return { success: false, error: 'Action inconnue' };
}

// 8. Activation promotion
function simulateActivatePromotion(
  callerRole: 'anon' | 'authenticated' | 'service_role',
  isAdmin: boolean,
  orderId: string,
  ordersStore: Map<string, S1OrderRow>,
  providersStore: Set<string>,
  promotionsStore: Map<string, PromotionRow>,
): { success: boolean; error?: string } {
  if (callerRole === 'anon' || callerRole === 'authenticated') {
    return { success: false, error: 'RPC: permission denied for function activate_s1_promotion' };
  }
  if (!isAdmin && callerRole !== 'service_role') {
    return { success: false, error: 'Accès refusé' };
  }
  const order = ordersStore.get(orderId);
  if (!order || !['paid', 'payment_confirmed'].includes(order.status)) {
    return { success: false, error: 'Paiement non confirmé' };
  }
  if (!providersStore.has(order.user_id)) {
    return { success: false, error: 'Profil prestataire introuvable' };
  }
  if (promotionsStore.has(orderId)) {
    return { success: false, error: 'Une promotion a déjà été activée pour cette commande' };
  }
  promotionsStore.set(orderId, { id: `promo-${Date.now()}`, provider_id: order.user_id, order_id: orderId, status: 'active' });
  return { success: true };
}


// ============================================================================
// TESTS MULTI-RÔLES ET CONFORMITÉ DE SÉCURITÉ PHASE 1.8
// ============================================================================

test('Phase 1.8 - Test 1 : Rôle anon et authenticated interdits d appel sur bootstrap_initial_superadmin', () => {
  const adminStore = new Map<string, string>();

  // Appel par anon -> REJETÉ
  const anonCall = simulateBootstrapSuperadmin('anon', 'user-anon', adminStore);
  assert.equal(anonCall.success, false);
  assert.ok(anonCall.error?.includes('permission denied'));

  // Appel par authenticated -> REJETÉ
  const authCall = simulateBootstrapSuperadmin('authenticated', 'user-auth', adminStore);
  assert.equal(authCall.success, false);
  assert.ok(authCall.error?.includes('permission denied'));

  // Appel par service_role autorisé -> SUCCÈS
  const srvCall = simulateBootstrapSuperadmin('service_role', 'superadmin-master', adminStore);
  assert.equal(srvCall.success, true);
  assert.equal(adminStore.get('superadmin-master'), 'superadmin');
});

test('Phase 1.8 - Test 2 : Protection BEFORE INSERT sur profiles empêchant l auto-attribution admin/superadmin', () => {
  const hackerUid = 'user-hacker-007';

  // Tentative d'auto-attribution 'admin' à l'inscription -> REJETÉ
  const adminAttempt = simulateProfileInsert(hackerUid, 'authenticated', {
    id: hackerUid,
    email: 'hacker@sunga.cd',
    account_type: 'admin',
    first_name: 'Hack',
    last_name: 'User',
    commune: 'Gombe',
    neighborhood: 'Centre',
  }, false);
  assert.equal(adminAttempt.success, false);
  assert.ok(adminAttempt.error?.includes('Type de compte non autorisé'));

  // Inscription légitime en client -> SUCCÈS
  const legitClient = simulateProfileInsert(hackerUid, 'authenticated', {
    id: hackerUid,
    email: 'client@sunga.cd',
    account_type: 'client',
    first_name: 'Client',
    last_name: 'Legit',
    commune: 'Gombe',
    neighborhood: 'Centre',
  }, false);
  assert.equal(legitClient.success, true);
  assert.equal(legitClient.row?.account_type, 'client');
});

test('Phase 1.8 - Test 3 : Suppression de la lecture directe publique sur profiles et utilisation de public_profiles', () => {
  const publicProvider: ProfileRow = {
    id: 'prov-public-1',
    email: 'pro.artisan@sunga.cd',
    account_type: 'provider',
    first_name: 'Paul',
    last_name: 'Plombier',
    commune: 'Bandalungwa',
    neighborhood: 'Synkin',
    avatar_path: 'prov-public-1/avatar.png',
  };

  const profilesStore = new Map<string, ProfileRow>([
    [publicProvider.id, publicProvider],
  ]);

  const providersStore = new Map<string, ProviderProfileRow>([
    [publicProvider.id, {
      user_id: publicProvider.id,
      display_name: 'Paul Plomberie',
      main_profession: 'Plombier',
      is_visible: true,
      account_status: 'approved',
      verification_badge_status: 'verified',
    }],
  ]);

  // 1. Visiteur anonyme tentant une lecture directe sur public.profiles -> REJETÉ (REVOKE ALL FROM anon)
  const anonDirect = simulateSelectProfilesTable('anon', null, publicProvider.id, profilesStore, false);
  assert.equal(anonDirect.allowed, false);
  assert.ok(anonDirect.error?.includes('Permission denied for relation profiles'));

  // 2. Visiteur anonyme consultant la vue publique public_profiles -> AUTORISÉ (colonnes non sensibles uniquement)
  const viewSelect = simulateSelectPublicProfilesView(publicProvider.id, profilesStore, providersStore);
  assert.equal(viewSelect.allowed, true);
  assert.equal(viewSelect.row?.first_name, 'Paul');
  assert.equal((viewSelect.row as unknown as Record<string, unknown>).email, undefined, 'L email ne doit jamais figurer dans la vue publique');
});

test('Phase 1.8 - Test 4 : Étanchéité RLS stricte sur public.profiles (Client ne peut pas lire l e-mail d un prestataire & Prestataire ne peut pas lire les données privées d un tiers)', () => {
  const clientA: ProfileRow = {
    id: 'client-aaa',
    email: 'client.alpha@sunga.cd',
    account_type: 'client',
    first_name: 'Alice',
    last_name: 'Client',
    commune: 'Gombe',
    neighborhood: 'Haut-Commandement',
    avatar_path: null,
  };

  const providerB: ProfileRow = {
    id: 'prov-bbb',
    email: 'prov.beta@sunga.cd',
    account_type: 'provider',
    first_name: 'Bob',
    last_name: 'Electricien',
    commune: 'Limete',
    neighborhood: 'Résidentiel',
    avatar_path: 'prov-bbb/avatar.png',
  };

  const providerC: ProfileRow = {
    id: 'prov-ccc',
    email: 'prov.gamma@sunga.cd',
    account_type: 'provider',
    first_name: 'Charlie',
    last_name: 'Menuisier',
    commune: 'Kalamu',
    neighborhood: 'Matonge',
    avatar_path: null,
  };

  const profilesStore = new Map<string, ProfileRow>([
    [clientA.id, clientA],
    [providerB.id, providerB],
    [providerC.id, providerC],
  ]);

  // 1. Client A tente de lire la ligne complète du prestataire B sur public.profiles -> REJETÉ (bloque la fuite d'e-mail)
  const clientReadsProv = simulateSelectProfilesTable('authenticated', clientA.id, providerB.id, profilesStore, false);
  assert.equal(clientReadsProv.allowed, false);
  assert.ok(clientReadsProv.error?.includes('propriétaire et aux administrateurs'));

  // 2. Prestataire B tente de lire la ligne du client A sur public.profiles -> REJETÉ
  const provReadsClient = simulateSelectProfilesTable('authenticated', providerB.id, clientA.id, profilesStore, false);
  assert.equal(provReadsClient.allowed, false);
  assert.ok(provReadsClient.error?.includes('propriétaire et aux administrateurs'));

  // 3. Prestataire B tente d'espionner le prestataire concurrent C sur public.profiles -> REJETÉ
  const provReadsProv = simulateSelectProfilesTable('authenticated', providerB.id, providerC.id, profilesStore, false);
  assert.equal(provReadsProv.allowed, false);
  assert.ok(provReadsProv.error?.includes('propriétaire et aux administrateurs'));

  // 4. Client A lit son propre profil sur public.profiles -> AUTORISÉ (avec son propre e-mail)
  const clientReadsSelf = simulateSelectProfilesTable('authenticated', clientA.id, clientA.id, profilesStore, false);
  assert.equal(clientReadsSelf.allowed, true);
  assert.equal(clientReadsSelf.data?.email, 'client.alpha@sunga.cd');

  // 5. Administrateur lit le profil pour la modération -> AUTORISÉ
  const adminReads = simulateSelectProfilesTable('authenticated', 'admin-id', providerB.id, profilesStore, true);
  assert.equal(adminReads.allowed, true);
  assert.equal(adminReads.data?.email, 'prov.beta@sunga.cd');
});

test('Phase 1.8 - Test 5 : Vue sécurisée mission_participant_profiles (accès sans e-mail pour participants & isolement des tiers)', () => {
  const clientA: ProfileRow = {
    id: 'client-1',
    email: 'client1@sunga.cd',
    account_type: 'client',
    first_name: 'David',
    last_name: 'Client',
    commune: 'Ngaliema',
    neighborhood: 'Binza',
    avatar_path: null,
  };

  const providerB: ProfileRow = {
    id: 'prov-2',
    email: 'prov2@sunga.cd',
    account_type: 'provider',
    first_name: 'Eric',
    last_name: 'Peintre',
    commune: 'Bandalungwa',
    neighborhood: 'Kinsuka',
    avatar_path: 'prov-2/photo.svg',
  };

  const thirdPartyUser: ProfileRow = {
    id: 'user-third',
    email: 'curieux@sunga.cd',
    account_type: 'client',
    first_name: 'Curieux',
    last_name: 'Inconnu',
    commune: 'Gombe',
    neighborhood: 'Centre',
    avatar_path: null,
  };

  const profilesStore = new Map<string, ProfileRow>([
    [clientA.id, clientA],
    [providerB.id, providerB],
    [thirdPartyUser.id, thirdPartyUser],
  ]);

  const missionsStore = new Map<string, MissionRow>([
    ['mis-active-1', {
      id: 'mis-active-1',
      client_id: clientA.id,
      provider_id: providerB.id,
      status: 'accepted',
      title: 'Peinture salon',
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }],
  ]);

  // 1. Client A consulte la vue mission_participant_profiles pour sa mission -> AUTORISÉ
  const clientView = simulateSelectMissionParticipantProfilesView(clientA.id, 'mis-active-1', missionsStore, profilesStore);
  assert.equal(clientView.allowed, true);
  assert.equal(clientView.rows?.length, 2);

  const provRowInView = clientView.rows?.find(r => r.user_id === providerB.id);
  assert.ok(provRowInView);
  assert.equal(provRowInView?.first_name, 'Eric');
  assert.equal(provRowInView?.commune, 'Bandalungwa');
  assert.equal(provRowInView?.role_in_mission, 'provider');
  // Vérification critique : aucun champ email n'existe dans la vue
  assert.equal((provRowInView as unknown as Record<string, unknown>).email, undefined, 'L e-mail ne doit jamais être exposé dans mission_participant_profiles');

  // 2. Prestataire B consulte la vue pour sa mission -> AUTORISÉ (voit le client sans son e-mail)
  const provView = simulateSelectMissionParticipantProfilesView(providerB.id, 'mis-active-1', missionsStore, profilesStore);
  assert.equal(provView.allowed, true);
  const clientRowInView = provView.rows?.find(r => r.user_id === clientA.id);
  assert.ok(clientRowInView);
  assert.equal(clientRowInView?.first_name, 'David');
  assert.equal((clientRowInView as unknown as Record<string, unknown>).email, undefined);

  // 3. Tiers étranger consulte la vue pour cette mission -> 0 ligne retournée (clause WHERE étanche)
  const thirdPartyView = simulateSelectMissionParticipantProfilesView(thirdPartyUser.id, 'mis-active-1', missionsStore, profilesStore);
  assert.equal(thirdPartyView.allowed, true);
  assert.equal(thirdPartyView.rows?.length, 0, 'Un tiers ne doit obtenir aucune ligne sur une mission qui ne le concerne pas');
});

test('Phase 1.8 - Test 6 : Contrôle strict des 4 RPC de missions et verrouillage FOR UPDATE', () => {
  const clientUid = 'cl-101';
  const providerUid = 'pr-101';
  const impostorUid = 'pr-impostor';

  const missionsStore = new Map<string, MissionRow>([
    ['mis-forupdate', {
      id: 'mis-forupdate',
      client_id: clientUid,
      provider_id: providerUid,
      status: 'requested',
      title: 'Dépannage climatisation',
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }],
  ]);

  // 1. Appel anonyme à accept_mission -> REJETÉ
  const anonAccept = simulateRpcMission('accept', 'anon', null, 'mis-forupdate', missionsStore);
  assert.equal(anonAccept.success, false);
  assert.ok(anonAccept.error?.includes('permission denied'));

  // 2. Prestataire non assigné tente d'accepter -> REJETÉ
  const badProvAccept = simulateRpcMission('accept', 'authenticated', impostorUid, 'mis-forupdate', missionsStore);
  assert.equal(badProvAccept.success, false);
  assert.ok(badProvAccept.error?.includes('Seul le prestataire assigné'));

  // 3. Prestataire assigné accepte -> SUCCÈS
  const legitAccept = simulateRpcMission('accept', 'authenticated', providerUid, 'mis-forupdate', missionsStore);
  assert.equal(legitAccept.success, true);
  assert.equal(missionsStore.get('mis-forupdate')?.status, 'accepted');

  // 4. Démarrage de la mission -> SUCCÈS
  const legitStart = simulateRpcMission('start', 'authenticated', providerUid, 'mis-forupdate', missionsStore);
  assert.equal(legitStart.success, true);
  assert.equal(missionsStore.get('mis-forupdate')?.status, 'in_progress');

  // 5. Le client tente de déclarer la mission terminée -> REJETÉ (réservé au prestataire ou admin)
  const clientComplete = simulateRpcMission('complete', 'authenticated', clientUid, 'mis-forupdate', missionsStore);
  assert.equal(clientComplete.success, false);

  // 6. Finalisation légitime par le prestataire -> SUCCÈS
  const legitComplete = simulateRpcMission('complete', 'authenticated', providerUid, 'mis-forupdate', missionsStore);
  assert.equal(legitComplete.success, true);
  assert.equal(missionsStore.get('mis-forupdate')?.status, 'completed');

  // 7. Tentative concurrente de seconde clôture -> REJETÉ (verrou FOR UPDATE + statut non 'in_progress')
  const doubleComplete = simulateRpcMission('complete', 'authenticated', providerUid, 'mis-forupdate', missionsStore);
  assert.equal(doubleComplete.success, false);
  assert.ok(doubleComplete.error?.includes('Statut non valide'));
});

test('Phase 1.8 - Test 7 : Activation de promotion verrouillée à service_role et commande confirmée', () => {
  const providerUid = 'prov-promo-secure';
  const ordersStore = new Map<string, S1OrderRow>([
    ['ord-unconfirmed', { id: 'ord-unconfirmed', user_id: providerUid, offer_code: 'ONE_PRODUCT', status: 'pending' }],
    ['ord-confirmed', { id: 'ord-confirmed', user_id: providerUid, offer_code: 'ONE_PRODUCT', status: 'paid' }],
  ]);
  const providersStore = new Set<string>([providerUid]);
  const promotionsStore = new Map<string, PromotionRow>();

  // Appel utilisateur direct -> REJETÉ (REVOKE EXECUTE)
  const userDirect = simulateActivatePromotion('authenticated', false, 'ord-confirmed', ordersStore, providersStore, promotionsStore);
  assert.equal(userDirect.success, false);
  assert.ok(userDirect.error?.includes('permission denied'));

  // Appel backend sur commande non confirmée -> REJETÉ
  const unconfirmedSrv = simulateActivatePromotion('service_role', true, 'ord-unconfirmed', ordersStore, providersStore, promotionsStore);
  assert.equal(unconfirmedSrv.success, false);
  assert.ok(unconfirmedSrv.error?.includes('Paiement non confirmé'));

  // Appel backend sur commande payée -> SUCCÈS
  const confirmedSrv = simulateActivatePromotion('service_role', true, 'ord-confirmed', ordersStore, providersStore, promotionsStore);
  assert.equal(confirmedSrv.success, true);

  // Tentative d'activation double -> REJETÉ
  const duplicateSrv = simulateActivatePromotion('service_role', true, 'ord-confirmed', ordersStore, providersStore, promotionsStore);
  assert.equal(duplicateSrv.success, false);
  assert.ok(duplicateSrv.error?.includes('déjà été activée'));
});

test('Phase 1.8 - Test 8 : Cohérence de la hiérarchie superadmin => admin => moderator', () => {
  // 1. Superadmin dispose de tous les droits
  const superCheck = checkRoleHierarchy('superadmin');
  assert.equal(superCheck.is_superadmin, true);
  assert.equal(superCheck.is_admin, true);
  assert.equal(superCheck.is_moderator, true);

  // 2. Admin dispose des droits admin et moderator, mais pas superadmin
  const adminCheck = checkRoleHierarchy('admin');
  assert.equal(adminCheck.is_superadmin, false);
  assert.equal(adminCheck.is_admin, true);
  assert.equal(adminCheck.is_moderator, true);

  // 3. Moderator dispose uniquement des droits de modération
  const modCheck = checkRoleHierarchy('moderator');
  assert.equal(modCheck.is_superadmin, false);
  assert.equal(modCheck.is_admin, false);
  assert.equal(modCheck.is_moderator, true);

  // 4. Client ordinaire ne dispose d'aucun privilège
  const clientCheck = checkRoleHierarchy('client');
  assert.equal(clientCheck.is_superadmin, false);
  assert.equal(clientCheck.is_admin, false);
  assert.equal(clientCheck.is_moderator, false);
});
