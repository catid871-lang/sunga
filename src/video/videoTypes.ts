export type MediaModerationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'hidden';

export type CommentModerationStatus =
  | 'published'
  | 'pending'
  | 'under_review'
  | 'hidden';

export interface ProviderMediaEngagementStats {
  mediaId: string;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  updatedAt: string | null;
}

export interface ProviderMediaRecord {
  id: string;
  providerId: string;
  mediaType: 'video' | 'photo' | 'document';
  /** Chemin relatif privé dans `sunga-provider-media` (ex. `{providerId}/videos/...`). */
  mediaPath: string;
  /** URL signée temporaire (jamais d'URL publique inventée). */
  signedUrl: string | null;
  signedUrlExpiresAt: number | null;
  title: string;
  caption: string;
  /** Colonne réelle confirmée `is_approved` dans `public.provider_media`. */
  isApproved: boolean;
  moderationStatus: MediaModerationStatus;
  hashtags?: string[];
  createdAt: string;
  updatedAt: string;
  stats: ProviderMediaEngagementStats;
}

export interface DiscoverProviderSummary {
  userId: string;
  displayName: string;
  profession: string;
  commune: string;
  avatarPath: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
  ratingAverage: number | null;
  ratingCount: number;
  completedMissionsCount: number;
  reputationScore: number;
}

export interface DiscoverFeedItem {
  media: ProviderMediaRecord;
  provider: DiscoverProviderSummary;
  likedByCurrentUser: boolean;
}

export interface ProviderMediaCommentRecord {
  id: string;
  mediaId: string;
  userId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  status: CommentModerationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderReputationRecord {
  providerId: string;
  ratingAverage: number;
  ratingCount: number;
  completedMissionsCount: number;
  reputationScore: number;
  updatedAt: string | null;
}

export interface ReputationLeaderboardEntry {
  rank: number;
  reputation: ProviderReputationRecord;
  displayName: string;
  profession: string;
  commune: string;
  avatarUrl: string | null;
  isVerified: boolean;
  bio: string;
}

export type ServiceErrorSource =
  | 'auth'
  | 'storage'
  | 'postgres'
  | 'validation'
  | 'network'
  | 'unknown';

export interface ServiceResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
  errorSource?: ServiceErrorSource;
  isSchemaError?: boolean;
  isPermissionError?: boolean;
  isSessionError?: boolean;
  isNetworkError?: boolean;
}

export interface PendingVideoUploadIntent {
  fingerprint: string;
  storagePath: string;
  tusUploadUrl?: string | null;
}

export interface UploadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface ReviewEligibilityMission {
  id: string;
  clientId: string;
  providerId: string;
  status: string;
}

export interface SubmitMissionReviewInput {
  missionId: string;
  clientId: string;
  providerId: string;
  rating: number;
  comment: string;
}

export interface SubmittedReviewResult {
  id: string;
  missionId: string;
  providerId: string;
  clientId: string;
  rating: number;
  comment: string;
  status: string;
  isVerifiedService: boolean;
  createdAt: string;
}
