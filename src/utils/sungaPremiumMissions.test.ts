import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEMO_MISSIONS_SEED } from '../missions/missionDemoData';
import { MissionRecord, MissionWorkflowStage } from '../missions/missionTypes';
import { MissionCard, resolveMissionRowActionLabel } from '../components/missions/MissionCard';
import { MissionDetailView } from '../components/missions/MissionDetailView';
import { MissionQuotePanel } from '../components/missions/MissionQuotePanel';
import { MissionStatusBadge } from '../components/missions/MissionStatusBadge';
import { MissionTimeline } from '../components/missions/MissionTimeline';
import { WebMissionsScreen } from '../components/missions/WebMissionsScreen';
import { MissionProvider } from '../missions/MissionContext';
import {
  computeStaggerDelayMs,
  SUNGA_MOTION_TOKENS,
  SungaActionFeedback,
  SungaAnimatedCounter,
  SungaPressButton,
} from '../components/missions/SungaMotion';

const okResult = () => ({ success: true });

function cloneMission(overrides: Partial<MissionRecord> = {}): MissionRecord {
  const base = DEMO_MISSIONS_SEED[0];
  return {
    ...base,
    id: 'mission-test-1',
    reference: 'MIS-TEST-2026-001',
    title: 'Réparation fuite salle de bain',
    description: 'Fuite persistante sous le lavabo principal nécessitant un diagnostic rapide.',
    serviceCategory: 'Plomberie',
    locationLabel: 'Gombe, Avenue des Aviateurs',
    preferredDate: '2026-12-28',
    indicativeBudget: 45,
    indicativeBudgetCurrency: 'USD',
    stage: 'requested',
    sqlStatus: 'requested',
    agreedAmount: null,
    agreedCurrency: null,
    quote: null,
    counterOffer: null,
    disputes: [],
    timeline: [
      {
        id: 'evt-1',
        type: 'request_created',
        actorRole: 'client',
        actorName: base.client.fullName,
        label: 'Demande de mission créée',
        detail: 'Fuite salle de bain',
        statusSnapshot: 'requested',
        timestamp: '2026-12-24T09:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

test('SUNGA Motion respecte le référentiel de durées et la protection prefers-reduced-motion', () => {
  assert.ok(SUNGA_MOTION_TOKENS.microMs >= 120 && SUNGA_MOTION_TOKENS.microMs <= 180);
  assert.ok(SUNGA_MOTION_TOKENS.componentMs >= 180 && SUNGA_MOTION_TOKENS.componentMs <= 260);
  assert.ok(SUNGA_MOTION_TOKENS.panelMs >= 240 && SUNGA_MOTION_TOKENS.panelMs <= 320);
  assert.equal(computeStaggerDelayMs(0), 0);
  assert.equal(
    computeStaggerDelayMs(50),
    SUNGA_MOTION_TOKENS.maxStaggerItems * SUNGA_MOTION_TOKENS.staggerStepMs,
  );

  const counterHtml = renderToStaticMarkup(
    React.createElement(SungaAnimatedCounter, { value: 42 }),
  );
  assert.match(counterHtml, /tabular-nums/);
  assert.match(counterHtml, />42</);

  const feedbackHtml = renderToStaticMarkup(
    React.createElement(SungaActionFeedback, {
      tone: 'success',
      message: 'Devis envoyé',
      detail: 'En attente du client',
    }),
  );
  assert.match(feedbackHtml, /role="status"/);
  assert.match(feedbackHtml, /Devis envoyé/);

  const errorHtml = renderToStaticMarkup(
    React.createElement(SungaActionFeedback, {
      tone: 'error',
      message: 'Action refusée',
    }),
  );
  assert.match(errorHtml, /role="alert"/);

  const buttonHtml = renderToStaticMarkup(
    React.createElement(SungaPressButton, { variant: 'primary', children: 'Envoyer' }),
  );
  assert.match(buttonHtml, /sunga-pressable/);
  assert.match(buttonHtml, /bg-\[#FF7A00\]/);

  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf-8');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.sunga-screen-enter/);
  assert.match(css, /\.sunga-list-item-enter/);
  assert.match(css, /\.sunga-panel-enter/);
  assert.match(css, /\.sunga-sheet-enter/);
});

test('MissionStatusBadge couvre tous les statuts avec icônes explicites et sans point pulsant', () => {
  const stages: MissionWorkflowStage[] = [
    'requested',
    'awaiting_response',
    'quote_sent',
    'quote_accepted',
    'accepted',
    'in_progress',
    'work_declared_completed',
    'completed',
    'cancelled',
    'disputed',
  ];

  for (const stage of stages) {
    const plain = renderToStaticMarkup(
      React.createElement(MissionStatusBadge, { stage, variant: 'plain', compact: true }),
    );
    const subtle = renderToStaticMarkup(
      React.createElement(MissionStatusBadge, { stage, variant: 'subtle', compact: false }),
    );
    assert.match(plain, /<svg/);
    assert.match(subtle, /<svg/);
    assert.equal(plain.includes('animate-pulse'), false);
    assert.equal(subtle.includes('animate-pulse'), false);
  }
});

test('MissionCard affiche titre, catégorie, client, localisation, date, montant, statut et action contextuelle', () => {
  const requested = cloneMission({ stage: 'requested' });
  const requestedAction = resolveMissionRowActionLabel(requested, 'provider');
  assert.equal(requestedAction.label, 'Proposer un devis');
  assert.equal(requestedAction.emphasized, true);

  const html = renderToStaticMarkup(
    React.createElement(MissionCard, {
      mission: requested,
      role: 'provider',
      onOpen: () => {},
      showDivider: true,
    }),
  );

  assert.match(html, /Réparation fuite salle de bain/);
  assert.match(html, /Plomberie/);
  assert.match(html, /Gombe, Avenue des Aviateurs/);
  assert.match(html, /À définir/);
  assert.match(html, /Proposer un devis/);
  assert.match(html, /Nouvelle/);

  assert.equal(
    resolveMissionRowActionLabel(cloneMission({ stage: 'accepted' }), 'provider').label,
    'Démarrer',
  );
  assert.equal(
    resolveMissionRowActionLabel(cloneMission({ stage: 'in_progress' }), 'provider').label,
    'Déclarer terminé',
  );
  assert.equal(
    resolveMissionRowActionLabel(cloneMission({ stage: 'completed' }), 'provider').label,
    'Voir le détail',
  );
});

test('MissionDetailView respecte l ordre professionnel en 7 sections et n anticipe aucun statut', () => {
  const mission = cloneMission({ stage: 'requested' });
  const html = renderToStaticMarkup(
    React.createElement(MissionDetailView, {
      mission,
      role: 'provider',
      onBack: () => {},
      onSubmitQuote: okResult,
      onAcceptQuote: okResult,
      onDeclineQuote: okResult,
      onSendCounterOffer: okResult,
      onAcceptCounterOffer: okResult,
      onDeclineCounterOffer: okResult,
      onAcceptRequest: okResult,
      onDeclineRequest: okResult,
      onStartMission: okResult,
      onDeclareCompleted: okResult,
      onConfirmCompleted: okResult,
      onCancel: okResult,
      onReportDispute: okResult,
    }),
  );

  const posRef = html.indexOf('MIS-TEST-2026-001');
  const posTitle = html.indexOf('Réparation fuite salle de bain');
  const posClient = html.indexOf('Client');
  const posLoc = html.indexOf('Localisation');
  const posBudget = html.indexOf('Budget et proposition commerciale');
  const posHistory = html.indexOf('Historique chronologique');
  const posActions = html.indexOf('Actions disponibles');

  assert.ok(posRef >= 0 && posTitle > posRef);
  assert.ok(posClient > posTitle);
  assert.ok(posLoc > posClient);
  assert.ok(posBudget > posLoc);
  assert.ok(posHistory > posBudget);
  assert.ok(posActions > posHistory);
  assert.equal(html.includes('Mission acceptée'), false);
  assert.equal(html.includes('Mission terminée'), false);
});

test('MissionQuotePanel propose montant, devise segmentée USD/FC, délai et conditions facultatives', () => {
  const mission = cloneMission({ stage: 'requested' });
  const html = renderToStaticMarkup(
    React.createElement(MissionQuotePanel, {
      mission,
      role: 'provider',
      onSubmitQuote: okResult,
      onAcceptQuote: okResult,
      onDeclineQuote: okResult,
      onSendCounterOffer: okResult,
      onAcceptCounterOffer: okResult,
      onDeclineCounterOffer: okResult,
    }),
  );

  assert.match(html, /Budget indicatif du client/);
  assert.match(html, /Montant proposé \*/);
  assert.match(html, /aria-label="Devise du devis"/);
  assert.match(html, />USD</);
  assert.match(html, />FC</);
  assert.match(html, /Description de la prestation \*/);
  assert.match(html, /Délai estimé \*/);
  assert.match(html, /Conditions \(facultatif\)/);
  assert.match(html, /Envoyer le devis/);
});

test('MissionTimeline gère l état vide et l affichage chronologique complet', () => {
  const emptyHtml = renderToStaticMarkup(
    React.createElement(MissionTimeline, { events: [] }),
  );
  assert.match(emptyHtml, /Aucun événement enregistré/);

  const populatedHtml = renderToStaticMarkup(
    React.createElement(MissionTimeline, {
      events: [
        {
          id: 'e2',
          type: 'quote_sent',
          actorRole: 'provider',
          actorName: 'Patrick Kabila',
          label: 'Devis envoyé',
          detail: '40 USD · 1 jour',
          timestamp: '2026-12-24T11:00:00.000Z',
        },
        {
          id: 'e1',
          type: 'request_created',
          actorRole: 'client',
          actorName: 'Aline Mwamba',
          label: 'Demande de mission créée',
          timestamp: '2026-12-24T09:00:00.000Z',
        },
      ],
    }),
  );

  assert.ok(
    populatedHtml.indexOf('Demande de mission créée') <
      populatedHtml.indexOf('Devis envoyé'),
  );
  assert.match(populatedHtml, /40 USD · 1 jour/);
  assert.match(populatedHtml, /Prestataire/);
  assert.match(populatedHtml, /Client/);
});

test('WebMissionsScreen affiche la sélection par onglets épurés, la recherche et les filtres avancés', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      MissionProvider,
      null,
      React.createElement(WebMissionsScreen, { lockedRole: 'provider' }),
    ),
  );

  assert.match(html, /Mes missions/);
  assert.match(html, /Suivi des demandes, devis et interventions/);
  assert.match(html, /Toutes/);
  assert.match(html, /En attente/);
  assert.match(html, /En cours/);
  assert.match(html, /Terminées/);
  assert.match(html, /aria-label="Rechercher une mission"/);
  assert.match(html, /aria-label="Filtres avancés"/);
  assert.equal(html.includes('grid-cols-3 gap-2.5'), false);
});
