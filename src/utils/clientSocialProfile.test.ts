import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SungaI18nProvider } from '../i18n';
import { SungaThemeProvider } from '../theme/ThemeContext';
import { MissionProvider } from '../missions/MissionContext';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  UserProfileState,
} from '../data/sungaMockData';
import { ClientSocialProfileView } from '../components/profile/ClientSocialProfileView';
import { NotificationsSettings } from '../components/settings/NotificationsSettings';
import { ClientDashboard } from '../spaces/client/ClientDashboard';
import { ChatCorrespondentPanel } from '../components/main/ChatCorrespondentPanel';

const CLIENT_PROFILE: UserProfileState = {
  ...DEFAULT_DEMO_PROFILE,
  accountType: 'client',
  isVisitor: false,
  firstName: 'Cayo',
  middleName: 'Katanga',
  lastName: 'Cayo',
  commune: 'Gombe',
  quartier: 'Centre-ville',
  authUserId: 'client-test-1',
};

function wrapWithProviders(node: React.ReactElement) {
  return React.createElement(
    SungaThemeProvider,
    null,
    React.createElement(
      SungaI18nProvider,
      null,
      React.createElement(MissionProvider, null, node),
    ),
  );
}

test('ClientSocialProfileView matches reference design and has zero Missions tabs or counters', () => {
  const html = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(ClientSocialProfileView, {
        profile: CLIENT_PROFILE,
        favoriteProviderIds: ['prov-1'],
        clientReviews: [],
        missions: [],
        onBack: () => {},
        onOpenSettings: () => {},
        onEditProfile: () => {},
        onUpdateProfile: () => {},
        onOpenMyQr: () => {},
        onOpenQrScanner: () => {},
      }),
    ),
  );

  assert.match(html, /Cayo Katanga Cayo/);
  assert.match(html, /Client · SUNGA/);
  assert.match(html, /favori/);
  assert.match(html, /avis/);
  assert.match(html, /Modifier le profil/);
  assert.match(html, /Partager/);
  assert.match(html, /aria-label="Retour"/);
  assert.match(html, /aria-label="Paramètres"/);
  assert.match(html, /aria-label="Changer la couverture"/);
  assert.match(html, /aria-label="Changer la photo"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, />Favoris</);
  assert.match(html, />Avis</);
  assert.doesNotMatch(html, /mission/i);
});

test('WebSettingsScreen guards Mes missions strictly for providers', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebSettingsScreen.tsx'),
    'utf8',
  );
  assert.match(src, /if\s*\(isMissionsOpen\s*&&\s*isProvider\)/);
  assert.match(src, /\{isProvider\s*\?\s*\(\s*<button[\s\S]*?t\.ui\.myMissions/);
  assert.match(src, /<NotificationsSettings\s+lockedRole=\{lockedRole\}\s*\/>/);
});

test('NotificationsSettings hides Missions category for clients and keeps it for providers', () => {
  const clientHtml = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(NotificationsSettings, { lockedRole: 'client' }),
    ),
  );
  assert.doesNotMatch(clientHtml, /Missions\s*(?:&amp;|&|et)\s*interventions/i);

  const providerHtml = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(NotificationsSettings, { lockedRole: 'provider' }),
    ),
  );
  assert.match(providerHtml, /Missions\s*(?:&amp;|&|et)\s*interventions/i);
});

test('ClientDashboard has no Missions button or counter', () => {
  const html = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(ClientDashboard, {
        firstName: 'Cayo',
        userCommune: 'Gombe',
        isVisitor: false,
        onSearchSubmit: () => {},
        onSelectProvider: () => {},
        onOpenSearch: () => {},
      }),
    ),
  );
  assert.doesNotMatch(html, /Mes missions/i);
  assert.doesNotMatch(html, />Missions</i);
  assert.doesNotMatch(html, />7</);
});

test('ChatCorrespondentPanel hides Missions section for client and preserves it for provider', () => {
  const conv = DEMO_CONVERSATIONS[0];
  const clientHtml = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(ChatCorrespondentPanel, {
        isOpen: true,
        conversation: conv,
        onClose: () => {},
        onToggleArchive: () => {},
        onToggleMute: () => {},
        onMarkAsRead: () => {},
      }),
    ),
  );
  assert.doesNotMatch(clientHtml, /Missions associées/i);
  assert.doesNotMatch(clientHtml, /Demander un devis/i);

  const providerHtml = renderToStaticMarkup(
    wrapWithProviders(
      React.createElement(ChatCorrespondentPanel, {
        isOpen: true,
        conversation: conv,
        onClose: () => {},
        onOpenMissionDetail: () => {},
        onToggleArchive: () => {},
        onToggleMute: () => {},
        onMarkAsRead: () => {},
      }),
    ),
  );
  assert.match(providerHtml, /Missions associées/i);
});
