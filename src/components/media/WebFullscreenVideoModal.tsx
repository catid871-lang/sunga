import React, { useMemo } from 'react';
import { DemoProvider } from '../../data/sungaMockData';
import { DiscoverFeedItem } from '../../video/videoTypes';
import { TikTokVideoPlayer } from '../../video/TikTokVideoPlayer';

export interface FullscreenVideoTarget {
  provider: DemoProvider;
  videoUrl: string;
  posterUrl?: string;
  title: string;
  isPromoted?: boolean;
  mediaId?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  likedByCurrentUser?: boolean;
}

interface WebFullscreenVideoModalProps {
  target: FullscreenVideoTarget | null;
  currentUserId?: string | null;
  onClose: () => void;
  onViewProfile: (provider: DemoProvider) => void;
  onContactProvider?: (provider: DemoProvider) => void;
  onRequireLogin?: () => void;
}

/**
 * Lecteur vidéo plein écran SUNGA (style TikTok, police Manrope).
 * Enveloppe TikTokVideoPlayer en conservant la compatibilité avec FullscreenVideoTarget.
 */
export const WebFullscreenVideoModal: React.FC<WebFullscreenVideoModalProps> = ({
  target,
  currentUserId = null,
  onClose,
  onViewProfile,
  onContactProvider,
  onRequireLogin,
}) => {
  const items = useMemo<DiscoverFeedItem[]>(() => {
    if (!target) return [];
    const mediaId = target.mediaId || `promo-${target.provider.id}`;
    return [
      {
        media: {
          id: mediaId,
          providerId: target.provider.id,
          mediaType: 'video',
          mediaPath: target.videoUrl,
          signedUrl: target.videoUrl,
          signedUrlExpiresAt: null,
          title: target.title,
          caption: target.title,
          isApproved: true,
          moderationStatus: 'approved',
          createdAt: '',
          updatedAt: '',
          stats: {
            mediaId,
            likesCount: target.likesCount ?? 0,
            commentsCount: target.commentsCount ?? 0,
            viewsCount: target.viewsCount ?? 0,
            updatedAt: null,
          },
        },
        provider: {
          userId: target.provider.id,
          displayName: target.provider.fullName,
          profession: target.provider.profession,
          commune: target.provider.commune,
          avatarPath: null,
          avatarUrl: target.provider.avatarMediaUrl || null,
          isVerified: Boolean(target.provider.isVerified),
          ratingAverage: target.provider.rating ?? null,
          ratingCount: target.provider.reviewCount ?? 0,
          completedMissionsCount: 0,
          reputationScore: 0,
        },
        likedByCurrentUser: Boolean(target.likedByCurrentUser),
      },
    ];
  }, [target]);

  if (!target) return null;

  return (
    <TikTokVideoPlayer
      items={items}
      initialIndex={0}
      currentUserId={currentUserId}
      onClose={onClose}
      onOpenProfile={() => {
        onClose();
        onViewProfile(target.provider);
      }}
      onContactProvider={
        onContactProvider
          ? () => {
              onClose();
              onContactProvider(target.provider);
            }
          : undefined
      }
      onRequireLogin={onRequireLogin}
    />
  );
};
