import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { localDemoMissionAdapter } from '../missions/localMissionAdapter';
import { DEMO_CLIENT_PARTICIPANT, DEMO_MISSIONS_SEED } from '../missions/missionDemoData';
import {
  acceptCounterOffer,
  acceptMissionQuote,
  acceptMissionRequest,
  cancelMission,
  computeMissionSummaryMetrics,
  confirmMissionCompleted,
  countActionableMissions,
  createMissionRecord,
  declareWorkCompleted,
  declineCounterOffer,
  declineMissionQuote,
  declineMissionRequest,
  filterMissionsForClient,
  filterMissionsForProvider,
  getMissionActionHint,
  reportMissionDispute,
  resolveMissionDisplayData,
  resolveMissionPrimaryAction,
  sendCounterOffer,
  sortMissionsByActionPriority,
  startMissionWork,
  submitQuoteToMission,
} from '../missions/missionRules';
import { MissionRecord } from '../missions/missionTypes';
import {
  createUnavailableSupabaseOperation,
  NOT_CONNECTED_ERROR,
  supabaseMissionAdapterPlaceholder,
} from '../missions/supabaseMissionAdapter';

const TEST_PROVIDER = {
  id: 'prov-test-1',
  fullName: 'Jean-Paul Mbuyi',
  initials: 'JM',
  commune: 'Gombe',
  quartier: 'Batetela',
  profession: 'Plombier',
};

function makeBaseMission(timestamp = '2026-12-22T10:00:00.000Z'): MissionRecord {
  const res = createMissionRecord(
    {
      client: DEMO_CLIENT_PARTICIPANT,
      provider: TEST_PROVIDER,
      title: 'Remplacement robinet cuisine',
      description: 'Le robinet de la cuisine fuit fortement depuis ce matin.',
      preferredDate: '2026-12-24',
      locationLabel: 'Gombe, Socimat',
    },
    timestamp,
  );
  assert.equal(res.success, true);
  assert.ok(res.mission);
  return res.mission;
}

describe('SUNGA Phase 2 — Module Missions', () => {
  describe('1. Création de demande de mission', () => {
    it('crée une mission locale valide au statut requested', () => {
      const m = makeBaseMission();
      assert.equal(m.stage, 'requested');
      assert.equal(m.sqlStatus, 'requested');
      assert.equal(m.isDemo, true);
      assert.equal(m.dataSource, 'local_demo');
      assert.equal(m.completedAt, null);
      assert.equal(m.agreedAmount, null);
      assert.equal(m.timeline.length, 1);
      assert.equal(m.timeline[0].type, 'request_created');
      assert.match(m.reference, /^MIS-LOC-/);
    });

    it('rejette un client identique au prestataire', () => {
      const res = createMissionRecord({
        client: DEMO_CLIENT_PARTICIPANT,
        provider: DEMO_CLIENT_PARTICIPANT,
        title: 'Test auto-mission',
        description: 'Description suffisamment longue pour le test.',
      });
      assert.equal(res.success, false);
      assert.ok(res.error);
    });

    it('rejette un titre ou une description trop courte', () => {
      const shortTitle = createMissionRecord({
        client: DEMO_CLIENT_PARTICIPANT,
        provider: TEST_PROVIDER,
        title: 'Fu',
        description: 'Description suffisamment longue pour le test.',
      });
      assert.equal(shortTitle.success, false);

      const shortDesc = createMissionRecord({
        client: DEMO_CLIENT_PARTICIPANT,
        provider: TEST_PROVIDER,
        title: 'Fuite évier',
        description: 'Court',
      });
      assert.equal(shortDesc.success, false);
    });
  });

  describe('2. Gestion des devis & révision avant acceptation', () => {
    it('permet au prestataire d’envoyer puis réviser un devis avant acceptation', () => {
      const m0 = makeBaseMission();
      const sendRes = submitQuoteToMission(
        m0,
        'provider',
        {
          amount: 45,
          currency: 'USD',
          description: 'Remplacement complet du robinet et vérification du joint.',
          estimatedDelay: '2 heures',
          conditions: 'Pièce neuve à la charge du client.',
        },
        '2026-12-22T10:10:00.000Z',
      );
      assert.equal(sendRes.success, true);
      assert.ok(sendRes.mission?.quote);
      assert.equal(sendRes.mission.stage, 'quote_sent');
      assert.equal(sendRes.mission.sqlStatus, 'requested');
      assert.equal(sendRes.mission.quote.version, 1);
      assert.equal(sendRes.mission.quote.status, 'sent');

      // Révision avant acceptation
      const revRes = submitQuoteToMission(
        sendRes.mission,
        'provider',
        {
          amount: 120000,
          currency: 'FC',
          description: 'Remplacement complet avec raccord flexible renforcé inclus.',
          estimatedDelay: '3 heures',
        },
        '2026-12-22T10:20:00.000Z',
      );
      assert.equal(revRes.success, true);
      assert.ok(revRes.mission?.quote);
      assert.equal(revRes.mission.quote.version, 2);
      assert.equal(revRes.mission.quote.currency, 'FC');
      assert.equal(revRes.mission.quote.amount, 120000);
      assert.equal(revRes.mission.quote.status, 'revised');
    });

    it('interdit au client d’envoyer un devis', () => {
      const m0 = makeBaseMission();
      const res = submitQuoteToMission(m0, 'client', {
        amount: 30,
        currency: 'USD',
        description: 'Tentative non autorisée par le client.',
        estimatedDelay: '1 jour',
      });
      assert.equal(res.success, false);
    });

    it('valide le montant minimal en FC et interdit un montant nul ou négatif', () => {
      const m0 = makeBaseMission();
      const tooLowFc = submitQuoteToMission(m0, 'provider', {
        amount: 500,
        currency: 'FC',
        description: 'Montant FC trop bas pour validation.',
        estimatedDelay: '1 heure',
      });
      assert.equal(tooLowFc.success, false);

      const negative = submitQuoteToMission(m0, 'provider', {
        amount: -10,
        currency: 'USD',
        description: 'Montant négatif interdit.',
        estimatedDelay: '1 heure',
      });
      assert.equal(negative.success, false);
    });

    it('permet au client d’accepter un devis et bloque toute modification ultérieure', () => {
      const m0 = makeBaseMission();
      const quoted = submitQuoteToMission(m0, 'provider', {
        amount: 50,
        currency: 'USD',
        description: 'Pose robinet neuf et test d’étanchéité complet.',
        estimatedDelay: '2 heures',
      });
      assert.ok(quoted.mission);

      const accepted = acceptMissionQuote(quoted.mission, 'client', '2026-12-22T11:00:00.000Z');
      assert.equal(accepted.success, true);
      assert.ok(accepted.mission);
      assert.equal(accepted.mission.stage, 'quote_accepted');
      assert.equal(accepted.mission.sqlStatus, 'accepted');
      assert.equal(accepted.mission.agreedAmount, 50);
      assert.equal(accepted.mission.agreedCurrency, 'USD');
      assert.ok(accepted.mission.acceptedAt);

      const editAfterAccept = submitQuoteToMission(accepted.mission, 'provider', {
        amount: 90,
        currency: 'USD',
        description: 'Tentative de modification après acceptation.',
        estimatedDelay: '2 heures',
      });
      assert.equal(editAfterAccept.success, false);
    });

    it('permet au client de refuser un devis et replace la mission en awaiting_response', () => {
      const m0 = makeBaseMission();
      const quoted = submitQuoteToMission(m0, 'provider', {
        amount: 80,
        currency: 'USD',
        description: 'Devis initial avant négociation avec le client.',
        estimatedDelay: '1 journée',
      });
      assert.ok(quoted.mission);

      const declined = declineMissionQuote(quoted.mission, 'client', 'Hors budget');
      assert.equal(declined.success, true);
      assert.ok(declined.mission);
      assert.equal(declined.mission.stage, 'awaiting_response');
      assert.equal(declined.mission.sqlStatus, 'requested');
      assert.equal(declined.mission.quote?.status, 'declined');
    });
  });

  describe('3. Contre-offres', () => {
    it('gère une contre-offre client acceptée par le prestataire et bloque l’auto-validation', () => {
      const m0 = makeBaseMission();
      const quoted = submitQuoteToMission(m0, 'provider', {
        amount: 60,
        currency: 'USD',
        description: 'Devis initial pour réparation plomberie cuisine.',
        estimatedDelay: '1 journée',
      });
      assert.ok(quoted.mission);

      const co = sendCounterOffer(quoted.mission, 'client', {
        amount: 45,
        currency: 'USD',
        estimatedDelay: 'Demain matin',
        note: 'Pouvez-vous ajuster le tarif si je fournis le joint ?',
      });
      assert.equal(co.success, true);
      assert.ok(co.mission?.counterOffer);

      // Le client ne peut pas accepter sa propre contre-offre
      const selfAccept = acceptCounterOffer(co.mission, 'client');
      assert.equal(selfAccept.success, false);

      // Le prestataire accepte -> montant convenu mis à jour
      const accepted = acceptCounterOffer(co.mission, 'provider');
      assert.equal(accepted.success, true);
      assert.ok(accepted.mission);
      assert.equal(accepted.mission.stage, 'quote_accepted');
      assert.equal(accepted.mission.agreedAmount, 45);
      assert.equal(accepted.mission.agreedCurrency, 'USD');
      assert.equal(accepted.mission.counterOffer?.status, 'accepted');
    });

    it('permet de refuser une contre-offre tout en conservant le devis consultable', () => {
      const m0 = makeBaseMission();
      const quoted = submitQuoteToMission(m0, 'provider', {
        amount: 60,
        currency: 'USD',
        description: 'Devis initial pour réparation plomberie cuisine.',
        estimatedDelay: '1 journée',
      });
      assert.ok(quoted.mission);

      const co = sendCounterOffer(quoted.mission, 'client', {
        amount: 40,
        currency: 'USD',
        estimatedDelay: 'Demain',
        note: 'Budget limité ce mois-ci.',
      });
      assert.ok(co.mission);

      const declined = declineCounterOffer(co.mission, 'provider');
      assert.equal(declined.success, true);
      assert.ok(declined.mission);
      assert.equal(declined.mission.stage, 'quote_sent');
      assert.equal(declined.mission.quote?.status, 'sent');
      assert.equal(declined.mission.counterOffer?.status, 'declined');
    });
  });

  describe('4. Cycle de vie strict & transitions interdites', () => {
    it('enchaîne le parcours complet accept -> start -> declare_completed -> confirm_completed', () => {
      const m0 = makeBaseMission();

      const accepted = acceptMissionRequest(m0, 'provider', '2026-12-22T11:00:00.000Z');
      assert.equal(accepted.success, true);
      assert.ok(accepted.mission);
      assert.equal(accepted.mission.stage, 'accepted');
      assert.equal(accepted.mission.sqlStatus, 'accepted');

      const started = startMissionWork(accepted.mission, 'provider', '2026-12-22T12:00:00.000Z');
      assert.equal(started.success, true);
      assert.ok(started.mission);
      assert.equal(started.mission.stage, 'in_progress');
      assert.equal(started.mission.sqlStatus, 'in_progress');

      const declared = declareWorkCompleted(started.mission, 'provider', '2026-12-22T14:00:00.000Z');
      assert.equal(declared.success, true);
      assert.ok(declared.mission);
      assert.equal(declared.mission.stage, 'work_declared_completed');
      assert.equal(declared.mission.sqlStatus, 'in_progress');
      assert.equal(declared.mission.completedAt, null);

      const confirmed = confirmMissionCompleted(declared.mission, 'client', '2026-12-22T15:00:00.000Z');
      assert.equal(confirmed.success, true);
      assert.ok(confirmed.mission);
      assert.equal(confirmed.mission.stage, 'completed');
      assert.equal(confirmed.mission.sqlStatus, 'completed');
      assert.equal(confirmed.mission.completedAt, '2026-12-22T15:00:00.000Z');
    });

    it('bloque toutes les transitions incohérentes et les mauvais rôles', () => {
      const m0 = makeBaseMission();

      // Impossible de démarrer ou terminer directement depuis requested
      assert.equal(startMissionWork(m0, 'provider').success, false);
      assert.equal(declareWorkCompleted(m0, 'provider').success, false);
      assert.equal(confirmMissionCompleted(m0, 'client').success, false);

      // Le client ne peut pas accepter/démarrer/déclarer terminé
      assert.equal(acceptMissionRequest(m0, 'client').success, false);
      const accepted = acceptMissionRequest(m0, 'provider');
      assert.ok(accepted.mission);
      assert.equal(startMissionWork(accepted.mission, 'client').success, false);
      assert.equal(declareWorkCompleted(accepted.mission, 'provider').success, false);

      // Le prestataire ne peut pas confirmer la clôture finale à la place du client
      const started = startMissionWork(accepted.mission, 'provider');
      assert.ok(started.mission);
      const declared = declareWorkCompleted(started.mission, 'provider');
      assert.ok(declared.mission);
      assert.equal(confirmMissionCompleted(declared.mission, 'provider').success, false);

      // Une fois terminée, aucune annulation ou redémarrage n’est permis
      const completed = confirmMissionCompleted(declared.mission, 'client');
      assert.ok(completed.mission);
      assert.equal(startMissionWork(completed.mission, 'provider').success, false);
      assert.equal(
        cancelMission(completed.mission, 'client', { reason: 'Tentative annulation tardive' }).success,
        false,
      );
    });
  });

  describe('5. Annulation, refus et signalement de litiges', () => {
    it('exige un motif obligatoire pour annuler ou refuser', () => {
      const m0 = makeBaseMission();
      assert.equal(cancelMission(m0, 'client', { reason: 'non' }).success, false);
      assert.equal(declineMissionRequest(m0, 'provider', 'court').success, false);

      const declined = declineMissionRequest(
        m0,
        'provider',
        'Indisponible toute la semaine en cours.',
      );
      assert.equal(declined.success, true);
      assert.ok(declined.mission);
      assert.equal(declined.mission.stage, 'cancelled');
      assert.equal(declined.mission.sqlStatus, 'cancelled');
      assert.equal(declined.mission.declinedByProvider, true);

      // Mission annulée figée
      assert.equal(acceptMissionRequest(declined.mission, 'provider').success, false);
    });

    it('interdit l’annulation directe dès que la mission est en cours', () => {
      const m0 = makeBaseMission();
      const accepted = acceptMissionRequest(m0, 'provider');
      assert.ok(accepted.mission);
      const started = startMissionWork(accepted.mission, 'provider');
      assert.ok(started.mission);

      const cancelRes = cancelMission(started.mission, 'client', {
        reason: 'Je veux annuler pendant les travaux.',
      });
      assert.equal(cancelRes.success, false);
    });

    it('place les litiges à pending_resolution sans arbitrage administratif simulé', () => {
      const m0 = makeBaseMission();
      // Pas de litige tant que non acceptée
      assert.equal(
        reportMissionDispute(m0, 'client', {
          reason: 'quality_issue',
          description: 'Description détaillée du problème signalé.',
        }).success,
        false,
      );

      const accepted = acceptMissionRequest(m0, 'provider');
      assert.ok(accepted.mission);
      const started = startMissionWork(accepted.mission, 'provider');
      assert.ok(started.mission);

      const disputeRes = reportMissionDispute(started.mission, 'client', {
        reason: 'quality_issue',
        description: 'La fuite est toujours présente après la première intervention.',
      });
      assert.equal(disputeRes.success, true);
      assert.ok(disputeRes.mission);
      assert.equal(disputeRes.mission.stage, 'disputed');
      assert.equal(disputeRes.mission.disputes.length, 1);
      assert.equal(disputeRes.mission.disputes[0].status, 'pending_resolution');
    });
  });

  describe('6. Séparation stricte démo locale / Supabase déconnecté', () => {
    it('marque toutes les données seedées comme local_demo et isDemo: true', () => {
      assert.ok(DEMO_MISSIONS_SEED.length >= 8);
      for (const m of DEMO_MISSIONS_SEED) {
        assert.equal(m.isDemo, true);
        assert.equal(m.dataSource, 'local_demo');
      }
      assert.equal(localDemoMissionAdapter.mode, 'local_demo');
      assert.equal(localDemoMissionAdapter.isSynchronized, false);
    });

    it('maintient l’adaptateur Supabase strictement déconnecté', async () => {
      assert.equal(supabaseMissionAdapterPlaceholder.mode, 'supabase_remote');
      assert.equal(supabaseMissionAdapterPlaceholder.isSynchronized, false);
      const remoteLoaded = await supabaseMissionAdapterPlaceholder.loadMissions();
      assert.equal(remoteLoaded.length, 0);

      await assert.rejects(
        () => supabaseMissionAdapterPlaceholder.saveMissions([]),
        new RegExp(NOT_CONNECTED_ERROR.slice(0, 20)),
      );

      const unavailable = createUnavailableSupabaseOperation();
      assert.equal(unavailable.success, false);
      assert.equal(unavailable.requiresBackend, true);
    });
  });

  describe('7. Filtres Client/Prestataire, recherche et compteur', () => {
    it('filtre correctement les vues client et prestataire', () => {
      assert.equal(filterMissionsForClient(DEMO_MISSIONS_SEED, 'all').length, DEMO_MISSIONS_SEED.length);
      assert.equal(filterMissionsForClient(DEMO_MISSIONS_SEED, 'quotes_received').length, 1);
      assert.equal(filterMissionsForClient(DEMO_MISSIONS_SEED, 'completed').length, 1);
      assert.equal(filterMissionsForClient(DEMO_MISSIONS_SEED, 'cancelled').length, 1);

      assert.equal(filterMissionsForProvider(DEMO_MISSIONS_SEED, 'new_requests').length, 1);
      assert.equal(filterMissionsForProvider(DEMO_MISSIONS_SEED, 'pending').length, 1);
      assert.equal(filterMissionsForProvider(DEMO_MISSIONS_SEED, 'quotes_sent').length, 1);
      assert.equal(filterMissionsForProvider(DEMO_MISSIONS_SEED, 'accepted').length, 1);
      assert.equal(filterMissionsForProvider(DEMO_MISSIONS_SEED, 'in_progress').length, 2);

      // Recherche par métier / référence
      const searchPlombier = filterMissionsForClient(DEMO_MISSIONS_SEED, 'all', 'plombier');
      assert.ok(searchPlombier.length >= 1);
      const searchRef = filterMissionsForClient(DEMO_MISSIONS_SEED, 'all', 'MIS-LOC-2026-1003');
      assert.equal(searchRef.length, 1);

      // Compteurs d'actions
      assert.equal(countActionableMissions(DEMO_MISSIONS_SEED, 'client'), 2);
      assert.equal(countActionableMissions(DEMO_MISSIONS_SEED, 'provider'), 3);
    });
  });

  describe('8. Règle navigation 5 onglets & palette officielle SUNGA', () => {
    it('conserve exactement 5 onglets principaux sans Missions et bannit le bleu/jaune des statuts', async () => {
      const { MAIN_TABS } = await import('./sungaLogic');
      const { MISSION_STAGE_META } = await import('../missions/missionRules');

      assert.deepEqual([...MAIN_TABS], ['home', 'search', 'chat', 'profile', 'settings']);
      assert.equal(MAIN_TABS.includes('missions' as never), false);

      const allClasses = Object.values(MISSION_STAGE_META)
        .flatMap((m) => [m.bgClass, m.textClass, m.borderClass])
        .join(' ');
      assert.equal(allClasses.includes('#0A4DFF'), false);
      assert.equal(allClasses.includes('#FFC800'), false);
    });
  });

  describe('9. Refonte Missions — Indicateurs, tri prioritaire, données fidèles et actions', () => {
    it('calcule exactement les 3 indicateurs (En attente, En cours, Terminées) depuis les données réelles', () => {
      const metrics = computeMissionSummaryMetrics(DEMO_MISSIONS_SEED);
      assert.equal(metrics.pending, 3); // demo-mis-001 (requested), 002 (awaiting_response), 003 (quote_sent)
      assert.equal(metrics.inProgress, 3); // demo-mis-004 (quote_accepted), 005 (in_progress), 006 (work_declared_completed)
      assert.equal(metrics.completed, 1); // demo-mis-007 (completed)
    });

    it('priorise les missions nécessitant une action selon le rôle actif', () => {
      const sortedClient = sortMissionsByActionPriority(DEMO_MISSIONS_SEED, 'client');
      assert.equal(sortedClient[0].stage === 'quote_sent' || sortedClient[0].stage === 'work_declared_completed', true);

      const sortedProvider = sortMissionsByActionPriority(DEMO_MISSIONS_SEED, 'provider');
      assert.equal(
        ['requested', 'awaiting_response', 'quote_accepted', 'accepted'].includes(sortedProvider[0].stage),
        true,
      );
    });

    it('affiche « À définir » sans montant et ne fabrique jamais de nom ou de date absents', () => {
      const blankMission: MissionRecord = {
        ...makeBaseMission(),
        preferredDate: null,
        updatedAt: '',
        agreedAmount: null,
        agreedCurrency: null,
        quote: null,
        provider: {
          id: 'prov-empty',
          fullName: '   ',
          initials: '',
          commune: '',
        },
      };
      const display = resolveMissionDisplayData(blankMission, 'client');
      assert.equal(display.amountLabel, 'À définir');
      assert.equal(display.interlocutorName, null);
      assert.equal(display.dateLabel, null);
      assert.equal(display.professionLabel, null);
    });

    it('retourne une seule action principale autorisée selon rôle et statut', () => {
      const requested = DEMO_MISSIONS_SEED.find((m) => m.stage === 'requested')!;
      const quoteAccepted = DEMO_MISSIONS_SEED.find((m) => m.stage === 'quote_accepted')!;
      const inProgress = DEMO_MISSIONS_SEED.find((m) => m.stage === 'in_progress')!;
      const declaredDone = DEMO_MISSIONS_SEED.find((m) => m.stage === 'work_declared_completed')!;
      const completed = DEMO_MISSIONS_SEED.find((m) => m.stage === 'completed')!;

      assert.equal(resolveMissionPrimaryAction(requested, 'provider')?.action, 'accept_request');
      assert.equal(resolveMissionPrimaryAction(requested, 'client'), null);
      assert.equal(resolveMissionPrimaryAction(quoteAccepted, 'provider')?.action, 'start_mission');
      assert.equal(resolveMissionPrimaryAction(inProgress, 'provider')?.action, 'declare_completed');
      assert.equal(resolveMissionPrimaryAction(declaredDone, 'client')?.action, 'confirm_completed');
      assert.equal(resolveMissionPrimaryAction(declaredDone, 'provider'), null);
      assert.equal(resolveMissionPrimaryAction(completed, 'client'), null);
      assert.equal(getMissionActionHint(declaredDone, 'client'), 'Fin à confirmer');
    });
  });
});
