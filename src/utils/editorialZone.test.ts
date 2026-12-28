import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EditorialItem,
  fetchEditorialFeed,
  sanitizeEditorialUrl,
  selectActiveEditorialFeed,
} from '../services/editorialService';
import { EditorialHomeZone } from '../components/editorial/EditorialHomeZone';

const NOW = new Date('2026-12-26T12:00:00Z');

const sampleItems: EditorialItem[] = [
  {
    id: 'banner-priority',
    contentType: 'announcement',
    title: 'Nouveaux services à Gombe',
    description: 'Découvrez les artisans vérifiés disponibles dès aujourd’hui.',
    mediaType: 'image',
    mediaPath: 'https://cdn.example.com/banner.webp',
    isBanner: true,
    isPriority: true,
    audience: 'both',
    status: 'published',
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2027-01-10T00:00:00Z',
    ctaLabel: 'Explorer',
    ctaUrl: 'https://sunga.cd/offres',
    sortOrder: 1,
  },
  {
    id: 'banner-secondary',
    contentType: 'ad',
    title: 'Promo Matériel Pro',
    description: 'Remise exclusive pour les prestataires actifs.',
    mediaType: 'video',
    mediaPath: 'https://cdn.example.com/promo.mp4',
    thumbnailPath: 'https://cdn.example.com/promo-thumb.webp',
    isBanner: true,
    isPriority: false,
    audience: 'provider',
    status: 'published',
    sortOrder: 2,
  },
  {
    id: 'circle-client-only',
    contentType: 'ad',
    title: 'Remise Client',
    description: 'Offre spéciale réservée aux clients.',
    mediaType: 'image',
    mediaPath: 'https://cdn.example.com/client-ad.webp',
    isBanner: false,
    isPriority: false,
    audience: 'client',
    status: 'published',
    sortOrder: 3,
  },
  {
    id: 'circle-provider-video',
    contentType: 'announcement',
    title: 'Guide Pro',
    description: 'Conseils vidéo pour mieux présenter vos réalisations.',
    mediaType: 'video',
    mediaPath: 'https://cdn.example.com/guide.mp4',
    thumbnailPath: 'https://cdn.example.com/guide-thumb.webp',
    isBanner: false,
    isPriority: false,
    audience: 'provider',
    status: 'published',
    sortOrder: 4,
  },
  {
    id: 'expired-item',
    contentType: 'ad',
    title: 'Ancienne promo expirée',
    mediaType: 'image',
    mediaPath: 'https://cdn.example.com/expired.webp',
    isBanner: true,
    isPriority: true,
    audience: 'both',
    status: 'published',
    startDate: '2026-01-01T00:00:00Z',
    endDate: '2026-12-01T00:00:00Z',
    sortOrder: 0,
  },
  {
    id: 'future-item',
    contentType: 'announcement',
    title: 'Annonce future',
    mediaType: 'image',
    mediaPath: 'https://cdn.example.com/future.webp',
    isBanner: false,
    isPriority: false,
    audience: 'both',
    status: 'published',
    startDate: '2027-02-01T00:00:00Z',
    sortOrder: 0,
  },
  {
    id: 'suspended-item',
    contentType: 'ad',
    title: 'Publicité suspendue',
    mediaType: 'image',
    mediaPath: 'https://cdn.example.com/suspended.webp',
    isBanner: false,
    isPriority: false,
    audience: 'both',
    status: 'suspended',
    sortOrder: 0,
  },
];

test('Editorial service returns null banner and empty circles when Supabase is unconfigured', async () => {
  const clientResult = await fetchEditorialFeed('client');
  assert.equal(clientResult.banner, null);
  assert.deepEqual(clientResult.circles, []);
  assert.equal(clientResult.error, null);

  const providerResult = await fetchEditorialFeed('provider');
  assert.equal(providerResult.banner, null);
  assert.deepEqual(providerResult.circles, []);
  assert.equal(providerResult.error, null);
});

test('selectActiveEditorialFeed filters by role, expiration, future start date, and suspension', () => {
  const clientFeed = selectActiveEditorialFeed(sampleItems, 'client', NOW);
  assert.equal(clientFeed.banner?.id, 'banner-priority');
  assert.deepEqual(
    clientFeed.circles.map((c) => c.id),
    ['circle-client-only'],
  );

  const providerFeed = selectActiveEditorialFeed(sampleItems, 'provider', NOW);
  assert.equal(providerFeed.banner?.id, 'banner-priority');
  assert.deepEqual(
    providerFeed.circles.map((c) => c.id),
    ['banner-secondary', 'circle-provider-video'],
  );
});

test('selectActiveEditorialFeed falls back to non-priority banner when no priority banner exists', () => {
  const feed = selectActiveEditorialFeed(
    sampleItems.filter((i) => i.id !== 'banner-priority'),
    'provider',
    NOW,
  );
  assert.equal(feed.banner?.id, 'banner-secondary');
  assert.deepEqual(
    feed.circles.map((c) => c.id),
    ['circle-provider-video'],
  );
});

test('sanitizeEditorialUrl allows http(s) and internal relative paths and blocks unsafe schemes', () => {
  assert.equal(sanitizeEditorialUrl('https://sunga.cd/offres'), 'https://sunga.cd/offres');
  assert.equal(sanitizeEditorialUrl('/recherche'), '/recherche');
  assert.equal(sanitizeEditorialUrl('//evil.example/path'), undefined);
  assert.equal(sanitizeEditorialUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeEditorialUrl('data:text/html,<script>x</script>'), undefined);
});

test('EditorialHomeZone renders nothing when no active content exists (zero mock data)', () => {
  const html = renderToStaticMarkup(
    React.createElement(EditorialHomeZone, {
      audience: 'client',
      initialFeed: { banner: null, circles: [] },
    }),
  );
  assert.equal(html, '');
});

test('EditorialHomeZone renders banner, circles, muted video poster, announcement/ad badges, and no eager video tags in circles', () => {
  const feed = selectActiveEditorialFeed(sampleItems, 'provider', NOW);
  const html = renderToStaticMarkup(
    React.createElement(EditorialHomeZone, {
      audience: 'provider',
      initialFeed: feed,
    }),
  );

  assert.match(html, /Nouveaux services à Gombe/);
  assert.match(html, /Annonce/);
  assert.match(html, /Explorer/);
  assert.match(html, /href="https:\/\/sunga\.cd\/offres"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /Promo Matériel Pro/);
  assert.match(html, /Guide Pro/);
  // Les cercles vidéo affichent la miniature <img> sans monter de balise <video> coûteuse
  assert.equal((html.match(/<video/g) ?? []).length, 0);
  assert.match(html, /loading="lazy"/);
  // Strict palette SUNGA uniquement (#FF7A00, #FFFFFF, #151515)
  assert.equal(/gray-|bg-black|text-blue|bg-blue|text-purple|bg-purple|#E56D00/i.test(html), false);
});

test('EditorialHomeZone renders ad video banner muted with poster and opens announcement/ad modal cleanly', () => {
  const adBanner = sampleItems.find((i) => i.id === 'banner-secondary')!;
  const html = renderToStaticMarkup(
    React.createElement(EditorialHomeZone, {
      audience: 'provider',
      initialFeed: { banner: adBanner, circles: [] },
      initialSelectedItem: adBanner,
    }),
  );

  assert.match(html, /Publicité/);
  assert.match(html, /<video[^>]*muted=""/);
  assert.match(html, /poster="https:\/\/cdn\.example\.com\/promo-thumb\.webp"/);
  assert.match(html, /preload="metadata"/);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /Fermer/);
});

test('Both client home (WebHomeScreen) and provider home (ProviderDashboard) mount EditorialHomeZone without removing core sections', () => {
  const clientHomeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/main/WebHomeScreen.tsx'),
    'utf8',
  );
  const providerHomeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/spaces/provider/ProviderDashboard.tsx'),
    'utf8',
  );
  const migrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261225_admin_editorial_contents.sql'),
    'utf8',
  );

  assert.match(clientHomeSrc, /<EditorialHomeZone[\s\S]*?audience="client"/);
  assert.match(clientHomeSrc, /SungaBrandMark/);
  assert.match(clientHomeSrc, /WebShowcaseCard/);

  assert.match(providerHomeSrc, /<EditorialHomeZone audience="provider" \/>/);
  assert.match(providerHomeSrc, /SungaBrandMark/);
  assert.match(providerHomeSrc, /Revenus et historique/);

  // Migration utilise public.is_admin() et non une lecture directe interdite sur admin_users
  assert.match(migrationSrc, /public\.is_admin\(\)/);
  assert.equal(/FROM public\.admin_users/i.test(migrationSrc), false);
});
