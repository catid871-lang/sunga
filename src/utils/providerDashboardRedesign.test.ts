import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserProfileState } from '../data/sungaMockData';
import {
  formatProviderRevenueLines,
  ProviderDashboard,
  resolveProviderVerificationState,
} from '../spaces/provider/ProviderDashboard';
import { ProviderNavigation } from '../spaces/provider/ProviderNavigation';
import { ProviderEarningsSummary } from '../spaces/provider/ProviderServices';

function buildProfile(overrides: Partial<UserProfileState> = {}): UserProfileState {
  const baseDetails: UserProfileState['providerDetails'] = {
    displayName: 'Patrick Kabila',
    mainProfession: 'Plombier',
    categoryName: 'Plomberie',
    skills: 'Sanitaire',
    yearsExperience: '6 ans',
    description: 'Interventions rapides et soignées.',
    indicativeRates: 'À partir de 25 USD',
    interventionZone: 'Gombe, Lingwala',
    availability: 'Lun - Sam',
    videoDemoLabel: '',
    portfolioLabels: [],
    isVerifiedDemo: false,
    isVisible: false,
    accountStatus: 'pending',
    verificationBadgeStatus: 'unverified',
  };

  return {
    accountType: 'provider',
    lastName: 'Kabila',
    middleName: '',
    firstName: 'Patrick',
    dialCode: '+243',
    phoneDigits: '810000000',
    commune: 'Gombe',
    quartier: 'Socimat',
    joinedDemoDate: '2026-01-10',
    ...overrides,
    providerDetails: {
      ...baseDetails,
      ...(overrides.providerDetails ?? {}),
    },
  };
}

function buildEarnings(
  overrides: Partial<ProviderEarningsSummary> = {},
): ProviderEarningsSummary {
  return {
    completedCount: 0,
    inProgressCount: 0,
    incomingRequestsCount: 0,
    totalCompletedFc: 0,
    totalCompletedUsd: 0,
    completedMissions: [],
    ...overrides,
  };
}

function renderDashboard(
  profile: UserProfileState,
  options: {
    servicesCount?: number;
    areasCount?: number;
    isAbsenceEnabled?: boolean;
    earnings?: ProviderEarningsSummary;
    isLoadingData?: boolean;
    warnings?: readonly string[];
  } = {},
): string {
  return renderToStaticMarkup(
    React.createElement(ProviderDashboard, {
      profile,
      servicesCount: options.servicesCount ?? 0,
      areasCount: options.areasCount ?? 0,
      isAbsenceEnabled: options.isAbsenceEnabled ?? false,
      earnings: options.earnings ?? buildEarnings(),
      onNavigateRoute: () => {},
      onOpenWorkspaceTab: () => {},
      onOpenSungaOne: () => {},
      isLoadingData: options.isLoadingData ?? false,
      warnings: options.warnings ?? [],
    }),
  );
}

test('resolveProviderVerificationState garde le compte actif sans badge Vérifié et bloque strictement un compte suspendu', () => {
  const unverified = resolveProviderVerificationState({
    accountStatus: 'active',
    verificationBadgeStatus: 'unverified',
    isVisible: true,
  });
  assert.equal(unverified.tone, 'active');
  assert.equal(unverified.isVerified, false);
  assert.equal(unverified.isPublicVisible, true);
  assert.equal(unverified.title, 'Profil actif · Badge optionnel');
  assert.equal(unverified.actionLabel, 'Demander le badge vérifié');

  const pendingBadge = resolveProviderVerificationState({
    accountStatus: 'approved',
    verificationBadgeStatus: 'pending',
    isVisible: true,
  });
  assert.equal(pendingBadge.tone, 'active');
  assert.equal(pendingBadge.isVerified, false);
  assert.equal(pendingBadge.isPublicVisible, true);
  assert.equal(pendingBadge.title, 'Profil actif · Badge optionnel');
  assert.equal(pendingBadge.actionLabel, 'Suivre ma demande');

  const rejectedBadge = resolveProviderVerificationState({
    accountStatus: 'active',
    verificationBadgeStatus: 'rejected',
    isVisible: true,
  });
  assert.equal(rejectedBadge.tone, 'active');
  assert.equal(rejectedBadge.isVerified, false);
  assert.equal(rejectedBadge.isPublicVisible, true);

  const verified = resolveProviderVerificationState({
    accountStatus: 'approved',
    verificationBadgeStatus: 'verified',
    isVisible: true,
  });
  assert.equal(verified.tone, 'verified');
  assert.equal(verified.isVerified, true);
  assert.equal(verified.isPublicVisible, true);
  assert.equal(verified.title, 'Compte vérifié');
  assert.equal(verified.visibilityLabel, 'Visible dans la recherche');
  assert.equal(verified.actionLabel, 'Voir mon dossier');

  const suspended = resolveProviderVerificationState({
    accountStatus: 'suspended',
    verificationBadgeStatus: 'verified',
    isVisible: true,
  });
  assert.equal(suspended.tone, 'suspended');
  assert.equal(suspended.isVerified, false);
  assert.equal(suspended.isPublicVisible, false);
  assert.equal(suspended.title, 'Compte suspendu');
});

test('État 1 : compte prestataire non vérifié reste actif mais ne montre jamais Vérifié même si isVerifiedDemo est true', () => {
  const html = renderDashboard(
    buildProfile({
      providerDetails: {
        ...buildProfile().providerDetails,
        accountStatus: 'active',
        verificationBadgeStatus: 'unverified',
        isVerifiedDemo: true,
        isVisible: true,
      },
    }),
  );

  assert.match(html, /Profil actif · Badge optionnel/);
  assert.match(html, /Visible dans la recherche/);
  assert.match(html, /Demander le badge vérifié/);
  assert.equal(html.includes('Validation en attente'), false);
  assert.equal(html.includes('Compte vérifié'), false);
  assert.equal(html.includes('Badge vérifié actif'), false);
  assert.match(html, /Patrick Kabila/);
  assert.match(html, /Plomberie/);
  assert.match(html, /Gombe, Socimat/);
  assert.match(html, /SUNGA ONE Professionnel/);
});

test('État 2 : compte prestataire vérifié affiche le statut confirmé et le bouton Voir mon dossier', () => {
  const html = renderDashboard(
    buildProfile({
      providerDetails: {
        ...buildProfile().providerDetails,
        accountStatus: 'approved',
        verificationBadgeStatus: 'verified',
        isVisible: true,
      },
    }),
    { servicesCount: 4, areasCount: 3, isAbsenceEnabled: true },
  );

  assert.match(html, /Compte vérifié/);
  assert.match(html, /Visible dans la recherche/);
  assert.match(html, /Voir mon dossier/);
  assert.match(html, /Badge vérifié actif · Message d’absence activé/);
  assert.match(html, /4 prestations publiées/);
  assert.match(html, /3 communes couvertes/);
  assert.match(html, /Mode absence activé/);
});

test('État 3 : compte sans prestation publiée affiche Aucune prestation publiée', () => {
  const html = renderDashboard(buildProfile(), { servicesCount: 0, areasCount: 0 });
  assert.match(html, /Aucune prestation publiée/);
  assert.match(html, /Commune principale active/);
  assert.match(html, /Disponible aux demandes/);
});

test('État 4 : compte avec demandes reçues et missions en cours affiche les vrais compteurs', () => {
  const html = renderDashboard(buildProfile(), {
    servicesCount: 2,
    earnings: buildEarnings({
      incomingRequestsCount: 2,
      inProgressCount: 3,
      completedCount: 1,
      totalCompletedUsd: 120,
    }),
  });

  assert.match(html, /Demandes reçues/);
  assert.match(html, /Missions en cours/);
  assert.match(html, /text-\[#FF7A00\]/);
  assert.match(html, /1 mission clôturée/);
  assert.match(html, /120/);
  assert.match(html, /USD/);
});

test('État 5 : compte sans revenus affiche 0 FC et gère les revenus bi-devises explicitement', () => {
  const zeroLines = formatProviderRevenueLines({
    totalCompletedFc: 0,
    totalCompletedUsd: 0,
  });
  assert.deepEqual(zeroLines, [{ amount: '0', unit: 'FC' }]);

  const dualLines = formatProviderRevenueLines({
    totalCompletedFc: 150000,
    totalCompletedUsd: 80,
  });
  assert.equal(dualLines.length, 2);
  assert.equal(dualLines[0].unit, 'FC');
  assert.equal(dualLines[1].unit, 'USD');

  const htmlZero = renderDashboard(buildProfile(), { earnings: buildEarnings() });
  assert.match(htmlZero, /0<\/span> <span[^>]*>FC<\/span>/);
  assert.match(htmlZero, /Aucune mission clôturée/);

  const htmlDual = renderDashboard(buildProfile(), {
    earnings: buildEarnings({
      completedCount: 5,
      totalCompletedFc: 150000,
      totalCompletedUsd: 80,
    }),
  });
  assert.match(htmlDual, /FC/);
  assert.match(htmlDual, /USD/);
  assert.match(htmlDual, /5 missions clôturées/);
});

test('État 6 : ProviderNavigation conserve les 5 onglets et affiche les badges de notifications non lues', () => {
  const html = renderToStaticMarkup(
    React.createElement(ProviderNavigation, {
      activeRoute: 'dashboard',
      onSelectRoute: () => {},
      unreadChatCount: 12,
      pendingMissionsCount: 3,
    }),
  );

  assert.match(html, /aria-current="page"/);
  assert.match(html, /Tableau pro/);
  assert.match(html, /Prestations/);
  assert.match(html, /Missions/);
  assert.match(html, /Messages/);
  assert.match(html, /Profil pro/);
  assert.match(html, /3 notifications/);
  assert.match(html, /12 notifications/);
  assert.match(html, />9\+</);
  assert.match(html, />3</);
});

test('ProviderDashboard gère l avertissement réel et la localisation sans champ city inventé', () => {
  const noLocationHtml = renderDashboard(
    buildProfile({
      commune: '',
      quartier: '',
      providerDetails: {
        ...buildProfile().providerDetails,
        interventionZone: 'Limete',
      },
    }),
    { warnings: ['Certaines statistiques sont temporairement indisponibles.'] },
  );

  assert.match(noLocationHtml, /Limete/);
  assert.match(noLocationHtml, /Certaines statistiques sont temporairement indisponibles\./);
  assert.match(noLocationHtml, /role="status"/);
});
