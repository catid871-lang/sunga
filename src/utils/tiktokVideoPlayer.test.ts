import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  classifyVideoFitMode,
  DOUBLE_TAP_DELAY_MS,
  TikTokVideoPlayer,
} from '../video/TikTokVideoPlayer';
import { DiscoverFeedItem } from '../video/videoTypes';

const CLIENT_ID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_ID = '22222222-2222-4222-8222-222222222222';

const sampleVideoItem: DiscoverFeedItem = {
  media: {
    id: 'media-1',
    providerId: PROVIDER_ID,
    mediaType: 'video',
    mediaPath: `${PROVIDER_ID}/videos/demo.mp4`,
    signedUrl: 'https://signed.example.com/demo.mp4',
    signedUrlExpiresAt: null,
    title: 'Tableau électrique',
    caption: 'Installation complète d’un tableau électrique triphasé à Gombe avec mise à la terre.',
    isApproved: true,
    moderationStatus: 'approved',
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
    stats: {
      mediaId: 'media-1',
      likesCount: 42,
      commentsCount: 7,
      viewsCount: 315,
      updatedAt: null,
    },
  },
  provider: {
    userId: PROVIDER_ID,
    displayName: 'Koffi Mukendi',
    profession: 'Électricien',
    commune: 'Gombe',
    avatarPath: null,
    avatarUrl: 'https://signed.example.com/avatar.jpg',
    isVerified: true,
    ratingAverage: 4.8,
    ratingCount: 12,
    completedMissionsCount: 25,
    reputationScore: 95,
  },
  likedByCurrentUser: false,
};

test('TikTok video player uses 250ms double-tap delay and cover/contain aspect rules', () => {
  assert.equal(DOUBLE_TAP_DELAY_MS, 250);
  assert.equal(classifyVideoFitMode(1080, 1920), 'cover');
  assert.equal(classifyVideoFitMode(1080, 1080), 'cover');
  assert.equal(classifyVideoFitMode(1920, 1080), 'contain');
  assert.equal(classifyVideoFitMode(0, 0), 'cover');
});

test('Client account view renders fullscreen black Manrope player without native controls, with real stats and orange message button', () => {
  const html = renderToStaticMarkup(
    React.createElement(TikTokVideoPlayer, {
      items: [sampleVideoItem],
      currentUserId: CLIENT_ID,
      onClose: () => {},
      onOpenProfile: () => {},
      onOpenComments: () => {},
      onLikeToggle: () => {},
      onLikeAdd: () => {},
      onContactProvider: () => {},
    }),
  );

  assert.match(html, /bg-\[#000000\]/);
  assert.match(html, /Manrope/);
  assert.match(html, /aria-label="Retour"/);
  assert.match(html, /<video[^>]*loop=""/);
  assert.equal(/<video[^>]*controls=/.test(html), false);
  assert.match(html, /Koffi Mukendi/);
  assert.match(html, /Électricien/);
  assert.match(html, /line-clamp-2/);
  assert.match(html, /42/);
  assert.match(html, /7/);
  assert.match(html, /Partager/);
  assert.match(html, /Écrire au prestataire/);
  assert.match(html, /bg-\[#FF7A00\]/);
  // Un client ne voit jamais le menu propriétaire ⋯
  assert.equal(html.includes('aria-label="Options de la vidéo"'), false);
});

test('Provider account viewing own video hides message button and exposes owner options menu', () => {
  const html = renderToStaticMarkup(
    React.createElement(TikTokVideoPlayer, {
      items: [sampleVideoItem],
      currentUserId: PROVIDER_ID,
      onClose: () => {},
      onOpenProfile: () => {},
      onContactProvider: () => {},
      onSaveCaption: async () => ({ success: true }),
      onDeleteVideo: async () => ({ success: true }),
    }),
  );

  assert.equal(html.includes('Écrire au prestataire'), false);
  assert.match(html, /aria-label="Options de la vidéo"/);
});

test('Portfolio INSERT fix migration keeps strict RLS & moderation_status pending, and App deduplicates direct chat creation', () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261226_provider_media_insert_grants_fix_draft.sql'),
    'utf8',
  );
  assert.match(migrationSql, /object_path/);
  assert.match(migrationSql, /sort_order/);
  assert.match(migrationSql, /is_visible/);
  assert.match(migrationSql, /moderation_status = 'pending'/);
  assert.match(migrationSql, /auth\.uid\(\) = provider_id/);
  assert.match(migrationSql, /p\.account_type = 'provider'/);

  const appSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf8',
  );
  assert.match(appSrc, /directChatInFlightRef/);
  assert.match(appSrc, /remoteChatService\.openOrCreateDirectConversation/);

  const videoServiceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/video/videoMediaService.ts'),
    'utf8',
  );
  assert.match(videoServiceSrc, /export async function addMediaLike/);
  assert.match(videoServiceSrc, /permission denied for table provider_media/);
});
