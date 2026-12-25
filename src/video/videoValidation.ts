import {
  CommentModerationStatus,
  MediaModerationStatus,
  ReputationLeaderboardEntry,
  ReviewEligibilityMission,
} from './videoTypes';

export const PROVIDER_MEDIA_BUCKET = 'sunga-provider-media';
export const MAX_PROVIDER_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 Mo
export const MAX_PROVIDER_PHOTO_SIZE_BYTES = 100 * 1024 * 1024; // 100 Mo (limite bucket)
export const ALLOWED_PROVIDER_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);
export const ALLOWED_PROVIDER_VIDEO_EXTENSIONS = new Set(['mp4', 'webm']);
export const ALLOWED_PROVIDER_PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
export const ALLOWED_PROVIDER_PHOTO_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
]);
export const ALLOWED_PROVIDER_PORTFOLIO_ACCEPT =
  'video/mp4,video/webm,image/jpeg,image/png,image/webp';
export const MAX_VIDEO_CAPTION_LENGTH = 500;
export const MAX_COMMENT_LENGTH = 2000;
export const MIN_UNIQUE_VIEW_WATCH_SECONDS = 3;
export const VIDEO_SIGNED_URL_TTL_SECONDS = 3600; // 1 h
export const VIDEO_SIGNED_URL_REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 min avant expiration
export const DEFAULT_FEED_PAGE_SIZE = 6;
export const DEFAULT_COMMENTS_PAGE_SIZE = 20;
export const DEFAULT_LEADERBOARD_PAGE_SIZE = 12;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidSupabaseUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function getVideoFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function normalizeVideoMimeType(rawMime: string, fileName?: string): string {
  const base = rawMime.trim().toLowerCase().split(';')[0].trim();
  if (base === 'video/mp4' || base === 'video/webm') {
    return base;
  }
  const ext = fileName ? getVideoFileExtension(fileName) : '';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mp4') return 'video/mp4';
  return base;
}

export function buildVideoFileFingerprint(file: {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
}): string {
  const mime = normalizeVideoMimeType(file.type, file.name) || 'unknown';
  return `${file.name.trim()}:${file.size}:${file.lastModified ?? 0}:${mime}`;
}

export function inspectVideoBinarySignature(
  bytes: Uint8Array,
): 'mp4' | 'webm' | 'spoofed' | 'unknown' {
  if (bytes.length < 4) {
    return 'unknown';
  }

  // Signatures connues de formats NON vidéo (images, documents, archives, exécutables)
  if (
    // PNG
    (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    // JPEG
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    // GIF
    (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) ||
    // PDF
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) ||
    // ZIP / Office
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    // ELF
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46)
  ) {
    return 'spoofed';
  }

  // WebM / Matroska EBML header: 0x1A 0x45 0xDF 0xA3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'webm';
  }

  // MP4 / ISO BMFF box at offset 4..7 ('ftyp', 'moov', 'mdat', 'free', 'wide')
  if (bytes.length >= 8) {
    const box = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (
      box === 'ftyp' ||
      box === 'moov' ||
      box === 'mdat' ||
      box === 'free' ||
      box === 'wide'
    ) {
      return 'mp4';
    }
  }

  // Fichiers texte / HTML / SVG / JSON déguisés
  const headText = Array.from(bytes.slice(0, Math.min(bytes.length, 24)))
    .map((b) => String.fromCharCode(b))
    .join('')
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<html') ||
    headText.startsWith('<!doc') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<?php') ||
    headText.startsWith('{')
  ) {
    return 'spoofed';
  }

  return 'unknown';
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
  const rawMime = file.type.trim().toLowerCase();
  const baseMime = rawMime.split(';')[0].trim();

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
      error: 'Ta vidéo est trop volumineuse. Choisis une vidéo plus légère.',
    };
  }

  const extAllowed = ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(ext);
  const mimeAllowed = !baseMime || ALLOWED_PROVIDER_VIDEO_MIME_TYPES.has(baseMime);

  if (!extAllowed || (baseMime && !mimeAllowed)) {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error: 'Format non pris en charge. Choisis une vidéo MP4 ou WebM.',
    };
  }

  return { valid: true };
}

export async function validateProviderVideoFileDeep(
  file: {
    name: string;
    size: number;
    type: string;
    slice?: (start?: number, end?: number) => Blob;
  },
): Promise<{
  valid: boolean;
  resolvedMime?: 'video/mp4' | 'video/webm';
  error?: string;
  errorKind?: 'file_too_large' | 'unsupported_format' | 'empty_file';
}> {
  const basic = validateProviderVideoFile(file);
  if (!basic.valid) {
    return basic;
  }

  const normalizedMime = normalizeVideoMimeType(file.type, file.name);
  let signature: 'mp4' | 'webm' | 'spoofed' | 'unknown' = 'unknown';

  if (typeof file.slice === 'function') {
    try {
      const headBlob = file.slice(0, 32);
      if (typeof headBlob.arrayBuffer === 'function') {
        const buffer = await headBlob.arrayBuffer();
        signature = inspectVideoBinarySignature(new Uint8Array(buffer));
      }
    } catch {
      signature = 'unknown';
    }
  }

  if (signature === 'spoofed') {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error: 'Format non pris en charge. Choisis une vidéo MP4 ou WebM.',
    };
  }

  // Si le navigateur n'a fourni aucun type MIME et que le fichier contient >= 32 octets,
  // exiger une signature binaire MP4 ou WebM reconnue.
  const rawBaseMime = file.type.trim().toLowerCase().split(';')[0].trim();
  if (!rawBaseMime && file.size >= 32 && signature === 'unknown') {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error: 'Format non pris en charge. Choisis une vidéo MP4 ou WebM.',
    };
  }

  const resolvedMime: 'video/mp4' | 'video/webm' =
    signature === 'webm'
      ? 'video/webm'
      : signature === 'mp4'
        ? 'video/mp4'
        : normalizedMime === 'video/webm'
          ? 'video/webm'
          : 'video/mp4';

  return { valid: true, resolvedMime };
}

export function normalizePhotoMimeType(rawMime: string, fileName?: string): string {
  const base = rawMime.trim().toLowerCase().split(';')[0].trim();
  if (base === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(base)) {
    return base;
  }
  const ext = fileName ? getVideoFileExtension(fileName) : '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return base;
}

export function detectPortfolioMediaType(file: {
  name: string;
  type: string;
}): 'photo' | 'video' | null {
  const baseMime = file.type.trim().toLowerCase().split(';')[0].trim();
  const normalizedMime = baseMime === 'image/jpg' ? 'image/jpeg' : baseMime;
  const ext = getVideoFileExtension(file.name);

  if (
    ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(normalizedMime) ||
    (!normalizedMime && ALLOWED_PROVIDER_PHOTO_EXTENSIONS.has(ext)) ||
    (ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(normalizedMime) &&
      ALLOWED_PROVIDER_PHOTO_EXTENSIONS.has(ext))
  ) {
    return 'photo';
  }
  if (
    ALLOWED_PROVIDER_VIDEO_MIME_TYPES.has(normalizedMime) ||
    (!normalizedMime && ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(ext))
  ) {
    return 'video';
  }
  return null;
}

export function inspectImageBinarySignature(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'spoofed' | 'unknown' {
  if (bytes.length < 4) return 'unknown';

  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // Formats non autorisés / script déguisé
  if (
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) ||
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) ||
    (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
  ) {
    return 'spoofed';
  }
  const headText = Array.from(bytes.slice(0, Math.min(bytes.length, 24)))
    .map((b) => String.fromCharCode(b))
    .join('')
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<html') ||
    headText.startsWith('<!doc') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<?php') ||
    headText.startsWith('{')
  ) {
    return 'spoofed';
  }
  return 'unknown';
}

export function validateProviderPortfolioFile(file: {
  name: string;
  size: number;
  type: string;
}): {
  valid: boolean;
  mediaType?: 'photo' | 'video';
  error?: string;
  errorKind?: 'file_too_large' | 'unsupported_format' | 'empty_file';
} {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      errorKind: 'empty_file',
      error: 'Le fichier sélectionné est vide.',
    };
  }

  const ext = getVideoFileExtension(file.name);
  const rawBaseMime = file.type.trim().toLowerCase().split(';')[0].trim();
  const baseMime = rawBaseMime === 'image/jpg' ? 'image/jpeg' : rawBaseMime;

  const isPhotoExt = ALLOWED_PROVIDER_PHOTO_EXTENSIONS.has(ext);
  const isPhotoMime = !baseMime || ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(baseMime);
  if (isPhotoExt && isPhotoMime) {
    if (file.size > MAX_PROVIDER_PHOTO_SIZE_BYTES) {
      return {
        valid: false,
        errorKind: 'file_too_large',
        error: 'Cette photo est trop volumineuse. Choisis un fichier plus léger.',
      };
    }
    return { valid: true, mediaType: 'photo' };
  }

  const isVideoExt = ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(ext);
  const isVideoMime = !baseMime || ALLOWED_PROVIDER_VIDEO_MIME_TYPES.has(baseMime);
  if (isVideoExt && isVideoMime) {
    if (file.size > MAX_PROVIDER_VIDEO_SIZE_BYTES) {
      return {
        valid: false,
        errorKind: 'file_too_large',
        error: 'Ta vidéo est trop volumineuse. Choisis une vidéo plus légère.',
      };
    }
    return { valid: true, mediaType: 'video' };
  }

  return {
    valid: false,
    errorKind: 'unsupported_format',
    error:
      'Format non pris en charge. Choisis une photo (JPEG, PNG, WebP) ou une vidéo (MP4, WebM).',
  };
}

export async function validateProviderPortfolioFileDeep(file: {
  name: string;
  size: number;
  type: string;
  slice?: (start?: number, end?: number) => Blob;
}): Promise<{
  valid: boolean;
  mediaType?: 'photo' | 'video';
  resolvedMime?: string;
  error?: string;
  errorKind?: 'file_too_large' | 'unsupported_format' | 'empty_file';
}> {
  const basic = validateProviderPortfolioFile(file);
  if (!basic.valid || !basic.mediaType) {
    return basic;
  }

  if (basic.mediaType === 'video') {
    const vid = await validateProviderVideoFileDeep(file);
    return { ...vid, mediaType: vid.valid ? 'video' : undefined };
  }

  const normalizedMime = normalizePhotoMimeType(file.type, file.name);
  let signature: 'image/jpeg' | 'image/png' | 'image/webp' | 'spoofed' | 'unknown' =
    'unknown';

  if (typeof file.slice === 'function') {
    try {
      const headBlob = file.slice(0, 32);
      if (typeof headBlob.arrayBuffer === 'function') {
        const buffer = await headBlob.arrayBuffer();
        signature = inspectImageBinarySignature(new Uint8Array(buffer));
      }
    } catch {
      signature = 'unknown';
    }
  }

  if (signature === 'spoofed') {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error:
        'Format non pris en charge. Choisis une photo (JPEG, PNG, WebP) ou une vidéo (MP4, WebM).',
    };
  }

  const rawBaseMime = file.type.trim().toLowerCase().split(';')[0].trim();
  if (!rawBaseMime && file.size >= 16 && signature === 'unknown') {
    return {
      valid: false,
      errorKind: 'unsupported_format',
      error:
        'Format non pris en charge. Choisis une photo (JPEG, PNG, WebP) ou une vidéo (MP4, WebM).',
    };
  }

  const resolvedMime =
    signature !== 'unknown'
      ? signature
      : ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(normalizedMime)
        ? normalizedMime
        : 'image/jpeg';

  return { valid: true, mediaType: 'photo', resolvedMime };
}

export function sanitizePortfolioMediaFileName(
  fileName: string,
  mediaType: 'photo' | 'video',
): string {
  const base = fileName.trim().split(/[/\\]/).pop() ??
    (mediaType === 'photo' ? 'realisation.jpg' : 'realisation.mp4');
  const dotIdx = base.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : '';

  const cleanStem =
    rawStem
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'realisation';

  const cleanExt = rawExt.toLowerCase();
  if (mediaType === 'photo') {
    const safeExt = ALLOWED_PROVIDER_PHOTO_EXTENSIONS.has(cleanExt)
      ? cleanExt
      : 'jpg';
    return `${cleanStem}.${safeExt}`;
  }
  const safeExt = ALLOWED_PROVIDER_VIDEO_EXTENSIONS.has(cleanExt)
    ? cleanExt
    : 'mp4';
  return `${cleanStem}.${safeExt}`;
}

export function sanitizeVideoStorageFileName(fileName: string): string {
  return sanitizePortfolioMediaFileName(fileName, 'video');
}

/**
 * Construit un chemin Storage strictement conforme aux politiques RLS SUNGA :
 * `{authUid}/{photos|videos}/{unique_filename}`
 * (Satisfait `(storage.foldername(name))[1] = auth.uid()::text`).
 */
export function buildProviderMediaStoragePath(
  authUid: string,
  mediaType: 'photo' | 'video',
  fileName: string,
  uniqueToken?: string,
): string {
  const cleanUid = authUid.trim();
  if (!isValidSupabaseUuid(cleanUid)) {
    throw new Error('Identifiant utilisateur authentifié invalide pour le stockage.');
  }
  const safeName = sanitizePortfolioMediaFileName(fileName, mediaType);
  const token =
    uniqueToken?.trim() ||
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const folder = mediaType === 'photo' ? 'photos' : 'videos';
  return `${cleanUid}/${folder}/${token}-${safeName}`;
}

/**
 * Construit un chemin Storage strictement conforme aux politiques RLS SUNGA :
 * `{providerId}/videos/{timestamp}-{random}-{safeName}`
 * (Satisfait `object_path LIKE auth.uid()::text || '/%'` et `(storage.foldername(name))[1] = auth.uid()::text`).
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
  const safeName = sanitizePortfolioMediaFileName(fileName, 'video');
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
