import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SungaI18nProvider } from '../i18n';
import { SungaThemeProvider } from '../theme/ThemeContext';
import { ClientNavigation } from '../spaces/client/ClientNavigation';
import { ClientDashboard } from '../spaces/client/ClientDashboard';
import { resolveClientRoute } from '../spaces/client/ClientRoutes';
import { TikTokVideoPlayer } from '../video/TikTokVideoPlayer';
import { DiscoverFeedItem } from '../video/videoTypes';
import {
  CLIENT_BOTTOM_NAV_IDS,
  filterPublicDiscoveryItems,
  getDiscoveryTileAspectClass,
  getSlideVideoPreloadMode,
  matchesNormalizedQuery,
  normalizeSearchQuery,
  splitIntoDiscoveryColumns,
} from './discoverySearchUtils';

function wrap(node: React.ReactElement) {
  return React.createElement(
    SungaThemeProvider,
    null,
    React.createElement(SungaI18nProvider, null, node),
  );
}

function makeFeedItem(overrides: {
  id: string;
  mediaType: 'video' | 'photo' | 'document';
  isApproved?: boolean;
  moderationStatus?: 'approved' | 'pending' | 'rejected' | 'hidden';
  caption?: string;
  hashtags?: string[];
  providerId?: string;
  displayName?: string;
  isVerified?: boolean;
}): DiscoverFeedItem {
  return {
    media: {
      id: overrides.id,
      providerId: overrides.providerId ?? 'prov-1',
      mediaType: overrides.mediaType,
      mediaPath: `prov-1/${overrides.id}.${overrides.mediaType === 'photo' ? 'jpg' : 'mp4'}`,
      signedUrl: `https://example.com/${overrides.id}.${overrides.mediaType === 'photo' ? 'jpg' : 'mp4'}`,
      signedUrlExpiresAt: Date.now() + 60_000,
      title: overrides.caption ?? '',
      caption: overrides.caption ?? '',
      isApproved: overrides.isApproved ?? true,
      moderationStatus: overrides.moderationStatus ?? 'approved',
      hashtags: overrides.hashtags ?? [],
      createdAt: '2026-12-20T10:00:00Z',
      updatedAt: '2026-12-20T10:00:00Z',
      stats: {
        mediaId: overrides.id,
        likesCount: 12,
        commentsCount: 3,
        viewsCount: 95,
        updatedAt: null,
      },
    },
    provider: {
      userId: overrides.providerId ?? 'prov-1',
      displayName: overrides.displayName ?? 'Atelier Gombe',
      profession: 'Électricien',
      commune: 'Gombe',
      avatarPath: null,
      avatarUrl: null,
      isVerified: overrides.isVerified ?? true,
      ratingAverage: 4.8,
      ratingCount: 10,
      completedMissionsCount: 14,
      reputationScore: 92,
    },
    likedByCurrentUser: false,
  };
}

test('Client bottom navigation has exactly 4 items without Search tab', () => {
  assert.deepEqual(CLIENT_BOTTOM_NAV_IDS, ['home', 'chat', 'profile', 'settings']);
  assert.equal((CLIENT_BOTTOM_NAV_IDS as readonly string[]).includes('search'), false);

  const html = renderToStaticMarkup(
    wrap(
      React.createElement(ClientNavigation, {
        activeRoute: 'home',
        onSelectRoute: () => {},
        unreadChatCount: 2,
      }),
    ),
  );
  assert.match(html, /grid-cols-4/);
  assert.doesNotMatch(html, /grid-cols-5/);
  assert.match(html, />Accueil</);
  assert.match(html, />Messages</);
  assert.match(html, />Profil</);
  assert.match(html, />Paramètres</);
  assert.doesNotMatch(html, />Recherche</);
  // Route 'search' remains valid internally (zero orphan route)
  assert.deepEqual(resolveClientRoute('search', 'client'), {
    route: 'search',
    redirected: false,
  });
});

test('ClientDashboard removes Découvrir/Mieux notés/Recherche buttons and keeps header Search icon', () => {
  const html = renderToStaticMarkup(
    wrap(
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
  assert.match(html, /SUNGA/);
  assert.match(html, /aria-label="Rechercher"/);
  assert.match(html, /data-testid="home-search-icon-btn"/);
  assert.doesNotMatch(html, /Mieux notés/i);
  assert.doesNotMatch(html, /<span>Découvrir<\/span>/i);
  assert.doesNotMatch(html, /<input[^>]+type="text"/i);
});

test('Search normalization is case-insensitive, accent-insensitive, trims spaces, and strips #', () => {
  assert.equal(normalizeSearchQuery('  #Électricité   Kinshasa  '), 'electricite kinshasa');
  assert.equal(normalizeSearchQuery('PLOMBERIE—Gombe'), 'plomberie—gombe');
  assert.equal(matchesNormalizedQuery('Réparation électrique à Gombe', 'electricite'), false);
  assert.equal(matchesNormalizedQuery('Réparation électrique à Gombe', 'reparation'), true);
  assert.equal(matchesNormalizedQuery('Dépannage Plomberie', '  DEpAnnage  '), true);
  assert.equal(matchesNormalizedQuery('Électricité', '#electricite'), true);
});

test('Discovery filter keeps only approved videos and photos and rejects unapproved/hidden/docs', () => {
  const items: DiscoverFeedItem[] = [
    makeFeedItem({ id: 'v1', mediaType: 'video', caption: 'Tableau électrique', hashtags: ['electricite'] }),
    makeFeedItem({ id: 'p1', mediaType: 'photo', caption: 'Salle de bain rénovée', hashtags: ['plomberie'] }),
    makeFeedItem({ id: 'v2', mediaType: 'video', isApproved: false, moderationStatus: 'pending' }),
    makeFeedItem({ id: 'p2', mediaType: 'photo', isApproved: false, moderationStatus: 'hidden' }),
    makeFeedItem({ id: 'd1', mediaType: 'document', caption: 'Devis PDF' }),
  ];

  const allApproved = filterPublicDiscoveryItems(items);
  assert.deepEqual(
    allApproved.map((i) => i.media.id),
    ['v1', 'p1'],
  );

  const byTag = filterPublicDiscoveryItems(items, { query: '#PLOMBERIE' });
  assert.deepEqual(
    byTag.map((i) => i.media.id),
    ['p1'],
  );
});

test('Video preload policy limits preloading strictly to active and next slide', () => {
  assert.equal(getSlideVideoPreloadMode(0, 0), 'auto');
  assert.equal(getSlideVideoPreloadMode(1, 0), 'metadata');
  assert.equal(getSlideVideoPreloadMode(2, 0), 'none');
  assert.equal(getSlideVideoPreloadMode(3, 0), 'none');
  assert.equal(getSlideVideoPreloadMode(0, 2), 'none');
  assert.equal(getSlideVideoPreloadMode(2, 2), 'auto');
  assert.equal(getSlideVideoPreloadMode(3, 2), 'metadata');
});

test('Mosaic layout splits items cleanly across 2 balanced columns without duplication', () => {
  const split = splitIntoDiscoveryColumns(['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(split.left, ['a', 'c', 'e']);
  assert.deepEqual(split.right, ['b', 'd']);
  assert.equal(getDiscoveryTileAspectClass('left', 0), 'aspect-[4/5]');
  assert.equal(getDiscoveryTileAspectClass('right', 0), 'aspect-square');
  assert.equal(getDiscoveryTileAspectClass('left', 1), 'aspect-square');
  assert.equal(getDiscoveryTileAspectClass('right', 1), 'aspect-[4/5]');
});

test('Immersive reader renders mixed video + photo slides with strict preload and follow button', () => {
  const items = [
    makeFeedItem({ id: 'vid-1', mediaType: 'video', caption: 'Pose clim', isVerified: true }),
    makeFeedItem({ id: 'vid-2', mediaType: 'video', caption: 'Câblage', isVerified: false }),
    makeFeedItem({ id: 'vid-3', mediaType: 'video', caption: 'Peinture', isVerified: false }),
    makeFeedItem({ id: 'img-4', mediaType: 'photo', caption: 'Cuisine moderne', isVerified: true }),
  ];

  const html = renderToStaticMarkup(
    React.createElement(TikTokVideoPlayer, {
      items,
      currentUserId: 'client-1',
      followingProviderIds: new Set(['prov-1']),
      onToggleFollow: () => {},
      onClose: () => {},
      onOpenProfile: () => {},
      onContactProvider: () => {},
    }),
  );

  assert.match(html, /data-media-id="vid-1"[^>]*data-media-type="video"/);
  assert.match(html, /data-media-id="img-4"[^>]*data-media-type="photo"/);
  assert.match(html, /preload="auto"/);
  assert.match(html, /preload="metadata"/);
  assert.match(html, /preload="none"/);
  assert.match(html, /Abonné/);
  assert.match(html, /aria-label="Vérifié"/);
  assert.match(html, /Écrire au prestataire/);
});

test('Provider dashboard remains on default EditorialHomeZone variant and untouched', () => {
  const providerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderDashboard.tsx'),
    'utf8',
  );
  assert.match(providerSrc, /<EditorialHomeZone audience="provider" \/>/);
});
