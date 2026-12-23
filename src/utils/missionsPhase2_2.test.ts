import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isValidLocalMissionNotification,
  isValidLocalMissionRecord,
  localDemoMissionAdapter,
} from '../missions/localMissionAdapter';
import { DEMO_CLIENT_PARTICIPANT, DEMO_MISSIONS_SEED } from '../missions/missionDemoData';
import {
  createNotificationFromRealtimeEvent,
  localNoopMissionRealtimeAdapter,
  MISSION_EVENT_CATEGORY_MAP,
  MISSION_EVENT_DEFAULT_TITLES,
  MISSION_REALTIME_EVENT_TYPES,
} from '../missions/missionEvents';
import {
  acceptCounterOffer,
  acceptMissionQuote,
  canPerformMissionAction,
  confirmMissionCompleted,
  createMissionRecord,
  declareWorkCompleted,
  declineMissionQuote,
  isRealBackendMission,
  MISSION_ALLOWED_TRANSITIONS,
  reportMissionDispute,
  resolveMissionDataSourceLabel,
  sendCounterOffer,
  startMissionWork,
  submitQuoteToMission,
  verifyMissionParticipantAccess,
} from '../missions/missionRules';
import { createMissionApplicationService } from '../missions/missionService';
import { MissionNotification, MissionRecord, MissionServiceAdapter } from '../missions/missionTypes';
import {
  createSupabaseMissionAdapter,
  mapSupabaseMissionRowToRecord,
  MISSING_MISSION_BACKEND_DEPENDENCIES,
  VERIFIED_MISSION_RPCS,
} from '../missions/supabaseMissionAdapter';

const PROVIDER_USER = {
  id: 'prov-phase22-1',
  fullName: 'Patrick Nzuzi',
  initials: 'PN',
  commune: 'Limete',
  quartier: 'Industriel',
  profession: 'Électricien',
};

const INTRUDER_ID = 'user-intruder-999';

function createSampleMission(
  overrides?: Parameters<typeof createMissionRecord>[2],
): MissionRecord {
  const res = createMissionRecord(
    {
      client: DEMO_CLIENT_PARTICIPANT,
      provider: PROVIDER_USER,
      title: 'Réparation tableau électrique principal',
      description: 'Le disjoncteur différentiel saute dès la mise en route de la cuisine.',
      serviceCategory: 'Électricité',
      indicativeBudget: 50,
      indicativeBudgetCurrency: 'USD',
      preferredDate: '2026-12-28',
      locationLabel: 'Gombe, Socimat',
      attachments: [{ id: 'att-1', name: 'tableau.jpg', mimeType: 'image/jpeg', sizeBytes: 120000 }],
    },
    '2026-12-23T08:00:00.000Z',
    overrides,
  );
  assert.equal(res.success, true);
  assert.ok(res.mission);
  return res.mission;
}

describe('SUNGA Phase 2.2 — Architecture, règles strictes et adaptateurs Missions', () => {
  describe('1. Matrice centrale des transitions & contrôle d’appartenance', () => {
    it('déclare chaque action métier avec rôle, états sources et état SQL/RPC', () => {
      assert.ok(Object.keys(MISSION_ALLOWED_TRANSITIONS).length >= 14);
      assert.equal(MISSION_ALLOWED_TRANSITIONS.accept_request.backendRpc, 'accept_mission');
      assert.equal(MISSION_ALLOWED_TRANSITIONS.start_mission.backendRpc, 'start_mission');
      assert.equal(MISSION_ALLOWED_TRANSITIONS.cancel.backendRpc, 'cancel_mission');
      assert.equal(MISSION_ALLOWED_TRANSITIONS.send_quote.requiresBackendMigration, true);
      assert.equal(MISSION_ALLOWED_TRANSITIONS.confirm_completed.requiresBackendMigration, true);
    });

    it('bloque un utilisateur qui n’est ni le client ni le prestataire de la mission', () => {
      const m = createSampleMission();
      const accessClient = verifyMissionParticipantAccess(m, 'client', INTRUDER_ID);
      assert.equal(accessClient.allowed, false);
      assert.equal(accessClient.errorCode, 'UNAUTHORIZED_PARTICIPANT');

      const acceptByIntruder = submitQuoteToMission(
        m,
        'provider',
        {
          amount: 45,
          currency: 'USD',
          description: 'Tentative par un compte prestataire tiers non assigné.',
          estimatedDelay: '3 heures',
        },
        '2026-12-23T09:00:00.000Z',
        INTRUDER_ID,
      );
      assert.equal(acceptByIntruder.success, false);
      assert.equal(acceptByIntruder.errorCode, 'UNAUTHORIZED_PARTICIPANT');

      const validOwner = verifyMissionParticipantAccess(m, 'provider', PROVIDER_USER.id);
      assert.equal(validOwner.allowed, true);
    });

    it('interdit d’accepter un devis refusé même en cas de statut incohérent', () => {
      const m0 = createSampleMission();
      const quoted = submitQuoteToMission(m0, 'provider', {
        amount: 60,
        currency: 'USD',
        description: 'Diagnostic complet et remplacement du disjoncteur.',
        estimatedDelay: '1 demi-journée',
      });
      assert.ok(quoted.mission);

      const declined = declineMissionQuote(quoted.mission, 'client', 'Tarif trop élevé');
      assert.ok(declined.mission);
      assert.equal(declined.mission.quote?.status, 'declined');

      // Simulation d'un état corrompu où stage resterait à quote_sent malgré un devis refusé
      const corrupted: MissionRecord = { ...declined.mission, stage: 'quote_sent' };
      const attempt = acceptMissionQuote(corrupted, 'client');
      assert.equal(attempt.success, false);
      assert.equal(attempt.errorCode, 'INVALID_TRANSITION');
    });
  });

  describe('2. Métadonnées optionnelles & historique structuré devis / contre-offres', () => {
    it('valide et conserve catégorie, budget indicatif et pièces jointes', () => {
      const m = createSampleMission();
      assert.equal(m.serviceCategory, 'Électricité');
      assert.equal(m.indicativeBudget, 50);
      assert.equal(m.indicativeBudgetCurrency, 'USD');
      assert.equal(m.attachments?.length, 1);
      assert.equal(m.timeline[0].statusSnapshot, 'requested');

      const invalidBudget = createMissionRecord({
        client: DEMO_CLIENT_PARTICIPANT,
        provider: PROVIDER_USER,
        title: 'Test budget invalide',
        description: 'Description suffisamment longue pour valider le budget.',
        indicativeBudget: -10,
        indicativeBudgetCurrency: 'USD',
      });
      assert.equal(invalidBudget.success, false);
      assert.equal(invalidBudget.errorCode, 'INVALID_INPUT');
    });

    it('conserve l’historique complet des versions de devis et contre-offres', () => {
      const m0 = createSampleMission();
      const q1 = submitQuoteToMission(m0, 'provider', {
        amount: 80,
        currency: 'USD',
        description: 'Première estimation incluant contrôle complet.',
        estimatedDelay: '1 jour',
      });
      assert.ok(q1.mission);
      assert.equal(q1.mission.quoteHistory?.length, 1);

      const q2 = submitQuoteToMission(q1.mission, 'provider', {
        amount: 70,
        currency: 'USD',
        description: 'Estimation révisée après précisions du client.',
        estimatedDelay: '6 heures',
      });
      assert.ok(q2.mission);
      assert.equal(q2.mission.quoteHistory?.length, 2);
      assert.equal(q2.mission.quoteHistory?.[0].amount, 80);
      assert.equal(q2.mission.quoteHistory?.[1].amount, 70);

      const co = sendCounterOffer(q2.mission, 'client', {
        amount: 55,
        currency: 'USD',
        estimatedDelay: 'Demain matin',
        note: 'Je fournis le disjoncteur neuf moi-même.',
      });
      assert.ok(co.mission);
      assert.equal(co.mission.counterOfferHistory?.length, 1);

      const coAccepted = acceptCounterOffer(co.mission, 'provider');
      assert.ok(coAccepted.mission);
      assert.equal(coAccepted.mission.counterOfferHistory?.length, 2);
      assert.equal(coAccepted.mission.counterOfferHistory?.[1].status, 'accepted');
      assert.equal(coAccepted.mission.quoteHistory?.[2].status, 'accepted');
      assert.equal(coAccepted.mission.agreedAmount, 55);
    });

    it('empêche une mission annulée d’être déclarée terminée ou redémarrée', () => {
      const m0 = createSampleMission();
      const q = submitQuoteToMission(m0, 'provider', {
        amount: 40,
        currency: 'USD',
        description: 'Intervention standard sur tableau électrique.',
        estimatedDelay: '2 heures',
      });
      assert.ok(q.mission);
      const accepted = acceptMissionQuote(q.mission, 'client');
      assert.ok(accepted.mission);
      const started = startMissionWork(accepted.mission, 'provider');
      assert.ok(started.mission);
      const declared = declareWorkCompleted(started.mission, 'provider');
      assert.ok(declared.mission);
      const completed = confirmMissionCompleted(declared.mission, 'client');
      assert.ok(completed.mission);

      assert.equal(canPerformMissionAction(completed.mission, 'provider', 'start_mission').allowed, false);
      assert.equal(
        canPerformMissionAction(completed.mission, 'provider', 'declare_completed').allowed,
        false,
      );
      const postDispute = reportMissionDispute(completed.mission, 'client', {
        reason: 'quality_issue',
        description: 'Le problème électrique est réapparu le lendemain matin.',
      });
      assert.equal(postDispute.success, true);
      assert.equal(postDispute.mission?.stage, 'completed');
      assert.equal(postDispute.mission?.disputes.length, 1);
    });
  });

  describe('3. Distinction stricte des sources de données & validation défensive locale', () => {
    it('distingue local_demo, local_persisted et supabase_remote', () => {
      const demo = createSampleMission({ dataSource: 'local_demo', isDemo: true });
      const localUser = createSampleMission({ dataSource: 'local_persisted', isDemo: false });
      const remote = mapSupabaseMissionRowToRecord({
        id: '11111111-1111-1111-1111-111111111111',
        client_id: 'cli-1',
        provider_id: 'pro-1',
        status: 'requested',
        title: 'Mission distante test',
        description: 'Données mappées depuis une ligne SQL.',
        completed_at: null,
        created_at: '2026-12-23T08:00:00.000Z',
        updated_at: '2026-12-23T08:00:00.000Z',
      });

      assert.equal(isRealBackendMission(demo), false);
      assert.equal(isRealBackendMission(localUser), false);
      assert.equal(isRealBackendMission(remote), true);

      assert.equal(resolveMissionDataSourceLabel('local_demo'), 'Démonstration locale');
      assert.equal(resolveMissionDataSourceLabel('local_persisted'), 'Enregistré sur cet appareil');
      assert.equal(resolveMissionDataSourceLabel('supabase_remote'), 'Synchronisé backend');

      // Le validateur local accepte local_demo et local_persisted mais rejette supabase_remote
      assert.equal(isValidLocalMissionRecord(demo), true);
      assert.equal(isValidLocalMissionRecord(localUser), true);
      assert.equal(isValidLocalMissionRecord(remote), false);
      assert.equal(isValidLocalMissionRecord({ id: 'corrupt', stage: 'invalid_stage' }), false);
    });

    it('valide les notifications locales sans mélanger les sources', () => {
      const demoNotif: MissionNotification = {
        id: 'n-1',
        missionId: 'm-1',
        missionReference: 'MIS-LOC-1',
        targetRole: 'client',
        title: 'Titre',
        body: 'Message',
        category: 'status',
        isRead: false,
        createdAt: '2026-12-23T08:00:00.000Z',
        isDemo: true,
        dataSource: 'local_demo',
      };
      const remoteNotif: MissionNotification = {
        ...demoNotif,
        isDemo: false,
        dataSource: 'supabase_remote',
      };
      assert.equal(isValidLocalMissionNotification(demoNotif), true);
      assert.equal(isValidLocalMissionNotification(remoteNotif), false);
      assert.equal(localDemoMissionAdapter.capabilities?.supportsQuotes, true);
      assert.equal(localDemoMissionAdapter.capabilities?.supportsRealtimeNotifications, false);
    });
  });

  describe('4. Adaptateur Supabase strictement conforme au SQL local', () => {
    it('documente exactement les 4 RPC SQL vérifiées et toutes les dépendances manquantes', () => {
      assert.deepEqual(Object.keys(VERIFIED_MISSION_RPCS), [
        'accept_mission',
        'start_mission',
        'complete_mission',
        'cancel_mission',
      ]);
      const depIds = MISSING_MISSION_BACKEND_DEPENDENCIES.map((d) => d.id);
      assert.ok(depIds.includes('missions_extended_columns'));
      assert.ok(depIds.includes('mission_quotes_table'));
      assert.ok(depIds.includes('mission_counter_offers_table'));
      assert.ok(depIds.includes('mission_disputes_table'));
      assert.ok(depIds.includes('mission_events_table'));
      assert.ok(depIds.includes('mission_client_completion_confirmation'));
      assert.ok(depIds.includes('mission_notifications_realtime'));
      assert.ok(depIds.includes('mission_attachments_storage'));
    });

    it('mappe une ligne public.missions sans inventer de noms ni d’historique fictif', () => {
      const mapped = mapSupabaseMissionRowToRecord(
        {
          id: '22222222-2222-2222-2222-222222222222',
          client_id: 'cli-real-1',
          provider_id: 'pro-real-1',
          status: 'accepted',
          title: 'Dépannage plomberie',
          description: null,
          completed_at: null,
          created_at: '2026-12-23T08:00:00.000Z',
          updated_at: '2026-12-23T09:00:00.000Z',
        },
        [
          {
            mission_id: '22222222-2222-2222-2222-222222222222',
            mission_status: 'accepted',
            user_id: 'cli-real-1',
            first_name: 'Grâce',
            last_name: 'Kabila',
            commune: 'Gombe',
            neighborhood: 'Socimat',
            avatar_path: null,
            account_type: 'client',
            role_in_mission: 'client',
          },
        ],
      );

      assert.equal(mapped.isDemo, false);
      assert.equal(mapped.dataSource, 'supabase_remote');
      assert.equal(mapped.client.fullName, 'Grâce Kabila');
      assert.equal(mapped.provider.fullName, '');
      assert.deepEqual(mapped.timeline, []);
      assert.deepEqual(mapped.disputes, []);
    });

    it('reste strictement bloqué sans client et refuse les écritures en masse et dépendances manquantes', async () => {
      const adapter = createSupabaseMissionAdapter();
      assert.equal(adapter.isSynchronized, false);
      assert.deepEqual(await adapter.loadMissions(), []);
      await assert.rejects(() => adapter.saveMissions([]), /RPC dédiées/);

      const missingQuotes = adapter.executeMissingDependencyOperation('mission_quotes_table');
      assert.equal(missingQuotes.success, false);
      assert.equal(missingQuotes.requiresBackend, true);
      assert.equal(missingQuotes.errorCode, 'MISSING_BACKEND_DEPENDENCY');
      assert.equal(missingQuotes.missingDependency, 'public.mission_quotes');
    });
  });

  describe('5. Service applicatif découplé & contrat temps réel (9 événements)', () => {
    it('fonctionne avec un adaptateur mémoire personnalisé sans toucher localStorage', async () => {
      let storedMissions: readonly MissionRecord[] = [...DEMO_MISSIONS_SEED];
      let storedNotifs: readonly MissionNotification[] = [];
      const memoryAdapter: MissionServiceAdapter = {
        mode: 'local_persisted',
        isSynchronized: false,
        capabilities: localDemoMissionAdapter.capabilities,
        loadMissions: async () => storedMissions,
        saveMissions: async (m) => {
          storedMissions = m;
        },
        loadNotifications: async () => storedNotifs,
        saveNotifications: async (n) => {
          storedNotifs = n;
        },
      };

      const service = createMissionApplicationService(memoryAdapter);
      assert.equal(service.isDemoMode, false);
      assert.equal(service.mode, 'local_persisted');
      assert.equal(service.realtimeConnected, false);

      const created = service.createMission({
        client: DEMO_CLIENT_PARTICIPANT,
        provider: PROVIDER_USER,
        title: 'Pose prise murale chambre',
        description: 'Installation de deux prises murales doubles encastrées.',
      });
      assert.equal(created.success, true);
      assert.equal(created.mission?.dataSource, 'local_persisted');
      assert.equal(created.mission?.isDemo, false);

      await service.saveMissions([created.mission!, ...storedMissions]);
      const reloaded = await service.loadState();
      assert.equal(reloaded.missions.length, DEMO_MISSIONS_SEED.length + 1);
    });

    it('bloque honnêtement les opérations non supportées sur l’adaptateur Supabase déconnecté', () => {
      const remoteService = createMissionApplicationService(createSupabaseMissionAdapter());
      const sample = createSampleMission();
      const res = remoteService.submitQuote(sample, 'provider', {
        amount: 40,
        currency: 'USD',
        description: 'Tentative sur un adaptateur distant déconnecté.',
        estimatedDelay: '2 heures',
      });
      assert.equal(res.success, false);
      assert.equal(res.requiresBackend, true);
      assert.equal(res.errorCode, 'BACKEND_DISCONNECTED');
    });

    it('couvre tous les événements de notification et garde le transport local déconnecté', () => {
      assert.equal(localNoopMissionRealtimeAdapter.isConnected, false);
      assert.equal(localNoopMissionRealtimeAdapter.mode, 'local_only');
      for (const evtType of MISSION_REALTIME_EVENT_TYPES) {
        assert.ok(MISSION_EVENT_CATEGORY_MAP[evtType]);
        assert.ok(MISSION_EVENT_DEFAULT_TITLES[evtType]);
      }
      const notif = createNotificationFromRealtimeEvent(
        {
          eventId: 'evt-test-1',
          type: 'dispute_resolved',
          missionId: 'm-1',
          missionReference: 'MIS-1',
          actorRole: 'provider',
          targetRole: 'client',
          payload: {},
          occurredAt: '2026-12-23T10:00:00.000Z',
          dataSource: 'local_persisted',
        },
        'Litige clôturé avec accord.',
      );
      assert.equal(notif.category, 'dispute');
      assert.equal(notif.isDemo, false);
      assert.equal(notif.eventType, 'dispute_resolved');
    });
  });
});
