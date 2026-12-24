import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildProviderVideoStoragePath,
  canClientReviewMission,
  DiscoverVideoFeed,
  formatCompactCount,
  getModerationStatusMeta,
  getReputationTier,
  getSignedProviderVideoUrl,
  getUtcDateKey,
  isCommentPubliclyVisible,
  MAX_COMMENT_LENGTH,
  MAX_PROVIDER_VIDEO_SIZE_BYTES,
  mergeRealtimeComment,
  MissionReviewModal,
  normalizeCommentStatus,
  PROVIDER_MEDIA_BUCKET,
  ProviderMediaCommentRecord,
  ProviderRealisationsScreen,
  ProviderReputationSection,
  resolveModerationStatusFromRow,
  sanitizeVideoStorageFileName,
  shouldRecordUniqueVideoView,
  sortReputationLeaderboard,
  TopRatedProvidersScreen,
  validateCommentBody,
  validateProviderVideoFile,
} from '../video';
import { CLIENT_ROUTES } from '../spaces/client/ClientRoutes';
import { SystemStateProvider } from '../systemStates';

test('video upload validation accepts MP4 and WebM up to 100 MB', () => {
  assert.equal(
    validateProviderVideoFile({
      name: 'installation-electrique.mp4',
      size: 12 * 1024 * 1024,
      type: 'video/mp4',
    }).valid,
    true,
  );
  assert.equal(
    validateProviderVideoFile({
      name: 'reparation.webm',
      size: MAX_PROVIDER_VIDEO_SIZE_BYTES,
      type: 'video/webm',
    }).valid,
    true,
  );
});

test('video upload validation rejects empty, oversized, and unsupported files', () => {
  const empty = validateProviderVideoFile({
    name: 'vide.mp4',
    size: 0,
    type: 'video/mp4',
  });
  assert.equal(empty.valid, false);
  assert.equal(empty.errorKind, 'empty_file');

  const tooLarge = validateProviderVideoFile({
    name: 'chantier.mp4',
    size: MAX_PROVIDER_VIDEO_SIZE_BYTES + 1,
    type: 'video/mp4',
  });
  assert.equal(tooLarge.valid, false);
  assert.equal(tooLarge.errorKind, 'file_too_large');

  const badFormat = validateProviderVideoFile({
    name: 'photo.jpg',
    size: 500_000,
    type: 'image/jpeg',
  });
  assert.equal(badFormat.valid, false);
  assert.equal(badFormat.errorKind, 'unsupported_format');

  const spoofedMime = validateProviderVideoFile({
    name: 'script.mp4',
    size: 500_000,
    type: 'text/html',
  });
  assert.equal(spoofedMime.valid, false);
  assert.equal(spoofedMime.errorKind, 'unsupported_format');
});

test('storage path always starts with providerId/videos/ and sanitizes filename', () => {
  const safe = sanitizeVideoStorageFileName('Chantier Électrique (Gombe).MP4');
  assert.equal(safe, 'Chantier_Electrique_Gombe.mp4');

  const path = buildProviderVideoStoragePath(
    'prov-123',
    '../evil/Réparation plomberie.webm',
    'tok-1',
  );
  assert.equal(path, 'prov-123/videos/tok-1-Reparation_plomberie.webm');
  assert.throws(() => buildProviderVideoStoragePath('bad/id', 'a.mp4'));
  assert.throws(() => buildProviderVideoStoragePath('..', 'a.mp4'));
});

test('moderation status resolver handles boolean is_approved and future moderation_status values', () => {
  assert.equal(resolveModerationStatusFromRow({ is_approved: false }), 'pending');
  assert.equal(resolveModerationStatusFromRow({ is_approved: true }), 'approved');
  assert.equal(
    resolveModerationStatusFromRow({ moderation_status: 'rejected', is_approved: false }),
    'rejected',
  );
  assert.equal(
    resolveModerationStatusFromRow({ moderation_status: 'hidden', is_approved: false }),
    'hidden',
  );
  assert.equal(
    resolveModerationStatusFromRow({ moderation_status: 'approved', is_approved: false }),
    'approved',
  );

  assert.equal(getModerationStatusMeta('pending').label, 'En attente');
  assert.equal(getModerationStatusMeta('approved').label, 'Approuvée');
  assert.equal(getModerationStatusMeta('rejected').label, 'Refusée');
  assert.equal(getModerationStatusMeta('hidden').label, 'Masquée');
});

test('signed URL resolver strictly rejects public URLs targeting the private bucket', async () => {
  const forbiddenUrl = `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/${PROVIDER_MEDIA_BUCKET}/prov-1/videos/demo.mp4`;
  const res = await getSignedProviderVideoUrl(forbiddenUrl);
  assert.equal(res.signedUrl, null);
  assert.ok(res.error && res.error.toLowerCase().includes('interdite'));

  const emptyRes = await getSignedProviderVideoUrl('   ');
  assert.equal(emptyRes.signedUrl, null);
});

test('comment validation and moderation visibility protect public threads', () => {
  assert.equal(validateCommentBody('   ').valid, false);
  assert.equal(validateCommentBody('a'.repeat(MAX_COMMENT_LENGTH + 1)).valid, false);
  const valid = validateCommentBody('  Travail propre et rapide !  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'Travail propre et rapide !');

  assert.equal(isCommentPubliclyVisible('published'), true);
  assert.equal(isCommentPubliclyVisible('pending'), true);
  assert.equal(isCommentPubliclyVisible('hidden'), false);
  assert.equal(isCommentPubliclyVisible('under_review'), false);
  assert.equal(normalizeCommentStatus('UNDER_REVIEW'), 'under_review');
  assert.equal(normalizeCommentStatus('hidden'), 'hidden');
});

test('mergeRealtimeComment merges INSERT, UPDATE, DELETE idempotently and hides moderated items', () => {
  const initial: ProviderMediaCommentRecord[] = [
    {
      id: 'c1',
      mediaId: 'm1',
      userId: 'u1',
      authorName: 'Alice',
      authorAvatarUrl: null,
      body: 'Premier avis',
      status: 'published',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];

  // Duplicate INSERT ignored
  const afterDup = mergeRealtimeComment(initial, 'INSERT', {
    id: 'c1',
    media_id: 'm1',
    user_id: 'u1',
    body: 'Premier avis',
    status: 'published',
  });
  assert.equal(afterDup.length, 1);

  // UPDATE modifies text
  const afterUpdate = mergeRealtimeComment(afterDup, 'UPDATE', {
    id: 'c1',
    media_id: 'm1',
    user_id: 'u1',
    body: 'Avis modifié',
    status: 'published',
  });
  assert.equal(afterUpdate[0].body, 'Avis modifié');

  // UPDATE to hidden removes for other users, keeps for owner
  const hiddenForPublic = mergeRealtimeComment(
    afterUpdate,
    'UPDATE',
    { id: 'c1', media_id: 'm1', user_id: 'u1', status: 'hidden' },
    'other-user',
  );
  assert.equal(hiddenForPublic.length, 0);

  const hiddenForOwner = mergeRealtimeComment(
    afterUpdate,
    'UPDATE',
    { id: 'c1', media_id: 'm1', user_id: 'u1', status: 'hidden' },
    'u1',
  );
  assert.equal(hiddenForOwner.length, 1);

  // DELETE removes
  const afterDelete = mergeRealtimeComment(afterUpdate, 'DELETE', { id: 'c1' });
  assert.equal(afterDelete.length, 0);
});

test('unique view tracking enforces watch duration threshold and UTC day deduplication', () => {
  assert.equal(
    getUtcDateKey(new Date('2026-12-24T23:59:59Z')),
    '2026-12-24',
  );
  assert.equal(
    shouldRecordUniqueVideoView({
      watchedSeconds: 0,
      durationSeconds: 30,
      alreadyRecordedToday: false,
    }),
    false,
  );
  assert.equal(
    shouldRecordUniqueVideoView({
      watchedSeconds: 2.5,
      durationSeconds: 30,
      alreadyRecordedToday: false,
    }),
    false,
  );
  assert.equal(
    shouldRecordUniqueVideoView({
      watchedSeconds: 3,
      durationSeconds: 30,
      alreadyRecordedToday: false,
    }),
    true,
  );
  // Short video (4s -> threshold = 2s)
  assert.equal(
    shouldRecordUniqueVideoView({
      watchedSeconds: 2,
      durationSeconds: 4,
      alreadyRecordedToday: false,
    }),
    true,
  );
  // Already recorded today
  assert.equal(
    shouldRecordUniqueVideoView({
      watchedSeconds: 10,
      durationSeconds: 30,
      alreadyRecordedToday: true,
    }),
    false,
  );
});

test('mission review eligibility strictly requires completed client-owned mission without duplicate', () => {
  const mission = {
    id: 'mis-1',
    clientId: 'client-1',
    providerId: 'prov-1',
    status: 'completed',
  };

  assert.equal(canClientReviewMission({ mission, currentUserId: null }).allowed, false);
  assert.equal(canClientReviewMission({ mission, currentUserId: 'other' }).allowed, false);
  assert.equal(
    canClientReviewMission({
      mission: { ...mission, providerId: 'client-1' },
      currentUserId: 'client-1',
    }).allowed,
    false,
  );
  assert.equal(
    canClientReviewMission({
      mission: { ...mission, status: 'in_progress' },
      currentUserId: 'client-1',
    }).allowed,
    false,
  );
  assert.equal(
    canClientReviewMission({
      mission,
      currentUserId: 'client-1',
      existingReviewMissionIds: ['mis-1'],
    }).allowed,
    false,
  );
  assert.equal(
    canClientReviewMission({
      mission,
      currentUserId: 'client-1',
      existingReviewMissionIds: ['other-mission'],
    }).allowed,
    true,
  );
});

test('leaderboard sorting uses exact 3-level tie breaker and reputation tiers are distinct', () => {
  const sorted = sortReputationLeaderboard([
    {
      reputation: {
        providerId: 'p-c',
        ratingAverage: 4.8,
        ratingCount: 10,
        completedMissionsCount: 5,
        reputationScore: 90,
        updatedAt: null,
      },
      displayName: 'C',
      profession: 'Plombier',
      commune: 'Gombe',
      avatarUrl: null,
      isVerified: false,
      bio: '',
    },
    {
      reputation: {
        providerId: 'p-b',
        ratingAverage: 4.8,
        ratingCount: 10,
        completedMissionsCount: 12,
        reputationScore: 90,
        updatedAt: null,
      },
      displayName: 'B',
      profession: 'Électricien',
      commune: 'Limete',
      avatarUrl: null,
      isVerified: true,
      bio: '',
    },
    {
      reputation: {
        providerId: 'p-a',
        ratingAverage: 4.9,
        ratingCount: 12,
        completedMissionsCount: 2,
        reputationScore: 90,
        updatedAt: null,
      },
      displayName: 'A',
      profession: 'Peintre',
      commune: 'Ngaliema',
      avatarUrl: null,
      isVerified: false,
      bio: '',
    },
    {
      reputation: {
        providerId: 'p-top',
        ratingAverage: 5,
        ratingCount: 4,
        completedMissionsCount: 4,
        reputationScore: 95,
        updatedAt: null,
      },
      displayName: 'Top',
      profession: 'Menuisier',
      commune: 'Gombe',
      avatarUrl: null,
      isVerified: true,
      bio: '',
    },
  ]);

  assert.deepEqual(
    sorted.map((e) => e.reputation.providerId),
    ['p-top', 'p-a', 'p-b', 'p-c'],
  );
  assert.deepEqual(
    sorted.map((e) => e.rank),
    [1, 2, 3, 4],
  );

  assert.equal(
    getReputationTier({ reputationScore: 0, ratingCount: 0, completedMissionsCount: 0 })
      .label,
    'Nouveau',
  );
  assert.equal(
    getReputationTier({ reputationScore: 90, ratingCount: 8, completedMissionsCount: 9 })
      .label,
    'Excellence',
  );
  assert.equal(
    getReputationTier({ reputationScore: 75, ratingCount: 4, completedMissionsCount: 3 })
      .label,
    'Confirmé',
  );
  assert.equal(formatCompactCount(1250), '1.3 k');
  assert.equal(formatCompactCount(2_000_000), '2 M');
});

test('existing 5 Client bottom nav tabs remain intact', () => {
  assert.deepEqual([...CLIENT_ROUTES], ['home', 'search', 'chat', 'profile', 'settings']);
});

test('SSR rendering works for ProviderRealisationsScreen, DiscoverVideoFeed, TopRatedProvidersScreen, ProviderReputationSection, and MissionReviewModal', () => {
  const blockedHtml = renderToStaticMarkup(
    React.createElement(
      SystemStateProvider,
      null,
      React.createElement(ProviderRealisationsScreen, {
        providerId: 'u-client',
        providerRole: 'client',
        providerName: 'Client Test',
      }),
    ),
  );
  assert.ok(blockedHtml.includes('Espace réservé aux prestataires'));

  const providerHtml = renderToStaticMarkup(
    React.createElement(
      SystemStateProvider,
      null,
      React.createElement(ProviderRealisationsScreen, {
        providerId: 'u-prov',
        providerRole: 'provider',
        providerName: 'Prestataire Test',
        availableServices: [{ id: 's1', title: 'Installation tableau électrique' }],
      }),
    ),
  );
  assert.ok(providerHtml.includes('MES RÉALISATIONS'));
  assert.ok(providerHtml.includes('Publier une réalisation'));

  const discoverHtml = renderToStaticMarkup(
    React.createElement(DiscoverVideoFeed, {
      currentUserId: 'u-client',
      onOpenProviderProfile: () => {},
      onContactProvider: () => {},
    }),
  );
  assert.ok(discoverHtml.includes('DÉCOUVRIR'));

  const leaderboardHtml = renderToStaticMarkup(
    React.createElement(TopRatedProvidersScreen, {
      onSelectProvider: () => {},
    }),
  );
  assert.ok(leaderboardHtml.includes('LES PRESTATAIRES LES MIEUX NOTÉS'));
  assert.ok(leaderboardHtml.includes('Gombe'));

  const repHtml = renderToStaticMarkup(
    React.createElement(ProviderReputationSection, {
      providerId: 'u-prov',
      isVerified: true,
    }),
  );
  assert.ok(repHtml.includes('réputation') || repHtml.includes('Réputation'));

  const reviewHtml = renderToStaticMarkup(
    React.createElement(MissionReviewModal, {
      isOpen: true,
      missionId: 'mis-1',
      missionTitle: 'Réparation fuite cuisine',
      clientId: 'u-client',
      providerId: 'u-prov',
      providerName: 'Jean Mukendi',
      onClose: () => {},
    }),
  );
  assert.ok(reviewHtml.includes('Évaluer la prestation'));
  assert.ok(reviewHtml.includes('Jean Mukendi'));
});
