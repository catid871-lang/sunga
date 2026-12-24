import {
  CommentModerationStatus,
  MediaModerationStatus,
  ReputationLeaderboardEntry,
  ReviewEligibilityMission,
} from './videoTypes';

export const PROVIDER_MEDIA_BUCKET = 'sunga-provider-media';
export const MAX_PROVIDER_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 Mo
export const ALLOWED_PROVIDER_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);
export const ALLOWED_PROVIDER_VIDEO_EXTENSIONS = new Set(['mp4', 'webm']);
export const MAX_VIDEO_CAPTION_LENGTH = 500;
export const MAX_COMMENT_LENGTH = 2000;
export const MIN_UNIQUE_VIEW_WATCH_SECONDS = 3;
export const VIDEO_SIGNED_URL_TTL_SECONDS = 3600; // 1 h
export const VIDEO_SIGNED_URL_REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 min avant expiration
export const DEFAULT_FEED_PAGE_SIZE = 6;
export const DEFAULT_COMMENTS_PAGE_SIZE = 20;
export const DEFAULT_LEADERBOARD_PAGE_SIZE = 12;

export function getVideoFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function validateProviderVideoFile(file: {
  name: string;
  size: number;
  type: string;
}): {
  valid: boolean;
  error?: string;
  errorKind?: 'file_too_large' | 'unsupported_format' | 'empty_file';
} {
  const name = file.name.trim();
  const ext = getVideoFileExtension(name);
  const mime = file.type.trim().toLowerCase();

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      errorKind: 'empty_file',
      error: 'Le fichier vidéo sélectionné est vide.',
    };
  }

  if (file.size > MAX_PROVIDER_VIDEO_SIZE_BYTES) {
    return {
      valid: false,
      errorKind: 'file_too_large',
      error: 'La vidéo dépasse la limite autorisée de 100 Mo.',
    };
  }

  const extAllowed = ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(ext);
  const mimeAllowed = !mime || ALLOWED_PROVIDER_VIDEO_MIME_TYPES.has(mime);

  if (!extAllowed || (mime && !mimeAllowed)) {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error: 'Format non pris en charge. Choisissez une vidéo MP4 ou WebM.',
    };
  }

  return { valid: true };
}

export function sanitizeVideoStorageFileName(fileName: string): string {
  const base = fileName.trim().split(/[/\\]/).pop() ?? 'realisation.mp4';
  const dotIdx = base.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : 'mp4';

  const cleanStem =
    rawStem
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'realisation';

  const cleanExt = rawExt.toLowerCase();
  const safeExt = ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(cleanExt)
    ? cleanExt
    : 'mp4';

  return `${cleanStem}.${safeExt}`;
}

/**
 * Construit un chemin Storage strictement conforme aux politiques RLS SUNGA :
 * `{providerId}/videos/{timestamp}-{random}-{safeName}`
 * (Satisfait `media_url LIKE auth.uid()::text || '/%'` et `(storage.foldername(name))[1] = auth.uid()::text`).
 */
export function buildProviderVideoStoragePath(
  providerId: string,
  fileName: string,
  uniqueToken?: string,
): string {
  const cleanProviderId = providerId.trim();
  if (!cleanProviderId || cleanProviderId.includes('/') || cleanProviderId.includes('..')) {
    throw new Error('Identifiant prestataire invalide pour le chemin de stockage.');
  }
  const safeName = sanitizeVideoStorageFileName(fileName);
  const token =
    uniqueToken?.trim() ||
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanProviderId}/videos/${token}-${safeName}`;
}

export function validateCommentBody(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = raw.trim();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Écrivez un commentaire avant de publier.',
    };
  }
  if (normalized.length > MAX_COMMENT_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Le commentaire ne peut pas dépasser ${MAX_COMMENT_LENGTH} caractères.`,
    };
  }
  return { valid: true, normalized };
}

export function getUtcDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Règle de comptage d'une vue unique réelle :
 * - Jamais simplement au chargement.
 * - Uniquement après 3 s de lecture réelle (ou ≥ 50 % pour les très courtes vidéos).
 * - Une seule vue par utilisateur, par vidéo et par journée UTC.
 */
export function shouldRecordUniqueVideoView(params: {
  watchedSeconds: number;
  durationSeconds?: number | null;
  alreadyRecordedToday: boolean;
}): boolean {
  if (params.alreadyRecordedToday) return false;
  if (!Number.isFinite(params.watchedSeconds) || params.watchedSeconds <= 0) {
    return false;
  }
  const duration =
    typeof params.durationSeconds === 'number' &&
    Number.isFinite(params.durationSeconds) &&
    params.durationSeconds > 0
      ? params.durationSeconds
      : null;

  const threshold =
    duration !== null && duration < MIN_UNIQUE_VIEW_WATCH_SECONDS * 2
      ? Math.max(1, duration * 0.5)
      : MIN_UNIQUE_VIEW_WATCH_SECONDS;

  return params.watchedSeconds >= threshold;
}

export function resolveModerationStatusFromRow(
  row: Record<string, unknown>,
): MediaModerationStatus {
  const explicit = String(row.moderation_status ?? row.status ?? '')
    .trim()
    .toLowerCase();
  if (explicit === 'approved' || explicit === 'published') return 'approved';
  if (explicit === 'rejected' || explicit === 'refused') return 'rejected';
  if (explicit === 'hidden' || explicit === 'archived') return 'hidden';
  if (explicit === 'pending' || explicit === 'under_review') return 'pending';
  return row.is_approved === true ? 'approved' : 'pending';
}

export function getModerationStatusMeta(status: MediaModerationStatus): {
  label: string;
  toneClass: string;
  description: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'Approuvée',
        toneClass:
          'text-[#0F5132] bg-[#E8F5EC] border-[#B7DFC3] dark:bg-[#10261A] dark:text-[#7CE0A0] dark:border-[#1E4D31]',
        description: 'Visible publiquement dans Découvrir et sur votre profil.',
      };
    case 'rejected':
      return {
        label: 'Refusée',
        toneClass:
          'text-[#842029] bg-[#FCEBEC] border-[#F1B8BE] dark:bg-[#2B1416] dark:text-[#F5A3AC] dark:border-[#5C2228]',
        description: 'Non publiée après vérification.',
      };
    case 'hidden':
      return {
        label: 'Masquée',
        toneClass:
          'text-[#4A4A4A] bg-[#F2F2F0] border-[#DADAD6] dark:bg-[#222220] dark:text-[#B4B4AE] dark:border-[#3A3A36]',
        description: 'Retirée de la vue publique.',
      };
    case 'pending':
    default:
      return {
        label: 'En attente',
        toneClass:
          'text-[#8A4B00] bg-[#FFF4E5] border-[#F7D19E] dark:bg-[#2A1E10] dark:text-[#FFC98A] dark:border-[#5C3D18]',
        description: 'En cours de vérification avant diffusion publique.',
      };
  }
}

export function isCommentPubliclyVisible(
  status: CommentModerationStatus | string,
): boolean {
  const normalized = String(status ?? '').trim().toLowerCase();
  if (normalized === 'hidden' || normalized === 'under_review') {
    return false;
  }
  return true;
}

export function normalizeCommentStatus(raw: unknown): CommentModerationStatus {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value === 'hidden') return 'hidden';
  if (value === 'under_review') return 'under_review';
  if (value === 'pending') return 'pending';
  return 'published';
}

/**
 * Vérification client côté UI avant envoi d'un avis (les mêmes verrous existent en trigger SQL).
 */
export function canClientReviewMission(params: {
  mission: ReviewEligibilityMission | null | undefined;
  currentUserId: string | null | undefined;
  existingReviewMissionIds?: ReadonlySet<string> | readonly string[];
}): { allowed: boolean; reason?: string } {
  const { mission, currentUserId, existingReviewMissionIds } = params;
  if (!currentUserId) {
    return { allowed: false, reason: 'Connectez-vous pour évaluer cette mission.' };
  }
  if (!mission) {
    return { allowed: false, reason: 'Mission introuvable.' };
  }
  if (mission.clientId !== currentUserId) {
    return {
      allowed: false,
      reason: 'Seul le client de cette mission peut laisser une évaluation.',
    };
  }
  if (mission.clientId === mission.providerId) {
    return {
      allowed: false,
      reason: 'Impossible d’évaluer sa propre prestation.',
    };
  }
  if (String(mission.status).toLowerCase() !== 'completed') {
    return {
      allowed: false,
      reason: 'Vous pourrez évaluer ce prestataire une fois la mission terminée.',
    };
  }

  const reviewedSet =
    existingReviewMissionIds instanceof Set
      ? existingReviewMissionIds
      : new Set(existingReviewMissionIds ?? []);
  if (reviewedSet.has(mission.id)) {
    return {
      allowed: false,
      reason: 'Vous avez déjà évalué cette mission.',
    };
  }

  return { allowed: true };
}

/**
 * Niveau éditorial de réputation (jamais calculé ni modifiable comme score serveur).
 * Strictement distinct de la vérification d'identité et de la popularité vidéo.
 */
export function getReputationTier(params: {
  reputationScore: number;
  ratingCount: number;
  completedMissionsCount: number;
}): {
  label: string;
  description: string;
} {
  const { reputationScore, ratingCount, completedMissionsCount } = params;
  if (ratingCount === 0 && completedMissionsCount === 0) {
    return {
      label: 'Nouveau',
      description: 'Aucune mission évaluée pour le moment.',
    };
  }
  if (reputationScore >= 85 && ratingCount >= 5 && completedMissionsCount >= 5) {
    return {
      label: 'Excellence',
      description: 'Constance remarquable sur les missions terminées.',
    };
  }
  if (reputationScore >= 70 && ratingCount >= 3) {
    return {
      label: 'Confirmé',
      description: 'Évaluations clients solides et régulières.',
    };
  }
  return {
    label: 'Fiable',
    description: 'Réputation en cours de construction.',
  };
}

/**
 * Tri officiel du classement :
 * 1. reputation_score décroissant
 * 2. rating_count décroissant
 * 3. completed_missions_count décroissant
 */
export function sortReputationLeaderboard(
  items: readonly Omit<ReputationLeaderboardEntry, 'rank'>[],
): ReputationLeaderboardEntry[] {
  return [...items]
    .sort((a, b) => {
      if (b.reputation.reputationScore !== a.reputation.reputationScore) {
        return b.reputation.reputationScore - a.reputation.reputationScore;
      }
      if (b.reputation.ratingCount !== a.reputation.ratingCount) {
        return b.reputation.ratingCount - a.reputation.ratingCount;
      }
      return (
        b.reputation.completedMissionsCount - a.reputation.completedMissionsCount
      );
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

export function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.0', '')} M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace('.0', '')} k`;
  }
  return Math.round(value).toLocaleString('fr-FR');
}
