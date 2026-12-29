import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_DEMO_PROFILE } from '../../data/sungaMockData';
import { SungaI18nProvider } from '../../i18n';
import { ProviderDashboard } from './ProviderDashboard';

const BASE_EARNINGS = {
  incomingRequestsCount: 2,
  inProgressCount: 3,
  completedCount: 1,
  totalCompletedFc: 0,
  totalCompletedUsd: 30,
  completedMissions: [],
};

function renderDashboard(verified = false) {
  const profile = {
    ...DEFAULT_DEMO_PROFILE,
    accountType: 'provider' as const,
    firstName: 'Christian',
    lastName: 'Mulamba',
    commune: 'Gombe',
    quartier: 'Socimat',
    providerDetails: {
      ...DEFAULT_DEMO_PROFILE.providerDetails,
      displayName: 'Christian Mulamba',
      verificationBadgeStatus: verified ? 'verified' : 'unverified',
      accountStatus: 'active',
      isVisible: true,
    },
  };

  return renderToStaticMarkup(
    React.createElement(
      SungaI18nProvider,
      null,
      React.createElement(ProviderDashboard, {
        profile,
        servicesCount: 4,
        areasCount: 2,
        isAbsenceEnabled: false,
        earnings: BASE_EARNINGS,
        onNavigateRoute: () => {},
        onOpenWorkspaceTab: () => {},
        onOpenSungaOne: () => {},
        onOpenRealisations: () => {},
        onOpenLive: () => {},
      }),
    ),
  );
}

test('ProviderDashboard places SUNGA header above untouched EditorialHomeZone and removes gear/bell', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderDashboard.tsx'),
    'utf8',
  );
  const headerIdx = src.indexOf('<header');
  const editorialIdx = src.indexOf('<EditorialHomeZone audience="provider" />');
  assert.ok(headerIdx > 0 && editorialIdx > headerIdx, 'SUNGA header must appear above EditorialHomeZone');
  assert.doesNotMatch(src, /provider-notifications-bell-btn/);
  assert.doesNotMatch(src, /NotificationBellButton/);
  assert.doesNotMatch(src, /airtel/i);
  assert.doesNotMatch(src, /#E40000/i);

  const html = renderDashboard(false);
  assert.match(html, /data-testid="provider-hero-card"/);
  assert.match(html, /data-testid="provider-activity-block"/);
  assert.match(html, /data-testid="provider-shortcuts-section"/);
  assert.doesNotMatch(html, /data-testid="provider-notifications-bell-btn"/);
  assert.doesNotMatch(html, /Profil actif · Badge optionnel/);
  assert.doesNotMatch(html, /Demander le badge vérifié/);
  assert.match(html, /30/);
  assert.match(html, /USD/);
});

test('ProviderDashboard displays VerifiedBlueBadge only when account is verified', () => {
  const unverifiedHtml = renderDashboard(false);
  const verifiedHtml = renderDashboard(true);
  assert.doesNotMatch(unverifiedHtml, /aria-label="Utilisateur vérifié"/);
  assert.match(verifiedHtml, /aria-label="Utilisateur vérifié"/);
});

test('ProviderNavigation enforces exact 5-slot order (Tableau pro, Messages, +, Notifications, Profil pro) and gliding indicator', () => {
  const navSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderNavigation.tsx'),
    'utf8',
  );
  assert.match(navSrc, /grid-cols-5/);
  assert.match(navSrc, /data-testid="provider-nav-active-indicator"/);
  assert.match(navSrc, /id:\s*['"]notifications['"]/);
  assert.match(navSrc, /provider-nav-create/);
  assert.doesNotMatch(navSrc, /id:\s*['"]missions['"]/);
  assert.doesNotMatch(navSrc, /id:\s*['"]services['"]/);

  const jsxNavOrder = [
    navSrc.indexOf('leftItems.map(renderTab)'),
    navSrc.indexOf('provider-nav-create'),
    navSrc.indexOf('rightItems.map(renderTab)'),
  ];
  assert.ok(
    jsxNavOrder[0] > 0 && jsxNavOrder[1] > jsxNavOrder[0] && jsxNavOrder[2] > jsxNavOrder[1],
    'Expected leftItems -> provider-nav-create -> rightItems in JSX',
  );
  const arrayOrder = [
    navSrc.indexOf("id: 'dashboard'"),
    navSrc.indexOf("id: 'chat'"),
    navSrc.indexOf("id: 'notifications'"),
    navSrc.indexOf("id: 'profile'"),
  ];
  assert.ok(
    arrayOrder.every((idx, i) => idx > 0 && (i === 0 || idx > arrayOrder[i - 1])),
    `Expected exact array order dashboard < chat < notifications < profile, got ${arrayOrder.join(', ')}`,
  );

  const clientNavSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebBottomNavigation.tsx'),
    'utf8',
  );
  assert.match(clientNavSrc, /grid-cols-5/);
  assert.doesNotMatch(clientNavSrc, /provider-nav-create/);
  assert.doesNotMatch(clientNavSrc, /id:\s*['"]notifications['"]/);

  const missionsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/missions/WebMissionsScreen.tsx'),
    'utf8',
  );
  assert.match(missionsSrc, /effectiveRole === 'provider'\s*\?\s*\(\s*<section[\s\S]*?data-testid="provider-missions-summary"/);
});

test('Official SUNGA ONE icon replaces old cropped asset across SUNGA ONE entry points', () => {
  const officialSrc = '/assets/aistudio/file_000000003f44920899a0b1d875146bc9_080070c5.png';
  const brandSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SungaOneBrand.tsx'),
    'utf8',
  );
  assert.ok(brandSrc.includes(officialSrc));
  assert.doesNotMatch(brandSrc, /509e2de9b86ff255cb81d589aaae0442/);
  assert.doesNotMatch(brandSrc, /dark:invert/);

  const html = renderDashboard(false);
  assert.ok(html.includes(officialSrc));
  const matches = html.match(new RegExp(officialSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? [];
  assert.ok(matches.length >= 2, `Expected official icon in unified shortcut and dark card, got ${matches.length}`);

  const notifSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/settings/NotificationsSettings.tsx'),
    'utf8',
  );
  assert.match(notifSrc, /<SungaOneBrand/);
  assert.doesNotMatch(notifSrc, /polygon points="12 2 15\.09/);

  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebSettingsScreen.tsx'),
    'utf8',
  );
  assert.doesNotMatch(settingsSrc, /ICON_PATHS\.one/);
  assert.match(settingsSrc, /<SungaOneBrand/);

  const s1CenterSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/S1CenterComponents.tsx'),
    'utf8',
  );
  assert.match(s1CenterSrc, /SUNGA_ONE_ICON_SRC/);
});

test('Unified Raccourcis grid contains exact 8 uniform 26px shortcuts without Mes réalisations, Messages, Profil public, or Paramètres', () => {
  const html = renderDashboard(false);
  const gridMatch = html.match(
    /data-testid="provider-shortcuts-grid"[\s\S]*?<\/section>/,
  );
  assert.ok(gridMatch, 'Expected unified Raccourcis grid section');
  const gridHtml = gridMatch[0];

  assert.match(gridHtml, /grid-cols-4/);
  const expectedIds = [
    'missions',
    'services',
    'availability',
    'pricing',
    'areas',
    'live',
    'earnings',
    'sunga_one',
  ];
  for (const id of expectedIds) {
    assert.match(gridHtml, new RegExp(`data-testid="provider-shortcut-${id}"`));
  }
  for (const excludedId of ['realisations', 'messages', 'profile', 'public_profile', 'settings']) {
    assert.doesNotMatch(gridHtml, new RegExp(`data-testid="provider-shortcut-${excludedId}"`));
  }
  assert.doesNotMatch(gridHtml, /Mes réalisations/);
  assert.doesNotMatch(gridHtml, /Profil public/);
  assert.doesNotMatch(gridHtml, /lucide-chevron-right/);
  assert.match(gridHtml, /h-\[26px\] w-\[26px\]/);
  assert.match(gridHtml, /sunga-shortcut-press/);
  assert.doesNotMatch(gridHtml, /h-10 w-10/);

  const sungaOneShortcut = gridHtml.match(
    /data-testid="provider-shortcut-sunga_one"[\s\S]*?<\/button>/,
  );
  assert.ok(sungaOneShortcut, 'Expected SUNGA ONE unified shortcut button');
  assert.match(sungaOneShortcut[0], /mix-blend-multiply/);
  assert.doesNotMatch(sungaOneShortcut[0], /bg-\[#000000\]/);
  assert.doesNotMatch(sungaOneShortcut[0], /bg-\[#F4F4F1\]/);

  assert.match(html, /SUNGA ONE Professionnel/);
  assert.match(html, /Accéder à SUNGA ONE/);
});

test('ProviderLayout exposes create menu with 3 real actions, provider permission check, and Soft Motion transitions', () => {
  const layoutSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderLayout.tsx'),
    'utf8',
  );
  assert.match(layoutSrc, /safeRoute === 'notifications'/);
  assert.match(layoutSrc, /variant="inline"/);
  assert.match(layoutSrc, /canCreateContent\s*=\s*role === 'provider' && Boolean\(profile\.authUserId\)/);
  assert.match(layoutSrc, /data-testid="provider-create-menu"/);
  assert.match(layoutSrc, /data-testid="provider-create-action-video"/);
  assert.match(layoutSrc, /data-testid="provider-create-action-live"/);
  assert.match(layoutSrc, /data-testid="provider-create-action-realisations"/);
  assert.match(layoutSrc, /Publier une vidéo/);
  assert.match(layoutSrc, /Programmer ou lancer un Live/);
  assert.match(layoutSrc, /Mes réalisations/);
  assert.match(layoutSrc, /sunga-sheet-enter/);
  assert.match(layoutSrc, /sunga-sheet-exit/);
  assert.match(layoutSrc, /sunga-backdrop-enter/);
  assert.match(layoutSrc, /sunga-backdrop-exit/);
  assert.match(layoutSrc, /initialAction=\{realisationsAction\}/);
  assert.match(layoutSrc, /initialTab=\{liveInitialTab\}/);
  assert.match(layoutSrc, /onOpenSettings=\{\(\) => onSelectRoute\('settings'\)\}/);

  const profileViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/profile/ProviderPublicProfileView.tsx'),
    'utf8',
  );
  assert.match(profileViewSrc, /data-testid="provider-profile-menu-btn"/);
  assert.match(profileViewSrc, /data-testid="provider-profile-menu-settings"/);
  assert.match(profileViewSrc, /sunga-sheet-enter/);
});
